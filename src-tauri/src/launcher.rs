use crate::models::LaunchMethod;
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Child, Command};

const CREATE_NO_WINDOW: u32 = 0x08000000;

/// Launches a game and returns `Some(Child)` when spawned directly as an executable,
/// or `None` when delegated to a URI protocol / Xbox App shell launcher.
pub fn launch_game(method: &LaunchMethod) -> Result<Option<Child>, String> {
    match method {
        LaunchMethod::Uri { uri } => {
            Command::new("cmd")
                .args(["/C", "start", "", uri])
                .creation_flags(CREATE_NO_WINDOW)
                .spawn()
                .map_err(|e| format!("Falha ao abrir URI {}: {}", uri, e))?;
            Ok(None)
        }
        LaunchMethod::XboxApp { aumid } => {
            let target = format!("shell:AppsFolder\\{}", aumid);
            Command::new("explorer.exe")
                .arg(&target)
                .spawn()
                .map_err(|e| format!("Falha ao iniciar app Xbox {}: {}", aumid, e))?;
            Ok(None)
        }
        LaunchMethod::Executable {
            path,
            args,
            working_dir,
        } => {
            let exe = Path::new(path);
            if !exe.exists() {
                return Err(format!("Executável não encontrado: {}", path));
            }
            let mut cmd = Command::new(exe);
            if !args.is_empty() {
                cmd.args(args);
            }
            if let Some(dir) = working_dir {
                let dir_path = Path::new(dir);
                if dir_path.is_dir() {
                    cmd.current_dir(dir_path);
                }
            } else if let Some(parent) = exe.parent() {
                cmd.current_dir(parent);
            }
            let child = cmd
                .spawn()
                .map_err(|e| format!("Falha ao executar {}: {}", path, e))?;
            Ok(Some(child))
        }
    }
}

pub fn open_folder(path_str: &str) -> Result<(), String> {
    let path = Path::new(path_str);
    let target = if path.is_file() {
        path.parent().unwrap_or(path)
    } else {
        path
    };
    if !target.exists() {
        return Err(format!("Pasta não encontrada: {}", target.display()));
    }
    Command::new("explorer.exe")
        .arg(target)
        .spawn()
        .map_err(|e| format!("Falha ao abrir Explorer: {}", e))?;
    Ok(())
}

pub fn open_url(url: &str) -> Result<(), String> {
    let trimmed = url.trim();
    let lower = trimmed.to_ascii_lowercase();
    let allowed = [
        "steam://",
        "com.epicgames.launcher://",
        "ms-windows-store://",
        "msxbox://",
        "uplay://",
        "origin2://",
        "rockstar://",
        "goggalaxy://",
        "battlenet://",
        "https://",
        "http://",
    ];
    if !allowed.iter().any(|prefix| lower.starts_with(prefix)) {
        return Err(format!("Protocolo de loja não suportado: {}", trimmed));
    }
    Command::new("explorer.exe")
        .arg(trimmed)
        .spawn()
        .map_err(|e| format!("Falha ao abrir loja/launcher: {}", e))?;
    Ok(())
}

pub fn split_args(raw: &str) -> Vec<String> {
    let mut args = Vec::new();
    let mut current = String::new();
    let mut in_quotes = false;

    for ch in raw.chars() {
        match ch {
            '"' => {
                in_quotes = !in_quotes;
            }
            c if c.is_whitespace() && !in_quotes => {
                if !current.is_empty() {
                    args.push(std::mem::take(&mut current));
                }
            }
            _ => current.push(ch),
        }
    }
    if !current.is_empty() {
        args.push(current);
    }
    args
}
