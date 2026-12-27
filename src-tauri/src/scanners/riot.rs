use crate::models::{Game, LaunchMethod};
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};

pub fn scan_riot() -> Vec<Game> {
    let program_data = match std::env::var("ProgramData") {
        Ok(v) => PathBuf::from(v),
        Err(_) => return Vec::new(),
    };

    let riot_root = program_data.join("Riot Games");
    let installs_path = riot_root.join("RiotClientInstalls.json");
    let riot_client_exe = fs::read_to_string(&installs_path)
        .ok()
        .and_then(|raw| serde_json::from_str::<Value>(&raw).ok())
        .and_then(|v| {
            v.get("rc_live")
                .or_else(|| v.get("rc_default"))
                .and_then(|s| s.as_str())
                .map(|s| s.replace('/', "\\"))
        })
        .filter(|p| Path::new(p).is_file());

    let metadata_dir = riot_root.join("Metadata");
    let entries = match fs::read_dir(&metadata_dir) {
        Ok(e) => e,
        Err(_) => return Vec::new(),
    };

    let mut games = Vec::new();
    for entry in entries.flatten() {
        let dir = entry.path();
        if !dir.is_dir() {
            continue;
        }
        let product_key = match dir.file_name().and_then(|n| n.to_str()) {
            Some(n) => n.to_string(),
            None => continue,
        };
        if !product_key.ends_with(".live") {
            continue;
        }

        let product_id = product_key.trim_end_matches(".live");
        let title = match product_id {
            "valorant" => "VALORANT",
            "league_of_legends" => "League of Legends",
            "bacon" => "Legends of Runeterra",
            "lion" => "2XKO",
            _ => product_id,
        };

        let settings_file = dir.join(format!("{}.product_settings.yaml", product_key));
        let install_dir = fs::read_to_string(&settings_file)
            .ok()
            .and_then(|yaml| extract_yaml_value(&yaml, "product_install_full_path"))
            .map(|p| p.replace('/', "\\"))
            .filter(|p| Path::new(p).is_dir());

        if install_dir.is_none() {
            continue;
        }

        let Some(client_exe) = riot_client_exe.clone() else {
            continue;
        };

        games.push(Game::new_detected(
            format!("riot:{}", product_id),
            title.to_string(),
            "riot",
            install_dir,
            LaunchMethod::Executable {
                path: client_exe,
                args: vec![
                    format!("--launch-product={}", product_id),
                    "--launch-patchline=live".to_string(),
                ],
                working_dir: None,
            },
            None,
            None,
            None,
        ));
    }

    games
}

fn extract_yaml_value(yaml: &str, key: &str) -> Option<String> {
    let prefix = format!("{}:", key);
    for line in yaml.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix(&prefix) {
            let val = rest.trim().trim_matches('"').trim_matches('\'');
            if !val.is_empty() {
                return Some(val.to_string());
            }
        }
    }
    None
}
