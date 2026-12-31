use crate::models::CoverCandidate;
use crate::net_cache::TtlCache;
use crate::storage;
use serde_json::Value;
use std::collections::HashSet;
use std::fs;
use std::os::windows::process::CommandExt;
use std::process::Command;
use std::sync::OnceLock;
use std::time::Duration;

const CREATE_NO_WINDOW: u32 = 0x08000000;
const USER_AGENT: &str = "GameHubLauncher/1.0 (Windows Desktop)";

static COVER_SEARCH_CACHE: OnceLock<TtlCache<Vec<CoverCandidate>>> = OnceLock::new();
static IMAGE_PROBE_CACHE: OnceLock<TtlCache<bool>> = OnceLock::new();

fn cover_search_cache() -> &'static TtlCache<Vec<CoverCandidate>> {
    COVER_SEARCH_CACHE.get_or_init(|| TtlCache::new(Duration::from_secs(900), 64))
}

fn image_probe_cache() -> &'static TtlCache<bool> {
    IMAGE_PROBE_CACHE.get_or_init(|| TtlCache::new(Duration::from_secs(3600), 256))
}

pub fn search_online_covers(query: &str, source_filter: &str) -> Vec<CoverCandidate> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Vec::new();
    }

    let filter = source_filter.trim().to_ascii_lowercase();
    let cache_key = format!("{}|{}", trimmed.to_ascii_lowercase(), filter);
    if let Some(cached) = cover_search_cache().get(&cache_key) {
        return cached;
    }

    let want_all = filter.is_empty() || filter == "all";

    let mut results: Vec<CoverCandidate> = Vec::new();

    std::thread::scope(|s| {
        let h_steam = if want_all || filter == "steam" {
            Some(s.spawn(|| search_steam_covers(trimmed)))
        } else {
            None
        };
        let h_gog = if want_all || filter == "gog" {
            Some(s.spawn(|| search_gog_covers(trimmed)))
        } else {
            None
        };
        let h_xbox = if want_all || filter == "xbox" {
            Some(s.spawn(|| search_xbox_store_covers(trimmed)))
        } else {
            None
        };
        let h_multi = if want_all || filter == "multistore" {
            Some(s.spawn(|| search_cheapshark_covers(trimmed)))
        } else {
            None
        };

        for handle in [h_steam, h_gog, h_xbox, h_multi].into_iter().flatten() {
            if let Ok(batch) = handle.join() {
                results.extend(batch);
            }
        }
    });

    // Deduplicate by download_url
    let mut seen = HashSet::new();
    results.retain(|c| seen.insert(c.download_url.clone()));

    // Filter out loose unrelated matches (e.g., GOG fallback results when a game isn't on GOG)
    // and sort best title match + portrait covers first
    let query_tokens = significant_tokens(trimmed);
    if !query_tokens.is_empty() {
        results.retain(|c| relevance_score(&c.title, &query_tokens) > 0);
        results.sort_by(|a, b| {
            let sa = relevance_score(&a.title, &query_tokens);
            let sb = relevance_score(&b.title, &query_tokens);
            let pa = if a.aspect == "portrait" { 1 } else { 0 };
            let pb = if b.aspect == "portrait" { 1 } else { 0 };
            sb.cmp(&sa).then_with(|| pb.cmp(&pa))
        });
    }

    if !results.is_empty() {
        cover_search_cache().insert(cache_key, results.clone());
    }
    results
}

fn significant_tokens(input: &str) -> Vec<String> {
    input
        .to_ascii_lowercase()
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|t| t.len() >= 2 && !matches!(*t, "the" | "of" | "and" | "for" | "edition"))
        .map(|s| s.to_string())
        .collect()
}

fn relevance_score(title: &str, query_tokens: &[String]) -> usize {
    let lower = title.to_ascii_lowercase();
    let mut hits = 0;
    for tok in query_tokens {
        if lower.contains(tok) {
            hits += 1;
        }
    }
    // Require at least half of query tokens (min 1) to match so unrelated games are dropped
    let needed = (query_tokens.len() + 1) / 2;
    if hits >= needed {
        hits * 10
    } else {
        0
    }
}

pub fn download_cover_to_cache(game_id: &str, url: &str) -> Result<String, String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("http://") && !trimmed.starts_with("https://") {
        return Err("URL inválida. Use um endereço http:// ou https://.".to_string());
    }

    let output = Command::new("curl.exe")
        .args([
            "-sSL",
            "--fail",
            "--max-time",
            "15",
            "--max-filesize",
            "12582912",
            "-A",
            USER_AGENT,
            trimmed,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("Falha ao executar curl.exe: {}", e))?;

    if !output.status.success() || output.stdout.is_empty() {
        let err = String::from_utf8_lossy(&output.stderr);
        return Err(format!(
            "Não foi possível baixar a capa ({}).",
            err.trim()
        ));
    }

    let bytes = output.stdout;
    let ext = detect_image_ext(&bytes)
        .ok_or_else(|| "O arquivo retornado pelo site não é uma imagem válida (JPG/PNG/WebP).".to_string())?;

    let covers_dir = storage::covers_dir();
    let safe_prefix = sanitize_filename(game_id);

    // Clean up older downloaded cover files for the same game_id to avoid orphan buildup
    if let Ok(entries) = fs::read_dir(&covers_dir) {
        let match_prefix = format!("{}_", safe_prefix);
        for entry in entries.flatten() {
            if let Some(name) = entry.file_name().to_str() {
                if name.starts_with(&match_prefix) {
                    let _ = fs::remove_file(entry.path());
                }
            }
        }
    }

    let ts = storage::now_unix_secs();
    let filename = format!("{}_{}.{}", safe_prefix, ts, ext);
    let dest = covers_dir.join(filename);

    storage::atomic_write_bytes(&dest, &bytes, false)?;

    Ok(dest.to_string_lossy().to_string())
}

fn fetch_json(url: &str) -> Option<Value> {
    let output = Command::new("curl.exe")
        .args([
            "-sSL",
            "--fail",
            "--max-time",
            "8",
            "-A",
            USER_AGENT,
            url,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }
    serde_json::from_slice::<Value>(&output.stdout).ok()
}

fn url_exists_image(url: &str) -> bool {
    if let Some(cached) = image_probe_cache().get(url) {
        return cached;
    }

    let output = Command::new("curl.exe")
        .args([
            "-sSLI",
            "--fail",
            "--max-time",
            "4",
            "-A",
            USER_AGENT,
            url,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output();

    let exists = match output {
        Ok(out) if out.status.success() => {
            let headers = String::from_utf8_lossy(&out.stdout).to_ascii_lowercase();
            headers.contains("image/")
        }
        _ => false,
    };
    image_probe_cache().insert(url.to_string(), exists);
    exists
}

fn search_steam_covers(query: &str) -> Vec<CoverCandidate> {
    let encoded = url_encode(query);
    let url = format!(
        "https://store.steampowered.com/api/storesearch/?term={}&l=english&cc=US",
        encoded
    );

    let json = match fetch_json(&url) {
        Some(v) => v,
        None => return Vec::new(),
    };

    let items = match json.get("items").and_then(|v| v.as_array()) {
        Some(arr) => arr,
        None => return Vec::new(),
    };

    let entries: Vec<(u64, String)> = items
        .iter()
        .take(6)
        .filter_map(|item| {
            let id = item.get("id").and_then(|v| v.as_u64())?;
            let title = item
                .get("name")
                .and_then(|v| v.as_str())
                .unwrap_or(query)
                .to_string();
            Some((id, title))
        })
        .collect();

    // Probe all Steam poster URLs in parallel (~6x faster than sequential HEAD probes!)
    let mut per_item: Vec<Vec<CoverCandidate>> = Vec::with_capacity(entries.len());
    std::thread::scope(|s| {
        let handles: Vec<_> = entries
            .iter()
            .enumerate()
            .map(|(idx, (id, title))| {
                let id = *id;
                let title = title.clone();
                s.spawn(move || {
                    let mut batch = Vec::new();
                    let portrait_2x = format!(
                        "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{}/library_600x900_2x.jpg",
                        id
                    );
                    let portrait_1x = format!(
                        "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{}/library_600x900.jpg",
                        id
                    );

                    if url_exists_image(&portrait_2x) {
                        batch.push(CoverCandidate {
                            title: title.clone(),
                            source: "Steam".to_string(),
                            kind: "Capa Vertical HD".to_string(),
                            preview_url: portrait_1x.clone(),
                            download_url: portrait_2x,
                            aspect: "portrait".to_string(),
                        });
                    } else if url_exists_image(&portrait_1x) {
                        batch.push(CoverCandidate {
                            title: title.clone(),
                            source: "Steam".to_string(),
                            kind: "Capa Vertical".to_string(),
                            preview_url: portrait_1x.clone(),
                            download_url: portrait_1x,
                            aspect: "portrait".to_string(),
                        });
                    }

                    if idx < 3 {
                        let header = format!(
                            "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{}/header.jpg",
                            id
                        );
                        batch.push(CoverCandidate {
                            title,
                            source: "Steam".to_string(),
                            kind: "Banner Oficial".to_string(),
                            preview_url: header.clone(),
                            download_url: header,
                            aspect: "landscape".to_string(),
                        });
                    }
                    batch
                })
            })
            .collect();

        for h in handles {
            if let Ok(b) = h.join() {
                per_item.push(b);
            }
        }
    });

    per_item.into_iter().flatten().collect()
}

fn search_gog_covers(query: &str) -> Vec<CoverCandidate> {
    let encoded = url_encode(query);
    let url = format!(
        "https://catalog.gog.com/v1/catalog?limit=6&query=like:{}&productType=in:game,pack",
        encoded
    );

    let json = match fetch_json(&url) {
        Some(v) => v,
        None => return Vec::new(),
    };

    let products = match json.get("products").and_then(|v| v.as_array()) {
        Some(arr) => arr,
        None => return Vec::new(),
    };

    let mut out = Vec::new();
    for prod in products.iter().take(6) {
        let title = prod
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or(query)
            .to_string();

        if let Some(vert) = prod.get("coverVertical").and_then(|v| v.as_str()) {
            if !vert.is_empty() {
                out.push(CoverCandidate {
                    title: title.clone(),
                    source: "GOG".to_string(),
                    kind: "Capa Vertical".to_string(),
                    preview_url: vert.to_string(),
                    download_url: vert.to_string(),
                    aspect: "portrait".to_string(),
                });
            }
        }

        if let Some(horiz) = prod.get("coverHorizontal").and_then(|v| v.as_str()) {
            if !horiz.is_empty() && out.len() <= 5 {
                out.push(CoverCandidate {
                    title,
                    source: "GOG".to_string(),
                    kind: "Banner".to_string(),
                    preview_url: horiz.to_string(),
                    download_url: horiz.to_string(),
                    aspect: "landscape".to_string(),
                });
            }
        }
    }

    out
}

fn search_xbox_store_covers(query: &str) -> Vec<CoverCandidate> {
    let encoded = url_encode(query);
    let url = format!(
        "https://www.microsoft.com/msstoreapiprod/api/autosuggest?market=en-us&clientId=7F27B536-CF6B-4C65-8638-A0F8CBDFCA65&sources=DCatAll-Products&counts=6&query={}",
        encoded
    );

    let json = match fetch_json(&url) {
        Some(v) => v,
        None => return Vec::new(),
    };

    let mut out = Vec::new();
    let sets = match json.get("ResultSets").and_then(|v| v.as_array()) {
        Some(s) => s,
        None => return out,
    };

    for set in sets {
        let suggests = match set.get("Suggests").and_then(|v| v.as_array()) {
            Some(a) => a,
            None => continue,
        };
        for item in suggests.iter().take(6) {
            let source_type = item.get("Source").and_then(|v| v.as_str()).unwrap_or("");
            if !source_type.eq_ignore_ascii_case("Game") {
                continue;
            }
            let title = item
                .get("Title")
                .and_then(|v| v.as_str())
                .unwrap_or(query)
                .to_string();
            let raw_img = match item.get("ImageUrl").and_then(|v| v.as_str()) {
                Some(u) if !u.is_empty() => u,
                _ => continue,
            };

            let normalized = if raw_img.starts_with("//") {
                format!("https:{}", raw_img)
            } else {
                raw_img.to_string()
            };

            // Strip tiny ?w=150&h=150 sizing so we get full-resolution Xbox Store artwork
            let base = normalized.split('?').next().unwrap_or(&normalized);
            let preview = format!("{}?w=400&h=600&mode=letterbox", base);
            let full = format!("{}?w=800", base);

            out.push(CoverCandidate {
                title,
                source: "Xbox Store".to_string(),
                kind: "Capa Oficial".to_string(),
                preview_url: preview,
                download_url: full,
                aspect: "portrait".to_string(),
            });
        }
    }

    out
}

fn search_cheapshark_covers(query: &str) -> Vec<CoverCandidate> {
    let encoded = url_encode(query);
    let url = format!(
        "https://www.cheapshark.com/api/1.0/games?title={}&limit=6",
        encoded
    );

    let json = match fetch_json(&url) {
        Some(v) => v,
        None => return Vec::new(),
    };

    let items = match json.as_array() {
        Some(a) => a,
        None => return Vec::new(),
    };

    let entries: Vec<(String, Option<String>, Option<String>)> = items
        .iter()
        .take(6)
        .map(|item| {
            let title = item
                .get("external")
                .and_then(|v| v.as_str())
                .unwrap_or(query)
                .to_string();
            let app_id = item
                .get("steamAppID")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .map(String::from);
            let thumb = item
                .get("thumb")
                .and_then(|v| v.as_str())
                .filter(|s| !s.is_empty())
                .map(String::from);
            (title, app_id, thumb)
        })
        .collect();

    let mut out = Vec::new();
    std::thread::scope(|s| {
        let handles: Vec<_> = entries
            .into_iter()
            .map(|(title, app_id, thumb)| {
                s.spawn(move || {
                    if let Some(id) = app_id {
                        let poster = format!(
                            "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{}/library_600x900.jpg",
                            id
                        );
                        if url_exists_image(&poster) {
                            return Some(CoverCandidate {
                                title,
                                source: "Multi-Store".to_string(),
                                kind: "Capa Vertical".to_string(),
                                preview_url: poster.clone(),
                                download_url: poster,
                                aspect: "portrait".to_string(),
                            });
                        }
                    }

                    if let Some(t) = thumb {
                        let upgraded = if t.contains("store.ubisoft.com") {
                            t.replace("sw=197", "sw=600").replace("sh=261", "sh=800")
                        } else {
                            t
                        };
                        let is_ubi = upgraded.contains("ubisoft.com");
                        return Some(CoverCandidate {
                            title,
                            source: if is_ubi {
                                "Ubisoft Store".to_string()
                            } else {
                                "Multi-Store".to_string()
                            },
                            kind: if is_ubi {
                                "Capa Vertical".to_string()
                            } else {
                                "Miniatura".to_string()
                            },
                            preview_url: upgraded.clone(),
                            download_url: upgraded,
                            aspect: if is_ubi {
                                "portrait".to_string()
                            } else {
                                "landscape".to_string()
                            },
                        });
                    }
                    None
                })
            })
            .collect();

        for h in handles {
            if let Ok(Some(cand)) = h.join() {
                out.push(cand);
            }
        }
    });

    out
}

fn url_encode(input: &str) -> String {
    let mut encoded = String::with_capacity(input.len() * 2);
    for byte in input.as_bytes() {
        match *byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                encoded.push(*byte as char);
            }
            b' ' => encoded.push_str("%20"),
            b => encoded.push_str(&format!("%{:02X}", b)),
        }
    }
    encoded
}

fn sanitize_filename(input: &str) -> String {
    let s: String = input
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    if s.is_empty() {
        "game".to_string()
    } else {
        s
    }
}

fn detect_image_ext(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() < 12 {
        return None;
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        Some("jpg")
    } else if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) {
        Some("png")
    } else if &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        Some("webp")
    } else if bytes.starts_with(b"GIF8") {
        Some("gif")
    } else {
        None
    }
}
