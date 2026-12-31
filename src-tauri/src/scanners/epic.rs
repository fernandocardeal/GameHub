use crate::models::{Game, LaunchMethod};
use serde::Deserialize;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use winreg::enums::*;
use winreg::RegKey;

// --- Classic Epic Games Launcher v1 (*.item) ---

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct EpicV1Manifest {
    display_name: Option<String>,
    app_name: Option<String>,
    catalog_namespace: Option<String>,
    catalog_item_id: Option<String>,
    install_location: Option<String>,
    install_size: Option<u64>,
    #[serde(rename = "bIsIncompleteInstall")]
    is_incomplete: Option<bool>,
    #[serde(default)]
    app_categories: Vec<String>,
}

// --- New Epic Games Launcher v2 (%LOCALAPPDATA%\com.epicgames.eglv2) ---

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EpicV2InstallEntry {
    installation_id: Option<String>,
    complete: Option<bool>,
    dir: Option<String>,
    namespace: Option<String>,
    item_id: Option<String>,
    artifact_id: Option<String>,
}

#[derive(Debug, Deserialize)]
struct EpicV2CatalogCache {
    #[serde(default)]
    items: HashMap<String, EpicV2CatalogWrapper>,
}

#[derive(Debug, Deserialize)]
struct EpicV2CatalogWrapper {
    item: Option<EpicV2CatalogItem>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EpicV2CatalogItem {
    title: Option<String>,
    #[serde(default)]
    key_images: Vec<EpicV2KeyImage>,
}

#[derive(Debug, Deserialize)]
struct EpicV2KeyImage {
    #[serde(rename = "type")]
    kind: Option<String>,
    md5: Option<String>,
}

#[derive(Debug, Deserialize)]
struct EpicV2DiskSizeCache {
    #[serde(default)]
    entries: Vec<EpicV2DiskSizeEntry>,
}

#[derive(Debug, Deserialize)]
struct EpicV2DiskSizeEntry {
    app_id: Option<EpicV2DiskSizeAppId>,
    bytes: Option<f64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EpicV2DiskSizeAppId {
    item_id: Option<String>,
    app_name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct EpicV2PlaytimeCache {
    #[serde(default)]
    items: Vec<EpicV2PlaytimeItem>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EpicV2PlaytimeItem {
    artifact_id: Option<String>,
    total_time: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct EpicV2ProductMapping {
    #[serde(default)]
    mapping: HashMap<String, String>,
}

pub fn scan_epic() -> Vec<Game> {
    let mut games = Vec::new();
    let mut seen_ids = HashSet::new();

    // 1. Scan new Epic Games Launcher v2 (%LOCALAPPDATA%\com.epicgames.eglv2)
    scan_epic_v2(&mut games, &mut seen_ids);

    // 2. Scan classic Epic Games Launcher v1 (Manifests\*.item)
    scan_epic_v1(&mut games, &mut seen_ids);

    games
}

fn scan_epic_v2(games: &mut Vec<Game>, seen_ids: &mut HashSet<String>) {
    let local_app_data = match std::env::var("LOCALAPPDATA") {
        Ok(v) => v,
        Err(_) => return,
    };

    let eglv2_root = PathBuf::from(local_app_data).join("com.epicgames.eglv2");
    let jsonl_path = eglv2_root.join("installations.jsonl");
    let content = match fs::read_to_string(&jsonl_path) {
        Ok(c) => c,
        Err(_) => return,
    };

    // installations.jsonl is an append-only log keyed by installationId;
    // the latest record per installationId represents its current state
    // (uninstalls append a tombstone record without dir/complete).
    let mut latest_by_id: HashMap<String, EpicV2InstallEntry> = HashMap::new();
    for line in content.lines().skip(1) {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Ok(entry) = serde_json::from_str::<EpicV2InstallEntry>(trimmed) {
            if let Some(id) = entry.installation_id.clone().filter(|s| !s.is_empty()) {
                latest_by_id.insert(id, entry);
            }
        }
    }

    if latest_by_id.is_empty() {
        return;
    }

    let catalog = load_v2_catalog(&eglv2_root);
    let disk_sizes = load_v2_disk_sizes(&eglv2_root);
    let playtimes = load_v2_playtimes(&eglv2_root);
    let last_played_map = load_v2_last_played(&eglv2_root);
    let product_slugs = load_v2_product_mapping(&eglv2_root);
    let images_dir = eglv2_root.join("images");

    for entry in latest_by_id.into_values() {
        if entry.complete != Some(true) {
            continue;
        }
        let dir = match entry.dir.filter(|d| !d.trim().is_empty()) {
            Some(d) if Path::new(&d).exists() => d,
            _ => continue,
        };
        let artifact = match entry.artifact_id.filter(|a| !a.trim().is_empty()) {
            Some(a) => a,
            None => continue,
        };

        if !seen_ids.insert(artifact.to_ascii_lowercase()) {
            continue;
        }

        let item_id = entry.item_id.unwrap_or_default();
        let namespace = entry.namespace.unwrap_or_default();

        let catalog_item = catalog
            .as_ref()
            .and_then(|c| c.items.get(&item_id))
            .and_then(|w| w.item.as_ref());

        let title = catalog_item
            .and_then(|i| i.title.clone())
            .filter(|t| !t.trim().is_empty())
            .unwrap_or_else(|| artifact.clone());

        let (cover_path, hero_path) = catalog_item
            .map(|i| find_v2_artwork(&images_dir, &i.key_images))
            .unwrap_or((None, None));

        let size_bytes = disk_sizes
            .get(&item_id)
            .or_else(|| disk_sizes.get(&artifact))
            .copied();

        let uri = if !namespace.is_empty() && !item_id.is_empty() {
            format!(
                "com.epicgames.launcher://apps/{}%3A{}%3A{}?action=launch&silent=true",
                namespace, item_id, artifact
            )
        } else {
            format!(
                "com.epicgames.launcher://apps/{}?action=launch&silent=true",
                artifact
            )
        };

        let mut game = Game::new_detected(
            format!("epic:{}", artifact),
            title,
            "epic",
            Some(dir),
            LaunchMethod::Uri { uri },
            cover_path,
            hero_path,
            size_bytes,
        );

        if let Some(slug) = product_slugs.get(&namespace) {
            if !slug.is_empty() {
                game.store_url = Some(format!("com.epicgames.launcher://store/p/{}", slug));
            }
        }

        if let Some(&secs) = playtimes.get(&artifact.to_ascii_lowercase()) {
            if secs > 0 {
                game.playtime_seconds = secs;
                game.playtime_source = "epic".to_string();
            }
        }

        if let Some(&lp) = last_played_map.get(&artifact.to_ascii_lowercase()) {
            if lp > 0 {
                game.last_played = Some(lp);
            }
        }

        games.push(game);
    }
}

fn load_v2_catalog(eglv2_root: &Path) -> Option<EpicV2CatalogCache> {
    let path = eglv2_root.join("cache").join("prod").join("catalog-cache.json");
    let raw = fs::read_to_string(path).ok()?;
    serde_json::from_str(&raw).ok()
}

fn load_v2_disk_sizes(eglv2_root: &Path) -> HashMap<String, u64> {
    let mut map = HashMap::new();
    let path = eglv2_root.join("cache").join("disk-size-cache.json");
    let raw = match fs::read_to_string(path) {
        Ok(r) => r,
        Err(_) => return map,
    };
    let parsed: EpicV2DiskSizeCache = match serde_json::from_str(&raw) {
        Ok(p) => p,
        Err(_) => return map,
    };
    for e in parsed.entries {
        if let (Some(app_id), Some(bytes)) = (e.app_id, e.bytes) {
            if bytes > 0.0 {
                let sz = bytes as u64;
                if let Some(id) = app_id.item_id {
                    map.insert(id, sz);
                }
                if let Some(name) = app_id.app_name {
                    map.insert(name, sz);
                }
            }
        }
    }
    map
}

fn load_v2_playtimes(eglv2_root: &Path) -> HashMap<String, u64> {
    let mut map = HashMap::new();
    let accounts_dir = eglv2_root.join("cache").join("prod").join("account");
    let entries = match fs::read_dir(&accounts_dir) {
        Ok(e) => e,
        Err(_) => return map,
    };

    for entry in entries.flatten() {
        let pt_file = entry.path().join("playtime-cache.json");
        if !pt_file.is_file() {
            continue;
        }
        let raw = match fs::read_to_string(&pt_file) {
            Ok(r) => r,
            Err(_) => continue,
        };
        let parsed: EpicV2PlaytimeCache = match serde_json::from_str(&raw) {
            Ok(p) => p,
            Err(_) => continue,
        };
        for item in parsed.items {
            if let (Some(art), Some(secs)) = (item.artifact_id, item.total_time) {
                let key = art.to_ascii_lowercase();
                let slot = map.entry(key).or_insert(0);
                if secs > *slot {
                    *slot = secs;
                }
            }
        }
    }

    map
}

fn load_v2_product_mapping(eglv2_root: &Path) -> HashMap<String, String> {
    let path = eglv2_root
        .join("cache")
        .join("prod")
        .join("product-mapping-cache.json");
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str::<EpicV2ProductMapping>(&raw).ok())
        .map(|m| m.mapping)
        .unwrap_or_default()
}

/// Reads `%LOCALAPPDATA%\com.epicgames.eglv2\last-played.json` (keyed by account -> `ns:item:artifact` -> ISO8601).
fn load_v2_last_played(eglv2_root: &Path) -> HashMap<String, u64> {
    let mut map = HashMap::new();
    let path = eglv2_root.join("last-played.json");
    let Ok(raw) = fs::read_to_string(&path) else {
        return map;
    };
    let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) else {
        return map;
    };
    let Some(accounts) = val.as_object() else {
        return map;
    };
    for acct_val in accounts.values() {
        let Some(entries) = acct_val.as_object() else {
            continue;
        };
        for (compound_key, ts_val) in entries {
            let Some(iso) = ts_val.as_str() else { continue };
            let Some(unix) = parse_iso8601_to_unix(iso) else { continue };
            let artifact = compound_key
                .rsplit(':')
                .next()
                .unwrap_or(compound_key)
                .to_ascii_lowercase();
            let slot = map.entry(artifact).or_insert(0);
            if unix > *slot {
                *slot = unix;
            }
        }
    }
    map
}

fn parse_iso8601_to_unix(iso: &str) -> Option<u64> {
    let b = iso.as_bytes();
    if b.len() < 19 {
        return None;
    }
    let y: i64 = iso.get(0..4)?.parse().ok()?;
    let m: i64 = iso.get(5..7)?.parse().ok()?;
    let d: i64 = iso.get(8..10)?.parse().ok()?;
    let hh: i64 = iso.get(11..13)?.parse().ok()?;
    let mm: i64 = iso.get(14..16)?.parse().ok()?;
    let ss: i64 = iso.get(17..19)?.parse().ok()?;
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    let yr = if m <= 2 { y - 1 } else { y };
    let era = if yr >= 0 { yr } else { yr - 399 } / 400;
    let yoe = (yr - era * 400) as u64;
    let mp = if m > 2 { (m - 3) as u64 } else { (m + 9) as u64 };
    let doy = (153 * mp + 2) / 5 + (d as u64) - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    let days = era * 146_097 + (doe as i64) - 719_468;
    let secs = days * 86_400 + hh * 3600 + mm * 60 + ss;
    if secs > 0 {
        Some(secs as u64)
    } else {
        None
    }
}

fn find_v2_artwork(images_dir: &Path, key_images: &[EpicV2KeyImage]) -> (Option<String>, Option<String>) {
    if !images_dir.is_dir() {
        return (None, None);
    }

    let resolve_md5 = |md5: &str| -> Option<String> {
        for ext in ["jpg", "png", "webp", "jpeg"] {
            let p = images_dir.join(format!("{}.{}", md5, ext));
            if p.is_file() {
                return Some(p.to_string_lossy().to_string());
            }
        }
        None
    };

    let mut cover: Option<String> = None;
    let mut fallback_cover: Option<String> = None;
    let mut hero: Option<String> = None;

    for ki in key_images {
        let md5 = match ki.md5.as_deref() {
            Some(m) if !m.is_empty() => m,
            _ => continue,
        };
        let path = match resolve_md5(md5) {
            Some(p) => p,
            None => continue,
        };

        match ki.kind.as_deref().unwrap_or("") {
            "DieselGameBoxTall" | "OfferImageTall" => cover = Some(path),
            "DieselGameBox" | "OfferImageWide" => {
                if hero.is_none() {
                    hero = Some(path.clone());
                }
                if fallback_cover.is_none() {
                    fallback_cover = Some(path);
                }
            }
            _ => {
                if fallback_cover.is_none() {
                    fallback_cover = Some(path);
                }
            }
        }
    }

    (cover.or(fallback_cover), hero)
}

fn scan_epic_v1(games: &mut Vec<Game>, seen_ids: &mut HashSet<String>) {
    let manifest_dirs = collect_epic_v1_manifest_dirs();

    for dir in manifest_dirs {
        let entries = match fs::read_dir(&dir) {
            Ok(e) => e,
            Err(_) => continue,
        };

        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("item") {
                continue;
            }

            let raw = match fs::read_to_string(&path) {
                Ok(r) => r,
                Err(_) => continue,
            };

            let manifest: EpicV1Manifest = match serde_json::from_str(&raw) {
                Ok(m) => m,
                Err(_) => continue,
            };

            if manifest.is_incomplete.unwrap_or(false) {
                continue;
            }

            if !manifest.app_categories.is_empty() {
                let is_game = manifest
                    .app_categories
                    .iter()
                    .any(|c| c.eq_ignore_ascii_case("games") || c.eq_ignore_ascii_case("public"));
                let is_engine = manifest
                    .app_categories
                    .iter()
                    .any(|c| c.eq_ignore_ascii_case("engines") || c.eq_ignore_ascii_case("plugins"));
                if is_engine && !is_game {
                    continue;
                }
            }

            let title = match manifest.display_name {
                Some(t) if !t.trim().is_empty() => t.trim().to_string(),
                _ => continue,
            };

            let app_name = match manifest.app_name {
                Some(a) if !a.trim().is_empty() => a.trim().to_string(),
                _ => continue,
            };

            let install_location = match manifest.install_location {
                Some(loc) if Path::new(&loc).exists() => loc,
                _ => continue,
            };

            if !seen_ids.insert(app_name.to_ascii_lowercase()) {
                continue;
            }

            let uri = match (
                manifest.catalog_namespace.filter(|s| !s.is_empty()),
                manifest.catalog_item_id.filter(|s| !s.is_empty()),
            ) {
                (Some(ns), Some(item)) => format!(
                    "com.epicgames.launcher://apps/{}%3A{}%3A{}?action=launch&silent=true",
                    ns, item, app_name
                ),
                _ => format!(
                    "com.epicgames.launcher://apps/{}?action=launch&silent=true",
                    app_name
                ),
            };

            games.push(Game::new_detected(
                format!("epic:{}", app_name),
                title,
                "epic",
                Some(install_location),
                LaunchMethod::Uri { uri },
                None,
                None,
                manifest.install_size.filter(|&n| n > 0),
            ));
        }
    }
}

fn collect_epic_v1_manifest_dirs() -> Vec<PathBuf> {
    let mut dirs = Vec::new();

    if let Ok(program_data) = std::env::var("ProgramData") {
        dirs.push(
            PathBuf::from(program_data)
                .join("Epic")
                .join("EpicGamesLauncher")
                .join("Data")
                .join("Manifests"),
        );
    }

    if let Ok(local_app_data) = std::env::var("LOCALAPPDATA") {
        dirs.push(
            PathBuf::from(&local_app_data)
                .join("EpicGamesLauncher")
                .join("Saved")
                .join("Manifests"),
        );
    }

    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    if let Ok(key) = hklm.open_subkey("SOFTWARE\\WOW6432Node\\Epic Games\\EpicGamesLauncher") {
        if let Ok(app_data_path) = key.get_value::<String, _>("AppDataPath") {
            dirs.push(PathBuf::from(app_data_path).join("Manifests"));
        }
    }

    let mut unique = Vec::new();
    let mut seen = HashSet::new();
    for d in dirs {
        let key = d.to_string_lossy().to_ascii_lowercase();
        if d.is_dir() && seen.insert(key) {
            unique.push(d);
        }
    }
    unique
}
