mod autostart;
mod backup;
mod catalog;
mod covers;
mod discord_rpc;
mod launcher;
mod media;
mod models;
mod net_cache;
mod portable;
mod saves;
mod scanners;
mod single_instance;
mod sizer;
mod stats;
mod storage;
mod store_search;
mod tracker;
mod uninstaller;
mod updater;

use backup::BackupSummary;
use discord_rpc::DiscordRpcClient;
use models::{
    AppSettings, CoverCandidate, CustomGameInput, DiscordRpcStatus, FreebieOffer, Game,
    GameOverrideInput, LibrarySnapshot, LibraryStatsSnapshot, PersistedData, PlaytimeUpdateEvent,
    PortableCandidate, SaveBackupRecord, StorageLocationInfo, StoreSearchResponse, WishlistInput,
    WishlistItem,
};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, State, WindowEvent};

const TRAY_ID: &str = "gamehub-main-tray";
const WATCHER_DISK_CHECKPOINT_SECS: u64 = 120;

#[derive(Debug, Clone)]
pub struct ActiveSession {
    pub started_at_unix: u64,
    pub last_flush: Instant,
    pub grace_until: Option<Instant>,
    pub direct_pid: Option<u32>,
    pub accumulate_in_gamehub: bool,
    pub is_external_session: bool,
    pub native_playtime_seconds: u64,
    pub base_external_seconds: u64,
    pub session_added_seconds: u64,
    pub play_count: u32,
}

pub struct AppState {
    persisted: Arc<Mutex<PersistedData>>,
    raw_scanned_games: Arc<Mutex<Vec<Game>>>,
    last_games: Arc<Mutex<Vec<Game>>>,
    games_version: Arc<AtomicU64>,
    active_sessions: Arc<Mutex<HashMap<String, ActiveSession>>>,
    discord_rpc: Arc<Mutex<DiscordRpcClient>>,
}

/// Fast (<1 ms) in-memory library re-hydration from cached store scan + persisted user state.
/// Strictly respects lock order (active_sessions -> persisted -> raw_scanned_games -> last_games).
fn hydrate_from_cache(state: &AppState) -> Result<LibrarySnapshot, String> {
    let running = running_start_map(&state.active_sessions);
    let persisted_clone = state
        .persisted
        .lock()
        .map_err(|_| "Erro interno ao acessar estado".to_string())?
        .clone();
    let raw_clone = state
        .raw_scanned_games
        .lock()
        .map_err(|_| "Erro interno ao acessar cache de jogos".to_string())?
        .clone();

    let snapshot = scanners::hydrate_library(&raw_clone, &persisted_clone, &running, 0);
    if let Ok(mut cached) = state.last_games.lock() {
        *cached = snapshot.games.clone();
    }
    state.games_version.fetch_add(1, Ordering::Release);
    Ok(snapshot)
}

fn running_start_map(
    sessions: &Mutex<HashMap<String, ActiveSession>>,
) -> HashMap<String, (u64, bool)> {
    sessions
        .lock()
        .map(|map| {
            map.iter()
                .map(|(k, v)| (k.clone(), (v.started_at_unix, v.is_external_session)))
                .collect()
        })
        .unwrap_or_default()
}

fn resolve_store_display_name(store_id: &str) -> String {
    if store_id.eq_ignore_ascii_case("external") {
        return "Externo".to_string();
    }
    catalog::launchers()
        .iter()
        .find(|l| l.id.eq_ignore_ascii_case(store_id))
        .map(|l| l.name.clone())
        .unwrap_or_else(|| store_id.to_string())
}

fn truncate_menu_label(s: &str, max_chars: usize) -> String {
    if s.chars().count() <= max_chars {
        s.to_string()
    } else {
        let mut out: String = s.chars().take(max_chars.saturating_sub(3)).collect();
        out.push_str("...");
        out
    }
}

fn build_tray_menu(app: &AppHandle, games: &[Game]) -> tauri::Result<Menu<tauri::Wry>> {
    let menu = Menu::new(app)?;

    let show_item = MenuItem::with_id(app, "show", "Abrir GameHub", true, None::<&str>)?;
    menu.append(&show_item)?;

    // Show currently running game(s) with quick stop
    let running: Vec<&Game> = games.iter().filter(|g| g.is_running).collect();
    if !running.is_empty() {
        let sep = PredefinedMenuItem::separator(app)?;
        menu.append(&sep)?;
        for g in running.iter().take(2) {
            let label = if g.is_external_session {
                format!("Sessao externa: {}", truncate_menu_label(&g.title, 28))
            } else {
                format!("Em execucao: {}", truncate_menu_label(&g.title, 30))
            };
            let info_item = MenuItem::with_id(
                app,
                format!("tray_info:{}", g.id),
                label,
                false,
                None::<&str>,
            )?;
            menu.append(&info_item)?;
            let stop_label = if g.is_external_session {
                format!("Parar contador: {}", truncate_menu_label(&g.title, 26))
            } else {
                format!("Parar {}", truncate_menu_label(&g.title, 28))
            };
            let stop_item = MenuItem::with_id(
                app,
                format!("tray_stop:{}", g.id),
                stop_label,
                true,
                None::<&str>,
            )?;
            menu.append(&stop_item)?;
        }
    }

    // Recent Games quick-launch (top 5 non-hidden recently played games)
    let mut recents: Vec<&Game> = games
        .iter()
        .filter(|g| !g.is_hidden && !g.is_running && g.last_played.is_some())
        .collect();
    recents.sort_by(|a, b| b.last_played.cmp(&a.last_played));

    if !recents.is_empty() {
        let sep = PredefinedMenuItem::separator(app)?;
        menu.append(&sep)?;
        let hdr = MenuItem::with_id(app, "hdr_recent", "Jogos Recentes", false, None::<&str>)?;
        menu.append(&hdr)?;

        for g in recents.into_iter().take(5) {
            let item = MenuItem::with_id(
                app,
                format!("tray_launch:{}", g.id),
                format!("Jogar: {}", truncate_menu_label(&g.title, 30)),
                true,
                None::<&str>,
            )?;
            menu.append(&item)?;
        }
    }

    let sep_end = PredefinedMenuItem::separator(app)?;
    menu.append(&sep_end)?;
    let quit_item = MenuItem::with_id(app, "quit", "Sair do GameHub", true, None::<&str>)?;
    menu.append(&quit_item)?;

    Ok(menu)
}

fn refresh_tray_menu(app: &AppHandle) {
    let games_snapshot = {
        let state = app.state::<AppState>();
        state
            .last_games
            .lock()
            .map(|g| g.clone())
            .unwrap_or_default()
    };
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        if let Ok(menu) = build_tray_menu(app, &games_snapshot) {
            let _ = tray.set_menu(Some(menu));
        }
    }
}

fn sync_discord_now(
    persisted_arc: &Arc<Mutex<PersistedData>>,
    last_games_arc: &Arc<Mutex<Vec<Game>>>,
    discord_arc: &Arc<Mutex<DiscordRpcClient>>,
) {
    let (enabled, app_id) = persisted_arc
        .lock()
        .map(|p| {
            (
                p.settings.discord_rpc_enabled,
                p.settings.discord_app_id.clone(),
            )
        })
        .unwrap_or((false, String::new()));

    let active_game: Option<(String, String, String, u64)> = last_games_arc.lock().ok().and_then(
        |games| {
            games
                .iter()
                .find(|g| g.is_running)
                .map(|g| {
                    let store_label = if g.is_external_session {
                        format!("Sessao Externa - {}", resolve_store_display_name(&g.store))
                    } else {
                        resolve_store_display_name(&g.store)
                    };
                    (
                        g.id.clone(),
                        g.title.clone(),
                        store_label,
                        g.session_started_at.unwrap_or_else(storage::now_unix_secs),
                    )
                })
        },
    );

    if let Ok(mut rpc) = discord_arc.lock() {
        match active_game {
            Some((id, title, store_name, started)) => {
                rpc.sync_activity(enabled, &app_id, Some((&id, &title, &store_name, started)));
            }
            None => {
                rpc.sync_activity(enabled, &app_id, None);
            }
        }
    }
}

fn spawn_background_watcher(
    app: AppHandle,
    persisted_arc: Arc<Mutex<PersistedData>>,
    last_games_arc: Arc<Mutex<Vec<Game>>>,
    games_version_arc: Arc<AtomicU64>,
    sessions_arc: Arc<Mutex<HashMap<String, ActiveSession>>>,
    discord_arc: Arc<Mutex<DiscordRpcClient>>,
) {
    std::thread::spawn(move || {
        let mut cached_version: u64 = u64::MAX;
        let mut cached_targets: Vec<tracker::WatchTarget> = Vec::new();
        let mut pid_cache: HashMap<u32, (String, Option<String>)> = HashMap::new();
        let mut last_discord_active_id: Option<String> = None;

        loop {
            std::thread::sleep(Duration::from_secs(3));

            let current_ver = games_version_arc.load(Ordering::Acquire);
            if current_ver != cached_version {
                if let Ok(g) = last_games_arc.lock() {
                    cached_targets = tracker::build_watch_targets(&g);
                    cached_version = current_ver;
                }
            }
            if cached_targets.is_empty() {
                continue;
            }

            let procs = tracker::snapshot_running_processes_cached(&mut pid_cache);
            let detected = tracker::match_running_targets(&cached_targets, &procs);

            let now_inst = Instant::now();
            let now_unix = storage::now_unix_secs();
            let mut events_to_emit: Vec<PlaytimeUpdateEvent> = Vec::new();
            let mut ended_ids: Vec<String> = Vec::new();
            let mut updated_running_states: Vec<(String, bool, bool, Option<u64>, u64, u64, u64)> =
                Vec::new();
            let mut tray_needs_refresh = false;
            // Collect persistence deltas while holding active_sessions, then apply & save WITHOUT holding active_sessions!
            let mut pending_ext_deltas: Vec<(String, u64)> = Vec::new();
            let mut pending_tracked_deltas: Vec<(String, u64)> = Vec::new();
            let mut pending_native_deltas: Vec<(String, u64)> = Vec::new();
            let mut pending_finished_sessions: Vec<(String, u64, u64)> = Vec::new();

            if let Ok(mut sessions) = sessions_arc.lock() {
                // 1. Detect games launched EXTERNALLY (outside GameHub) that match our library
                let new_ids: Vec<String> = detected
                    .keys()
                    .filter(|gid| !sessions.contains_key(*gid))
                    .cloned()
                    .collect();

                if !new_ids.is_empty() {
                    if let Ok(games_guard) = last_games_arc.lock() {
                        for game_id in new_ids {
                            if let Some(game) = games_guard.iter().find(|g| g.id == game_id) {
                                let accumulate =
                                    game.playtime_source == "gamehub" || game.is_manual;
                                let session = ActiveSession {
                                    started_at_unix: now_unix,
                                    last_flush: now_inst,
                                    grace_until: None,
                                    direct_pid: detected
                                        .get(&game_id)
                                        .and_then(|v| v.first().copied()),
                                    accumulate_in_gamehub: accumulate,
                                    is_external_session: false,
                                    native_playtime_seconds: game.native_playtime_seconds,
                                    base_external_seconds: game.external_playtime_seconds,
                                    session_added_seconds: 0,
                                    play_count: game.play_count,
                                };
                                sessions.insert(game_id.clone(), session);
                                tray_needs_refresh = true;
                                updated_running_states.push((
                                    game_id.clone(),
                                    true,
                                    false,
                                    Some(now_unix),
                                    game.playtime_seconds,
                                    game.native_playtime_seconds,
                                    game.external_playtime_seconds,
                                ));
                                events_to_emit.push(PlaytimeUpdateEvent {
                                    game_id,
                                    is_running: true,
                                    is_external_session: false,
                                    session_started_at: Some(now_unix),
                                    playtime_seconds: game.playtime_seconds,
                                    native_playtime_seconds: game.native_playtime_seconds,
                                    external_playtime_seconds: game.external_playtime_seconds,
                                    play_count: game.play_count,
                                    last_played: Some(now_unix),
                                });
                            }
                        }
                    }
                }

                // 2. Checkpoint running games (every 120s to protect OneDrive from thrashing) or finalize exited games
                for (game_id, session) in sessions.iter_mut() {
                    if session.is_external_session {
                        let since_flush = session.last_flush.elapsed().as_secs();
                        if since_flush >= WATCHER_DISK_CHECKPOINT_SECS {
                            session.session_added_seconds =
                                session.session_added_seconds.saturating_add(since_flush);
                            session.last_flush = now_inst;
                            pending_ext_deltas.push((game_id.clone(), since_flush));

                            let new_ext = session
                                .base_external_seconds
                                .saturating_add(session.session_added_seconds);
                            let new_total =
                                session.native_playtime_seconds.saturating_add(new_ext);
                            updated_running_states.push((
                                game_id.clone(),
                                true,
                                true,
                                Some(session.started_at_unix),
                                new_total,
                                session.native_playtime_seconds,
                                new_ext,
                            ));
                            events_to_emit.push(PlaytimeUpdateEvent {
                                game_id: game_id.clone(),
                                is_running: true,
                                is_external_session: true,
                                session_started_at: Some(session.started_at_unix),
                                playtime_seconds: new_total,
                                native_playtime_seconds: session.native_playtime_seconds,
                                external_playtime_seconds: new_ext,
                                play_count: session.play_count,
                                last_played: Some(now_unix),
                            });
                        }
                        continue;
                    }

                    let is_detected = detected.contains_key(game_id);
                    let in_grace = session
                        .grace_until
                        .map(|deadline| now_inst < deadline)
                        .unwrap_or(false);

                    if is_detected {
                        session.grace_until = None;
                        if let Some(pids) = detected.get(game_id) {
                            if let Some(&first_pid) = pids.first() {
                                session.direct_pid = Some(first_pid);
                            }
                        }

                        let since_flush = session.last_flush.elapsed().as_secs();
                        if since_flush >= WATCHER_DISK_CHECKPOINT_SECS {
                            session.session_added_seconds =
                                session.session_added_seconds.saturating_add(since_flush);
                            session.last_flush = now_inst;

                            if session.accumulate_in_gamehub {
                                pending_tracked_deltas.push((game_id.clone(), since_flush));
                            } else {
                                pending_native_deltas.push((game_id.clone(), since_flush));
                            }

                            let new_native = session
                                .native_playtime_seconds
                                .saturating_add(session.session_added_seconds);
                            let new_total =
                                new_native.saturating_add(session.base_external_seconds);
                            updated_running_states.push((
                                game_id.clone(),
                                true,
                                false,
                                Some(session.started_at_unix),
                                new_total,
                                new_native,
                                session.base_external_seconds,
                            ));
                            events_to_emit.push(PlaytimeUpdateEvent {
                                game_id: game_id.clone(),
                                is_running: true,
                                is_external_session: false,
                                session_started_at: Some(session.started_at_unix),
                                playtime_seconds: new_total,
                                native_playtime_seconds: new_native,
                                external_playtime_seconds: session.base_external_seconds,
                                play_count: session.play_count,
                                last_played: Some(now_unix),
                            });
                        }
                    } else if !in_grace {
                        let remaining = session.last_flush.elapsed().as_secs();
                        if remaining > 0 {
                            session.session_added_seconds =
                                session.session_added_seconds.saturating_add(remaining);
                        }

                        let total_session_secs = now_unix.saturating_sub(session.started_at_unix);
                        pending_finished_sessions.push((
                            game_id.clone(),
                            session.started_at_unix,
                            total_session_secs,
                        ));
                        if session.accumulate_in_gamehub && remaining > 0 {
                            pending_tracked_deltas.push((game_id.clone(), remaining));
                        } else if !session.accumulate_in_gamehub && remaining > 0 {
                            pending_native_deltas.push((game_id.clone(), remaining));
                        }

                        let final_native = session
                            .native_playtime_seconds
                            .saturating_add(session.session_added_seconds);
                        let final_total =
                            final_native.saturating_add(session.base_external_seconds);
                        tray_needs_refresh = true;
                        updated_running_states.push((
                            game_id.clone(),
                            false,
                            false,
                            None,
                            final_total,
                            final_native,
                            session.base_external_seconds,
                        ));
                        events_to_emit.push(PlaytimeUpdateEvent {
                            game_id: game_id.clone(),
                            is_running: false,
                            is_external_session: false,
                            session_started_at: None,
                            playtime_seconds: final_total,
                            native_playtime_seconds: final_native,
                            external_playtime_seconds: session.base_external_seconds,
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

            // Persist all playtime/session updates in a SINGLE atomic write outside active_sessions lock!
            let has_persist_work = !pending_ext_deltas.is_empty()
                || !pending_tracked_deltas.is_empty()
                || !pending_native_deltas.is_empty()
                || !pending_finished_sessions.is_empty();
            if has_persist_work {
                let snapshot_to_write = if let Ok(mut persisted) = persisted_arc.lock() {
                    for (gid, delta) in pending_ext_deltas {
                        storage::add_external_session_playtime_no_save(&mut persisted, &gid, delta);
                    }
                    for (gid, delta) in pending_tracked_deltas {
                        storage::add_tracked_playtime_no_save(&mut persisted, &gid, delta);
                    }
                    for (gid, delta) in pending_native_deltas {
                        storage::add_native_delta_no_save(&mut persisted, &gid, delta);
                    }
                    for (gid, started, dur) in pending_finished_sessions {
                        storage::record_play_session_no_save(&mut persisted, &gid, started, dur);
                    }
                    Some(persisted.clone())
                } else {
                    None
                };
                if let Some(data) = snapshot_to_write {
                    let _ = storage::save_state(&data);
                }
            }

            if !updated_running_states.is_empty() {
                if let Ok(mut cached) = last_games_arc.lock() {
                    for (id, running, is_ext, started_at, total_pt, native_pt, ext_pt) in
                        updated_running_states
                    {
                        if let Some(g) = cached.iter_mut().find(|x| x.id == id) {
                            g.is_running = running;
                            g.is_external_session = is_ext;
                            g.session_started_at = started_at;
                            g.playtime_seconds = total_pt;
                            g.native_playtime_seconds = native_pt;
                            g.external_playtime_seconds = ext_pt;
                        }
                    }
                }
            }

            for ev in events_to_emit {
                let _ = app.emit("playtime-changed", ev);
            }

            // Dispatch auto-backup saves on a detached thread so ZIP compression never stalls the watcher!
            if !ended_ids.is_empty() {
                let app_b = app.clone();
                let pers_b = Arc::clone(&persisted_arc);
                let games_b = Arc::clone(&last_games_arc);
                std::thread::spawn(move || {
                    for game_id in &ended_ids {
                        trigger_auto_save_backup(&app_b, &pers_b, &games_b, game_id);
                    }
                });
            }

            if tray_needs_refresh {
                refresh_tray_menu(&app);
            }

            // Only sync Discord RPC when enabled or active game changed
            let current_active_id = last_games_arc
                .lock()
                .ok()
                .and_then(|g| g.iter().find(|x| x.is_running).map(|x| x.id.clone()));
            let rpc_enabled = persisted_arc
                .lock()
                .map(|p| p.settings.discord_rpc_enabled)
                .unwrap_or(false);
            if rpc_enabled || current_active_id != last_discord_active_id {
                last_discord_active_id = current_active_id;
                sync_discord_now(&persisted_arc, &last_games_arc, &discord_arc);
            }
        }
    });
}

fn trigger_auto_save_backup(
    app: &AppHandle,
    persisted_arc: &Arc<Mutex<PersistedData>>,
    last_games_arc: &Arc<Mutex<Vec<Game>>>,
    game_id: &str,
) {
    let save_dir_opt = persisted_arc
        .lock()
        .ok()
        .and_then(|p| {
            p.game_meta.get(game_id).and_then(|m| {
                if m.auto_backup_saves {
                    m.save_dir.clone()
                } else {
                    None
                }
            })
        });

    let Some(save_dir) = save_dir_opt else {
        return;
    };

    let game_title = last_games_arc
        .lock()
        .ok()
        .and_then(|games| {
            games
                .iter()
                .find(|g| g.id == game_id)
                .map(|g| g.title.clone())
        })
        .unwrap_or_else(|| game_id.to_string());

    if let Ok(rec) = saves::backup_game_saves(game_id, &save_dir) {
        if let Ok(mut persisted) = persisted_arc.lock() {
            let _ = storage::record_save_backup_time(&mut persisted, game_id, rec.created_at);
        }
        if let Ok(mut cached) = last_games_arc.lock() {
            if let Some(g) = cached.iter_mut().find(|x| x.id == game_id) {
                g.last_save_backup_at = Some(rec.created_at);
            }
        }
        let _ = app.emit(
            "saves-backed-up",
            serde_json::json!({
                "game_id": game_id,
                "title": game_title,
                "created_at": rec.created_at,
                "file_count": rec.file_count
            }),
        );
    }
}

fn launch_game_internal(game_id: &str, app: &AppHandle, state: &AppState) -> Result<(), String> {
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
            match storage::record_launch(&mut persisted, game_id) {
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
        sessions.entry(game_id.to_string()).or_insert(ActiveSession {
            started_at_unix: now_unix,
            last_flush: now_inst,
            grace_until: Some(now_inst + Duration::from_secs(45)),
            direct_pid,
            accumulate_in_gamehub: accumulate,
            is_external_session: false,
            native_playtime_seconds: game.native_playtime_seconds,
            base_external_seconds: game.external_playtime_seconds,
            session_added_seconds: 0,
            play_count,
        });
    }

    if let Ok(mut cached) = state.last_games.lock() {
        if let Some(g) = cached.iter_mut().find(|x| x.id == game_id) {
            g.is_running = true;
            g.is_external_session = false;
            g.session_started_at = Some(now_unix);
            g.play_count = play_count;
            g.last_played = last_played;
        }
    }

    let _ = app.emit(
        "playtime-changed",
        PlaytimeUpdateEvent {
            game_id: game_id.to_string(),
            is_running: true,
            is_external_session: false,
            session_started_at: Some(now_unix),
            playtime_seconds: game.playtime_seconds,
            native_playtime_seconds: game.native_playtime_seconds,
            external_playtime_seconds: game.external_playtime_seconds,
            play_count,
            last_played,
        },
    );

    refresh_tray_menu(app);

    if hide_to_tray_on_launch {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.hide();
        }
    }

    Ok(())
}

fn start_external_session_internal(
    game_id: &str,
    app: &AppHandle,
    state: &AppState,
) -> Result<(), String> {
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

    if let Ok(sessions) = state.active_sessions.lock() {
        if sessions.contains_key(game_id) {
            return Err("Este jogo já possui uma sessão em andamento.".to_string());
        }
    }

    let (play_count, last_played) = if let Ok(mut persisted) = state.persisted.lock() {
        match storage::record_launch(&mut persisted, game_id) {
            Ok(meta) => (meta.play_count, meta.last_played),
            Err(_) => (game.play_count + 1, Some(storage::now_unix_secs())),
        }
    } else {
        (game.play_count + 1, Some(storage::now_unix_secs()))
    };

    let now_unix = storage::now_unix_secs();
    let now_inst = Instant::now();

    if let Ok(mut sessions) = state.active_sessions.lock() {
        sessions.insert(
            game_id.to_string(),
            ActiveSession {
                started_at_unix: now_unix,
                last_flush: now_inst,
                grace_until: None,
                direct_pid: None,
                accumulate_in_gamehub: false,
                is_external_session: true,
                native_playtime_seconds: game.native_playtime_seconds,
                base_external_seconds: game.external_playtime_seconds,
                session_added_seconds: 0,
                play_count,
            },
        );
    }

    if let Ok(mut cached) = state.last_games.lock() {
        if let Some(g) = cached.iter_mut().find(|x| x.id == game_id) {
            g.is_running = true;
            g.is_external_session = true;
            g.session_started_at = Some(now_unix);
            g.play_count = play_count;
            g.last_played = last_played;
        }
    }

    let _ = app.emit(
        "playtime-changed",
        PlaytimeUpdateEvent {
            game_id: game_id.to_string(),
            is_running: true,
            is_external_session: true,
            session_started_at: Some(now_unix),
            playtime_seconds: game.playtime_seconds,
            native_playtime_seconds: game.native_playtime_seconds,
            external_playtime_seconds: game.external_playtime_seconds,
            play_count,
            last_played,
        },
    );

    refresh_tray_menu(app);
    Ok(())
}

fn stop_game_internal(game_id: &str, app: &AppHandle, state: &AppState) -> Result<(), String> {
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

    let (is_external_sess, extra_pids): (bool, Vec<u32>) = state
        .active_sessions
        .lock()
        .ok()
        .and_then(|s| {
            s.get(game_id)
                .map(|sess| (sess.is_external_session, sess.direct_pid.into_iter().collect()))
        })
        .unwrap_or((game.is_external_session, Vec::new()));

    // Only attempt to terminate Windows OS processes for real PC game sessions (not manual external timers!)
    let term_result = if is_external_sess {
        Ok(0)
    } else {
        tracker::terminate_game_processes(&game, &extra_pids)
    };

    let removed_session = state
        .active_sessions
        .lock()
        .ok()
        .and_then(|mut s| s.remove(game_id));

    let now_unix = storage::now_unix_secs();
    let (final_native, final_external) = if let Some(sess) = removed_session {
        let remaining = sess.last_flush.elapsed().as_secs();
        let total_session_secs = now_unix.saturating_sub(sess.started_at_unix);
        if let Ok(mut persisted) = state.persisted.lock() {
            let _ = storage::record_play_session(
                &mut persisted,
                game_id,
                sess.started_at_unix,
                total_session_secs,
            );
            if sess.is_external_session {
                let final_ext = if remaining > 0 {
                    storage::add_external_session_playtime(&mut persisted, game_id, remaining)
                        .map(|m| m.external_session_seconds)
                        .unwrap_or(
                            sess.base_external_seconds
                                .saturating_add(sess.session_added_seconds + remaining),
                        )
                } else {
                    persisted
                        .game_meta
                        .get(game_id)
                        .map(|m| m.external_session_seconds)
                        .unwrap_or(
                            sess.base_external_seconds
                                .saturating_add(sess.session_added_seconds),
                        )
                };
                (sess.native_playtime_seconds, final_ext)
            } else {
                let final_nat = if sess.accumulate_in_gamehub && remaining > 0 {
                    storage::add_tracked_playtime(&mut persisted, game_id, remaining)
                        .map(|m| m.tracked_playtime_seconds)
                        .unwrap_or(
                            sess.native_playtime_seconds
                                .saturating_add(sess.session_added_seconds + remaining),
                        )
                } else {
                    if !sess.accumulate_in_gamehub && remaining > 0 {
                        let _ = storage::add_native_delta(&mut persisted, game_id, remaining);
                    }
                    sess.native_playtime_seconds
                        .saturating_add(sess.session_added_seconds + remaining)
                };
                (final_nat, sess.base_external_seconds)
            }
        } else if sess.is_external_session {
            (
                sess.native_playtime_seconds,
                sess.base_external_seconds
                    .saturating_add(sess.session_added_seconds + remaining),
            )
        } else {
            (
                sess.native_playtime_seconds
                    .saturating_add(sess.session_added_seconds + remaining),
                sess.base_external_seconds,
            )
        }
    } else {
        (game.native_playtime_seconds, game.external_playtime_seconds)
    };

    let final_playtime = final_native.saturating_add(final_external);

    if let Ok(mut cached) = state.last_games.lock() {
        if let Some(g) = cached.iter_mut().find(|x| x.id == game_id) {
            g.is_running = false;
            g.is_external_session = false;
            g.session_started_at = None;
            g.native_playtime_seconds = final_native;
            g.external_playtime_seconds = final_external;
            g.playtime_seconds = final_playtime;
        }
    }

    let _ = app.emit(
        "playtime-changed",
        PlaytimeUpdateEvent {
            game_id: game_id.to_string(),
            is_running: false,
            is_external_session: false,
            session_started_at: None,
            playtime_seconds: final_playtime,
            native_playtime_seconds: final_native,
            external_playtime_seconds: final_external,
            play_count: game.play_count,
            last_played: Some(now_unix),
        },
    );

    refresh_tray_menu(app);
    if !is_external_sess {
        let app_b = app.clone();
        let pers_b = Arc::clone(&state.persisted);
        let games_b = Arc::clone(&state.last_games);
        let gid_b = game_id.to_string();
        std::thread::spawn(move || {
            trigger_auto_save_backup(&app_b, &pers_b, &games_b, &gid_b);
        });
    }
    term_result.map(|_| ())
}

#[tauri::command]
async fn get_library(app: AppHandle, state: State<'_, AppState>) -> Result<LibrarySnapshot, String> {
    let mut running_map = running_start_map(&state.active_sessions);
    let persisted_clone = {
        let persisted = state
            .persisted
            .lock()
            .map_err(|_| "Erro interno ao acessar estado".to_string())?;
        persisted.clone()
    };

    let (raw_games, mut snapshot, newly_detected) = tauri::async_runtime::spawn_blocking(move || {
        let started = Instant::now();
        let raw = scanners::scan_installed_stores();
        let mut snap = scanners::hydrate_library(
            &raw,
            &persisted_clone,
            &running_map,
            started.elapsed().as_millis() as u64,
        );
        let procs = tracker::snapshot_running_processes();
        let detected = tracker::match_running_games(&snap.games, &procs);
        let now_unix = storage::now_unix_secs();
        let mut added = Vec::new();
        for g in &mut snap.games {
            if detected.contains_key(&g.id) && !g.is_running {
                g.is_running = true;
                g.is_external_session = false;
                g.session_started_at = Some(now_unix);
                running_map.insert(g.id.clone(), (now_unix, false));
                added.push((
                    g.id.clone(),
                    now_unix,
                    detected.get(&g.id).and_then(|v| v.first().copied()),
                    g.playtime_source == "gamehub" || g.is_manual,
                    g.native_playtime_seconds,
                    g.external_playtime_seconds,
                    g.play_count,
                ));
            }
        }
        (raw, snap, added)
    })
    .await
    .map_err(|e| format!("Falha ao escanear biblioteca: {}", e))?;

    if !newly_detected.is_empty() {
        if let Ok(mut sessions) = state.active_sessions.lock() {
            let now_inst = Instant::now();
            for (id, started_unix, pid, accum, native_pt, ext_pt, plays) in newly_detected {
                sessions.entry(id).or_insert(ActiveSession {
                    started_at_unix: started_unix,
                    last_flush: now_inst,
                    grace_until: None,
                    direct_pid: pid,
                    accumulate_in_gamehub: accum,
                    is_external_session: false,
                    native_playtime_seconds: native_pt,
                    base_external_seconds: ext_pt,
                    session_added_seconds: 0,
                    play_count: plays,
                });
            }
        }
    }

    let canonical = running_start_map(&state.active_sessions);
    for g in &mut snapshot.games {
        if let Some(&(ts, is_ext)) = canonical.get(&g.id) {
            g.is_running = true;
            g.is_external_session = is_ext;
            g.session_started_at = Some(ts);
        }
    }

    // Persist newly discovered authoritative Steam/Epic playtimes so hours survive Epic v2 cache deletion!
    if let Ok(mut persisted) = state.persisted.lock() {
        storage::sync_cached_native_playtimes(&mut persisted, &raw_games);
    }

    if let Ok(mut raw_cache) = state.raw_scanned_games.lock() {
        *raw_cache = raw_games;
    }
    if let Ok(mut cached) = state.last_games.lock() {
        *cached = snapshot.games.clone();
    }
    state.games_version.fetch_add(1, Ordering::Release);

    refresh_tray_menu(&app);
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
    launch_game_internal(&game_id, &app, &state)
}

#[tauri::command]
fn start_external_session(
    game_id: String,
    app: AppHandle,
    state: State<AppState>,
) -> Result<(), String> {
    start_external_session_internal(&game_id, &app, &state)
}

#[tauri::command]
fn stop_game(game_id: String, app: AppHandle, state: State<AppState>) -> Result<(), String> {
    stop_game_internal(&game_id, &app, &state)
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
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !trimmed.starts_with("https://") && !trimmed.starts_with("http://") {
        return Err("URL inválida.".to_string());
    }
    launcher::open_url(trimmed)
}

#[tauri::command]
async fn search_store_offers(query: String) -> Result<StoreSearchResponse, String> {
    tauri::async_runtime::spawn_blocking(move || store_search::search_all_stores(&query))
        .await
        .map_err(|e| format!("Falha ao pesquisar ofertas nas lojas: {}", e))
}

#[tauri::command]
async fn get_free_games() -> Result<Vec<FreebieOffer>, String> {
    tauri::async_runtime::spawn_blocking(store_search::fetch_free_games)
        .await
        .map_err(|e| format!("Falha ao consultar jogos grátis: {}", e))
}

#[tauri::command]
fn add_wishlist_item(
    input: WishlistInput,
    state: State<AppState>,
) -> Result<Vec<WishlistItem>, String> {
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    storage::upsert_wishlist_item(&mut persisted, input)
}

#[tauri::command]
fn update_wishlist_target(
    id: String,
    target_price_cents: Option<u64>,
    state: State<AppState>,
) -> Result<Vec<WishlistItem>, String> {
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    storage::update_wishlist_target(&mut persisted, &id, target_price_cents)
}

#[tauri::command]
fn remove_wishlist_item(id: String, state: State<AppState>) -> Result<Vec<WishlistItem>, String> {
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    storage::remove_wishlist_item(&mut persisted, &id)
}

#[tauri::command]
async fn check_wishlist_prices(state: State<'_, AppState>) -> Result<Vec<WishlistItem>, String> {
    let items = state
        .persisted
        .lock()
        .map(|p| p.wishlist.clone())
        .map_err(|_| "Erro ao acessar Lista de Desejos".to_string())?;
    if items.is_empty() {
        return Ok(Vec::new());
    }

    let checked = tauri::async_runtime::spawn_blocking(move || {
        store_search::check_wishlist_prices(items)
    })
    .await
    .map_err(|e| format!("Falha ao verificar preços da Lista de Desejos: {}", e))?;

    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao salvar Lista de Desejos".to_string())?;
    storage::replace_wishlist(&mut persisted, checked)
}

#[tauri::command]
fn set_game_playtime(
    game_id: String,
    base_seconds: Option<u64>,
    external_seconds: Option<u64>,
    state: State<AppState>,
) -> Result<(u64, u64, u64), String> {
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    let (saved_base, saved_ext) =
        storage::set_manual_playtime(&mut persisted, &game_id, base_seconds, external_seconds)?;
    let mut final_native = saved_base;
    let mut final_total = saved_base.saturating_add(saved_ext);
    if let Ok(mut cached) = state.last_games.lock() {
        if let Some(g) = cached.iter_mut().find(|x| x.id == game_id) {
            if base_seconds.is_some() {
                g.native_playtime_seconds = saved_base;
                g.playtime_source = "gamehub".to_string();
            }
            final_native = g.native_playtime_seconds;
            if external_seconds.is_some() {
                g.external_playtime_seconds = saved_ext;
            }
            final_total = g
                .native_playtime_seconds
                .saturating_add(g.external_playtime_seconds);
            g.playtime_seconds = final_total;
        }
    }
    Ok((final_total, final_native, saved_ext))
}

#[tauri::command]
fn set_game_save_config(
    game_id: String,
    save_dir: Option<String>,
    auto_backup: bool,
    state: State<AppState>,
) -> Result<LibrarySnapshot, String> {
    {
        let mut persisted = state
            .persisted
            .lock()
            .map_err(|_| "Erro ao acessar estado".to_string())?;
        storage::set_game_save_config(&mut persisted, &game_id, save_dir, auto_backup)?;
    }
    hydrate_from_cache(&state)
}

#[tauri::command]
async fn backup_game_saves(
    game_id: String,
    state: State<'_, AppState>,
) -> Result<SaveBackupRecord, String> {
    let save_dir = state
        .persisted
        .lock()
        .ok()
        .and_then(|p| p.game_meta.get(&game_id).and_then(|m| m.save_dir.clone()))
        .ok_or_else(|| "Configure primeiro a pasta de saves deste jogo.".to_string())?;

    let gid_clone = game_id.clone();
    let rec = tauri::async_runtime::spawn_blocking(move || {
        saves::backup_game_saves(&gid_clone, &save_dir)
    })
    .await
    .map_err(|e| format!("Falha ao fazer backup de saves: {}", e))??;

    if let Ok(mut persisted) = state.persisted.lock() {
        let _ = storage::record_save_backup_time(&mut persisted, &game_id, rec.created_at);
    }
    if let Ok(mut cached) = state.last_games.lock() {
        if let Some(g) = cached.iter_mut().find(|x| x.id == game_id) {
            g.last_save_backup_at = Some(rec.created_at);
        }
    }

    Ok(rec)
}

#[tauri::command]
fn list_game_save_backups(game_id: String) -> Vec<SaveBackupRecord> {
    saves::list_game_save_backups(&game_id)
}

#[tauri::command]
async fn restore_game_save_backup(
    game_id: String,
    filename: String,
    state: State<'_, AppState>,
) -> Result<usize, String> {
    let save_dir = state
        .persisted
        .lock()
        .ok()
        .and_then(|p| p.game_meta.get(&game_id).and_then(|m| m.save_dir.clone()))
        .ok_or_else(|| "Configure primeiro a pasta de saves deste jogo.".to_string())?;

    tauri::async_runtime::spawn_blocking(move || {
        saves::restore_game_save_backup(&game_id, &filename, &save_dir)
    })
    .await
    .map_err(|e| format!("Falha ao restaurar saves: {}", e))?
}

#[tauri::command]
fn uninstall_game(game_id: String, state: State<AppState>) -> Result<String, String> {
    let game = state
        .last_games
        .lock()
        .map_err(|_| "Erro ao ler biblioteca".to_string())?
        .iter()
        .find(|g| g.id == game_id)
        .cloned()
        .ok_or_else(|| "Jogo não encontrado.".to_string())?;

    uninstaller::uninstall_game(&game)
}

#[tauri::command]
fn open_store_offer(
    launcher_uri: Option<String>,
    web_url: String,
    prefer_launcher: bool,
) -> Result<String, String> {
    if prefer_launcher {
        if let Some(uri) = launcher_uri.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            if launcher::open_url(uri).is_ok() {
                return Ok("launcher".to_string());
            }
        }
    }
    let clean_web = web_url.trim();
    if !clean_web.starts_with("https://") && !clean_web.starts_with("http://") {
        return Err("URL da loja inválida.".to_string());
    }
    launcher::open_url(clean_web)?;
    Ok("web".to_string())
}

#[tauri::command]
fn toggle_favorite(game_id: String, state: State<AppState>) -> Result<bool, String> {
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    let val = storage::toggle_favorite(&mut persisted, &game_id)?;
    if let Ok(mut cached) = state.last_games.lock() {
        if let Some(g) = cached.iter_mut().find(|x| x.id == game_id) {
            g.is_favorite = val;
        }
    }
    Ok(val)
}

#[tauri::command]
fn toggle_hidden(
    game_id: String,
    app: AppHandle,
    state: State<AppState>,
) -> Result<LibrarySnapshot, String> {
    {
        let mut persisted = state
            .persisted
            .lock()
            .map_err(|_| "Erro ao acessar estado".to_string())?;
        storage::toggle_hidden(&mut persisted, &game_id)?;
    }
    let snapshot = hydrate_from_cache(&state)?;
    refresh_tray_menu(&app);
    Ok(snapshot)
}

#[tauri::command]
fn set_game_status(
    game_id: String,
    status: String,
    state: State<AppState>,
) -> Result<String, String> {
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    let saved = storage::set_game_status(&mut persisted, &game_id, &status)?;
    if let Ok(mut cached) = state.last_games.lock() {
        if let Some(g) = cached.iter_mut().find(|x| x.id == game_id) {
            g.status = saved.clone();
        }
    }
    Ok(saved)
}

#[tauri::command]
fn set_game_tags(
    game_id: String,
    tags: Vec<String>,
    state: State<AppState>,
) -> Result<LibrarySnapshot, String> {
    {
        let mut persisted = state
            .persisted
            .lock()
            .map_err(|_| "Erro ao acessar estado".to_string())?;
        storage::set_game_tags(&mut persisted, &game_id, tags)?;
    }
    hydrate_from_cache(&state)
}

#[tauri::command]
fn create_collection(name: String, state: State<AppState>) -> Result<Vec<String>, String> {
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    storage::create_collection(&mut persisted, &name)
}

#[tauri::command]
fn delete_collection(name: String, state: State<AppState>) -> Result<LibrarySnapshot, String> {
    {
        let mut persisted = state
            .persisted
            .lock()
            .map_err(|_| "Erro ao acessar estado".to_string())?;
        storage::delete_collection(&mut persisted, &name)?;
    }
    hydrate_from_cache(&state)
}

#[tauri::command]
fn save_custom_game(
    input: CustomGameInput,
    app: AppHandle,
    state: State<AppState>,
) -> Result<LibrarySnapshot, String> {
    {
        let mut persisted = state
            .persisted
            .lock()
            .map_err(|_| "Erro ao acessar estado".to_string())?;
        storage::upsert_custom_game(&mut persisted, input)?;
    }
    let snapshot = hydrate_from_cache(&state)?;
    refresh_tray_menu(&app);
    Ok(snapshot)
}

#[tauri::command]
fn save_game_override(
    input: GameOverrideInput,
    state: State<AppState>,
) -> Result<LibrarySnapshot, String> {
    {
        let mut persisted = state
            .persisted
            .lock()
            .map_err(|_| "Erro ao acessar estado".to_string())?;
        storage::save_game_override(&mut persisted, input)?;
    }
    hydrate_from_cache(&state)
}

#[tauri::command]
fn delete_custom_game(
    game_id: String,
    app: AppHandle,
    state: State<AppState>,
) -> Result<LibrarySnapshot, String> {
    {
        let mut persisted = state
            .persisted
            .lock()
            .map_err(|_| "Erro ao acessar estado".to_string())?;
        storage::delete_custom_game(&mut persisted, &game_id)?;
    }
    let snapshot = hydrate_from_cache(&state)?;
    refresh_tray_menu(&app);
    Ok(snapshot)
}

#[tauri::command]
fn set_game_cover(
    game_id: String,
    cover_path: Option<String>,
    state: State<AppState>,
) -> Result<LibrarySnapshot, String> {
    {
        let mut persisted = state
            .persisted
            .lock()
            .map_err(|_| "Erro ao acessar estado".to_string())?;
        storage::set_custom_cover(&mut persisted, &game_id, cover_path)?;
    }
    hydrate_from_cache(&state)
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
    let saved = {
        let mut persisted = state
            .persisted
            .lock()
            .map_err(|_| "Erro ao acessar estado".to_string())?;
        storage::update_settings(&mut persisted, settings)?
    };
    sync_discord_now(&state.persisted, &state.last_games, &state.discord_rpc);
    Ok(saved)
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

#[tauri::command]
async fn pick_folder() -> Option<String> {
    tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .set_title("Selecionar pasta de jogos portáteis")
            .pick_folder()
            .map(|p| p.to_string_lossy().to_string())
    })
    .await
    .ok()
    .flatten()
}

#[tauri::command]
fn add_portable_folder(folder: String, state: State<AppState>) -> Result<Vec<String>, String> {
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    storage::add_portable_folder(&mut persisted, &folder)
}

#[tauri::command]
fn remove_portable_folder(folder: String, state: State<AppState>) -> Result<Vec<String>, String> {
    let mut persisted = state
        .persisted
        .lock()
        .map_err(|_| "Erro ao acessar estado".to_string())?;
    storage::remove_portable_folder(&mut persisted, &folder)
}

#[tauri::command]
async fn scan_portable_folders(
    state: State<'_, AppState>,
) -> Result<Vec<PortableCandidate>, String> {
    let folders = state
        .persisted
        .lock()
        .map(|p| p.portable_folders.clone())
        .map_err(|_| "Erro ao ler pastas portáteis".to_string())?;
    let existing_games = state
        .last_games
        .lock()
        .map(|g| g.clone())
        .map_err(|_| "Erro ao ler biblioteca".to_string())?;

    tauri::async_runtime::spawn_blocking(move || {
        portable::scan_portable_folders(&folders, &existing_games)
    })
    .await
    .map_err(|e| format!("Falha ao escanear pastas portáteis: {}", e))
}

#[tauri::command]
fn import_portable_games(
    items: Vec<CustomGameInput>,
    app: AppHandle,
    state: State<AppState>,
) -> Result<LibrarySnapshot, String> {
    {
        let mut persisted = state
            .persisted
            .lock()
            .map_err(|_| "Erro ao acessar estado".to_string())?;
        let mut added_any = false;
        for item in items {
            if storage::upsert_custom_game_no_save(&mut persisted, item).is_ok() {
                added_any = true;
            }
        }
        if added_any {
            storage::save_state(&persisted)?;
        }
    }
    let snapshot = hydrate_from_cache(&state)?;
    refresh_tray_menu(&app);
    Ok(snapshot)
}

#[tauri::command]
async fn get_library_stats(
    tz_offset_minutes: i32,
    state: State<'_, AppState>,
) -> Result<LibraryStatsSnapshot, String> {
    let games = state
        .last_games
        .lock()
        .map(|g| g.clone())
        .map_err(|_| "Erro ao ler biblioteca".to_string())?;
    let persisted = state
        .persisted
        .lock()
        .map(|p| p.clone())
        .map_err(|_| "Erro ao ler estado".to_string())?;

    tauri::async_runtime::spawn_blocking(move || {
        stats::build_stats_snapshot(&games, &persisted, tz_offset_minutes)
    })
    .await
    .map_err(|e| format!("Falha ao calcular estatísticas: {}", e))
}

#[tauri::command]
fn get_storage_info() -> StorageLocationInfo {
    storage::get_storage_info()
}

#[tauri::command]
fn set_storage_mode(
    mode: String,
    state: State<AppState>,
) -> Result<LibrarySnapshot, String> {
    {
        let mut persisted = state
            .persisted
            .lock()
            .map_err(|_| "Erro ao acessar estado".to_string())?;
        storage::switch_storage_mode(&mut persisted, &mode)?;
    }
    hydrate_from_cache(&state)
}

#[tauri::command]
fn open_data_folder() -> Result<(), String> {
    let dir = storage::data_dir();
    launcher::open_folder(&dir.to_string_lossy())
}

#[tauri::command]
async fn export_backup_zip(state: State<'_, AppState>) -> Result<Option<BackupSummary>, String> {
    let dest = tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .set_title("Exportar Backup do GameHub (.zip)")
            .set_file_name("GameHub_Backup.zip")
            .add_filter("Arquivo ZIP", &["zip"])
            .save_file()
            .map(|p| p.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| format!("Erro ao abrir seletor: {}", e))?;

    let Some(dest_path) = dest else {
        return Ok(None);
    };

    let persisted_clone = state
        .persisted
        .lock()
        .map(|p| p.clone())
        .map_err(|_| "Erro ao ler estado".to_string())?;

    let summary = tauri::async_runtime::spawn_blocking(move || {
        backup::export_backup_zip(&persisted_clone, &dest_path)
    })
    .await
    .map_err(|e| format!("Erro ao exportar backup: {}", e))??;

    Ok(Some(summary))
}

#[tauri::command]
async fn import_backup_zip(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<(LibrarySnapshot, BackupSummary)>, String> {
    let src = tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .set_title("Restaurar Backup do GameHub (.zip)")
            .add_filter("Arquivo ZIP", &["zip"])
            .pick_file()
            .map(|p| p.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| format!("Erro ao abrir seletor: {}", e))?;

    let Some(src_path) = src else {
        return Ok(None);
    };

    let (restored, summary) =
        tauri::async_runtime::spawn_blocking(move || backup::import_backup_zip(&src_path))
            .await
            .map_err(|e| format!("Erro ao restaurar backup: {}", e))??;

    {
        let mut persisted = state
            .persisted
            .lock()
            .map_err(|_| "Erro ao acessar estado".to_string())?;
        *persisted = restored;
    }
    let snapshot = hydrate_from_cache(&state)?;

    refresh_tray_menu(&app);
    Ok(Some((snapshot, summary)))
}

#[tauri::command]
fn get_discord_status(state: State<AppState>) -> DiscordRpcStatus {
    let (enabled, app_id) = state
        .persisted
        .lock()
        .map(|p| {
            (
                p.settings.discord_rpc_enabled,
                p.settings.discord_app_id.clone(),
            )
        })
        .unwrap_or((false, String::new()));

    state
        .discord_rpc
        .lock()
        .map(|rpc| rpc.status(enabled, &app_id))
        .unwrap_or(DiscordRpcStatus {
            enabled,
            connected: false,
            has_app_id: discord_rpc::is_valid_discord_app_id(&app_id),
            current_game: None,
            message: "Status indisponível".to_string(),
        })
}

#[tauri::command]
async fn test_discord_rpc(
    app_id: String,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let rpc_arc = Arc::clone(&state.discord_rpc);
    tauri::async_runtime::spawn_blocking(move || {
        let mut rpc = rpc_arc
            .lock()
            .map_err(|_| "Erro interno ao acessar Discord RPC.".to_string())?;
        rpc.test_connection(&app_id)
    })
    .await
    .map_err(|e| format!("Falha ao testar Discord RPC: {}", e))?
}

fn flush_all_active_sessions(state: &AppState) {
    let now_unix = storage::now_unix_secs();
    let mut deltas: Vec<(String, u64, u64, bool, bool, u64)> = Vec::new();
    if let Ok(mut sessions) = state.active_sessions.lock() {
        for (game_id, sess) in sessions.iter_mut() {
            let total_session_secs = now_unix.saturating_sub(sess.started_at_unix);
            let rem = sess.last_flush.elapsed().as_secs();
            sess.last_flush = Instant::now();
            deltas.push((
                game_id.clone(),
                sess.started_at_unix,
                total_session_secs,
                sess.is_external_session,
                sess.accumulate_in_gamehub,
                rem,
            ));
        }
    }
    if !deltas.is_empty() {
        if let Ok(mut persisted) = state.persisted.lock() {
            for (game_id, started, dur, is_ext, accum, rem) in deltas {
                storage::record_play_session_no_save(&mut persisted, &game_id, started, dur);
                if is_ext && rem > 0 {
                    storage::add_external_session_playtime_no_save(&mut persisted, &game_id, rem);
                } else if accum && rem > 0 {
                    storage::add_tracked_playtime_no_save(&mut persisted, &game_id, rem);
                } else if !accum && rem > 0 {
                    storage::add_native_delta_no_save(&mut persisted, &game_id, rem);
                }
            }
            let _ = storage::save_state(&persisted);
        }
    }
    if let Ok(mut rpc) = state.discord_rpc.lock() {
        rpc.disconnect();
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
    let Some(instance_guard) = single_instance::SingleInstanceGuard::acquire_or_signal_existing()
    else {
        return;
    };

    let mut persisted = storage::load_state();
    let (reg_enabled, reg_minimized) = autostart::read_autostart_state();
    persisted.settings.start_with_windows = reg_enabled;
    if reg_enabled {
        persisted.settings.start_minimized = reg_minimized;
    }

    let start_hidden = std::env::args().any(|a| a.eq_ignore_ascii_case("--minimized"));

    let persisted_arc = Arc::new(Mutex::new(persisted));
    let raw_scanned_arc = Arc::new(Mutex::new(Vec::new()));
    let last_games_arc = Arc::new(Mutex::new(Vec::new()));
    let games_version_arc = Arc::new(AtomicU64::new(0));
    let active_sessions_arc = Arc::new(Mutex::new(HashMap::new()));
    let discord_arc = Arc::new(Mutex::new(DiscordRpcClient::new()));

    let watcher_persisted = Arc::clone(&persisted_arc);
    let watcher_games = Arc::clone(&last_games_arc);
    let watcher_version = Arc::clone(&games_version_arc);
    let watcher_sessions = Arc::clone(&active_sessions_arc);
    let watcher_discord = Arc::clone(&discord_arc);

    tauri::Builder::default()
        .manage(AppState {
            persisted: persisted_arc,
            raw_scanned_games: raw_scanned_arc,
            last_games: last_games_arc,
            games_version: games_version_arc,
            active_sessions: active_sessions_arc,
            discord_rpc: discord_arc,
        })
        .setup(move |app| {
            if !start_hidden {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }

            let wake_handle = app.handle().clone();
            instance_guard.spawn_wake_listener(move || {
                if let Some(win) = wake_handle.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.unminimize();
                    let _ = win.set_focus();
                }
            });
            std::mem::forget(instance_guard);

            spawn_background_watcher(
                app.handle().clone(),
                watcher_persisted,
                watcher_games,
                watcher_version,
                watcher_sessions,
                watcher_discord,
            );

            // Dynamic Windows System Tray (populated immediately once get_library finishes async scan)
            let menu = build_tray_menu(app.handle(), &[])?;

            let mut tray_builder = TrayIconBuilder::with_id(TRAY_ID)
                .menu(&menu)
                .tooltip("GameHub - Launcher Unificado")
                .on_menu_event(|app, event| {
                    let id = event.id.as_ref();
                    if id == "show" {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.unminimize();
                            let _ = win.set_focus();
                        }
                    } else if id == "quit" {
                        flush_all_active_sessions(&app.state::<AppState>());
                        app.exit(0);
                    } else if let Some(game_id) = id.strip_prefix("tray_launch:") {
                        let _ = launch_game_internal(game_id, app, &app.state::<AppState>());
                    } else if let Some(game_id) = id.strip_prefix("tray_stop:") {
                        let _ = stop_game_internal(game_id, app, &app.state::<AppState>());
                    }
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
                } else {
                    flush_all_active_sessions(&window.app_handle().state::<AppState>());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            get_library,
            compute_missing_sizes,
            launch_game,
            start_external_session,
            stop_game,
            open_game_folder,
            open_store_page,
            open_external_url,
            search_store_offers,
            open_store_offer,
            get_free_games,
            add_wishlist_item,
            update_wishlist_target,
            remove_wishlist_item,
            check_wishlist_prices,
            set_game_playtime,
            set_game_save_config,
            backup_game_saves,
            list_game_save_backups,
            restore_game_save_backup,
            uninstall_game,
            toggle_favorite,
            toggle_hidden,
            set_game_status,
            set_game_tags,
            create_collection,
            delete_collection,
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
            pick_folder,
            add_portable_folder,
            remove_portable_folder,
            scan_portable_folders,
            import_portable_games,
            get_library_stats,
            get_storage_info,
            set_storage_mode,
            open_data_folder,
            export_backup_zip,
            import_backup_zip,
            get_discord_status,
            test_discord_rpc,
            get_app_version,
            check_for_update,
            install_update,
            close_app
        ])
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o GameHub");
}
