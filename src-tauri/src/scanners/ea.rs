use crate::models::{Game, LaunchMethod};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use winreg::enums::*;
use winreg::RegKey;

pub fn scan_ea() -> Vec<Game> {
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let mut games = Vec::new();
    let mut seen_dirs = HashSet::new();

    // 1. Check EA Games & Origin Games registry branches
    let reg_branches = [
        "SOFTWARE\\WOW6432Node\\EA Games",
        "SOFTWARE\\EA Games",
        "SOFTWARE\\WOW6432Node\\Origin Games",
    ];

    for branch in reg_branches {
        if let Ok(key) = hklm.open_subkey(branch) {
            for sub_name in key.enum_keys().flatten() {
                if let Ok(sub) = key.open_subkey(&sub_name) {
                    let install_dir = sub
                        .get_value::<String, _>("Install Dir")
                        .or_else(|_| sub.get_value::<String, _>("InstallDir"))
                        .or_else(|_| sub.get_value::<String, _>("InstallLocation"));

                    if let Ok(dir) = install_dir {
                        let cleaned = dir.trim().replace('/', "\\");
                        if cleaned.is_empty() || !Path::new(&cleaned).is_dir() {
                            continue;
                        }
                        if !seen_dirs.insert(cleaned.to_ascii_lowercase()) {
                            continue;
                        }

                        let title = sub
                            .get_value::<String, _>("DisplayName")
                            .ok()
                            .filter(|s| !s.trim().is_empty())
                            .unwrap_or_else(|| sub_name.clone());

                        if let Some(exe) = find_primary_exe(Path::new(&cleaned)) {
                            games.push(Game::new_detected(
                                format!("ea:{}", slugify(&title)),
                                title,
                                "ea",
                                Some(cleaned.clone()),
                                LaunchMethod::Executable {
                                    path: exe.to_string_lossy().to_string(),
                                    args: Vec::new(),
                                    working_dir: Some(cleaned),
                                },
                                None,
                                None,
                                None,
                            ));
                        }
                    }
                }
            }
        }
    }

    // 2. Check Uninstall registry for Electronic Arts games
    let uninstall_branches = [
        "SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
        "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
    ];

    for branch in uninstall_branches {
        if let Ok(key) = hklm.open_subkey(branch) {
            for sub_name in key.enum_keys().flatten() {
                let sub = match key.open_subkey(&sub_name) {
                    Ok(s) => s,
                    Err(_) => continue,
                };
                let publisher = sub.get_value::<String, _>("Publisher").unwrap_or_default();
                if !publisher.to_ascii_lowercase().contains("electronic arts") {
                    continue;
                }
                let title = match sub.get_value::<String, _>("DisplayName") {
                    Ok(t) if !t.trim().is_empty() => t.trim().to_string(),
                    _ => continue,
                };
                let lower = title.to_ascii_lowercase();
                if lower == "ea app"
                    || lower == "origin"
                    || lower.contains("anticheat")
                    || lower.contains("redistributable")
                    || lower.contains("ea desktop")
                {
                    continue;
                }
                let install_dir = match sub.get_value::<String, _>("InstallLocation") {
                    Ok(d) if !d.trim().is_empty() => d.trim().replace('/', "\\"),
                    _ => continue,
                };
                if !Path::new(&install_dir).is_dir()
                    || !seen_dirs.insert(install_dir.to_ascii_lowercase())
                {
                    continue;
                }
                let est_size = sub
                    .get_value::<u32, _>("EstimatedSize")
                    .ok()
                    .filter(|&kb| kb > 0)
                    .map(|kb| (kb as u64) * 1024);
                if let Some(exe) = find_primary_exe(Path::new(&install_dir)) {
                    games.push(Game::new_detected(
                        format!("ea:{}", slugify(&title)),
                        title,
                        "ea",
                        Some(install_dir.clone()),
                        LaunchMethod::Executable {
                            path: exe.to_string_lossy().to_string(),
                            args: Vec::new(),
                            working_dir: Some(install_dir),
                        },
                        None,
                        None,
                        est_size,
                    ));
                }
            }
        }
    }

    games
}

pub fn find_primary_exe(dir: &Path) -> Option<PathBuf> {
    let entries = fs::read_dir(dir).ok()?;
    let mut best: Option<(u64, PathBuf)> = None;

    for entry in entries.flatten() {
        let p = entry.path();
        if !p.is_file() {
            continue;
        }
        let ext = p
            .extension()
            .and_then(|e| e.to_str())
            .map(|s| s.to_ascii_lowercase());
        if ext.as_deref() != Some("exe") {
            continue;
        }
        let name = p
            .file_name()
            .and_then(|n| n.to_str())
            .map(|s| s.to_ascii_lowercase())
            .unwrap_or_default();
        if name.contains("unins")
            || name.contains("crash")
            || name.contains("redist")
            || name.contains("setup")
            || name.contains("cleanup")
            || name.contains("activation")
            || name.contains("anticheat")
        {
            continue;
        }
        let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
        if best.as_ref().map(|(s, _)| size > *s).unwrap_or(true) {
            best = Some((size, p));
        }
    }

    best.map(|(_, p)| p)
}

pub fn slugify(input: &str) -> String {
    input
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() {
                c.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect::<String>()
        .trim_matches('-')
        .to_string()
}
