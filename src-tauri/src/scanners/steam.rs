use crate::models::{Game, LaunchMethod};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use winreg::enums::*;
use winreg::RegKey;

const IGNORED_APPIDS: &[&str] = &[
    "228980",  // Steamworks Common Redistributables
    "1070560", // Steam Linux Runtime
    "1391110", // Steam Linux Runtime - Soldier
    "1628350", // Steam Linux Runtime - Sniper
    "4099820", // Ubisoft Connect Services
];

pub fn scan_steam() -> Vec<Game> {
    let steam_root = match find_steam_root() {
        Some(p) => p,
        None => return Vec::new(),
    };

    let libraries = collect_library_folders(&steam_root);
    let cache_root = steam_root.join("appcache").join("librarycache");
    let playtime_map = load_steam_playtimes(&steam_root);

    let mut games = Vec::new();
    let mut seen_ids = HashSet::new();

    for lib in libraries {
        let steamapps = lib.join("steamapps");
        let entries = match fs::read_dir(&steamapps) {
            Ok(e) => e,
            Err(_) => continue,
        };

        for entry in entries.flatten() {
            let path = entry.path();
            let file_name = match path.file_name().and_then(|n| n.to_str()) {
                Some(n) => n,
                None => continue,
            };
            if !file_name.starts_with("appmanifest_") || !file_name.ends_with(".acf") {
                continue;
            }

            let content = match fs::read_to_string(&path) {
                Ok(c) => c,
                Err(_) => continue,
            };

            let appid = match extract_vdf_value(&content, "appid") {
                Some(id) if !id.is_empty() => id,
                _ => continue,
            };

            if IGNORED_APPIDS.contains(&appid.as_str()) || !seen_ids.insert(appid.clone()) {
                continue;
            }

            let title = match extract_vdf_value(&content, "name") {
                Some(n) if !n.trim().is_empty() => n.trim().to_string(),
                _ => continue,
            };

            let lower_title = title.to_ascii_lowercase();
            if lower_title.contains("redistributable")
                || lower_title.starts_with("proton ")
                || lower_title.contains("steam linux runtime")
                || lower_title.contains("ubisoft connect services")
            {
                continue;
            }

            let install_dir = extract_vdf_value(&content, "installdir").and_then(|dir| {
                let full = steamapps.join("common").join(dir);
                if full.exists() {
                    Some(full.to_string_lossy().to_string())
                } else {
                    None
                }
            });

            // Skip stale manifests whose install folder is missing
            if install_dir.is_none() {
                continue;
            }

            let size_bytes = extract_vdf_value(&content, "SizeOnDisk")
                .and_then(|s| s.parse::<u64>().ok())
                .filter(|&n| n > 0);

            let (cover_path, hero_path) = find_steam_artwork(&cache_root, &appid);

            let mut game = Game::new_detected(
                format!("steam:{}", appid),
                title,
                "steam",
                install_dir,
                LaunchMethod::Uri {
                    uri: format!("steam://rungameid/{}", appid),
                },
                cover_path,
                hero_path,
                size_bytes,
            );

            game.store_url = Some(format!("steam://store/{}", appid));

            if let Some(&(mins, last_played)) = playtime_map.get(&appid) {
                if mins > 0 {
                    game.playtime_seconds = mins.saturating_mul(60);
                    game.playtime_source = "steam".to_string();
                }
                if let Some(lp) = last_played {
                    game.last_played = Some(lp);
                }
            }

            games.push(game);
        }
    }

    games
}

fn find_steam_root() -> Option<PathBuf> {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    if let Ok(key) = hkcu.open_subkey("Software\\Valve\\Steam") {
        if let Ok(path_str) = key.get_value::<String, _>("SteamPath") {
            let p = PathBuf::from(path_str.replace('/', "\\"));
            if p.is_dir() {
                return Some(p);
            }
        }
    }
    let fallback = PathBuf::from(r"C:\Program Files (x86)\Steam");
    if fallback.is_dir() {
        return Some(fallback);
    }
    None
}

fn collect_library_folders(steam_root: &Path) -> Vec<PathBuf> {
    let mut libs = Vec::new();
    let mut seen = HashSet::new();

    let push_unique = |p: PathBuf, libs: &mut Vec<PathBuf>, seen: &mut HashSet<String>| {
        let norm = p.to_string_lossy().to_ascii_lowercase();
        if p.is_dir() && seen.insert(norm) {
            libs.push(p);
        }
    };

    push_unique(steam_root.to_path_buf(), &mut libs, &mut seen);

    let vdf_path = steam_root.join("steamapps").join("libraryfolders.vdf");
    if let Ok(content) = fs::read_to_string(&vdf_path) {
        for line in content.lines() {
            let tokens = parse_quoted_tokens(line);
            if tokens.len() >= 2 && tokens[0].eq_ignore_ascii_case("path") {
                let raw = tokens[1].replace("\\\\", "\\");
                push_unique(PathBuf::from(raw), &mut libs, &mut seen);
            }
        }
    }

    libs
}

fn extract_vdf_value(content: &str, key: &str) -> Option<String> {
    for line in content.lines() {
        let tokens = parse_quoted_tokens(line);
        if tokens.len() >= 2 && tokens[0].eq_ignore_ascii_case(key) {
            return Some(tokens[1].replace("\\\\", "\\"));
        }
    }
    None
}

fn parse_quoted_tokens(line: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut chars = line.chars().peekable();

    while let Some(c) = chars.next() {
        if c == '"' {
            let mut buf = String::new();
            while let Some(inner) = chars.next() {
                if inner == '\\' {
                    if let Some(escaped) = chars.next() {
                        if escaped == '"' || escaped == '\\' {
                            buf.push(escaped);
                        } else {
                            buf.push('\\');
                            buf.push(escaped);
                        }
                    }
                } else if inner == '"' {
                    break;
                } else {
                    buf.push(inner);
                }
            }
            tokens.push(buf);
        }
    }
    tokens
}

fn find_steam_artwork(cache_root: &Path, appid: &str) -> (Option<String>, Option<String>) {
    if !cache_root.is_dir() {
        return (None, None);
    }

    let mut cover: Option<String> = None;
    let mut fallback_cover: Option<String> = None;
    let mut hero: Option<String> = None;

    // 1. Modern Steam layout: appcache/librarycache/<appid>/<hash>/library_capsule.jpg
    let app_dir = cache_root.join(appid);
    if app_dir.is_dir() {
        let mut candidates = Vec::new();
        collect_files_shallow(&app_dir, 2, &mut candidates);

        for file in candidates {
            let name = match file.file_name().and_then(|n| n.to_str()) {
                Some(n) => n.to_ascii_lowercase(),
                None => continue,
            };
            let full = file.to_string_lossy().to_string();
            if name == "library_capsule.jpg"
                || name == "library_600x900.jpg"
                || name == "library_capsule_2x.jpg"
            {
                cover = Some(full);
            } else if name == "library_header.jpg" || name == "header.jpg" {
                if fallback_cover.is_none() {
                    fallback_cover = Some(full.clone());
                }
                if hero.is_none() {
                    hero = Some(full);
                }
            } else if name == "library_hero.jpg" {
                hero = Some(full);
            }
        }
    }

    // 2. Classic Steam layout: appcache/librarycache/<appid>_library_600x900.jpg
    if cover.is_none() {
        for suffix in ["_library_600x900.jpg", "_library_capsule.jpg", "_header.jpg"] {
            let p = cache_root.join(format!("{}{}", appid, suffix));
            if p.is_file() {
                cover = Some(p.to_string_lossy().to_string());
                break;
            }
        }
    }

    if hero.is_none() {
        for suffix in ["_library_hero.jpg", "_header.jpg"] {
            let p = cache_root.join(format!("{}{}", appid, suffix));
            if p.is_file() {
                hero = Some(p.to_string_lossy().to_string());
                break;
            }
        }
    }

    (cover.or(fallback_cover), hero)
}

fn collect_files_shallow(dir: &Path, depth: usize, out: &mut Vec<PathBuf>) {
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_file() {
            out.push(p);
        } else if depth > 0 && p.is_dir() {
            collect_files_shallow(&p, depth - 1, out);
        }
    }
}

/// Parses Steam `userdata/<uid>/config/localconfig.vdf` to extract (playtime_minutes, last_played) per appid.
fn load_steam_playtimes(steam_root: &Path) -> HashMap<String, (u64, Option<u64>)> {
    let mut result: HashMap<String, (u64, Option<u64>)> = HashMap::new();
    let userdata = steam_root.join("userdata");
    let entries = match fs::read_dir(&userdata) {
        Ok(e) => e,
        Err(_) => return result,
    };

    for entry in entries.flatten() {
        let cfg = entry.path().join("config").join("localconfig.vdf");
        if !cfg.is_file() {
            continue;
        }
        let content = match fs::read_to_string(&cfg) {
            Ok(c) => c,
            Err(_) => continue,
        };
        parse_localconfig_apps(&content, &mut result);
    }

    result
}

fn parse_localconfig_apps(content: &str, out: &mut HashMap<String, (u64, Option<u64>)>) {
    // Track nesting depth of VDF blocks; Steam stores apps under Software -> Valve -> Steam -> apps
    let mut stack: Vec<String> = Vec::new();
    let mut pending_section: Option<String> = None;

    let mut in_apps = false;
    let mut apps_depth: usize = 0;
    let mut current_appid: Option<String> = None;
    let mut app_depth: usize = 0;

    for raw_line in content.lines() {
        let line = raw_line.trim();
        if line.is_empty() {
            continue;
        }

        if line == "{" {
            let name = pending_section.take().unwrap_or_default();
            stack.push(name.clone());
            let depth = stack.len();

            if !in_apps && name.eq_ignore_ascii_case("apps") {
                // Verify parent chain includes "steam"
                if stack.iter().any(|s| s.eq_ignore_ascii_case("steam")) {
                    in_apps = true;
                    apps_depth = depth;
                }
            } else if in_apps && depth == apps_depth + 1 && !name.is_empty() && name.chars().all(|c| c.is_ascii_digit()) {
                current_appid = Some(name);
                app_depth = depth;
            }
            continue;
        }

        if line == "}" {
            let depth = stack.len();
            if current_appid.is_some() && depth == app_depth {
                current_appid = None;
            }
            if in_apps && depth == apps_depth {
                in_apps = false;
            }
            stack.pop();
            pending_section = None;
            continue;
        }

        let tokens = parse_quoted_tokens(line);
        if tokens.len() == 1 {
            pending_section = Some(tokens[0].clone());
        } else if tokens.len() >= 2 {
            pending_section = None;
            if let Some(ref appid) = current_appid {
                if stack.len() == app_depth {
                    let key = tokens[0].as_str();
                    if key.eq_ignore_ascii_case("Playtime") {
                        if let Ok(mins) = tokens[1].parse::<u64>() {
                            let entry = out.entry(appid.clone()).or_insert((0, None));
                            if mins > entry.0 {
                                entry.0 = mins;
                            }
                        }
                    } else if key.eq_ignore_ascii_case("LastPlayed") {
                        if let Ok(ts) = tokens[1].parse::<u64>() {
                            if ts > 0 {
                                let entry = out.entry(appid.clone()).or_insert((0, None));
                                if entry.1.map(|old| ts > old).unwrap_or(true) {
                                    entry.1 = Some(ts);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
