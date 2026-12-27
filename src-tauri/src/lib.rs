mod autostart;
mod catalog;
mod covers;
mod launcher;
mod media;
mod models;
mod scanners;
mod single_instance;
mod sizer;
mod storage;
mod tracker;
mod updater;

use models::{
    AppSettings, CoverCandidate, CustomGameInput, Game, GameOverrideInput, LibrarySnapshot,
    PersistedData, PlaytimeUpdateEvent,
};
use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};

#[derive(Debug, Clone)]
pub struct ActiveSession {
    pub started_at_unix: u64,
    pub last_flush: Instant,
    pub grace_until: Option<Instant>,
    pub direct_pid: Option<u32>,
    pub accumulate_in_gamehub: bool,
    pub base_playtime_seconds: u64,
    pub session_added_seconds: u64,
    pub play_count: u32,
}

pub struct AppState {
    persisted: Arc<Mutex<PersistedData>>,
    last_games: Arc<Mutex<Vec<Game>>>,
    active_sessions: Arc<Mutex<HashMap<String, ActiveSession>>>,
}

fn running_start_map(sessions: &Mutex<HashMap<String, ActiveSession>>) -> HashMap<String, u64> {
    sessions
        .lock()
        .map(|map| {
            map.iter()
                .map(|(k, v)| (k.clone(), v.started_at_unix))
                .collect()
        })
        .unwrap_or_default()
}

fn spawn_background_watcher(
    app: AppHandle,
    persisted_arc: Arc<Mutex<PersistedData>>,
    last_games_arc: Arc<Mutex<Vec<Game>>>,
    sessions_arc: Arc<Mutex<HashMap<String, ActiveSession>>>,
) {
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(3));

        let games_snapshot = match last_games_arc.lock() {
            Ok(g) => g.clone(),
            Err(_) => continue,
        };
        if games_snapshot.is_empty() {
            continue;
        }

        let procs = tracker::snapshot_running_processes();
        let detected = tracker::match_running_games(&games_snapshot, &procs);

        let now_inst = Instant::now();
        let now_unix = storage::now_unix_secs();
        let mut events_to_emit: Vec<PlaytimeUpdateEvent> = Vec::new();
        let mut ended_ids: Vec<String> = Vec::new();
        let mut updated_running_states: Vec<(String, bool, Option<u64>, u64)> = Vec::new();

        if let Ok(mut sessions) = sessions_arc.lock() {
            // 1. Detect games launched EXTERNALLY (outside GameHub!) that match our library
            for game_id in detected.keys() {
                if !sessions.contains_key(game_id) {
                    if let Some(game) = games_snapshot.iter().find(|g| &g.id == game_id) {
                        let accumulate = game.playtime_source == "gamehub" || game.is_manual;
                        let session = ActiveSession {
                            started_at_unix: now_unix,
                            last_flush: now_inst,
                            grace_until: None,
                            direct_pid: detected.get(game_id).and_then(|v| v.first().copied()),
                            accumulate_in_gamehub: accumulate,
                            base_playtime_seconds: game.playtime_seconds,
                            session_added_seconds: 0,
                            play_count: game.play_count,
                        };
                        sessions.insert(game_id.clone(), session);
                        updated_running_states.push((
                            game_id.clone(),
                            true,
                            Some(now_unix),
                            game.playtime_seconds,
                        ));
                        events_to_emit.push(PlaytimeUpdateEvent {
                            game_id: game_id.clone(),
                            is_running: true,
                            session_started_at: Some(now_unix),
                            playtime_seconds: game.playtime_seconds,
                            play_count: game.play_count,
                            last_played: Some(now_unix),
                        });
                    }
                }
            }

            // 2. Update existing sessions: checkpoint running games or finalize exited games
            for (game_id, session) in sessions.iter_mut() {
                let is_detected = detected.contains_key(game_id);
                let in_grace = session
                    .grace_until
                    .map(|deadline| now_inst < deadline)
                    .unwrap_or(false);

                if is_detected {
                    // Process confirmed alive — clear startup grace window and refresh PID
                    session.grace_until = None;
                    if let Some(pids) = detected.get(game_id) {
                        if let Some(&first_pid) = pids.first() {
                            session.direct_pid = Some(first_pid);
                        }
                    }

                    let since_flush = session.last_flush.elapsed().as_secs();
                    if since_flush >= 30 {
                        session.session_added_seconds =
                            session.session_added_seconds.saturating_add(since_flush);
                        session.last_flush = now_inst;

                        let new_total = if session.accumulate_in_gamehub {
                            if let Ok(mut persisted) = persisted_arc.lock() {
                                storage::add_tracked_playtime(&mut persisted, game_id, since_flush)
                                    .map(|m| m.tracked_playtime_seconds)
                                    .unwrap_or(
                                        session
                                            .base_playtime_seconds
                                            .saturating_add(session.session_added_seconds),
                                    )
                            } else {
                                session
                                    .base_playtime_seconds
                                    .saturating_add(session.session_added_seconds)
                            }
                        } else {
                            session
                                .base_playtime_seconds
                                .saturating_add(session.session_added_seconds)
                        };

                        updated_running_states.push((
                            game_id.clone(),
                            true,
                            Some(session.started_at_unix),
                            new_total,
                        ));
                        events_to_emit.push(PlaytimeUpdateEvent {
                            game_id: game_id.clone(),
                            is_running: true,
                            session_started_at: Some(session.started_at_unix),
                            playtime_seconds: new_total,
                            play_count: session.play_count,
                            last_played: Some(now_unix),
                        });
                    }
                } else if !in_grace {
                    // Game process exited — flush remaining seconds and end session
                    let remaining = session.last_flush.elapsed().as_secs();
                    if remaining > 0 {
                        session.session_added_seconds =
                            session.session_added_seconds.saturating_add(remaining);
                    }

                    let final_total = if session.accumulate_in_gamehub && remaining > 0 {
                        if let Ok(mut persisted) = persisted_arc.lock() {
                            storage::add_tracked_playtime(&mut persisted, game_id, remaining)
                                .map(|m| m.tracked_playtime_seconds)
                                .unwrap_or(
                                    session
                                        .base_playtime_seconds
                                        .saturating_add(session.session_added_seconds),
                                )
                        } else {
                            session
                                .base_playtime_seconds
                                .saturating_add(session.session_added_seconds)
                        }
                    } else {
                        session
                            .base_playtime_seconds
                            .saturating_add(session.session_added_seconds)
                    };

                    updated_running_states.push((game_id.clone(), false, None, final_total));
                    events_to_emit.push(PlaytimeUpdateEvent {
                        game_id: game_id.clone(),
                        is_running: false,
                        session_started_at: None,
                        playtime_seconds: final_total,
                        play_count: session.play_count,
                        last_played: Some(now_unix),
                    });
                    ended_ids.push(game_id.clone());
                }
            }

            for id in &ended_ids {
                sessions.remove(id);
            }
        }

        if !updated_running_states.is_empty() {
            if let Ok(mut cached) = last_games_arc.lock() {
                for (id, running, started_at, total_pt) in updated_running_states {
                    if let Some(g) = cached.iter_mut().find(|x| x.id == id) {
                        g.is_running = running;
                        g.session_started_at = started_at;
                        g.playtime_seconds = total_pt;
                    }
                }
            }
        }

        for ev in events_to_emit {
            let _ = app.emit("playtime-changed", ev);
        }
    });
}

#[tauri::command]
async fn get_library(state: State<'_, AppState>) -> Result<LibrarySnapshot, String> {
    let persisted_clone = {
        let persisted = state
            .persisted
            .lock()
            .map_err(|_| "Erro interno ao acessar estado".to_string())?;
        persisted.clone()
    };
    let mut running_map = running_start_map(&state.active_sessions);

    let (mut snapshot, newly_detected) = tauri::async_runtime::spawn_blocking(move || {
        let mut snap = scanners::build_library(&persisted_clone, &running_map);
        // Immediate check on library load so already-running games show up right away!
        let procs = tracker::snapshot_running_processes();
        let detected = tracker::match_running_games(&snap.games, &procs);
        let now_unix = storage::now_unix_secs();
        let mut added = Vec::new();
        for g in &mut snap.games {
            if detected.contains_key(&g.id) && !g.is_running {
                g.is_running = true;
                g.session_started_at = Some(now_unix);
                running_map.insert(g.id.clone(), now_unix);
                added.push((
                    g.id.clone(),
                    now_unix,
                    detected.get(&g.id).and_then(|v| v.first().copied()),
                    g.playtime_source == "gamehub" || g.is_manual,
                    g.playtime_seconds,
                    g.play_count,
                ));
            }
        }
        (snap, added)
    })
    .await
    .map_err(|e| format!("Falha ao escanear biblioteca: {}", e))?;

    if !newly_detected.is_empty() {
        if let Ok(mut sessions) = state.active_sessions.lock() {
            let now_inst = Instant::now();
            for (id, started_unix, pid, accum, base_pt, plays) in newly_detected {
                sessions.entry(id).or_insert(ActiveSession {
                    started_at_unix: started_unix,
                    last_flush: now_inst,
                    grace_until: None,
                    direct_pid: pid,
                    accumulate_in_gamehub: accum,
                    base_playtime_seconds: base_pt,
                    session_added_seconds: 0,
                    play_count: plays,
                });
            }
        }
    }

    // Re-sync session_started_at with canonical active_sessions map
    let canonical = running_start_map(&state.active_sessions);
    for g in &mut snapshot.games {
        if let Some(&ts) = canonical.get(&g.id) {
            g.is_running = true;
            g.session_started_at = Some(ts);
        }
    }

    if let Ok(mut cached) = state.last_games.lock() {
        *cached = snapshot.games.clone();
    }
    Ok(snapshot)
}

#[tauri::command]
async fn compute_missing_sizes(
    force: bool,
    state: State<'_, AppState>,
) -> Result<HashMap<String, u64>, String> {
    let targets: Vec<(String, String)> = {
        let cached = state
            .last_games
            .lock()
            .map_err(|_| "Erro ao ler biblioteca".to_string())?;
        cached
            .iter()
            .filter(|g| {
                let needs = if force {
                    g.store != "steam" && g.store != "epic"
                } else {
                    g.size_bytes.is_none()
                };
                needs && g.install_dir.is_some()
            })
            .filter_map(|g| g.install_dir.clone().map(|d| (g.id.clone(), d)))
            .collect()
    };

    if targets.is_empty() {
        return Ok(HashMap::new());
    }

    let dir_by_id: HashMap<String, String> = targets.iter().cloned().collect();

    let computed = tauri::async_runtime::spawn_blocking(move || sizer::compute_batch_sizes(targets))
        .await
        .map_err(|e| format!("Falha ao calcular tamanhos: {}", e))?;

    if !computed.is_empty() {
        let mut to_persist: HashMap<String, (String, u64)> = HashMap::new();
        for (id, bytes) in &computed {
            if let Some(dir) = dir_by_id.get(id) {
                to_persist.insert(id.clone(), (dir.clone(), *bytes));
            }
        }

        if let Ok(mut persisted) = state.persisted.lock() {
            let _ = storage::save_cached_sizes(&mut persisted, &to_persist);
        }

        if let Ok(mut cached) = state.last_games.lock() {
            for g in cached.iter_mut() {
                if let Some(&sz) = computed.get(&g.id) {
                    g.size_bytes = Some(sz);
                }
            }
        }
    }

    Ok(computed)
}

#[tauri::command]
fn launch_game(game_id: String, app: AppHandle, state: State<AppState>) -> Result<(), String> {
    let game = {
        let cached = state
            .last_games
            .lock()
            .map_err(|_| "Erro ao ler biblioteca".to_string())?;
        cached
            .iter()
            .find(|g| g.id == game_id)
            .cloned()
            .ok_or_else(|| format!("Jogo não encontrado: {}", game_id))?
    };

    let child = launcher::launch_game(&game.launch)?;
    let direct_pid = child.as_ref().map(|c| c.id());

    let (play_count, last_played, hide_to_tray_on_launch) =
        if let Ok(mut persisted) = state.persisted.lock() {
            let tray_mode = persisted.settings.close_behavior == "tray";
            match storage::record_launch(&mut persisted, &game_id) {
                Ok(meta) => (meta.play_count, meta.last_played, tray_mode),
                Err(_) => (
                    game.play_count + 1,
                    Some(storage::now_unix_secs()),
                    tray_mode,
                ),
            }
        } else {
            (game.play_count + 1, Some(storage::now_unix_secs()), false)
        };

    let now_unix = storage::now_unix_secs();
    let now_inst = Instant::now();
    let accumulate = game.playtime_source == "gamehub" || game.is_manual;

    if let Ok(mut sessions) = state.active_sessions.lock() {
        sessions.entry(game_id.clone()).or_insert(ActiveSession {
            started_at_unix: now_unix,
            last_flush: now_inst,
            // 45s grace period for launchers (Steam/Epic/Ubisoft/Xbox) to spawn the game process
            grace_until: Some(now_inst + Duration::from_secs(45)),
            direct_pid,
            accumulate_in_gamehub: accumulate,
            base_playtime_seconds: game.playtime_seconds,
            session_added_seconds: 0,
            play_count,
        });
    }

    if let Ok(mut cached) = state.last_games.lock() {
        if let Some(g) = cached.iter_mut().find(|x| x.id == game_id) {
            g.is_running = true;
            g.session_started_at = Some(now_unix);
            g.play_count = play_count;
            g.last_played = last_played;
        }
    }

    let _ = app.emit(
        "playtime-changed",
        PlaytimeUpdateEvent {
            game_id,
            is_running: true,
            session_started_at: Some(now_unix),
            playtime_seconds: game.playtime_seconds,
            play_count,
            last_played,
        },
    );

    // Feature 2: When Tray mode is enabled, minimize GameHub to the Windows Tray whenever a game launches!
    if hide_to_tray_on_launch {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.hide();
        }
    }

    Ok(())
}

#[tauri::command]
fn stop_game(game_id: String, app: AppHandle, state: State<AppState>) -> Result<(), String> {
    let game = {
        let cached = state
            .last_games
            .lock()
            .map_err(|_| "Erro ao ler biblioteca".to_string())?;
        cached
            .iter()
            .find(|g| g.id == game_id)
            .cloned()
            .ok_or_else(|| format!("Jogo não encontrado: {}", game_id))?
    };

    let extra_pids: Vec<u32> = state
        .active_sessions
        .lock()
        .ok()
        .and_then(|s| s.get(&game_id).and_then(|sess| sess.direct_pid))
        .into_iter()
        .collect();

    let term_result = tracker::terminate_game_processes(&game, &extra_pids);

    // Finalize and save session playtime cleanly even if the process had just closed
    let removed_session = state
        .active_sessions
        .lock()
        .ok()
        .and_then(|mut s| s.remove(&game_id));

    let final_playtime = if let Some(sess) = removed_session {
        let remaining = sess.last_flush.elapsed().as_secs();
        if sess.accumulate_in_gamehub && remaining > 0 {
            if let Ok(mut persisted) = state.persisted.lock() {
                storage::add_tracked_playtime(&mut persisted, &game_id, remaining)
                    .map(|m| m.tracked_playtime_seconds)
                    .unwrap_or(
                        sess.base_playtime_seconds
                            .saturating_add(sess.session_added_seconds + remaining),
                    )
            } else {
                sess.base_playtime_seconds
                    .saturating_add(sess.session_added_seconds + remaining)
            }
        } else {
            sess.base_playtime_seconds
                .saturating_add(sess.session_added_seconds + remaining)
        }
    } else {
        game.playtime_seconds
    };

    if let Ok(mut cached) = state.last_games.lock() {
        if let Some(g) = cached.iter_mut().find(|x| x.id == game_id) {
            g.is_running = false;
            g.session_started_at = None;
            g.playtime_seconds = final_playtime;
        }
    }

    let _ = app.emit(
        "playtime-changed",
        PlaytimeUpdateEvent {
            game_id,
            is_running: false,
            session_started_at: None,
            playtime_seconds: final_playtime,
            play_count: game.play_count,
            last_played: Some(storage::now_unix_secs()),
        },
    );

    term_result.map(|_| ())
}

#[tauri::command]
fn open_game_folder(game_id: String, state: State<AppState>) -> Result<(), String> {
    let path = {
        let cached = state
            .last_games
            .lock()
            .map_err(|_| "Erro ao ler biblioteca".to_string())?;
        cached
            .iter()
            .find(|g| g.id == game_id)
            .and_then(|g| g.install_dir.clone())
            .ok_or_else(|| "Pasta de instalação não disponível para este jogo.".to_string())?
    };
    launcher::open_folder(&path)
}

#[tauri::command]
fn open_store_page(game_id: String, state: State<AppState>) -> Result<(), String> {
    let url = {
        let cached = state
            .last_games
            .lock()
            .map_err(|_| "Erro ao ler biblioteca".to_string())?;
        cached
            .iter()
            .find(|g| g.id == game_id)
            .and_then(|g| g.store_url.clone())
            .ok_or_else(|| "Página da loja não disponível para este jogo.".to_string())?
    };
    launcher::open_url(&url)
}

#[tauri::command]
fn toggle_favorite(game_id: String, state: State<AppState>) -> Result<bool, String> {
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    storage::toggle_favorite(&mut persisted, &game_id)
}

#[tauri::command]
fn save_custom_game(
    input: CustomGameInput,
    state: State<AppState>,
) -> Result<LibrarySnapshot, String> {
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    storage::upsert_custom_game(&mut persisted, input)?;
    let running = running_start_map(&state.active_sessions);
    let snapshot = scanners::build_library(&persisted, &running);
    if let Ok(mut cached) = state.last_games.lock() {
        *cached = snapshot.games.clone();
    }
    Ok(snapshot)
}

#[tauri::command]
fn save_game_override(
    input: GameOverrideInput,
    state: State<AppState>,
) -> Result<LibrarySnapshot, String> {
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    storage::save_game_override(&mut persisted, input)?;
    let running = running_start_map(&state.active_sessions);
    let snapshot = scanners::build_library(&persisted, &running);
    if let Ok(mut cached) = state.last_games.lock() {
        *cached = snapshot.games.clone();
    }
    Ok(snapshot)
}

#[tauri::command]
fn delete_custom_game(
    game_id: String,
    state: State<AppState>,
) -> Result<LibrarySnapshot, String> {
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    storage::delete_custom_game(&mut persisted, &game_id)?;
    let running = running_start_map(&state.active_sessions);
    let snapshot = scanners::build_library(&persisted, &running);
    if let Ok(mut cached) = state.last_games.lock() {
        *cached = snapshot.games.clone();
    }
    Ok(snapshot)
}

#[tauri::command]
fn set_game_cover(
    game_id: String,
    cover_path: Option<String>,
    state: State<AppState>,
) -> Result<LibrarySnapshot, String> {
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    storage::set_custom_cover(&mut persisted, &game_id, cover_path)?;
    let running = running_start_map(&state.active_sessions);
    let snapshot = scanners::build_library(&persisted, &running);
    if let Ok(mut cached) = state.last_games.lock() {
        *cached = snapshot.games.clone();
    }
    Ok(snapshot)
}

#[tauri::command]
async fn search_online_covers(
    query: String,
    source: String,
) -> Result<Vec<CoverCandidate>, String> {
    tauri::async_runtime::spawn_blocking(move || covers::search_online_covers(&query, &source))
        .await
        .map_err(|e| format!("Falha ao buscar capas online: {}", e))
}

#[tauri::command]
async fn download_cover_image(game_id: String, url: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || covers::download_cover_to_cache(&game_id, &url))
        .await
        .map_err(|e| format!("Falha ao baixar capa: {}", e))?
}

#[tauri::command]
fn save_settings(
    settings: AppSettings,
    state: State<AppState>,
) -> Result<AppSettings, String> {
    autostart::apply_autostart(settings.start_with_windows, settings.start_minimized)?;
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    storage::update_settings(&mut persisted, settings)
}

#[tauri::command]
async fn load_cover_image(path: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || media::read_image_as_data_uri(&path))
        .await
        .map_err(|e| format!("Erro ao carregar imagem: {}", e))?
}

#[tauri::command]
async fn pick_executable() -> Option<String> {
    tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .set_title("Selecionar executável do jogo")
            .add_filter("Executáveis", &["exe", "bat", "cmd", "lnk"])
            .add_filter("Todos os arquivos", &["*"])
            .pick_file()
            .map(|p| p.to_string_lossy().to_string())
    })
    .await
    .ok()
    .flatten()
}

#[tauri::command]
async fn pick_image_file() -> Option<String> {
    tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .set_title("Selecionar imagem de capa")
            .add_filter("Imagens", &["png", "jpg", "jpeg", "webp", "bmp"])
            .pick_file()
            .map(|p| p.to_string_lossy().to_string())
    })
    .await
    .ok()
    .flatten()
}

fn flush_all_active_sessions(state: &AppState) {
    if let Ok(mut sessions) = state.active_sessions.lock() {
        if let Ok(mut persisted) = state.persisted.lock() {
            for (game_id, sess) in sessions.iter_mut() {
                if sess.accumulate_in_gamehub {
                    let rem = sess.last_flush.elapsed().as_secs();
                    if rem > 0 {
                        let _ = storage::add_tracked_playtime(&mut persisted, game_id, rem);
                        sess.last_flush = Instant::now();
                    }
                }
            }
        }
    }
}

#[tauri::command]
fn get_app_version() -> String {
    updater::CURRENT_VERSION.to_string()
}

#[tauri::command]
async fn check_for_update() -> Result<updater::UpdateInfo, String> {
    tauri::async_runtime::spawn_blocking(updater::check_for_update)
        .await
        .map_err(|e| format!("Falha ao verificar atualizações: {}", e))?
}

#[tauri::command]
async fn install_update(
    installer_url: String,
    installer_name: Option<String>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        updater::download_and_launch_installer(&installer_url, installer_name.as_deref())
    })
    .await
    .map_err(|e| format!("Falha ao preparar atualização: {}", e))??;

    // Flush active playtime sessions and close GameHub so the NSIS installer can cleanly replace the binary
    flush_all_active_sessions(&state);
    app.exit(0);
    Ok(())
}

#[tauri::command]
fn close_app(app: AppHandle, state: State<AppState>) {
    flush_all_active_sessions(&state);
    app.exit(0);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Single-instance check (Discord-style): if GameHub is already open or in System Tray,
    // wake and focus the existing window instead of spawning a duplicate process/tray icon!
    let Some(instance_guard) = single_instance::SingleInstanceGuard::acquire_or_signal_existing()
    else {
        return;
    };

    let mut persisted = storage::load_state();
    // Sync autostart flags with real Windows Registry HKCU\...\Run state
    let (reg_enabled, reg_minimized) = autostart::read_autostart_state();
    persisted.settings.start_with_windows = reg_enabled;
    if reg_enabled {
        persisted.settings.start_minimized = reg_minimized;
    }

    let start_hidden = std::env::args().any(|a| a.eq_ignore_ascii_case("--minimized"));

    // Pre-populate last_games so background process tracking works immediately even when started --minimized
    let initial_games = scanners::build_library(&persisted, &HashMap::new()).games;

    let persisted_arc = Arc::new(Mutex::new(persisted));
    let last_games_arc = Arc::new(Mutex::new(initial_games));
    let active_sessions_arc = Arc::new(Mutex::new(HashMap::new()));

    let watcher_persisted = Arc::clone(&persisted_arc);
    let watcher_games = Arc::clone(&last_games_arc);
    let watcher_sessions = Arc::clone(&active_sessions_arc);

    tauri::Builder::default()
        .manage(AppState {
            persisted: persisted_arc,
            last_games: last_games_arc,
            active_sessions: active_sessions_arc,
        })
        .setup(move |app| {
            // Show window immediately on normal start; keep hidden in Tray when started with --minimized
            if !start_hidden {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }

            // Wake existing window out of System Tray whenever user opens GameHub again
            let wake_handle = app.handle().clone();
            instance_guard.spawn_wake_listener(move || {
                if let Some(win) = wake_handle.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.unminimize();
                    let _ = win.set_focus();
                }
            });
            // Keep the Win32 Mutex & Event handles alive for the entire lifetime of the app
            std::mem::forget(instance_guard);

            // Start continuous lightweight background watcher for all library games
            spawn_background_watcher(
                app.handle().clone(),
                watcher_persisted,
                watcher_games,
                watcher_sessions,
            );

            // Windows System Tray icon (Abrir GameHub / Sair do GameHub)
            let show_item = MenuItem::with_id(app, "show", "Abrir GameHub", true, None::<&str>)?;
            let quit_item =
                MenuItem::with_id(app, "quit", "Sair do GameHub", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("GameHub — Launcher Unificado")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.unminimize();
                            let _ = win.set_focus();
                        }
                    }
                    "quit" => {
                        flush_all_active_sessions(&app.state::<AppState>());
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.unminimize();
                            let _ = win.set_focus();
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            let _ = tray_builder.build(app);
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let close_behavior = window
                    .app_handle()
                    .state::<AppState>()
                    .persisted
                    .lock()
                    .map(|p| p.settings.close_behavior.clone())
                    .unwrap_or_else(|_| "exit".to_string());

                if close_behavior == "tray" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_library,
            compute_missing_sizes,
            launch_game,
            stop_game,
            open_game_folder,
            open_store_page,
            toggle_favorite,
            save_custom_game,
            save_game_override,
            delete_custom_game,
            set_game_cover,
            search_online_covers,
            download_cover_image,
            save_settings,
            load_cover_image,
            pick_executable,
            pick_image_file,
            get_app_version,
            check_for_update,
            install_update,
            close_app
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o GameHub");
}
