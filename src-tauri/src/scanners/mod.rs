pub mod catalog_scanner;
pub mod ea;
pub mod epic;
pub mod gog;
pub mod riot;
pub mod rockstar;
pub mod steam;
pub mod ubisoft;
pub mod xbox;

use crate::catalog;
use crate::launcher::split_args;
use crate::models::{Game, LaunchMethod, LibrarySnapshot, PersistedData};
use crate::storage;
use std::collections::{HashMap, HashSet};
use std::path::Path;
#[cfg(test)]
use std::time::Instant;

/// Runs all 9 store scanners in parallel via `std::thread::scope` and deduplicates by install dir.
pub fn scan_installed_stores() -> Vec<Game> {
    let mut all_games: Vec<Game> = Vec::new();
    let mut seen_install_dirs: HashSet<String> = HashSet::new();

    let batches: [Vec<Game>; 9] = std::thread::scope(|s| {
        let h0 = s.spawn(steam::scan_steam);
        let h1 = s.spawn(epic::scan_epic);
        let h2 = s.spawn(xbox::scan_xbox);
        let h3 = s.spawn(ubisoft::scan_ubisoft);
        let h4 = s.spawn(ea::scan_ea);
        let h5 = s.spawn(rockstar::scan_rockstar);
        let h6 = s.spawn(gog::scan_gog);
        let h7 = s.spawn(riot::scan_riot);
        let h8 = s.spawn(catalog_scanner::scan_catalog_launchers);

        [
            h0.join().unwrap_or_default(),
            h1.join().unwrap_or_default(),
            h2.join().unwrap_or_default(),
            h3.join().unwrap_or_default(),
            h4.join().unwrap_or_default(),
            h5.join().unwrap_or_default(),
            h6.join().unwrap_or_default(),
            h7.join().unwrap_or_default(),
            h8.join().unwrap_or_default(),
        ]
    });

    // Preserve priority order: dedicated store scanners first, then 50-launcher catalog scanner
    for batch in batches {
        for game in batch {
            if let Some(dir) = &game.install_dir {
                let norm = normalize_path(dir);
                if !norm.is_empty() && !seen_install_dirs.insert(norm) {
                    continue;
                }
            }
            all_games.push(game);
        }
    }

    all_games
}

/// Fast (<1 ms) pure in-memory hydration combining cached scanned games with persisted user state.
pub fn hydrate_library(
    raw_scanned: &[Game],
    state: &PersistedData,
    running_sessions: &HashMap<String, (u64, bool)>,
    scan_duration_ms: u64,
) -> LibrarySnapshot {
    let mut all_games: Vec<Game> = Vec::with_capacity(raw_scanned.len() + state.custom_games.len());
    all_games.extend(raw_scanned.iter().cloned());

    // Add manually configured games (assigned to "external" Pirate Flag OR any of the 50 launchers!)
    for custom in &state.custom_games {
        let install_dir = custom.working_dir.clone().or_else(|| {
            Path::new(&custom.exe_path)
                .parent()
                .map(|p| p.to_string_lossy().to_string())
        });

        let launch = LaunchMethod::Executable {
            path: custom.exe_path.clone(),
            args: split_args(&custom.args),
            working_dir: custom.working_dir.clone(),
        };

        let store_id = if custom.store.trim().is_empty() {
            "external".to_string()
        } else {
            custom.store.trim().to_ascii_lowercase()
        };

        let resolved_manual_cover = custom
            .cover_path
            .as_deref()
            .and_then(storage::resolve_portable_cover_path);

        all_games.push(Game {
            id: custom.id.clone(),
            default_title: custom.title.clone(),
            title: custom.title.clone(),
            store: store_id,
            install_dir,
            default_launch_label: launch.describe(),
            launch,
            custom_launch_exe: Some(custom.exe_path.clone()),
            custom_launch_args: custom.args.clone(),
            has_custom_launch: false,
            default_cover_path: None,
            cover_path: resolved_manual_cover.clone(),
            has_custom_cover: resolved_manual_cover.is_some(),
            hero_path: None,
            size_bytes: None,
            is_manual: true,
            is_favorite: false,
            is_hidden: false,
            status: String::new(),
            tags: Vec::new(),
            play_count: 0,
            last_played: None,
            playtime_seconds: 0,
            native_playtime_seconds: 0,
            external_playtime_seconds: 0,
            playtime_source: "gamehub".to_string(),
            is_running: false,
            is_external_session: false,
            session_started_at: None,
            store_url: None,
            notes: custom.notes.clone(),
            save_dir: None,
            auto_backup_saves: true,
            last_save_backup_at: None,
        });
    }

    // Pre-compute recorded play_sessions totals per game_id as a safety fallback
    let mut recorded_session_totals: HashMap<&str, u64> = HashMap::new();
    for s in &state.play_sessions {
        *recorded_session_totals.entry(s.game_id.as_str()).or_insert(0) += s.duration_seconds;
    }

    // Apply user metadata, cached sizes, playtime, store URLs & launcher overrides to EVERY game
    for game in &mut all_games {
        // Capture native platform playtime reported by store scanners (Steam / Epic) before adding external sessions
        game.native_playtime_seconds = game.playtime_seconds;

        if let Some(&(started_at, is_ext)) = running_sessions.get(&game.id) {
            game.is_running = true;
            game.is_external_session = is_ext;
            game.session_started_at = Some(started_at);
        }
        if game.store_url.is_none() {
            game.store_url = Some(resolve_fallback_store_url(&game.store, &game.default_title));
        }

        if let Some(meta) = state.game_meta.get(&game.id) {
            game.is_favorite = meta.is_favorite;
            game.is_hidden = meta.hidden;
            game.status = meta.status.clone();
            game.tags = meta.tags.clone();
            game.play_count = meta.play_count;
            game.save_dir = meta.save_dir.clone();
            game.auto_backup_saves = meta.auto_backup_saves;
            game.last_save_backup_at = meta.last_save_backup_at;
            if let Some(meta_lp) = meta.last_played {
                if game.last_played.map(|store_lp| meta_lp > store_lp).unwrap_or(true) {
                    game.last_played = Some(meta_lp);
                }
            }

            // Base / platform playtime:
            // 1. Explicit manual user override wins
            // 2. Live authoritative store playtime (never drops below cached native playtime)
            // 3. Cached native playtime + local delta (protects against Epic v2 deleting playtime-cache.json!)
            // 4. Local GameHub-tracked playtime or recorded play_sessions fallback
            if meta.manual_playtime_override {
                game.native_playtime_seconds = meta.tracked_playtime_seconds;
                game.playtime_source = "gamehub".to_string();
            } else if game.playtime_source != "gamehub" && game.native_playtime_seconds > 0 {
                if meta.cached_native_playtime_seconds > game.native_playtime_seconds {
                    game.native_playtime_seconds = meta.cached_native_playtime_seconds;
                }
            } else if meta.cached_native_playtime_seconds > 0 {
                game.native_playtime_seconds = meta
                    .cached_native_playtime_seconds
                    .saturating_add(meta.cached_native_delta_seconds);
                if !meta.cached_native_playtime_source.is_empty() {
                    game.playtime_source = meta.cached_native_playtime_source.clone();
                } else if game.store == "epic" || game.store == "steam" {
                    game.playtime_source = game.store.clone();
                }
            } else {
                let local_secs = meta
                    .tracked_playtime_seconds
                    .saturating_add(meta.cached_native_delta_seconds);
                if local_secs > 0 {
                    game.native_playtime_seconds = local_secs;
                    game.playtime_source = "gamehub".to_string();
                } else if let Some(&sess_sum) = recorded_session_totals.get(game.id.as_str()) {
                    if sess_sum > 0 {
                        game.native_playtime_seconds = sess_sum;
                        game.playtime_source = "gamehub".to_string();
                    }
                }
            }

            // Add accumulated External Session playtime (web, console, mobile) on top of platform time!
            game.external_playtime_seconds = meta.external_session_seconds;
            game.playtime_seconds = game
                .native_playtime_seconds
                .saturating_add(game.external_playtime_seconds);

            // Apply cached disk size when store scanner didn't provide one
            if game.size_bytes.is_none() {
                if let (Some(cached_sz), Some(cached_dir), Some(cur_dir)) = (
                    meta.cached_size_bytes,
                    meta.cached_size_dir.as_deref(),
                    game.install_dir.as_deref(),
                ) {
                    if normalize_path(cached_dir) == normalize_path(cur_dir) {
                        game.size_bytes = Some(cached_sz);
                    }
                }
            }

            if !game.is_manual {
                if let Some(custom_title) = &meta.custom_title {
                    if !custom_title.trim().is_empty() {
                        game.title = custom_title.clone();
                    }
                }
                if let Some(custom_exe) = &meta.custom_launch_exe {
                    if !custom_exe.trim().is_empty() {
                        game.launch = LaunchMethod::Executable {
                            path: custom_exe.clone(),
                            args: split_args(&meta.custom_launch_args),
                            working_dir: meta.custom_working_dir.clone(),
                        };
                        game.custom_launch_exe = Some(custom_exe.clone());
                        game.custom_launch_args = meta.custom_launch_args.clone();
                        game.has_custom_launch = true;
                    }
                }
                if let Some(notes) = &meta.custom_notes {
                    if !notes.trim().is_empty() {
                        game.notes = Some(notes.clone());
                    }
                }
            }

            if let Some(custom_cover) = &meta.custom_cover_path {
                if let Some(resolved) = storage::resolve_portable_cover_path(custom_cover) {
                    game.cover_path = Some(resolved);
                    game.has_custom_cover = true;
                }
            }
        }
    }

    all_games.sort_by(|a, b| a.title.to_ascii_lowercase().cmp(&b.title.to_ascii_lowercase()));

    let mut store_counts: HashMap<String, usize> = HashMap::new();
    for g in &all_games {
        if !g.is_hidden {
            *store_counts.entry(g.store.clone()).or_insert(0) += 1;
        }
    }

    LibrarySnapshot {
        games: all_games,
        launchers: catalog::launchers().to_vec(),
        settings: state.settings.clone(),
        store_counts,
        scan_duration_ms,
        covers_dir: storage::covers_dir_no_create().to_string_lossy().to_string(),
        collections: state.custom_collections.clone(),
        portable_folders: state.portable_folders.clone(),
        wishlist: state.wishlist.clone(),
        storage_info: storage::get_storage_info(),
    }
}

#[cfg(test)]
pub fn build_library(
    state: &PersistedData,
    running_sessions: &HashMap<String, (u64, bool)>,
) -> LibrarySnapshot {
    let started = Instant::now();
    let raw = scan_installed_stores();
    hydrate_library(
        &raw,
        state,
        running_sessions,
        started.elapsed().as_millis() as u64,
    )
}

fn normalize_path(path: &str) -> String {
    path.trim()
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_ascii_lowercase()
}

fn url_encode_query(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for b in input.as_bytes() {
        match *b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*b as char);
            }
            b' ' => out.push_str("%20"),
            byte => out.push_str(&format!("%{:02X}", byte)),
        }
    }
    out
}

fn resolve_fallback_store_url(store: &str, title: &str) -> String {
    let q = url_encode_query(title);
    match store.to_ascii_lowercase().as_str() {
        "steam" => "steam://store/".to_string(),
        "epic" => "com.epicgames.launcher://store".to_string(),
        "xbox" => format!("ms-windows-store://search/?query={}", q),
        "ubisoft" => "uplay://open/store".to_string(),
        "ea" => "origin2://library/open".to_string(),
        "rockstar" => "rockstar://".to_string(),
        "gog" => "goggalaxy://".to_string(),
        "battlenet" => "battlenet://".to_string(),
        "riot" => {
            let lower = title.to_ascii_lowercase();
            if lower.contains("valorant") {
                "https://playvalorant.com/".to_string()
            } else if lower.contains("league") {
                "https://www.leagueoflegends.com/".to_string()
            } else {
                "https://www.riotgames.com/".to_string()
            }
        }
        "amazon" => "https://gaming.amazon.com/".to_string(),
        "itch" => format!("https://itch.io/search?q={}", q),
        "humble" => format!("https://www.humblebundle.com/store/search?search={}", q),
        "playstation" => format!("https://store.playstation.com/search/{}", q),
        "roblox" => "https://www.roblox.com/discover".to_string(),
        "hoyoverse" => "https://www.hoyoverse.com/".to_string(),
        "wargaming" => "https://wargaming.net/games/".to_string(),
        "minecraft" => "https://www.minecraft.net/".to_string(),
        "googleplay" => format!("https://play.google.com/store/search?q={}&c=apps", q),
        "meta" => format!("https://www.meta.com/experiences/search/?q={}", q),
        _ => format!("steam://openurl/https://store.steampowered.com/search/?term={}", q),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sizer;

    #[test]
    fn catalog_has_50_launchers() {
        let list = catalog::launchers();
        println!("Catálogo embutido: {} launchers", list.len());
        assert_eq!(list.len(), 50);
    }

    #[test]
    fn scans_local_games_and_computes_missing_sizes() {
        let state = PersistedData::default();
        let snapshot = build_library(&state, &HashMap::new());
        println!(
            "GameHub Scanner: {} jogos encontrados em {} ms",
            snapshot.games.len(),
            snapshot.scan_duration_ms
        );

        let missing: Vec<(String, String)> = snapshot
            .games
            .iter()
            .filter(|g| g.size_bytes.is_none())
            .filter_map(|g| g.install_dir.clone().map(|d| (g.id.clone(), d)))
            .collect();

        let computed = sizer::compute_batch_sizes(missing);
        for g in &snapshot.games {
            let sz = g.size_bytes.or_else(|| computed.get(&g.id).copied());
            println!(
                "  [{}] {} | cover={} | size_mb={:?} | playtime={:.1}h ({})",
                g.store,
                g.title,
                g.cover_path.is_some(),
                sz.map(|b| b / (1024 * 1024)),
                (g.playtime_seconds as f64) / 3600.0,
                g.playtime_source
            );
        }
        assert!(snapshot.scan_duration_ms < 10_000);
        assert!(
            !computed.is_empty(),
            "Deve calcular o tamanho real de jogos como Xbox/Ubisoft"
        );
        let has_native_playtime = snapshot.games.iter().any(|g| g.playtime_seconds > 0);
        assert!(
            has_native_playtime,
            "Deve ler horas jogadas nativas da Steam / Epic v2"
        );
    }

    #[test]
    fn sums_native_and_external_session_playtime() {
        let mut state = PersistedData::default();
        let snap_base = build_library(&state, &HashMap::new());
        if let Some(steam_game) = snap_base
            .games
            .iter()
            .find(|g| g.store == "steam" && g.native_playtime_seconds > 0)
        {
            let gid = steam_game.id.clone();
            let orig_native = steam_game.native_playtime_seconds;
            state
                .game_meta
                .entry(gid.clone())
                .or_default()
                .external_session_seconds = 3600;

            let snap_after = build_library(&state, &HashMap::new());
            let updated = snap_after.games.iter().find(|g| g.id == gid).unwrap();
            assert_eq!(updated.native_playtime_seconds, orig_native);
            assert_eq!(updated.external_playtime_seconds, 3600);
            assert_eq!(updated.playtime_seconds, orig_native + 3600);
        }
    }

    #[test]
    fn preserves_cached_epic_playtime_when_epic_invalidates_cache() {
        let mut raw_fortnite = Game::new_detected(
            "epic:Fortnite".to_string(),
            "Fortnite".to_string(),
            "epic",
            None,
            LaunchMethod::Uri {
                uri: "com.epicgames.launcher://apps/Fortnite".to_string(),
            },
            None,
            None,
            None,
        );
        // Simulate Epic v2 cache missing after a match (scanner returns 0)
        raw_fortnite.playtime_seconds = 0;
        raw_fortnite.playtime_source = "gamehub".to_string();

        let mut state = PersistedData::default();
        let meta = state.game_meta.entry("epic:Fortnite".to_string()).or_default();
        meta.cached_native_playtime_seconds = 352_800; // 98h previously synced from Epic
        meta.cached_native_playtime_source = "epic".to_string();
        meta.cached_native_delta_seconds = 1_800; // 30m just played while Epic invalidated cache

        let snap = hydrate_library(&[raw_fortnite], &state, &HashMap::new(), 1);
        let fn_game = snap.games.iter().find(|g| g.id == "epic:Fortnite").unwrap();
        assert_eq!(fn_game.playtime_seconds, 354_600);
        assert_eq!(fn_game.native_playtime_seconds, 354_600);
        assert_eq!(fn_game.playtime_source, "epic");
    }
}
