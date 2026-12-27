use crate::catalog;
use crate::models::{Game, LaunchMethod};
use crate::scanners::ea::{find_primary_exe, slugify};
use std::collections::HashSet;
use std::path::Path;
use winreg::enums::*;
use winreg::RegKey;

/// Unified fast pass over Windows Uninstall registry branches covering all 50 launchers
/// defined in launchers.json that declare publisher_keywords.
pub fn scan_catalog_launchers() -> Vec<Game> {
    let launchers = catalog::launchers();
    let mut games = Vec::new();
    let mut seen_dirs = HashSet::new();

    let roots = [
        (
            RegKey::predef(HKEY_LOCAL_MACHINE),
            "SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
        ),
        (
            RegKey::predef(HKEY_LOCAL_MACHINE),
            "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
        ),
        (
            RegKey::predef(HKEY_CURRENT_USER),
            "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
        ),
    ];

    for (hive, branch) in roots {
        let key = match hive.open_subkey(branch) {
            Ok(k) => k,
            Err(_) => continue,
        };

        for sub_name in key.enum_keys().flatten() {
            let sub = match key.open_subkey(&sub_name) {
                Ok(s) => s,
                Err(_) => continue,
            };

            let publisher = match sub.get_value::<String, _>("Publisher") {
                Ok(p) if !p.trim().is_empty() => p.to_ascii_lowercase(),
                _ => continue,
            };

            // Match publisher against the 50-launcher catalog
            let matched = launchers.iter().find(|l| {
                !l.publisher_keywords.is_empty()
                    && l.publisher_keywords
                        .iter()
                        .any(|kw| publisher.contains(&kw.to_ascii_lowercase()))
            });

            let Some(launcher) = matched else {
                continue;
            };

            let title = match sub.get_value::<String, _>("DisplayName") {
                Ok(t) if !t.trim().is_empty() => t.trim().to_string(),
                _ => continue,
            };

            let lower_title = title.to_ascii_lowercase();
            if lower_title.contains("redistributable")
                || lower_title.contains("anti-cheat")
                || lower_title.contains("anticheat")
                || lower_title.contains("sdk")
                || lower_title.contains("prerequisites")
                || launcher
                    .ignore_names
                    .iter()
                    .any(|ign| lower_title == ign.to_ascii_lowercase())
            {
                continue;
            }

            let install_dir = sub
                .get_value::<String, _>("InstallLocation")
                .ok()
                .map(|d| d.trim().trim_matches('"').replace('/', "\\"))
                .filter(|d| !d.is_empty() && Path::new(d).is_dir());

            let Some(dir) = install_dir else {
                continue;
            };

            if !seen_dirs.insert(dir.to_ascii_lowercase()) {
                continue;
            }

            // Try DisplayIcon if it points directly to an .exe inside install_dir, otherwise find_primary_exe
            let exe = sub
                .get_value::<String, _>("DisplayIcon")
                .ok()
                .map(|raw| {
                    raw.split(',')
                        .next()
                        .unwrap_or("")
                        .trim()
                        .trim_matches('"')
                        .to_string()
                })
                .filter(|p| {
                    p.to_ascii_lowercase().ends_with(".exe")
                        && Path::new(p).is_file()
                        && !p.to_ascii_lowercase().contains("unins")
                })
                .or_else(|| {
                    find_primary_exe(Path::new(&dir)).map(|p| p.to_string_lossy().to_string())
                });

            let Some(exe_path) = exe else {
                continue;
            };

            // Windows Uninstall EstimatedSize is stored in KiB
            let size_bytes = sub
                .get_value::<u32, _>("EstimatedSize")
                .ok()
                .filter(|&kb| kb > 0)
                .map(|kb| (kb as u64) * 1024);

            games.push(Game::new_detected(
                format!("{}:{}", launcher.id, slugify(&title)),
                title,
                launcher.id.clone(),
                Some(dir.clone()),
                LaunchMethod::Executable {
                    path: exe_path,
                    args: Vec::new(),
                    working_dir: Some(dir),
                },
                None,
                None,
                size_bytes,
            ));
        }
    }

    games
}
