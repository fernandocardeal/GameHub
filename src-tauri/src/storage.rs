use crate::catalog;
use crate::models::{
    AppSettings, CustomGameInput, CustomGameRecord, GameOverrideInput, GameUserMeta,
    PersistedData, PlaySessionRecord, StorageLocationInfo, WishlistInput, WishlistItem,
};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::Write;
use std::os::windows::ffi::OsStrExt;
use std::path::{Path, PathBuf};
use std::sync::{OnceLock, RwLock};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use windows_sys::Win32::Storage::FileSystem::{
    MoveFileExW, MOVEFILE_REPLACE_EXISTING, MOVEFILE_WRITE_THROUGH,
};
use winreg::enums::HKEY_CURRENT_USER;
use winreg::RegKey;

const STORAGE_CONFIG_FILE: &str = "storage_config.json";
const STATE_FILE_NAME: &str = "gamehub_state.json";
const ONEDRIVE_SUBFOLDER: &str = "GameHubData";
const VALID_STATUSES: &[&str] = &["", "playing", "completed", "coop", "paused", "backlog"];
const CURRENT_UI_REV: u32 = 2;

static ACTIVE_DIR_CACHE: OnceLock<RwLock<Option<(PathBuf, bool, String)>>> = OnceLock::new();

fn active_dir_cache() -> &'static RwLock<Option<(PathBuf, bool, String)>> {
    ACTIVE_DIR_CACHE.get_or_init(|| RwLock::new(None))
}

fn invalidate_active_dir_cache() {
    if let Ok(mut guard) = active_dir_cache().write() {
        *guard = None;
    }
}

fn to_wide_null(path: &Path) -> Vec<u16> {
    path.as_os_str()
        .encode_wide()
        .chain(std::iter::once(0))
        .collect()
}

/// Atomic OneDrive-safe file writer: writes to a PID-scoped temp file, flushes to disk,
/// maintains a `.bak` copy for recovery, and atomically replaces the target via MoveFileExW
/// with short retries for OneDrive sharing locks (ERROR_SHARING_VIOLATION).
pub fn atomic_write_bytes(path: &Path, bytes: &[u8], keep_backup: bool) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Falha ao preparar pasta {}: {}", parent.display(), e))?;
    }

    let file_name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("state");
    let tmp_path = path.with_file_name(format!("{}.tmp.{}", file_name, std::process::id()));

    {
        let mut f = File::create(&tmp_path)
            .map_err(|e| format!("Falha ao criar arquivo temporário: {}", e))?;
        f.write_all(bytes)
            .map_err(|e| format!("Falha ao gravar arquivo temporário: {}", e))?;
        let _ = f.sync_all();
    }

    if keep_backup && path.is_file() {
        let bak_path = path.with_file_name(format!("{}.bak", file_name));
        let _ = fs::copy(path, &bak_path);
    }

    let src_w = to_wide_null(&tmp_path);
    let dst_w = to_wide_null(path);
    let backoffs = [25u64, 50, 100, 200];

    for (attempt, delay) in backoffs.iter().enumerate() {
        let ok = unsafe {
            MoveFileExW(
                src_w.as_ptr(),
                dst_w.as_ptr(),
                MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH,
            )
        };
        if ok != 0 {
            return Ok(());
        }
        let err = std::io::Error::last_os_error();
        if attempt + 1 < backoffs.len() && err.raw_os_error() == Some(32) {
            std::thread::sleep(Duration::from_millis(*delay));
            continue;
        }
        // Fallback if MoveFileExW fails for cross-volume edge cases
        if fs::write(path, bytes).is_ok() {
            let _ = fs::remove_file(&tmp_path);
            return Ok(());
        }
        let _ = fs::remove_file(&tmp_path);
        return Err(format!("Falha ao salvar {}: {}", path.display(), err));
    }

    let _ = fs::remove_file(&tmp_path);
    Ok(())
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct StorageBootstrapConfig {
    mode: String, // "auto" | "onedrive" | "roaming"
}

impl Default for StorageBootstrapConfig {
    fn default() -> Self {
        Self {
            mode: "auto".to_string(),
        }
    }
}

pub fn roaming_data_dir() -> PathBuf {
    if let Ok(appdata) = std::env::var("APPDATA") {
        return PathBuf::from(appdata).join("GameHub");
    }
    PathBuf::from(".gamehub_data")
}

pub fn detect_onedrive_root() -> Option<PathBuf> {
    for env_key in ["OneDrive", "OneDriveConsumer", "OneDriveCommercial"] {
        if let Ok(val) = std::env::var(env_key) {
            let trimmed = val.trim();
            if !trimmed.is_empty() {
                let p = PathBuf::from(trimmed);
                if p.is_dir() {
                    return Some(p);
                }
            }
        }
    }

    if let Ok(hkcu) = RegKey::predef(HKEY_CURRENT_USER).open_subkey("Software\\Microsoft\\OneDrive")
    {
        if let Ok(folder) = hkcu.get_value::<String, _>("UserFolder") {
            let p = PathBuf::from(folder.trim());
            if p.is_dir() {
                return Some(p);
            }
        }
    }

    None
}

pub fn onedrive_data_dir() -> Option<PathBuf> {
    detect_onedrive_root().map(|root| root.join(ONEDRIVE_SUBFOLDER))
}

fn read_bootstrap_mode() -> String {
    let cfg_path = roaming_data_dir().join(STORAGE_CONFIG_FILE);
    if let Ok(raw) = fs::read_to_string(&cfg_path) {
        if let Ok(cfg) = serde_json::from_str::<StorageBootstrapConfig>(&raw) {
            let m = cfg.mode.trim().to_ascii_lowercase();
            if matches!(m.as_str(), "auto" | "onedrive" | "roaming") {
                return m;
            }
        }
    }
    "auto".to_string()
}

fn write_bootstrap_mode(mode: &str) -> Result<(), String> {
    let dir = roaming_data_dir();
    fs::create_dir_all(&dir).map_err(|e| format!("Falha ao preparar pasta Roaming: {}", e))?;
    let cfg_path = dir.join(STORAGE_CONFIG_FILE);
    let cfg = StorageBootstrapConfig {
        mode: mode.to_string(),
    };
    let json = serde_json::to_vec_pretty(&cfg)
        .map_err(|e| format!("Falha ao serializar config de armazenamento: {}", e))?;
    atomic_write_bytes(&cfg_path, &json, false)
}

fn resolve_active_dir_no_create() -> (PathBuf, bool, String) {
    if let Ok(guard) = active_dir_cache().read() {
        if let Some(cached) = guard.as_ref() {
            return cached.clone();
        }
    }

    let mode = read_bootstrap_mode();
    let roaming = roaming_data_dir();

    let resolved = if mode == "roaming" {
        (roaming, false, mode)
    } else if let Some(od_dir) = onedrive_data_dir() {
        (od_dir, true, mode)
    } else {
        (roaming, false, mode)
    };

    if let Ok(mut guard) = active_dir_cache().write() {
        *guard = Some(resolved.clone());
    }
    resolved
}

pub fn get_storage_info() -> StorageLocationInfo {
    let (active, using_onedrive, mode) = resolve_active_dir_no_create();
    let roaming = roaming_data_dir();
    let od = onedrive_data_dir();
    StorageLocationInfo {
        active_dir: active.to_string_lossy().to_string(),
        roaming_dir: roaming.to_string_lossy().to_string(),
        onedrive_dir: od.as_ref().map(|p| p.to_string_lossy().to_string()),
        onedrive_available: od.is_some(),
        using_onedrive,
        storage_mode: mode,
    }
}

pub fn data_dir() -> PathBuf {
    let (dir, _, _) = resolve_active_dir_no_create();
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn covers_dir() -> PathBuf {
    let dir = data_dir().join("Covers");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn covers_dir_no_create() -> PathBuf {
    let (dir, _, _) = resolve_active_dir_no_create();
    dir.join("Covers")
}

pub fn saves_dir_no_create() -> PathBuf {
    let (dir, _, _) = resolve_active_dir_no_create();
    dir.join("Saves")
}

fn state_file_path_in(dir: &Path) -> PathBuf {
    dir.join(STATE_FILE_NAME)
}

fn state_file_path() -> PathBuf {
    state_file_path_in(&data_dir())
}

/// Resolves a stored cover path cleanly across machines / OneDrive / ZIP restores.
/// If the exact path does not exist, looks up the same filename inside the active Covers directory.
pub fn resolve_portable_cover_path(stored: &str) -> Option<String> {
    let trimmed = stored.trim();
    if trimmed.is_empty() {
        return None;
    }
    let p = Path::new(trimmed);
    if p.is_file() {
        return Some(trimmed.to_string());
    }
    if let Some(fname) = p.file_name() {
        let candidate = covers_dir().join(fname);
        if candidate.is_file() {
            return Some(candidate.to_string_lossy().to_string());
        }
        // Also check legacy Roaming\GameHub\Covers just in case
        let legacy = roaming_data_dir().join("Covers").join(fname);
        if legacy.is_file() {
            return Some(legacy.to_string_lossy().to_string());
        }
    }
    None
}

/// Copies gamehub_state.json and Covers/* from `src_dir` to `dst_dir` without deleting `src_dir`.
pub fn copy_data_directory_contents(src_dir: &Path, dst_dir: &Path) -> Result<(), String> {
    if src_dir == dst_dir {
        return Ok(());
    }
    fs::create_dir_all(dst_dir)
        .map_err(|e| format!("Falha ao criar pasta {}: {}", dst_dir.display(), e))?;

    let src_covers = src_dir.join("Covers");
    let dst_covers = dst_dir.join("Covers");
    if src_covers.is_dir() {
        fs::create_dir_all(&dst_covers)
            .map_err(|e| format!("Falha ao criar pasta de capas: {}", e))?;
        if let Ok(entries) = fs::read_dir(&src_covers) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_file() {
                    if let Some(name) = path.file_name() {
                        let dest_file = dst_covers.join(name);
                        let _ = fs::copy(&path, &dest_file);
                    }
                }
            }
        }
    }

    let src_state = state_file_path_in(src_dir);
    if src_state.is_file() {
        if let Ok(raw) = fs::read_to_string(&src_state) {
            if let Ok(mut parsed) = serde_json::from_str::<PersistedData>(&raw) {
                remap_covers_to_dir(&mut parsed, &dst_covers);
                let json = serde_json::to_string_pretty(&parsed)
                    .map_err(|e| format!("Falha ao serializar estado migrado: {}", e))?;
                fs::write(state_file_path_in(dst_dir), json)
                    .map_err(|e| format!("Falha ao gravar estado migrado: {}", e))?;
            }
        }
    }

    // Also copy Saves/* snapshots when switching between Roaming and OneDrive
    let src_saves = src_dir.join("Saves");
    let dst_saves = dst_dir.join("Saves");
    if src_saves.is_dir() {
        copy_dir_recursive(&src_saves, &dst_saves);
    }

    Ok(())
}

fn copy_dir_recursive(src: &Path, dst: &Path) {
    let _ = fs::create_dir_all(dst);
    if let Ok(entries) = fs::read_dir(src) {
        for entry in entries.flatten() {
            let p = entry.path();
            let Some(name) = p.file_name() else { continue };
            let target = dst.join(name);
            if p.is_dir() {
                copy_dir_recursive(&p, &target);
            } else if p.is_file() {
                let _ = fs::copy(&p, &target);
            }
        }
    }
}

pub fn remap_covers_to_dir(state: &mut PersistedData, target_covers_dir: &Path) {
    let remap_one = |opt: &mut Option<String>| {
        if let Some(path_str) = opt.clone() {
            let p = Path::new(&path_str);
            if let Some(fname) = p.file_name() {
                let candidate = target_covers_dir.join(fname);
                if candidate.is_file() {
                    *opt = Some(candidate.to_string_lossy().to_string());
                }
            }
        }
    };

    for custom in &mut state.custom_games {
        remap_one(&mut custom.cover_path);
    }
    for meta in state.game_meta.values_mut() {
        remap_one(&mut meta.custom_cover_path);
    }
}

fn read_state_file_with_backup(path: &Path) -> Option<PersistedData> {
    if let Ok(raw) = fs::read_to_string(path) {
        if let Ok(parsed) = serde_json::from_str::<PersistedData>(&raw) {
            return Some(parsed);
        }
    }
    let bak = path.with_file_name(format!("{}.bak", STATE_FILE_NAME));
    if let Ok(raw) = fs::read_to_string(&bak) {
        if let Ok(parsed) = serde_json::from_str::<PersistedData>(&raw) {
            return Some(parsed);
        }
    }
    None
}

fn migrate_legacy_theme(theme: &str) -> String {
    match theme.trim().to_ascii_lowercase().as_str() {
        "obsidian" | "arctic-light" | "" => "atelier-paper".to_string(),
        "emerald-deck" => "sage-sand".to_string(),
        "crimson-forge" => "copper-dusk".to_string(),
        "cyber-neon" => "nordic-slate".to_string(),
        other => other.to_string(),
    }
}

/// Initializes active storage (auto-migrating from Roaming to OneDrive on first launch if OneDrive exists)
/// and loads persisted state with `.bak` recovery and one-time v1.0 UI theme migration.
pub fn load_state() -> PersistedData {
    let (active_dir, using_onedrive, mode) = resolve_active_dir_no_create();
    let _ = fs::create_dir_all(&active_dir);
    let _ = fs::create_dir_all(active_dir.join("Covers"));

    let active_state_file = state_file_path_in(&active_dir);
    let roaming_dir = roaming_data_dir();
    let roaming_state_file = state_file_path_in(&roaming_dir);

    // Seamless first-time migration from Roaming -> OneDrive without removing Roaming backup
    if using_onedrive && !active_state_file.is_file() && roaming_state_file.is_file() {
        let _ = copy_data_directory_contents(&roaming_dir, &active_dir);
    }

    let mut loaded = read_state_file_with_backup(&active_state_file)
        .or_else(|| read_state_file_with_backup(&roaming_state_file))
        .unwrap_or_default();

    let mut needs_migration_save = false;
    if loaded.ui_rev < CURRENT_UI_REV {
        loaded.settings.theme = migrate_legacy_theme(&loaded.settings.theme);
        loaded.ui_rev = CURRENT_UI_REV;
        needs_migration_save = true;
    }

    loaded.settings.storage_mode = mode;
    if needs_migration_save && active_state_file.is_file() {
        let _ = save_state(&loaded);
    }
    loaded
}

pub fn save_state(state: &PersistedData) -> Result<(), String> {
    let path = state_file_path();
    let bytes = serde_json::to_vec(state)
        .map_err(|e| format!("Falha ao serializar estado: {}", e))?;
    atomic_write_bytes(&path, &bytes, true)
}

pub fn switch_storage_mode(
    state: &mut PersistedData,
    new_mode: &str,
) -> Result<StorageLocationInfo, String> {
    let normalized = new_mode.trim().to_ascii_lowercase();
    if !matches!(normalized.as_str(), "auto" | "onedrive" | "roaming") {
        return Err("Modo de armazenamento inválido.".to_string());
    }
    if normalized == "onedrive" && onedrive_data_dir().is_none() {
        return Err("Pasta do OneDrive não encontrada neste PC.".to_string());
    }

    let old_dir = data_dir();
    // Save current state before migrating
    save_state(state)?;

    write_bootstrap_mode(&normalized)?;
    invalidate_active_dir_cache();
    state.settings.storage_mode = normalized;

    let new_dir = data_dir();
    if old_dir != new_dir {
        copy_data_directory_contents(&old_dir, &new_dir)?;
        let new_covers = new_dir.join("Covers");
        remap_covers_to_dir(state, &new_covers);
    }

    save_state(state)?;
    Ok(get_storage_info())
}

pub fn now_unix_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn normalize_store_choice(store: Option<String>) -> String {
    let candidate = store
        .map(|s| s.trim().to_ascii_lowercase())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "external".to_string());
    if catalog::is_valid_store_id(&candidate) {
        candidate
    } else {
        "external".to_string()
    }
}

pub fn upsert_custom_game_no_save(
    state: &mut PersistedData,
    input: CustomGameInput,
) -> Result<CustomGameRecord, String> {
    let title = input.title.trim().to_string();
    let exe_path = input.exe_path.trim().to_string();
    if title.is_empty() {
        return Err("O nome do jogo não pode ficar vazio.".to_string());
    }
    if exe_path.is_empty() {
        return Err("Informe o executável (.exe) do jogo.".to_string());
    }

    let store = normalize_store_choice(input.store);

    let id = match input.id {
        Some(existing) if !existing.trim().is_empty() => existing,
        _ => {
            let ts = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0);
            format!("manual:{}", ts)
        }
    };

    let working_dir = input
        .working_dir
        .filter(|s| !s.trim().is_empty())
        .or_else(|| {
            PathBuf::from(&exe_path)
                .parent()
                .map(|p| p.to_string_lossy().to_string())
        });

    let cover_path = input.cover_path.filter(|s| !s.trim().is_empty());

    let record = CustomGameRecord {
        id: id.clone(),
        title,
        store,
        exe_path,
        args: input.args.trim().to_string(),
        working_dir,
        cover_path: cover_path.clone(),
        notes: input.notes.filter(|s| !s.trim().is_empty()),
    };

    if let Some(slot) = state.custom_games.iter_mut().find(|g| g.id == id) {
        *slot = record.clone();
    } else {
        state.custom_games.push(record.clone());
    }

    if let Some(meta) = state.game_meta.get_mut(&id) {
        meta.custom_cover_path = cover_path;
        if meta.cached_size_dir != record.working_dir {
            meta.cached_size_bytes = None;
            meta.cached_size_dir = None;
        }
    }

    Ok(record)
}

pub fn upsert_custom_game(
    state: &mut PersistedData,
    input: CustomGameInput,
) -> Result<CustomGameRecord, String> {
    let record = upsert_custom_game_no_save(state, input)?;
    save_state(state)?;
    Ok(record)
}

pub fn save_game_override(
    state: &mut PersistedData,
    input: GameOverrideInput,
) -> Result<(), String> {
    let game_id = input.game_id.trim().to_string();
    if game_id.is_empty() {
        return Err("ID do jogo inválido.".to_string());
    }

    if let Some(custom) = state.custom_games.iter_mut().find(|g| g.id == game_id) {
        if let Some(t) = input.title.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            custom.title = t.to_string();
        }
        if input.store.is_some() {
            custom.store = normalize_store_choice(input.store);
        }
        if let Some(exe) = input
            .launch_exe
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
        {
            custom.exe_path = exe.to_string();
            custom.working_dir = PathBuf::from(exe)
                .parent()
                .map(|p| p.to_string_lossy().to_string());
        }
        custom.args = input.launch_args.trim().to_string();
        custom.cover_path = input.cover_path.clone().filter(|s| !s.trim().is_empty());
        custom.notes = input.notes.clone().filter(|s| !s.trim().is_empty());

        let meta = state.game_meta.entry(game_id).or_default();
        meta.custom_cover_path = custom.cover_path.clone();
        return save_state(state);
    }

    let meta = state.game_meta.entry(game_id).or_default();
    meta.custom_title = input
        .title
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let custom_exe = input
        .launch_exe
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    meta.custom_working_dir = custom_exe
        .as_ref()
        .and_then(|p| PathBuf::from(p).parent().map(|d| d.to_string_lossy().to_string()));
    meta.custom_launch_exe = custom_exe;
    meta.custom_launch_args = input.launch_args.trim().to_string();
    meta.custom_cover_path = input
        .cover_path
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    meta.custom_notes = input
        .notes
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    save_state(state)
}

pub fn save_cached_sizes(
    state: &mut PersistedData,
    sizes: &HashMap<String, (String, u64)>,
) -> Result<(), String> {
    if sizes.is_empty() {
        return Ok(());
    }
    for (id, (dir, bytes)) in sizes {
        let meta = state.game_meta.entry(id.clone()).or_default();
        meta.cached_size_bytes = Some(*bytes);
        meta.cached_size_dir = Some(dir.clone());
    }
    save_state(state)
}

pub fn delete_custom_game(state: &mut PersistedData, game_id: &str) -> Result<(), String> {
    let before = state.custom_games.len();
    state.custom_games.retain(|g| g.id != game_id);
    if state.custom_games.len() == before {
        return Err("Jogo externo não encontrado.".to_string());
    }
    state.game_meta.remove(game_id);
    save_state(state)
}

pub fn toggle_favorite(state: &mut PersistedData, game_id: &str) -> Result<bool, String> {
    let meta = state.game_meta.entry(game_id.to_string()).or_default();
    meta.is_favorite = !meta.is_favorite;
    let new_val = meta.is_favorite;
    save_state(state)?;
    Ok(new_val)
}

pub fn toggle_hidden(state: &mut PersistedData, game_id: &str) -> Result<bool, String> {
    let meta = state.game_meta.entry(game_id.to_string()).or_default();
    meta.hidden = !meta.hidden;
    let new_val = meta.hidden;
    save_state(state)?;
    Ok(new_val)
}

pub fn set_game_status(
    state: &mut PersistedData,
    game_id: &str,
    status: &str,
) -> Result<String, String> {
    let clean = status.trim().to_ascii_lowercase();
    if !VALID_STATUSES.contains(&clean.as_str()) {
        return Err("Status inválido.".to_string());
    }
    let meta = state.game_meta.entry(game_id.to_string()).or_default();
    meta.status = clean.clone();
    save_state(state)?;
    Ok(clean)
}

pub fn set_game_tags(
    state: &mut PersistedData,
    game_id: &str,
    tags: Vec<String>,
) -> Result<Vec<String>, String> {
    let mut clean: Vec<String> = Vec::new();
    for raw in tags {
        let t = raw.trim().to_string();
        if !t.is_empty() && !clean.iter().any(|x| x.eq_ignore_ascii_case(&t)) {
            if !state
                .custom_collections
                .iter()
                .any(|c| c.eq_ignore_ascii_case(&t))
            {
                state.custom_collections.push(t.clone());
            }
            clean.push(t);
        }
    }
    let meta = state.game_meta.entry(game_id.to_string()).or_default();
    meta.tags = clean.clone();
    save_state(state)?;
    Ok(clean)
}

pub fn create_collection(state: &mut PersistedData, name: &str) -> Result<Vec<String>, String> {
    let clean = name.trim().to_string();
    if clean.is_empty() {
        return Err("Informe um nome para a coleção.".to_string());
    }
    if clean.len() > 40 {
        return Err("Nome da coleção muito longo (máximo 40 caracteres).".to_string());
    }
    if !state
        .custom_collections
        .iter()
        .any(|c| c.eq_ignore_ascii_case(&clean))
    {
        state.custom_collections.push(clean);
        save_state(state)?;
    }
    Ok(state.custom_collections.clone())
}

pub fn delete_collection(state: &mut PersistedData, name: &str) -> Result<Vec<String>, String> {
    let clean = name.trim();
    state
        .custom_collections
        .retain(|c| !c.eq_ignore_ascii_case(clean));
    for meta in state.game_meta.values_mut() {
        meta.tags.retain(|t| !t.eq_ignore_ascii_case(clean));
    }
    save_state(state)?;
    Ok(state.custom_collections.clone())
}

pub fn add_portable_folder(state: &mut PersistedData, folder: &str) -> Result<Vec<String>, String> {
    let clean = folder.trim().trim_end_matches(['\\', '/']).to_string();
    if clean.is_empty() || !Path::new(&clean).is_dir() {
        return Err("Selecione uma pasta válida no computador.".to_string());
    }
    if !state
        .portable_folders
        .iter()
        .any(|f| f.eq_ignore_ascii_case(&clean))
    {
        state.portable_folders.push(clean);
        save_state(state)?;
    }
    Ok(state.portable_folders.clone())
}

pub fn remove_portable_folder(
    state: &mut PersistedData,
    folder: &str,
) -> Result<Vec<String>, String> {
    let clean = folder.trim().trim_end_matches(['\\', '/']);
    state
        .portable_folders
        .retain(|f| !f.eq_ignore_ascii_case(clean));
    save_state(state)?;
    Ok(state.portable_folders.clone())
}

pub fn record_launch(state: &mut PersistedData, game_id: &str) -> Result<GameUserMeta, String> {
    let meta = state.game_meta.entry(game_id.to_string()).or_default();
    meta.play_count = meta.play_count.saturating_add(1);
    meta.last_played = Some(now_unix_secs());
    let cloned = meta.clone();
    save_state(state)?;
    Ok(cloned)
}

pub fn record_play_session_no_save(
    state: &mut PersistedData,
    game_id: &str,
    started_at: u64,
    duration_seconds: u64,
) -> bool {
    if duration_seconds < 15 {
        return false;
    }
    state.play_sessions.push(PlaySessionRecord {
        game_id: game_id.to_string(),
        started_at,
        duration_seconds,
    });
    if state.play_sessions.len() > 1000 {
        let excess = state.play_sessions.len() - 1000;
        state.play_sessions.drain(0..excess);
    }
    true
}

pub fn record_play_session(
    state: &mut PersistedData,
    game_id: &str,
    started_at: u64,
    duration_seconds: u64,
) -> Result<(), String> {
    if record_play_session_no_save(state, game_id, started_at, duration_seconds) {
        save_state(state)?;
    }
    Ok(())
}

pub fn add_tracked_playtime_no_save(
    state: &mut PersistedData,
    game_id: &str,
    delta_secs: u64,
) -> GameUserMeta {
    let meta = state.game_meta.entry(game_id.to_string()).or_default();
    if delta_secs > 0 {
        meta.tracked_playtime_seconds = meta.tracked_playtime_seconds.saturating_add(delta_secs);
        meta.last_played = Some(now_unix_secs());
    }
    meta.clone()
}

pub fn add_tracked_playtime(
    state: &mut PersistedData,
    game_id: &str,
    delta_secs: u64,
) -> Result<GameUserMeta, String> {
    let cloned = add_tracked_playtime_no_save(state, game_id, delta_secs);
    if delta_secs > 0 {
        save_state(state)?;
    }
    Ok(cloned)
}

pub fn add_external_session_playtime_no_save(
    state: &mut PersistedData,
    game_id: &str,
    delta_secs: u64,
) -> GameUserMeta {
    let meta = state.game_meta.entry(game_id.to_string()).or_default();
    if delta_secs > 0 {
        meta.external_session_seconds = meta.external_session_seconds.saturating_add(delta_secs);
        meta.last_played = Some(now_unix_secs());
    }
    meta.clone()
}

pub fn add_external_session_playtime(
    state: &mut PersistedData,
    game_id: &str,
    delta_secs: u64,
) -> Result<GameUserMeta, String> {
    let cloned = add_external_session_playtime_no_save(state, game_id, delta_secs);
    if delta_secs > 0 {
        save_state(state)?;
    }
    Ok(cloned)
}

/// Accumulates local playtime delta for native-store games (Steam/Epic) while their launcher cache
/// may be temporarily invalidated/missing (e.g., Epic v2 deletes `playtime-cache.json` after gameplay).
pub fn add_native_delta_no_save(
    state: &mut PersistedData,
    game_id: &str,
    delta_secs: u64,
) -> GameUserMeta {
    let meta = state.game_meta.entry(game_id.to_string()).or_default();
    if delta_secs > 0 {
        meta.cached_native_delta_seconds =
            meta.cached_native_delta_seconds.saturating_add(delta_secs);
        meta.last_played = Some(now_unix_secs());
    }
    meta.clone()
}

pub fn add_native_delta(
    state: &mut PersistedData,
    game_id: &str,
    delta_secs: u64,
) -> Result<GameUserMeta, String> {
    let cloned = add_native_delta_no_save(state, game_id, delta_secs);
    if delta_secs > 0 {
        save_state(state)?;
    }
    Ok(cloned)
}

/// Persists authoritative native playtimes reported by Steam / Epic scanners so hours NEVER vanish
/// when Epic Games Launcher v2 invalidates/deletes its volatile `playtime-cache.json`.
pub fn sync_cached_native_playtimes(
    state: &mut PersistedData,
    raw_games: &[crate::models::Game],
) -> bool {
    let mut changed = false;
    for g in raw_games {
        if g.is_manual || g.playtime_seconds == 0 || g.playtime_source == "gamehub" {
            continue;
        }
        let meta = state.game_meta.entry(g.id.clone()).or_default();
        let store_secs = g.playtime_seconds;
        let source_changed = meta.cached_native_playtime_source != g.playtime_source;

        if store_secs > meta.cached_native_playtime_seconds || (store_secs > 0 && source_changed) {
            meta.cached_native_playtime_seconds = store_secs;
            meta.cached_native_playtime_source = g.playtime_source.clone();
            // Authoritative launcher cache updated — reset temporary local delta to prevent double-counting
            meta.cached_native_delta_seconds = 0;
            changed = true;
        }
    }
    if changed {
        let _ = save_state(state);
    }
    changed
}

pub fn set_custom_cover(
    state: &mut PersistedData,
    game_id: &str,
    cover_path: Option<String>,
) -> Result<(), String> {
    let cleaned = cover_path.filter(|s| !s.trim().is_empty());
    if let Some(custom) = state.custom_games.iter_mut().find(|g| g.id == game_id) {
        custom.cover_path = cleaned.clone();
    }
    let meta = state.game_meta.entry(game_id.to_string()).or_default();
    meta.custom_cover_path = cleaned;
    save_state(state)
}

pub fn update_settings(
    state: &mut PersistedData,
    settings: AppSettings,
) -> Result<AppSettings, String> {
    state.settings = settings.clone();
    save_state(state)?;
    Ok(settings)
}

pub fn set_manual_playtime(
    state: &mut PersistedData,
    game_id: &str,
    base_seconds: Option<u64>,
    external_seconds: Option<u64>,
) -> Result<(u64, u64), String> {
    let meta = state.game_meta.entry(game_id.to_string()).or_default();
    if let Some(base) = base_seconds {
        meta.tracked_playtime_seconds = base;
        meta.manual_playtime_override = true;
    }
    if let Some(ext) = external_seconds {
        meta.external_session_seconds = ext;
    }
    let res = (meta.tracked_playtime_seconds, meta.external_session_seconds);
    save_state(state)?;
    Ok(res)
}

pub fn set_game_save_config(
    state: &mut PersistedData,
    game_id: &str,
    save_dir: Option<String>,
    auto_backup: bool,
) -> Result<(), String> {
    let cleaned = save_dir
        .map(|s| s.trim().trim_end_matches(['\\', '/']).to_string())
        .filter(|s| !s.is_empty());
    if let Some(ref p) = cleaned {
        if !Path::new(p).is_dir() {
            return Err("Selecione uma pasta de saves válida no computador.".to_string());
        }
    }
    let meta = state.game_meta.entry(game_id.to_string()).or_default();
    meta.save_dir = cleaned;
    meta.auto_backup_saves = auto_backup;
    save_state(state)
}

pub fn record_save_backup_time(
    state: &mut PersistedData,
    game_id: &str,
    timestamp: u64,
) -> Result<(), String> {
    let meta = state.game_meta.entry(game_id.to_string()).or_default();
    meta.last_save_backup_at = Some(timestamp);
    save_state(state)
}

fn wishlist_id_from_title(title: &str) -> String {
    let slug: String = title
        .trim()
        .to_ascii_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect();
    let compact: String = slug
        .split('-')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("-");
    if compact.is_empty() {
        format!("wish-{}", now_unix_secs())
    } else {
        compact
    }
}

pub fn upsert_wishlist_item(
    state: &mut PersistedData,
    input: WishlistInput,
) -> Result<Vec<WishlistItem>, String> {
    let title = input.title.trim().to_string();
    if title.is_empty() {
        return Err("Informe o nome do jogo para adicionar à Lista de Desejos.".to_string());
    }
    let id = wishlist_id_from_title(&title);
    let query = input
        .query
        .map(|q| q.trim().to_string())
        .filter(|q| !q.is_empty())
        .unwrap_or_else(|| title.clone());
    let now = now_unix_secs();

    let alert_triggered = compute_wishlist_alert(
        input.best_price_cents,
        input.best_discount_percent,
        input.target_price_cents,
    );

    if let Some(existing) = state.wishlist.iter_mut().find(|w| w.id == id) {
        existing.title = title;
        existing.query = query;
        if input.image_url.is_some() {
            existing.image_url = input.image_url;
        }
        if input.target_price_cents.is_some() {
            existing.target_price_cents = input.target_price_cents;
        }
        if input.best_price_cents.is_some() {
            existing.best_price_cents = input.best_price_cents;
            existing.best_original_cents = input.best_original_cents;
            existing.best_discount_percent = input.best_discount_percent;
            existing.best_store_id = input.best_store_id;
            existing.best_store_name = input.best_store_name;
            existing.best_web_url = input.best_web_url;
            existing.best_launcher_uri = input.best_launcher_uri;
            existing.best_launcher_installed = input.best_launcher_installed;
            existing.best_sale_end_label = input.best_sale_end_label;
            existing.last_checked_at = Some(now);
        }
        existing.alert_triggered = compute_wishlist_alert(
            existing.best_price_cents,
            existing.best_discount_percent,
            existing.target_price_cents,
        );
    } else {
        state.wishlist.push(WishlistItem {
            id,
            title,
            query,
            image_url: input.image_url,
            target_price_cents: input.target_price_cents,
            added_at: now,
            last_checked_at: input.best_price_cents.map(|_| now),
            best_price_cents: input.best_price_cents,
            best_original_cents: input.best_original_cents,
            best_discount_percent: input.best_discount_percent,
            best_store_id: input.best_store_id,
            best_store_name: input.best_store_name,
            best_web_url: input.best_web_url,
            best_launcher_uri: input.best_launcher_uri,
            best_launcher_installed: input.best_launcher_installed,
            best_sale_end_label: input.best_sale_end_label,
            alert_triggered,
        });
    }

    save_state(state)?;
    Ok(state.wishlist.clone())
}

pub fn update_wishlist_target(
    state: &mut PersistedData,
    id: &str,
    target_price_cents: Option<u64>,
) -> Result<Vec<WishlistItem>, String> {
    let item = state
        .wishlist
        .iter_mut()
        .find(|w| w.id == id)
        .ok_or_else(|| "Jogo não encontrado na Lista de Desejos.".to_string())?;
    item.target_price_cents = target_price_cents.filter(|&c| c > 0);
    item.alert_triggered = compute_wishlist_alert(
        item.best_price_cents,
        item.best_discount_percent,
        item.target_price_cents,
    );
    save_state(state)?;
    Ok(state.wishlist.clone())
}

pub fn remove_wishlist_item(
    state: &mut PersistedData,
    id: &str,
) -> Result<Vec<WishlistItem>, String> {
    state.wishlist.retain(|w| w.id != id);
    save_state(state)?;
    Ok(state.wishlist.clone())
}

pub fn replace_wishlist(
    state: &mut PersistedData,
    updated: Vec<WishlistItem>,
) -> Result<Vec<WishlistItem>, String> {
    state.wishlist = updated;
    save_state(state)?;
    Ok(state.wishlist.clone())
}

pub fn compute_wishlist_alert(
    best_price_cents: Option<u64>,
    best_discount_percent: u8,
    target_price_cents: Option<u64>,
) -> bool {
    let target_hit = match (best_price_cents, target_price_cents) {
        (Some(price), Some(target)) if target > 0 => price <= target,
        _ => false,
    };
    target_hit || best_discount_percent > 0
}
