use serde::{Deserialize, Serialize};
use std::collections::HashMap;

fn default_external_store() -> String {
    "external".to_string()
}

fn default_close_behavior() -> String {
    "tray".to_string()
}

fn default_storage_mode() -> String {
    "auto".to_string()
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LauncherDef {
    pub id: String,
    pub name: String,
    pub short: String,
    pub color: String,
    #[serde(default)]
    pub group: String,
    #[serde(default)]
    pub publisher_keywords: Vec<String>,
    #[serde(default)]
    pub ignore_names: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum LaunchMethod {
    Uri {
        uri: String,
    },
    Executable {
        path: String,
        args: Vec<String>,
        working_dir: Option<String>,
    },
    XboxApp {
        aumid: String,
    },
}

impl LaunchMethod {
    pub fn describe(&self) -> String {
        match self {
            LaunchMethod::Uri { uri } => uri.clone(),
            LaunchMethod::XboxApp { aumid } => format!("shell:AppsFolder\\{}", aumid),
            LaunchMethod::Executable { path, args, .. } => {
                if args.is_empty() {
                    path.clone()
                } else {
                    format!("{} {}", path, args.join(" "))
                }
            }
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Game {
    pub id: String,
    pub title: String,
    pub default_title: String,
    pub store: String,
    pub install_dir: Option<String>,
    pub launch: LaunchMethod,
    pub default_launch_label: String,
    pub custom_launch_exe: Option<String>,
    pub custom_launch_args: String,
    pub has_custom_launch: bool,
    pub cover_path: Option<String>,
    pub default_cover_path: Option<String>,
    pub has_custom_cover: bool,
    pub hero_path: Option<String>,
    pub size_bytes: Option<u64>,
    pub is_manual: bool,
    pub is_favorite: bool,
    pub is_hidden: bool,
    pub status: String,
    pub tags: Vec<String>,
    pub play_count: u32,
    pub last_played: Option<u64>,
    pub playtime_seconds: u64,
    pub native_playtime_seconds: u64,
    pub external_playtime_seconds: u64,
    pub playtime_source: String,
    pub is_running: bool,
    pub is_external_session: bool,
    pub session_started_at: Option<u64>,
    pub store_url: Option<String>,
    pub notes: Option<String>,
    pub save_dir: Option<String>,
    pub auto_backup_saves: bool,
    pub last_save_backup_at: Option<u64>,
}

impl Game {
    pub fn new_detected(
        id: String,
        title: String,
        store: impl Into<String>,
        install_dir: Option<String>,
        launch: LaunchMethod,
        cover_path: Option<String>,
        hero_path: Option<String>,
        size_bytes: Option<u64>,
    ) -> Self {
        let default_launch_label = launch.describe();
        Self {
            id,
            default_title: title.clone(),
            title,
            store: store.into(),
            install_dir,
            launch,
            default_launch_label,
            custom_launch_exe: None,
            custom_launch_args: String::new(),
            has_custom_launch: false,
            default_cover_path: cover_path.clone(),
            cover_path,
            has_custom_cover: false,
            hero_path,
            size_bytes,
            is_manual: false,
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
            notes: None,
            save_dir: None,
            auto_backup_saves: true,
            last_save_backup_at: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomGameRecord {
    pub id: String,
    pub title: String,
    #[serde(default = "default_external_store")]
    pub store: String,
    pub exe_path: String,
    #[serde(default)]
    pub args: String,
    pub working_dir: Option<String>,
    pub cover_path: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomGameInput {
    pub id: Option<String>,
    pub title: String,
    pub store: Option<String>,
    pub exe_path: String,
    #[serde(default)]
    pub args: String,
    pub working_dir: Option<String>,
    pub cover_path: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameOverrideInput {
    pub game_id: String,
    pub title: Option<String>,
    pub store: Option<String>,
    pub launch_exe: Option<String>,
    #[serde(default)]
    pub launch_args: String,
    pub cover_path: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct GameUserMeta {
    #[serde(default)]
    pub is_favorite: bool,
    #[serde(default)]
    pub play_count: u32,
    pub last_played: Option<u64>,
    pub custom_cover_path: Option<String>,
    pub custom_title: Option<String>,
    pub custom_launch_exe: Option<String>,
    #[serde(default)]
    pub custom_launch_args: String,
    pub custom_working_dir: Option<String>,
    pub custom_notes: Option<String>,
    pub cached_size_bytes: Option<u64>,
    pub cached_size_dir: Option<String>,
    #[serde(default)]
    pub tracked_playtime_seconds: u64,
    #[serde(default)]
    pub cached_native_playtime_seconds: u64,
    #[serde(default)]
    pub cached_native_playtime_source: String,
    #[serde(default)]
    pub cached_native_delta_seconds: u64,
    #[serde(default)]
    pub external_session_seconds: u64,
    #[serde(default)]
    pub hidden: bool,
    #[serde(default)]
    pub status: String,
    #[serde(default)]
    pub tags: Vec<String>,
    pub save_dir: Option<String>,
    #[serde(default = "default_true")]
    pub auto_backup_saves: bool,
    pub last_save_backup_at: Option<u64>,
    #[serde(default)]
    pub manual_playtime_override: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlaySessionRecord {
    pub game_id: String,
    pub started_at: u64,
    pub duration_seconds: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PlaytimeUpdateEvent {
    pub game_id: String,
    pub is_running: bool,
    pub is_external_session: bool,
    pub session_started_at: Option<u64>,
    pub playtime_seconds: u64,
    pub native_playtime_seconds: u64,
    pub external_playtime_seconds: u64,
    pub play_count: u32,
    pub last_played: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CoverCandidate {
    pub title: String,
    pub source: String,
    pub kind: String,
    pub preview_url: String,
    pub download_url: String,
    pub aspect: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoreOffer {
    pub store_id: String,
    pub store_name: String,
    pub title: String,
    pub edition: Option<String>,
    pub currency: String,
    pub original_price_cents: u64,
    pub final_price_cents: u64,
    pub discount_percent: u8,
    pub is_free: bool,
    pub sale_end_iso: Option<String>,
    pub sale_end_label: Option<String>,
    pub image_url: Option<String>,
    pub web_url: String,
    pub launcher_uri: Option<String>,
    pub launcher_installed: bool,
    pub relevance: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoreSearchResponse {
    pub query: String,
    pub offers: Vec<StoreOffer>,
    pub stores_found: Vec<String>,
    pub stores_checked: Vec<String>,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FreebieOffer {
    pub store_id: String,
    pub store_name: String,
    pub title: String,
    pub status: String, // "active" | "upcoming"
    pub date_label: String,
    pub image_url: Option<String>,
    pub web_url: String,
    pub launcher_uri: Option<String>,
    pub launcher_installed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WishlistItem {
    pub id: String,
    pub title: String,
    pub query: String,
    pub image_url: Option<String>,
    pub target_price_cents: Option<u64>,
    pub added_at: u64,
    pub last_checked_at: Option<u64>,
    pub best_price_cents: Option<u64>,
    pub best_original_cents: Option<u64>,
    #[serde(default)]
    pub best_discount_percent: u8,
    pub best_store_id: Option<String>,
    pub best_store_name: Option<String>,
    pub best_web_url: Option<String>,
    pub best_launcher_uri: Option<String>,
    #[serde(default)]
    pub best_launcher_installed: bool,
    pub best_sale_end_label: Option<String>,
    #[serde(default)]
    pub alert_triggered: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WishlistInput {
    pub title: String,
    pub query: Option<String>,
    pub image_url: Option<String>,
    pub target_price_cents: Option<u64>,
    pub best_price_cents: Option<u64>,
    pub best_original_cents: Option<u64>,
    #[serde(default)]
    pub best_discount_percent: u8,
    pub best_store_id: Option<String>,
    pub best_store_name: Option<String>,
    pub best_web_url: Option<String>,
    pub best_launcher_uri: Option<String>,
    #[serde(default)]
    pub best_launcher_installed: bool,
    pub best_sale_end_label: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaveBackupRecord {
    pub filename: String,
    pub created_at: u64,
    pub size_bytes: u64,
    pub file_count: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PortableCandidate {
    pub title: String,
    pub exe_path: String,
    pub folder_path: String,
    pub size_bytes: u64,
    pub suggested_store: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StorageLocationInfo {
    pub active_dir: String,
    pub roaming_dir: String,
    pub onedrive_dir: Option<String>,
    pub onedrive_available: bool,
    pub using_onedrive: bool,
    pub storage_mode: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscordRpcStatus {
    pub enabled: bool,
    pub connected: bool,
    pub has_app_id: bool,
    pub current_game: Option<String>,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TopGameStat {
    pub id: String,
    pub title: String,
    pub store: String,
    pub playtime_seconds: u64,
    pub play_count: u32,
    pub cover_path: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoreBreakdownStat {
    pub store: String,
    pub game_count: usize,
    pub total_bytes: u64,
    pub playtime_seconds: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DriveUsageStat {
    pub drive: String,
    pub game_count: usize,
    pub games_bytes: u64,
    pub total_bytes: u64,
    pub free_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DailySessionStat {
    pub date_label: String,
    pub weekday_label: String,
    pub duration_seconds: u64,
    pub session_count: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LibraryStatsSnapshot {
    pub total_games: usize,
    pub visible_games: usize,
    pub hidden_games: usize,
    pub total_playtime_seconds: u64,
    pub total_disk_bytes: u64,
    pub total_launches: u64,
    pub week_playtime_seconds: u64,
    pub today_playtime_seconds: u64,
    pub top_games: Vec<TopGameStat>,
    pub store_breakdown: Vec<StoreBreakdownStat>,
    pub drive_usage: Vec<DriveUsageStat>,
    pub weekly_days: Vec<DailySessionStat>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub theme: String,
    pub view_mode: String,
    pub grid_columns: String,
    pub card_size: String,
    pub sort_by: String,
    pub show_store_badges: bool,
    #[serde(default = "default_close_behavior")]
    pub close_behavior: String,
    #[serde(default)]
    pub start_with_windows: bool,
    #[serde(default)]
    pub start_minimized: bool,
    #[serde(default = "default_true")]
    pub discord_rpc_enabled: bool,
    #[serde(default)]
    pub discord_app_id: String,
    #[serde(default = "default_storage_mode")]
    pub storage_mode: String,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: "atelier-paper".to_string(),
            view_mode: "grid".to_string(),
            grid_columns: "auto".to_string(),
            card_size: "medium".to_string(),
            sort_by: "title".to_string(),
            show_store_badges: true,
            close_behavior: default_close_behavior(),
            start_with_windows: false,
            start_minimized: false,
            discord_rpc_enabled: true,
            discord_app_id: String::new(),
            storage_mode: default_storage_mode(),
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct PersistedData {
    #[serde(default)]
    pub ui_rev: u32,
    #[serde(default)]
    pub settings: AppSettings,
    #[serde(default)]
    pub custom_games: Vec<CustomGameRecord>,
    #[serde(default)]
    pub game_meta: HashMap<String, GameUserMeta>,
    #[serde(default)]
    pub custom_collections: Vec<String>,
    #[serde(default)]
    pub portable_folders: Vec<String>,
    #[serde(default)]
    pub play_sessions: Vec<PlaySessionRecord>,
    #[serde(default)]
    pub wishlist: Vec<WishlistItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LibrarySnapshot {
    pub games: Vec<Game>,
    pub launchers: Vec<LauncherDef>,
    pub settings: AppSettings,
    pub store_counts: HashMap<String, usize>,
    pub scan_duration_ms: u64,
    pub covers_dir: String,
    pub collections: Vec<String>,
    pub portable_folders: Vec<String>,
    pub wishlist: Vec<WishlistItem>,
    pub storage_info: StorageLocationInfo,
}
