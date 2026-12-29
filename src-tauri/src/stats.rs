use crate::models::{
    DailySessionStat, DriveUsageStat, Game, LibraryStatsSnapshot, PersistedData,
    StoreBreakdownStat, TopGameStat,
};
use crate::storage;
use std::collections::HashMap;
use windows_sys::Win32::Storage::FileSystem::GetDiskFreeSpaceExW;

const WEEKDAYS_PT: [&str; 7] = ["Qui", "Sex", "Sáb", "Dom", "Seg", "Ter", "Qua"];

pub fn build_stats_snapshot(
    games: &[Game],
    persisted: &PersistedData,
    tz_offset_minutes: i32,
) -> LibraryStatsSnapshot {
    let total_games = games.len();
    let hidden_games = games.iter().filter(|g| g.is_hidden).count();
    let visible_games = total_games.saturating_sub(hidden_games);

    let mut total_playtime_seconds = 0u64;
    let mut total_disk_bytes = 0u64;
    let mut total_launches = 0u64;

    let mut store_map: HashMap<String, (usize, u64, u64)> = HashMap::new();
    let mut drive_map: HashMap<String, (usize, u64)> = HashMap::new();

    for g in games {
        total_playtime_seconds = total_playtime_seconds.saturating_add(g.playtime_seconds);
        total_launches = total_launches.saturating_add(g.play_count as u64);

        let sz = g.size_bytes.unwrap_or(0);
        total_disk_bytes = total_disk_bytes.saturating_add(sz);

        let entry = store_map.entry(g.store.clone()).or_insert((0, 0, 0));
        entry.0 += 1;
        entry.1 = entry.1.saturating_add(sz);
        entry.2 = entry.2.saturating_add(g.playtime_seconds);

        if let Some(drive) = g
            .install_dir
            .as_deref()
            .and_then(extract_drive_root)
            .or_else(|| match &g.launch {
                crate::models::LaunchMethod::Executable { path, .. } => extract_drive_root(path),
                _ => None,
            })
        {
            let de = drive_map.entry(drive).or_insert((0, 0));
            de.0 += 1;
            de.1 = de.1.saturating_add(sz);
        }
    }

    // Top 5 most played games
    let mut played: Vec<&Game> = games.iter().filter(|g| g.playtime_seconds > 0).collect();
    played.sort_by(|a, b| {
        b.playtime_seconds
            .cmp(&a.playtime_seconds)
            .then_with(|| a.title.cmp(&b.title))
    });
    let top_games: Vec<TopGameStat> = played
        .into_iter()
        .take(5)
        .map(|g| TopGameStat {
            id: g.id.clone(),
            title: g.title.clone(),
            store: g.store.clone(),
            playtime_seconds: g.playtime_seconds,
            play_count: g.play_count,
            cover_path: g.cover_path.clone(),
        })
        .collect();

    // Store breakdown sorted by game count desc
    let mut store_breakdown: Vec<StoreBreakdownStat> = store_map
        .into_iter()
        .map(|(store, (count, bytes, pt))| StoreBreakdownStat {
            store,
            game_count: count,
            total_bytes: bytes,
            playtime_seconds: pt,
        })
        .collect();
    store_breakdown.sort_by(|a, b| {
        b.game_count
            .cmp(&a.game_count)
            .then_with(|| b.total_bytes.cmp(&a.total_bytes))
    });

    // Drive usage enriched with real Windows free/total capacity
    let mut drive_usage: Vec<DriveUsageStat> = drive_map
        .into_iter()
        .map(|(drive, (game_count, games_bytes))| {
            let (total_bytes, free_bytes) = query_drive_space(&drive).unwrap_or((0, 0));
            DriveUsageStat {
                drive,
                game_count,
                games_bytes,
                total_bytes,
                free_bytes,
            }
        })
        .collect();
    drive_usage.sort_by(|a, b| a.drive.cmp(&b.drive));

    // Weekly sessions history (last 7 local calendar days)
    // JS getTimezoneOffset() returns UTC - Local in minutes (e.g. +180 for UTC-3)
    let offset_secs: i64 = -(tz_offset_minutes as i64) * 60;
    let now_local = (storage::now_unix_secs() as i64) + offset_secs;
    let today_day = now_local.div_euclid(86_400);

    let mut day_buckets: HashMap<i64, (u64, u32)> = HashMap::new();
    for s in &persisted.play_sessions {
        let local_ts = (s.started_at as i64) + offset_secs;
        let day_idx = local_ts.div_euclid(86_400);
        if day_idx >= today_day - 6 && day_idx <= today_day {
            let b = day_buckets.entry(day_idx).or_insert((0, 0));
            b.0 = b.0.saturating_add(s.duration_seconds);
            b.1 = b.1.saturating_add(1);
        }
    }

    let mut weekly_days: Vec<DailySessionStat> = Vec::with_capacity(7);
    let mut week_playtime_seconds = 0u64;
    let mut today_playtime_seconds = 0u64;

    for offset in (0..7).rev() {
        let day_idx = today_day - offset;
        let (dur, count) = day_buckets.get(&day_idx).copied().unwrap_or((0, 0));
        week_playtime_seconds = week_playtime_seconds.saturating_add(dur);
        if offset == 0 {
            today_playtime_seconds = dur;
        }
        let weekday_idx = day_idx.rem_euclid(7) as usize;
        let (month, day) = civil_month_day_from_days(day_idx);
        weekly_days.push(DailySessionStat {
            date_label: format!("{:02}/{:02}", day, month),
            weekday_label: if offset == 0 {
                "Hoje".to_string()
            } else {
                WEEKDAYS_PT[weekday_idx].to_string()
            },
            duration_seconds: dur,
            session_count: count,
        });
    }

    LibraryStatsSnapshot {
        total_games,
        visible_games,
        hidden_games,
        total_playtime_seconds,
        total_disk_bytes,
        total_launches,
        week_playtime_seconds,
        today_playtime_seconds,
        top_games,
        store_breakdown,
        drive_usage,
        weekly_days,
    }
}

fn extract_drive_root(path: &str) -> Option<String> {
    let trimmed = path.trim();
    let bytes = trimmed.as_bytes();
    if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        let letter = (bytes[0] as char).to_ascii_uppercase();
        return Some(format!("{}:\\", letter));
    }
    None
}

fn query_drive_space(drive_root: &str) -> Option<(u64, u64)> {
    let wide: Vec<u16> = drive_root.encode_utf16().chain(std::iter::once(0)).collect();
    let mut free_avail: u64 = 0;
    let mut total: u64 = 0;
    let mut total_free: u64 = 0;
    let ok = unsafe {
        GetDiskFreeSpaceExW(
            wide.as_ptr(),
            &mut free_avail as *mut u64,
            &mut total as *mut u64,
            &mut total_free as *mut u64,
        )
    };
    if ok != 0 {
        Some((total, free_avail))
    } else {
        None
    }
}

/// Howard Hinnant's civil-from-days algorithm (returns (month, day) from Unix epoch day count).
fn civil_month_day_from_days(z: i64) -> (u32, u32) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = (if mp < 10 { mp + 3 } else { mp - 9 }) as u32;
    (m, d)
}
