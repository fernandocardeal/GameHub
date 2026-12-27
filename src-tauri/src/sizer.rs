use std::collections::HashMap;
use std::fs;
use std::path::Path;

/// Compute directory size recursively while safely skipping symlinks / junctions.
pub fn compute_dir_size_bytes(dir_str: &str) -> Option<u64> {
    let root = Path::new(dir_str);
    if !root.is_dir() {
        return None;
    }

    let mut total: u64 = 0;
    let mut stack = vec![root.to_path_buf()];

    while let Some(current) = stack.pop() {
        let entries = match fs::read_dir(&current) {
            Ok(e) => e,
            Err(_) => continue,
        };

        for entry in entries.flatten() {
            let meta = match entry.metadata() {
                Ok(m) => m,
                Err(_) => continue,
            };
            // Skip symlinks / junctions to avoid cycles or counting shared system folders
            if meta.file_type().is_symlink() {
                continue;
            }
            if meta.is_file() {
                total = total.saturating_add(meta.len());
            } else if meta.is_dir() {
                stack.push(entry.path());
            }
        }
    }

    if total > 0 {
        Some(total)
    } else {
        None
    }
}

/// Compute sizes in parallel for a list of (game_id, install_dir) pairs.
pub fn compute_batch_sizes(targets: Vec<(String, String)>) -> HashMap<String, u64> {
    if targets.is_empty() {
        return HashMap::new();
    }

    let mut results = HashMap::new();

    std::thread::scope(|s| {
        let handles: Vec<_> = targets
            .into_iter()
            .map(|(id, dir)| {
                s.spawn(move || {
                    let size = compute_dir_size_bytes(&dir);
                    (id, size)
                })
            })
            .collect();

        for h in handles {
            if let Ok((id, Some(sz))) = h.join() {
                results.insert(id, sz);
            }
        }
    });

    results
}
