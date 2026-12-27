use crate::models::{Game, LaunchMethod};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use winreg::enums::*;
use winreg::RegKey;

pub fn scan_xbox() -> Vec<Game> {
    let family_map = load_uwp_package_families();
    let roots = find_xbox_roots();
    let mut games = Vec::new();
    let mut seen_ids = HashSet::new();

    for root in roots {
        let entries = match fs::read_dir(&root) {
            Ok(e) => e,
            Err(_) => continue,
        };

        for entry in entries.flatten() {
            let game_dir = entry.path();
            if !game_dir.is_dir() {
                continue;
            }

            let folder_name = match game_dir.file_name().and_then(|n| n.to_str()) {
                Some(n) => n.to_string(),
                None => continue,
            };

            if folder_name.eq_ignore_ascii_case("GameSave") {
                continue;
            }

            let content_dir = if game_dir.join("Content").is_dir() {
                game_dir.join("Content")
            } else {
                game_dir.clone()
            };

            let config_path = content_dir.join("MicrosoftGame.Config");
            if !config_path.is_file() {
                continue;
            }

            let xml = match fs::read_to_string(&config_path) {
                Ok(c) => c,
                Err(_) => continue,
            };

            let identity_name = extract_xml_attr(&xml, "Identity", "Name")
                .unwrap_or_else(|| folder_name.clone());

            if !seen_ids.insert(identity_name.to_ascii_lowercase()) {
                continue;
            }

            let display_name = extract_xml_attr(&xml, "ShellVisuals", "DefaultDisplayName")
                .filter(|s| !s.starts_with("ms-resource:") && !s.trim().is_empty())
                .unwrap_or_else(|| folder_name.clone());

            let cover_path = pick_xbox_image(&content_dir, &xml, &[
                "Square480x480Logo",
                "SplashScreenImage",
                "Square150x150Logo",
                "StoreLogo",
            ]);

            let hero_path = pick_xbox_image(&content_dir, &xml, &["SplashScreenImage"]);

            let exec_id = extract_xml_attr(&xml, "Executable", "Id")
                .filter(|s| !s.trim().is_empty())
                .unwrap_or_else(|| "Game".to_string());

            let exec_name = extract_xml_attr(&xml, "Executable", "Name");

            let launch = if let Some(family) = family_map.get(&identity_name.to_ascii_lowercase()) {
                LaunchMethod::XboxApp {
                    aumid: format!("{}!{}", family, exec_id),
                }
            } else if let Some(exe) = exec_name {
                let exe_path = content_dir.join(exe);
                LaunchMethod::Executable {
                    path: exe_path.to_string_lossy().to_string(),
                    args: Vec::new(),
                    working_dir: Some(content_dir.to_string_lossy().to_string()),
                }
            } else {
                continue;
            };

            let mut game = Game::new_detected(
                format!("xbox:{}", identity_name),
                display_name,
                "xbox",
                Some(game_dir.to_string_lossy().to_string()),
                launch,
                cover_path,
                hero_path,
                None,
            );

            if let Some(store_id) = extract_xml_tag_text(&xml, "StoreId") {
                if !store_id.is_empty() {
                    game.store_url = Some(format!(
                        "ms-windows-store://pdp/?ProductId={}",
                        store_id
                    ));
                }
            }

            games.push(game);
        }
    }

    games
}

fn find_xbox_roots() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    let mut seen = HashSet::new();

    for letter in b'C'..=b'Z' {
        let drive = format!("{}:\\", letter as char);
        let drive_path = Path::new(&drive);
        if !drive_path.exists() {
            continue;
        }

        let default_xbox = drive_path.join("XboxGames");
        if default_xbox.is_dir() {
            let key = default_xbox.to_string_lossy().to_ascii_lowercase();
            if seen.insert(key) {
                roots.push(default_xbox);
            }
        }

        // Check .GamingRoot for custom Xbox install folder on this drive
        let gaming_root = drive_path.join(".GamingRoot");
        if let Ok(bytes) = fs::read(&gaming_root) {
            if let Some(custom_sub) = parse_gaming_root(&bytes) {
                let custom_path = drive_path.join(custom_sub);
                if custom_path.is_dir() {
                    let key = custom_path.to_string_lossy().to_ascii_lowercase();
                    if seen.insert(key) {
                        roots.push(custom_path);
                    }
                }
            }
        }
    }

    roots
}

fn parse_gaming_root(bytes: &[u8]) -> Option<String> {
    // .GamingRoot format: 8-byte header ("RGBX" + u32 version) followed by UTF-16LE null-terminated folder name
    if bytes.len() < 12 || &bytes[0..4] != b"RGBX" {
        return None;
    }
    let utf16: Vec<u16> = bytes[8..]
        .chunks_exact(2)
        .map(|pair| u16::from_le_bytes([pair[0], pair[1]]))
        .take_while(|&u| u != 0)
        .collect();
    let s = String::from_utf16_lossy(&utf16).trim().to_string();
    if s.is_empty() {
        None
    } else {
        Some(s)
    }
}

fn load_uwp_package_families() -> HashMap<String, String> {
    let mut map = HashMap::new();
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let subkey = "Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\AppModel\\Repository\\Packages";
    if let Ok(key) = hkcu.open_subkey(subkey) {
        for pkg_name in key.enum_keys().flatten() {
            // Format: <IdentityName>_<Version>_<Arch>_<ResourceId>_<PublisherId>
            let parts: Vec<&str> = pkg_name.split('_').collect();
            if parts.len() >= 2 {
                let identity = parts[0];
                let publisher_id = parts[parts.len() - 1];
                if !identity.is_empty() && !publisher_id.is_empty() {
                    let family = format!("{}_{}", identity, publisher_id);
                    map.insert(identity.to_ascii_lowercase(), family);
                }
            }
        }
    }
    map
}

fn pick_xbox_image(content_dir: &Path, xml: &str, attrs: &[&str]) -> Option<String> {
    for attr in attrs {
        if let Some(rel) = extract_xml_attr(xml, "ShellVisuals", attr) {
            let p = content_dir.join(rel.replace('/', "\\"));
            if p.is_file() {
                return Some(p.to_string_lossy().to_string());
            }
        }
    }
    None
}

fn extract_xml_attr(xml: &str, tag: &str, attr: &str) -> Option<String> {
    let open_pattern = format!("<{}", tag);
    let start = xml.find(&open_pattern)?;
    let rest = &xml[start..];
    let end = rest.find('>')?;
    let tag_slice = &rest[..end];

    let attr_pattern = format!("{}=\"", attr);
    let attr_pos = tag_slice.find(&attr_pattern)?;
    let after = &tag_slice[attr_pos + attr_pattern.len()..];
    let val_end = after.find('"')?;
    Some(after[..val_end].to_string())
}

fn extract_xml_tag_text(xml: &str, tag: &str) -> Option<String> {
    let open = format!("<{}>", tag);
    let close = format!("</{}>", tag);
    let start = xml.find(&open)? + open.len();
    let rest = &xml[start..];
    let end = rest.find(&close)?;
    let val = rest[..end].trim();
    if val.is_empty() {
        None
    } else {
        Some(val.to_string())
    }
}
