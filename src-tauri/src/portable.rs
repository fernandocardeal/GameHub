use crate::models::{Game, PortableCandidate};
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

const IGNORED_EXE_SUBSTRINGS: &[&str] = &[
    "unins",
    "uninstall",
    "setup",
    "install",
    "redist",
    "vcredist",
    "dxsetup",
    "directx",
    "crash",
    "crashpad",
    "crashhandler",
    "unitycrashhandler",
    "ue4prereq",
    "ueprereq",
    "easyanticheat",
    "battleye",
    "beservice",
    "physx",
    "openal",
    "dotnet",
    "ndp4",
    "webview",
    "updater",
    "update",
    "report",
    "helper",
    "cefprocess",
    "subprocess",
    "qtwebengine",
    "redistributable",
    "patcher",
    "config",
    "settings",
    "benchmark",
    "dedicatedserver",
    "server",
    "editor",
    "modmanager",
    "7z",
    "7za",
    "winrar",
];

const IGNORED_DIR_NAMES: &[&str] = &[
    "_commonredist",
    "__installer",
    "redist",
    "directx",
    "vcredist",
    "support",
    "dotnet",
    "easyanticheat",
    "battleye",
    "crashreport",
    "logs",
    "cache",
    "temp",
    "dlc",
    "soundtrack",
    "ost",
    "artbook",
    "bonus",
    "$recycle.bin",
    "system volume information",
];

fn norm_path(p: &str) -> String {
    p.trim()
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_ascii_lowercase()
}

pub fn scan_portable_folders(
    folders: &[String],
    existing_games: &[Game],
) -> Vec<PortableCandidate> {
    let mut existing_exes: HashSet<String> = HashSet::new();
    let mut existing_dirs: HashSet<String> = HashSet::new();

    for g in existing_games {
        if let Some(d) = &g.install_dir {
            let n = norm_path(d);
            if !n.is_empty() {
                existing_dirs.insert(n);
            }
        }
        if let crate::models::LaunchMethod::Executable { path, .. } = &g.launch {
            let n = norm_path(path);
            if !n.is_empty() {
                existing_exes.insert(n);
            }
        }
        if let Some(exe) = &g.custom_launch_exe {
            let n = norm_path(exe);
            if !n.is_empty() {
                existing_exes.insert(n);
            }
        }
    }

    let mut seen_exes: HashSet<String> = HashSet::new();
    let mut results: Vec<PortableCandidate> = Vec::new();

    for folder in folders {
        let root = Path::new(folder);
        if !root.is_dir() {
            continue;
        }

        let entries = match fs::read_dir(root) {
            Ok(e) => e,
            Err(_) => continue,
        };

        for entry in entries.flatten() {
            let game_dir = entry.path();
            if !game_dir.is_dir() {
                continue;
            }
            let dir_name = game_dir
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or_default();
            if dir_name.starts_with('.') || is_ignored_dir(dir_name) {
                continue;
            }

            let dir_str = game_dir.to_string_lossy().to_string();
            let dir_norm = norm_path(&dir_str);
            if existing_dirs.contains(&dir_norm) {
                continue;
            }

            let mut exes: Vec<(PathBuf, u64, usize)> = Vec::new();
            collect_exes(&game_dir, 0, 3, &mut exes);

            if let Some((best_exe, _)) = pick_best_exe(&exes, dir_name) {
                let exe_str = best_exe.to_string_lossy().to_string();
                let exe_norm = norm_path(&exe_str);
                if existing_exes.contains(&exe_norm) || !seen_exes.insert(exe_norm) {
                    continue;
                }

                // Skip if the exe's parent dir is already tracked
                if let Some(parent) = best_exe.parent() {
                    let p_norm = norm_path(&parent.to_string_lossy());
                    if existing_dirs.contains(&p_norm) {
                        continue;
                    }
                }

                let title = clean_folder_title(dir_name);
                let size_bytes = estimate_dir_size_fast(&game_dir, 0, 4);

                results.push(PortableCandidate {
                    title,
                    exe_path: exe_str,
                    folder_path: dir_str,
                    size_bytes,
                    suggested_store: "external".to_string(),
                });
            }
        }
    }

    results.sort_by(|a, b| a.title.to_ascii_lowercase().cmp(&b.title.to_ascii_lowercase()));
    results
}

fn is_ignored_dir(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    IGNORED_DIR_NAMES.iter().any(|bad| lower == *bad)
}

fn is_ignored_exe(stem_lower: &str) -> bool {
    IGNORED_EXE_SUBSTRINGS
        .iter()
        .any(|bad| stem_lower.contains(bad))
}

fn collect_exes(dir: &Path, depth: usize, max_depth: usize, out: &mut Vec<(PathBuf, u64, usize)>) {
    if depth > max_depth || out.len() >= 40 {
        return;
    }
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return,
    };
    for entry in entries.flatten() {
        let p = entry.path();
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        if meta.is_dir() {
            let name = p
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or_default();
            if !name.starts_with('.') && !is_ignored_dir(name) {
                collect_exes(&p, depth + 1, max_depth, out);
            }
        } else if meta.is_file() {
            let is_exe = p
                .extension()
                .and_then(|e| e.to_str())
                .map(|e| e.eq_ignore_ascii_case("exe"))
                .unwrap_or(false);
            if !is_exe {
                continue;
            }
            let stem = p
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or_default()
                .to_ascii_lowercase();
            if stem.is_empty() || is_ignored_exe(&stem) {
                continue;
            }
            // Ignore tiny stub exes (< 120 KB) unless nothing else exists
            out.push((p, meta.len(), depth));
        }
    }
}

fn pick_best_exe(exes: &[(PathBuf, u64, usize)], folder_name: &str) -> Option<(PathBuf, u64)> {
    if exes.is_empty() {
        return None;
    }

    let folder_tokens: Vec<String> = clean_folder_title(folder_name)
        .to_ascii_lowercase()
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|t| t.len() >= 3)
        .map(String::from)
        .collect();

    let mut best: Option<(i64, PathBuf, u64)> = None;

    for (path, size, depth) in exes {
        let stem = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or_default()
            .to_ascii_lowercase();

        let mut score: i64 = 0;

        // Strong preference for executables closer to root folder
        score += match *depth {
            0 => 40,
            1 => 25,
            2 => 10,
            _ => 0,
        };

        // Unreal Engine shipping binary boost (e.g. Game-Win64-Shipping.exe)
        if stem.contains("win64-shipping") || stem.contains("win64_shipping") {
            score += 65;
        }

        // Token match against folder name
        let mut matched_tokens = 0i64;
        for tok in &folder_tokens {
            if stem.contains(tok) {
                matched_tokens += 1;
            }
        }
        score += matched_tokens * 35;

        // Prefer real game binaries (> 1 MB) over tiny wrappers
        if *size >= 5 * 1024 * 1024 {
            score += 35;
        } else if *size >= 1024 * 1024 {
            score += 20;
        } else if *size >= 120 * 1024 {
            score += 5;
        } else {
            score -= 30;
        }

        if stem.contains("launcher") {
            score -= 10;
        }

        let replace = match &best {
            None => true,
            Some((best_score, _, best_size)) => {
                score > *best_score || (score == *best_score && *size > *best_size)
            }
        };

        if replace {
            best = Some((score, path.clone(), *size));
        }
    }

    best.map(|(_, p, sz)| (p, sz))
}

fn estimate_dir_size_fast(dir: &Path, depth: usize, max_depth: usize) -> u64 {
    if depth > max_depth {
        return 0;
    }
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return 0,
    };
    let mut total = 0u64;
    for entry in entries.flatten() {
        if let Ok(meta) = entry.metadata() {
            if meta.is_file() {
                total = total.saturating_add(meta.len());
            } else if meta.is_dir() && depth < max_depth {
                total = total.saturating_add(estimate_dir_size_fast(&entry.path(), depth + 1, max_depth));
            }
        }
    }
    total
}

pub fn clean_folder_title(raw: &str) -> String {
    let mut s = raw.trim().to_string();

    // Strip bracketed release tags like [FitGirl Repack], [Portable], (v1.2.3)
    while let (Some(start), Some(end)) = (s.find('['), s.find(']')) {
        if end > start {
            s.replace_range(start..=end, " ");
        } else {
            break;
        }
    }
    while let (Some(start), Some(end)) = (s.find('('), s.find(')')) {
        if end > start {
            let inner = s[start + 1..end].to_ascii_lowercase();
            if inner.starts_with('v')
                || inner.contains("repack")
                || inner.contains("portable")
                || inner.contains("build")
                || inner.contains("gog")
                || inner.contains("x64")
            {
                s.replace_range(start..=end, " ");
            } else {
                break;
            }
        } else {
            break;
        }
    }

    let cleaned = s.replace(['_', '.'], " ");
    let noise_suffixes = [
        "fitgirl repack",
        "dodi repack",
        "portable",
        "codex",
        "elamigos",
        "runE",
        "empress",
        "tenoke",
        "skidrow",
        "flt",
        "goldberg",
    ];
    let mut result = cleaned
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");

    let lower = result.to_ascii_lowercase();
    for suffix in noise_suffixes {
        let suf_lower = suffix.to_ascii_lowercase();
        if let Some(pos) = lower.rfind(&suf_lower) {
            if pos > 2 {
                result = result[..pos].trim_end_matches([' ', '-', '_']).to_string();
                break;
            }
        }
    }

    let trimmed = result.trim().trim_matches('-').trim().to_string();
    if trimmed.is_empty() {
        raw.trim().to_string()
    } else {
        trimmed
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cleans_portable_folder_titles() {
        assert_eq!(
            clean_folder_title("Hollow_Knight_Silksong_[Portable]"),
            "Hollow Knight Silksong"
        );
        assert_eq!(
            clean_folder_title("Cyberpunk.2077.(v2.1)-FitGirl Repack"),
            "Cyberpunk 2077"
        );
    }
}
