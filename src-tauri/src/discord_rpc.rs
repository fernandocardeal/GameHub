use crate::models::DiscordRpcStatus;
use serde_json::json;
use std::fs::{File, OpenOptions};
use std::io::{Read, Write};
use std::time::{SystemTime, UNIX_EPOCH};

pub struct DiscordRpcClient {
    pipe: Option<File>,
    client_id: String,
    active_game_id: Option<String>,
    active_game_title: Option<String>,
    last_error: Option<String>,
}

impl DiscordRpcClient {
    pub fn new() -> Self {
        Self {
            pipe: None,
            client_id: String::new(),
            active_game_id: None,
            active_game_title: None,
            last_error: None,
        }
    }

    pub fn status(&self, enabled: bool, configured_app_id: &str) -> DiscordRpcStatus {
        let app_id = configured_app_id.trim();
        let has_app_id = is_valid_discord_app_id(app_id);

        if !enabled {
            return DiscordRpcStatus {
                enabled: false,
                connected: false,
                has_app_id,
                current_game: None,
                message: "Discord Rich Presence desativado.".to_string(),
            };
        }

        if !has_app_id {
            return DiscordRpcStatus {
                enabled: true,
                connected: false,
                has_app_id: false,
                current_game: None,
                message: "Configure o Discord Application ID para ativar a exibição no seu perfil."
                    .to_string(),
            };
        }

        if self.pipe.is_some() {
            let msg = match &self.active_game_title {
                Some(t) => format!("Conectado ao Discord - Exibindo \"{}\"", t),
                None => "Conectado ao Discord - Aguardando iniciar um jogo.".to_string(),
            };
            return DiscordRpcStatus {
                enabled: true,
                connected: true,
                has_app_id: true,
                current_game: self.active_game_title.clone(),
                message: msg,
            };
        }

        let msg = self
            .last_error
            .clone()
            .unwrap_or_else(|| "Aguardando o aplicativo Discord Desktop abrir.".to_string());
        DiscordRpcStatus {
            enabled: true,
            connected: false,
            has_app_id: true,
            current_game: None,
            message: msg,
        }
    }

    pub fn disconnect(&mut self) {
        if self.pipe.is_some() {
            let _ = self.send_clear_activity();
        }
        self.pipe = None;
        self.active_game_id = None;
        self.active_game_title = None;
    }

    fn connect(&mut self, app_id: &str) -> Result<(), String> {
        if self.pipe.is_some() && self.client_id == app_id {
            return Ok(());
        }

        self.pipe = None;
        self.client_id = app_id.to_string();

        for idx in 0..=9 {
            let pipe_path = format!(r"\\.\pipe\discord-ipc-{}", idx);
            if let Ok(mut file) = OpenOptions::new().read(true).write(true).open(&pipe_path) {
                let handshake = json!({
                    "v": 1,
                    "client_id": app_id
                });
                if write_frame(&mut file, 0, &handshake.to_string()).is_ok()
                    && read_frame(&mut file).is_ok()
                {
                    self.pipe = Some(file);
                    self.last_error = None;
                    return Ok(());
                }
            }
        }

        let err = "Discord Desktop não encontrado aberto neste PC.".to_string();
        self.last_error = Some(err.clone());
        Err(err)
    }

    fn send_clear_activity(&mut self) -> Result<(), String> {
        let Some(pipe) = self.pipe.as_mut() else {
            return Ok(());
        };
        let payload = json!({
            "cmd": "SET_ACTIVITY",
            "args": {
                "pid": std::process::id(),
                "activity": serde_json::Value::Null
            },
            "nonce": make_nonce()
        });
        write_frame(pipe, 1, &payload.to_string())?;
        let _ = read_frame(pipe);
        Ok(())
    }

    /// Synchronizes current running game with Discord Desktop IPC.
    pub fn sync_activity(
        &mut self,
        enabled: bool,
        configured_app_id: &str,
        running_game: Option<(&str, &str, &str, u64)>, // (game_id, title, store_label, started_at_unix)
    ) {
        let app_id = configured_app_id.trim();
        if !enabled || !is_valid_discord_app_id(app_id) {
            self.disconnect();
            return;
        }

        let Some((game_id, title, store_label, started_at)) = running_game else {
            if self.active_game_id.is_some() {
                if self.send_clear_activity().is_err() {
                    self.pipe = None;
                }
                self.active_game_id = None;
                self.active_game_title = None;
            }
            return;
        };

        // Already broadcasting this exact game on an open pipe
        if self.pipe.is_some()
            && self.client_id == app_id
            && self.active_game_id.as_deref() == Some(game_id)
        {
            return;
        }

        if self.connect(app_id).is_err() {
            return;
        }

        let details = truncate_str(title, 120);
        let state_text = truncate_str(&format!("Via GameHub ({})", store_label), 120);
        let payload = json!({
            "cmd": "SET_ACTIVITY",
            "args": {
                "pid": std::process::id(),
                "activity": {
                    "details": details,
                    "state": state_text,
                    "timestamps": {
                        "start": started_at
                    },
                    "assets": {
                        "large_text": "GameHub Launcher"
                    }
                }
            },
            "nonce": make_nonce()
        });

        let send_res = if let Some(pipe) = self.pipe.as_mut() {
            write_frame(pipe, 1, &payload.to_string()).and_then(|_| read_frame(pipe).map(|_| ()))
        } else {
            Err("Sem conexão IPC".to_string())
        };

        match send_res {
            Ok(_) => {
                self.active_game_id = Some(game_id.to_string());
                self.active_game_title = Some(title.to_string());
                self.last_error = None;
            }
            Err(err) => {
                self.pipe = None;
                self.active_game_id = None;
                self.active_game_title = None;
                self.last_error = Some(err);
            }
        }
    }

    pub fn test_connection(&mut self, configured_app_id: &str) -> Result<String, String> {
        let app_id = configured_app_id.trim();
        if !is_valid_discord_app_id(app_id) {
            return Err(
                "Informe um Discord Application ID numérico válido (17 a 20 dígitos).".to_string(),
            );
        }
        self.connect(app_id)?;
        Ok("Conexão com o Discord Desktop confirmada com sucesso!".to_string())
    }
}

pub fn is_valid_discord_app_id(id: &str) -> bool {
    let trimmed = id.trim();
    trimmed.len() >= 15 && trimmed.len() <= 22 && trimmed.chars().all(|c| c.is_ascii_digit())
}

fn write_frame(pipe: &mut File, opcode: u32, json_payload: &str) -> Result<(), String> {
    let bytes = json_payload.as_bytes();
    let len = bytes.len() as u32;
    let mut header = [0u8; 8];
    header[0..4].copy_from_slice(&opcode.to_le_bytes());
    header[4..8].copy_from_slice(&len.to_le_bytes());
    pipe.write_all(&header)
        .and_then(|_| pipe.write_all(bytes))
        .and_then(|_| pipe.flush())
        .map_err(|e| format!("Falha ao enviar ao Discord IPC: {}", e))
}

fn read_frame(pipe: &mut File) -> Result<(u32, String), String> {
    let mut header = [0u8; 8];
    pipe.read_exact(&mut header)
        .map_err(|e| format!("Falha ao ler cabeçalho do Discord IPC: {}", e))?;
    let opcode = u32::from_le_bytes([header[0], header[1], header[2], header[3]]);
    let len = u32::from_le_bytes([header[4], header[5], header[6], header[7]]) as usize;
    if len > 256 * 1024 {
        return Err("Resposta inesperada do Discord IPC.".to_string());
    }
    let mut body = vec![0u8; len];
    if len > 0 {
        pipe.read_exact(&mut body)
            .map_err(|e| format!("Falha ao ler corpo do Discord IPC: {}", e))?;
    }
    let text = String::from_utf8_lossy(&body).to_string();
    Ok((opcode, text))
}

fn make_nonce() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("gh-{}", nanos)
}

fn truncate_str(s: &str, max_chars: usize) -> String {
    if s.chars().count() <= max_chars {
        s.to_string()
    } else {
        let mut out: String = s.chars().take(max_chars.saturating_sub(3)).collect();
        out.push_str("...");
        out
    }
}
