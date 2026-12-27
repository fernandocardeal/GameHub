use crate::models::{Game, LaunchMethod};
use crate::scanners::ea::{find_primary_exe, slugify};
use std::collections::HashSet;
use std::path::Path;
use winreg::enums::*;
use winreg::RegKey;

pub fn scan_rockstar() -> Vec<Game> {
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let mut games = Vec::new();
    let mut seen_dirs = HashSet::new();

    let reg_branches = [
        "SOFTWARE\\WOW6432Node\\Rockstar Games",
        "SOFTWARE\\Rockstar Games",
    ];

    for branch in reg_branches {
        if let Ok(key) = hklm.open_subkey(branch) {
            for sub_name in key.enum_keys().flatten() {
                let lower = sub_name.to_ascii_lowercase();
                if lower == "launcher"
                    || lower == "steam"
                    || lower.contains("social club")
                    || lower.contains("sdk")
                {
                    continue;
                }

                let sub = match key.open_subkey(&sub_name) {
                    Ok(s) => s,
                    Err(_) => continue,
                };

                let install_dir = sub
                    .get_value::<String, _>("InstallFolder")
                    .or_else(|_| sub.get_value::<String, _>("InstallFolderSteam"))
                    .or_else(|_| sub.get_value::<String, _>("InstallLocation"));

                let dir = match install_dir {
                    Ok(d) if !d.trim().is_empty() => d.trim().replace('/', "\\"),
                    _ => continue,
                };

                if !Path::new(&dir).is_dir() || !seen_dirs.insert(dir.to_ascii_lowercase()) {
                    continue;
                }

                if let Some(exe) = find_primary_exe(Path::new(&dir)) {
                    games.push(Game::new_detected(
                        format!("rockstar:{}", slugify(&sub_name)),
                        sub_name.clone(),
                        "rockstar",
                        Some(dir.clone()),
                        LaunchMethod::Executable {
                            path: exe.to_string_lossy().to_string(),
                            args: Vec::new(),
                            working_dir: Some(dir),
                        },
                        None,
                        None,
                        None,
                    ));
                }
            }
        }
    }

    games
}
