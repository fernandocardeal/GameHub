use crate::models::PersistedData;
use crate::storage;
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipArchive, ZipWriter};

#[derive(Debug, Serialize, Deserialize)]
struct BackupMeta {
    app: String,
    version: String,
    exported_at_unix: u64,
    covers_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupSummary {
    pub path: String,
    pub covers_count: usize,
    pub custom_games_count: usize,
}

pub fn export_backup_zip(state: &PersistedData, dest_path: &str) -> Result<BackupSummary, String> {
    let dest = Path::new(dest_path);
    if let Some(parent) = dest.parent() {
        let _ = fs::create_dir_all(parent);
    }

    let file =
        File::create(dest).map_err(|e| format!("Não foi possível criar o arquivo ZIP: {}", e))?;
    let mut zip = ZipWriter::new(file);
    let opts = SimpleFileOptions::default()
        .compression_method(CompressionMethod::Deflated)
        .unix_permissions(0o644);

    // 1. Write gamehub_state.json
    let state_json = serde_json::to_string_pretty(state)
        .map_err(|e| format!("Erro ao serializar estado: {}", e))?;
    zip.start_file("gamehub_state.json", opts)
        .map_err(|e| format!("Erro ao adicionar estado no ZIP: {}", e))?;
    zip.write_all(state_json.as_bytes())
        .map_err(|e| format!("Erro ao gravar estado no ZIP: {}", e))?;

    // 2. Write all covers in active Covers/ directory (without creating dirs if absent)
    let covers_root = storage::covers_dir_no_create();
    let mut covers_count = 0usize;
    if covers_root.is_dir() {
        if let Ok(entries) = fs::read_dir(&covers_root) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_file() {
                    if let Some(name) = p.file_name().and_then(|n| n.to_str()) {
                        if let Ok(bytes) = fs::read(&p) {
                            let entry_name = format!("Covers/{}", name);
                            if zip.start_file(entry_name, opts).is_ok()
                                && zip.write_all(&bytes).is_ok()
                            {
                                covers_count += 1;
                            }
                        }
                    }
                }
            }
        }
    }

    // 3. Write backup metadata
    let meta = BackupMeta {
        app: "GameHub".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        exported_at_unix: storage::now_unix_secs(),
        covers_count,
    };
    if let Ok(meta_json) = serde_json::to_string_pretty(&meta) {
        let _ = zip.start_file("backup_meta.json", opts);
        let _ = zip.write_all(meta_json.as_bytes());
    }

    zip.finish()
        .map_err(|e| format!("Erro ao finalizar arquivo ZIP: {}", e))?;

    Ok(BackupSummary {
        path: dest_path.to_string(),
        covers_count,
        custom_games_count: state.custom_games.len(),
    })
}

pub fn import_backup_zip(src_path: &str) -> Result<(PersistedData, BackupSummary), String> {
    let file = File::open(src_path)
        .map_err(|e| format!("Não foi possível abrir o arquivo de backup: {}", e))?;
    let mut archive = ZipArchive::new(file)
        .map_err(|e| format!("Arquivo selecionado não é um ZIP válido: {}", e))?;

    // 1. Read and validate gamehub_state.json first
    let mut restored_state: PersistedData = {
        let mut entry = archive
            .by_name("gamehub_state.json")
            .map_err(|_| "Este ZIP não contém gamehub_state.json (backup inválido).".to_string())?;
        let mut content = String::new();
        entry
            .read_to_string(&mut content)
            .map_err(|e| format!("Falha ao ler gamehub_state.json do backup: {}", e))?;
        serde_json::from_str(&content)
            .map_err(|e| format!("Formato de gamehub_state.json inválido: {}", e))?
    };

    // 2. Extract Covers/* safely (strict filename sanitization to prevent path traversal)
    let target_covers = storage::covers_dir();
    fs::create_dir_all(&target_covers)
        .map_err(|e| format!("Falha ao preparar pasta de capas: {}", e))?;

    let mut covers_count = 0usize;
    for i in 0..archive.len() {
        let mut entry = match archive.by_index(i) {
            Ok(e) => e,
            Err(_) => continue,
        };
        if entry.is_dir() {
            continue;
        }
        let name = entry.name().replace('\\', "/");
        if let Some(rel) = name.strip_prefix("Covers/") {
            if rel.is_empty() || rel.contains('/') || rel.contains("..") {
                continue;
            }
            let dest_file = target_covers.join(rel);
            let mut buf = Vec::new();
            if entry.read_to_end(&mut buf).is_ok() && fs::write(&dest_file, &buf).is_ok() {
                covers_count += 1;
            }
        }
    }

    // 3. Remap any cover paths inside restored state to the active Covers directory
    storage::remap_covers_to_dir(&mut restored_state, &target_covers);
    // Preserve current machine's storage_mode setting
    restored_state.settings.storage_mode = storage::get_storage_info().storage_mode;
    storage::save_state(&restored_state)?;

    let summary = BackupSummary {
        path: src_path.to_string(),
        covers_count,
        custom_games_count: restored_state.custom_games.len(),
    };

    Ok((restored_state, summary))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::CustomGameRecord;

    #[test]
    fn roundtrip_zip_export_to_temp() {
        let temp_zip = std::env::temp_dir().join("gamehub_test_backup_v020.zip");
        let _ = fs::remove_file(&temp_zip);

        let mut state = PersistedData::default();
        state.custom_collections.push("Co-op".to_string());
        state.custom_games.push(CustomGameRecord {
            id: "manual:test".to_string(),
            title: "Test Game".to_string(),
            store: "external".to_string(),
            exe_path: "C:\\Games\\Test\\game.exe".to_string(),
            args: String::new(),
            working_dir: Some("C:\\Games\\Test".to_string()),
            cover_path: None,
            notes: None,
        });

        let summary = export_backup_zip(&state, temp_zip.to_str().unwrap()).unwrap();
        assert_eq!(summary.custom_games_count, 1);
        assert!(temp_zip.is_file());

        // Verify archive contains valid gamehub_state.json without touching user's real AppData
        let file = File::open(&temp_zip).unwrap();
        let mut archive = ZipArchive::new(file).unwrap();
        let mut entry = archive.by_name("gamehub_state.json").unwrap();
        let mut json = String::new();
        entry.read_to_string(&mut json).unwrap();
        let parsed: PersistedData = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.custom_games.len(), 1);
        assert_eq!(parsed.custom_collections, vec!["Co-op".to_string()]);

        let _ = fs::remove_file(&temp_zip);
    }
}
