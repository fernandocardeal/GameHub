use crate::models::{Game, LaunchMethod};
use std::collections::HashMap;
use std::path::Path;
use winreg::enums::*;
use winreg::RegKey;

pub fn scan_ubisoft() -> Vec<Game> {
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let installs_key = match hklm.open_subkey("SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs")
    {
        Ok(k) => k,
        Err(_) => return Vec::new(),
    };

    let uninstall_meta = load_uplay_uninstall_meta(&hklm);
    let mut games = Vec::new();

    for game_id in installs_key.enum_keys().flatten() {
        let sub = match installs_key.open_subkey(&game_id) {
            Ok(s) => s,
            Err(_) => continue,
        };

        let install_dir: String = match sub.get_value("InstallDir") {
            Ok(v) => v,
            Err(_) => continue,
        };

        let cleaned = install_dir.trim().replace('/', "\\");
        if cleaned.is_empty() || !Path::new(&cleaned).exists() {
            continue;
        }

        let (title, est_size) = uninstall_meta
            .get(&game_id)
            .cloned()
            .unwrap_or_else(|| {
                let fallback = Path::new(&cleaned)
                    .file_name()
                    .and_then(|n| n.to_str())
                    .unwrap_or(&game_id)
                    .to_string();
                (fallback, None)
            });

        let mut game = Game::new_detected(
            format!("ubisoft:{}", game_id),
            title,
            "ubisoft",
            Some(cleaned),
            LaunchMethod::Uri {
                uri: format!("uplay://launch/{}/0", game_id),
            },
            None,
            None,
            est_size,
        );
        game.store_url = Some(format!("uplay://open/game/{}", game_id));
        games.push(game);
    }

    games
}

fn load_uplay_uninstall_meta(hklm: &RegKey) -> HashMap<String, (String, Option<u64>)> {
    let mut map = HashMap::new();
    let uninstall_path = "SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall";
    if let Ok(key) = hklm.open_subkey(uninstall_path) {
        for sub_name in key.enum_keys().flatten() {
            if let Some(id) = sub_name.strip_prefix("Uplay Install ") {
                if let Ok(sub) = key.open_subkey(&sub_name) {
                    if let Ok(display_name) = sub.get_value::<String, _>("DisplayName") {
                        if !display_name.trim().is_empty() {
                            let est = sub
                                .get_value::<u32, _>("EstimatedSize")
                                .ok()
                                .filter(|&kb| kb > 0)
                                .map(|kb| (kb as u64) * 1024);
                            map.insert(id.trim().to_string(), (display_name.trim().to_string(), est));
                        }
                    }
                }
            }
        }
    }
    map
}
