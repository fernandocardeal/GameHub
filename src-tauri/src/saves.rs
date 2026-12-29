use crate::models::SaveBackupRecord;
use crate::storage;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

const MAX_SAVE_BACKUP_BYTES: u64 = 150 * 1024 * 1024; // 150 MB safety cap
const MAX_SAVE_FILES: usize = 5000;
const MAX_SNAPSHOTS_PER_GAME: usize = 5;

pub fn sanitize_game_folder(game_id: &str) -> String {
    let clean: String = game_id
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '-' | '_') {
                c
            } else {
                '_'
            }
        })
        .collect();
    if clean.is_empty() {
        "game".to_string()
    } else {
        clean
    }
}

fn game_saves_dir(game_id: &str, create: bool) -> PathBuf {
    let root = if create {
        storage::data_dir().join("Saves")
    } else {
        storage::saves_dir_no_create()
    };
    let dir = root.join(sanitize_game_folder(game_id));
    if create {
        let _ = fs::create_dir_all(&dir);
    }
    dir
}

pub fn backup_game_saves(game_id: &str, save_dir: &str) -> Result<SaveBackupRecord, String> {
    let src_root = Path::new(save_dir.trim());
    if !src_root.is_dir() {
        return Err(format!(
            "Pasta de saves não encontrada: {}",
            src_root.display()
        ));
    }

    let mut files: Vec<(PathBuf, String, u64)> = Vec::new();
    let mut total_bytes: u64 = 0;
    collect_files(src_root, src_root, &mut files, &mut total_bytes)?;

    if files.is_empty() {
        return Err("A pasta de saves selecionada está vazia.".to_string());
    }

    let dest_dir = game_saves_dir(game_id, true);
    let now = storage::now_unix_secs();
    let filename = format!("save_{}.zip", now);
    let dest_path = dest_dir.join(&filename);

    let file = File::create(&dest_path)
        .map_err(|e| format!("Falha ao criar arquivo de backup de save: {}", e))?;
    let mut zip = ZipWriter::new(file);
    let opts = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .unix_permissions(0o644);

    let mut written_files = 0usize;
    for (abs_path, rel_name, _) in &files {
        if let Ok(bytes) = fs::read(abs_path) {
            if zip.start_file(rel_name, opts).is_ok() && zip.write_all(&bytes).is_ok() {
                written_files += 1;
            }
        }
    }

    zip.finish()
        .map_err(|e| format!("Falha ao finalizar backup de save: {}", e))?;

    let zip_size = fs::metadata(&dest_path).map(|m| m.len()).unwrap_or(0);

    prune_old_snapshots(&dest_dir);

    Ok(SaveBackupRecord {
        filename,
        created_at: now,
        size_bytes: zip_size,
        file_count: written_files,
    })
}

pub fn list_game_save_backups(game_id: &str) -> Vec<SaveBackupRecord> {
    let dir = game_saves_dir(game_id, false);
    if !dir.is_dir() {
        return Vec::new();
    }

    let mut items = Vec::new();
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
                continue;
            };
            if !name.starts_with("save_") || !name.ends_with(".zip") {
                continue;
            }
            let ts = name
                .trim_start_matches("save_")
                .trim_end_matches(".zip")
                .parse::<u64>()
                .unwrap_or(0);
            let size_bytes = entry.metadata().map(|m| m.len()).unwrap_or(0);
            let file_count = File::open(&path)
                .ok()
                .and_then(|f| ZipArchive::new(f).ok())
                .map(|a| a.len())
                .unwrap_or(0);

            items.push(SaveBackupRecord {
                filename: name.to_string(),
                created_at: ts,
                size_bytes,
                file_count,
            });
        }
    }

    items.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    items
}

pub fn restore_game_save_backup(
    game_id: &str,
    filename: &str,
    target_save_dir: &str,
) -> Result<usize, String> {
    let clean_name = filename.trim();
    if clean_name.is_empty()
        || clean_name.contains('/')
        || clean_name.contains('\\')
        || clean_name.contains("..")
    {
        return Err("Nome de backup de save inválido.".to_string());
    }

    let zip_path = game_saves_dir(game_id, false).join(clean_name);
    if !zip_path.is_file() {
        return Err("Arquivo de backup de save não encontrado.".to_string());
    }

    let target_root = Path::new(target_save_dir.trim());
    fs::create_dir_all(target_root)
        .map_err(|e| format!("Falha ao preparar pasta de saves: {}", e))?;

    let file = File::open(&zip_path)
        .map_err(|e| format!("Não foi possível abrir o backup de save: {}", e))?;
    let mut archive = ZipArchive::new(file)
        .map_err(|e| format!("Arquivo de backup de save corrompido: {}", e))?;

    let mut restored = 0usize;
    for i in 0..archive.len() {
        let mut entry = match archive.by_index(i) {
            Ok(e) => e,
            Err(_) => continue,
        };
        if entry.is_dir() {
            continue;
        }
        let rel = entry.name().replace('\\', "/");
        if rel.is_empty() || rel.starts_with('/') || rel.contains("..") || rel.contains(':') {
            continue;
        }
        let dest_file = target_root.join(rel.replace('/', "\\"));
        if let Some(parent) = dest_file.parent() {
            let _ = fs::create_dir_all(parent);
        }
        let mut buf = Vec::new();
        if entry.read_to_end(&mut buf).is_ok() && fs::write(&dest_file, &buf).is_ok() {
            restored += 1;
        }
    }

    Ok(restored)
}

fn collect_files(
    root: &Path,
    current: &Path,
    out: &mut Vec<(PathBuf, String, u64)>,
    total_bytes: &mut u64,
) -> Result<(), String> {
    let entries = match fs::read_dir(current) {
        Ok(e) => e,
        Err(_) => return Ok(()),
    };
    for entry in entries.flatten() {
        let p = entry.path();
        let meta = match entry.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        if meta.is_dir() {
            collect_files(root, &p, out, total_bytes)?;
        } else if meta.is_file() {
            if out.len() >= MAX_SAVE_FILES {
                return Err(
                    "Pasta de saves possui arquivos demais (limite 5.000). Verifique se selecionou apenas a pasta de saves."
                        .to_string(),
                );
            }
            let len = meta.len();
            *total_bytes = total_bytes.saturating_add(len);
            if *total_bytes > MAX_SAVE_BACKUP_BYTES {
                return Err(
                    "Pasta de saves excede 150 MB. Selecione apenas a pasta onde ficam os arquivos de progresso."
                        .to_string(),
                );
            }
            if let Ok(rel) = p.strip_prefix(root) {
                let rel_str = rel.to_string_lossy().replace('\\', "/");
                out.push((p, rel_str, len));
            }
        }
    }
    Ok(())
}

fn prune_old_snapshots(dir: &Path) {
    let mut zips: Vec<(u64, PathBuf)> = Vec::new();
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                if name.starts_with("save_") && name.ends_with(".zip") {
                    let ts = name
                        .trim_start_matches("save_")
                        .trim_end_matches(".zip")
                        .parse::<u64>()
                        .unwrap_or(0);
                    zips.push((ts, p));
                }
            }
        }
    }
    zips.sort_by(|a, b| b.0.cmp(&a.0));
    for (_, old_path) in zips.into_iter().skip(MAX_SNAPSHOTS_PER_GAME) {
        let _ = fs::remove_file(old_path);
    }
}
