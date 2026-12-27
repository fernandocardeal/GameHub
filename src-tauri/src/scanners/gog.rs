use crate::models::{Game, LaunchMethod};
use crate::scanners::ea::find_primary_exe;
use std::path::Path;
use winreg::enums::*;
use winreg::RegKey;

pub fn scan_gog() -> Vec<Game> {
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let mut games = Vec::new();

    for branch in ["SOFTWARE\\WOW6432Node\\GOG.com\\Games", "SOFTWARE\\GOG.com\\Games"] {
        let key = match hklm.open_subkey(branch) {
            Ok(k) => k,
            Err(_) => continue,
        };

        for game_id in key.enum_keys().flatten() {
            let sub = match key.open_subkey(&game_id) {
                Ok(s) => s,
                Err(_) => continue,
            };

            let title = sub
                .get_value::<String, _>("gameName")
                .or_else(|_| sub.get_value::<String, _>("GAMENAME"))
                .unwrap_or_default()
                .trim()
                .to_string();
            if title.is_empty() {
                continue;
            }

            let install_dir = sub
                .get_value::<String, _>("path")
                .or_else(|_| sub.get_value::<String, _>("PATH"))
                .unwrap_or_default()
                .trim()
                .replace('/', "\\");
            if install_dir.is_empty() || !Path::new(&install_dir).is_dir() {
                continue;
            }

            let exe_path = sub
                .get_value::<String, _>("exe")
                .or_else(|_| sub.get_value::<String, _>("EXE"))
                .ok()
                .filter(|p| Path::new(p).is_file())
                .or_else(|| {
                    find_primary_exe(Path::new(&install_dir))
                        .map(|p| p.to_string_lossy().to_string())
                });

            let Some(exe) = exe_path else {
                continue;
            };

            let launch_param = sub
                .get_value::<String, _>("launchParam")
                .ok()
                .map(|s| crate::launcher::split_args(&s))
                .unwrap_or_default();

            let working_dir = sub
                .get_value::<String, _>("workingDir")
                .ok()
                .filter(|d| Path::new(d).is_dir())
                .or_else(|| Some(install_dir.clone()));

            let mut game = Game::new_detected(
                format!("gog:{}", game_id),
                title,
                "gog",
                Some(install_dir),
                LaunchMethod::Executable {
                    path: exe,
                    args: launch_param,
                    working_dir,
                },
                None,
                None,
                None,
            );
            game.store_url = Some(format!("goggalaxy://openGameView/{}", game_id));
            games.push(game);
        }
    }

    games
}
