use crate::catalog;
use crate::models::{
    AppSettings, CustomGameInput, CustomGameRecord, GameOverrideInput, GameUserMeta, PersistedData,
};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

pub fn data_dir() -> PathBuf {
    if let Ok(appdata) = std::env::var("APPDATA") {
        let dir = PathBuf::from(appdata).join("GameHub");
        let _ = fs::create_dir_all(&dir);
        return dir;
    }
    let fallback = PathBuf::from(".gamehub_data");
    let _ = fs::create_dir_all(&fallback);
    fallback
}

pub fn covers_dir() -> PathBuf {
    let dir = data_dir().join("Covers");
    let _ = fs::create_dir_all(&dir);
    dir
}

fn state_file_path() -> PathBuf {
    data_dir().join("gamehub_state.json")
}

pub fn load_state() -> PersistedData {
    let path = state_file_path();
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(parsed) = serde_json::from_str::<PersistedData>(&raw) {
            return parsed;
        }
    }
    PersistedData::default()
}

pub fn save_state(state: &PersistedData) -> Result<(), String> {
    let path = state_file_path();
    let json = serde_json::to_string_pretty(state)
        .map_err(|e| format!("Falha ao serializar estado: {}", e))?;
    fs::write(&path, json).map_err(|e| format!("Falha ao salvar {}: {}", path.display(), e))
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

pub fn upsert_custom_game(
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
                .map(|d| d.as_millis())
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
        // Invalidate cached size if working dir changed
        if meta.cached_size_dir != record.working_dir {
            meta.cached_size_bytes = None;
            meta.cached_size_dir = None;
        }
    }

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

pub fn record_launch(state: &mut PersistedData, game_id: &str) -> Result<GameUserMeta, String> {
    let meta = state.game_meta.entry(game_id.to_string()).or_default();
    meta.play_count = meta.play_count.saturating_add(1);
    meta.last_played = Some(now_unix_secs());
    let cloned = meta.clone();
    save_state(state)?;
    Ok(cloned)
}

pub fn add_tracked_playtime(
    state: &mut PersistedData,
    game_id: &str,
    delta_secs: u64,
) -> Result<GameUserMeta, String> {
    let meta = state.game_meta.entry(game_id.to_string()).or_default();
    if delta_secs > 0 {
        meta.tracked_playtime_seconds = meta.tracked_playtime_seconds.saturating_add(delta_secs);
        meta.last_played = Some(now_unix_secs());
    }
    let cloned = meta.clone();
    if delta_secs > 0 {
        save_state(state)?;
    }
    Ok(cloned)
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
