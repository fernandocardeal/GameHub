use crate::launcher;
use crate::models::Game;
use std::path::Path;
use std::process::Command;
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
use winreg::RegKey;

pub fn uninstall_game(game: &Game) -> Result<String, String> {
    // 1. Steam native uninstall protocol
    if game.store.eq_ignore_ascii_case("steam") {
        if let Some(app_id) = game.id.strip_prefix("steam:") {
            let uri = format!("steam://uninstall/{}", app_id);
            launcher::open_url(&uri)?;
            return Ok(format!(
                "Desinstalador oficial da Steam aberto para {}.",
                game.title
            ));
        }
    }

    // 2. Xbox / Microsoft Store apps -> Windows Installed Apps Settings
    if game.store.eq_ignore_ascii_case("xbox") {
        Command::new("explorer.exe")
            .arg("ms-settings:appsfeatures")
            .spawn()
            .map_err(|e| format!("Falha ao abrir Aplicativos Instalados do Windows: {}", e))?;
        return Ok(
            "Configurações de Aplicativos do Windows aberta para desinstalar o jogo Xbox."
                .to_string(),
        );
    }

    // 3. Look for official Windows Registry UninstallString matching install_dir or title
    if let Some(cmd_str) = find_registry_uninstall_command(game) {
        spawn_uninstall_command(&cmd_str)?;
        return Ok(format!(
            "Desinstalador oficial iniciado para {}.",
            game.title
        ));
    }

    // 4. Look for local uninstaller executable in install_dir (unins000.exe, uninstall.exe, etc.)
    if let Some(dir) = &game.install_dir {
        let root = Path::new(dir);
        if root.is_dir() {
            for candidate in [
                "unins000.exe",
                "unins001.exe",
                "uninstall.exe",
                "Uninstall.exe",
                "UninstallGame.exe",
            ] {
                let p = root.join(candidate);
                if p.is_file() {
                    Command::new(&p)
                        .current_dir(root)
                        .spawn()
                        .map_err(|e| format!("Falha ao abrir {}: {}", candidate, e))?;
                    return Ok(format!("Desinstalador {} iniciado.", candidate));
                }
            }
        }
    }

    // 5. Epic Games Launcher fallback
    if game.store.eq_ignore_ascii_case("epic") {
        let _ = launcher::open_url("com.epicgames.launcher://store");
        return Ok(
            "Epic Games Launcher aberto. Remova o jogo pela biblioteca da Epic.".to_string(),
        );
    }

    // 6. Portable / manual game without uninstaller -> open folder in Explorer safely
    if let Some(dir) = &game.install_dir {
        launcher::open_folder(dir)?;
        return Ok(
            "Jogo portátil sem desinstalador automático. Pasta aberta no Explorer para remoção manual."
                .to_string(),
        );
    }

    Err("Desinstalador não encontrado para este jogo.".to_string())
}

fn norm(s: &str) -> String {
    s.trim()
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_ascii_lowercase()
}

fn find_registry_uninstall_command(game: &Game) -> Option<String> {
    let target_dir = game.install_dir.as_deref().map(norm).filter(|s| !s.is_empty());
    let target_title = game.default_title.trim().to_ascii_lowercase();

    let roots = [
        (
            HKEY_LOCAL_MACHINE,
            "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
        ),
        (
            HKEY_LOCAL_MACHINE,
            "SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
        ),
        (
            HKEY_CURRENT_USER,
            "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
        ),
    ];

    for (hive, subkey) in roots {
        let Ok(base) = RegKey::predef(hive).open_subkey(subkey) else {
            continue;
        };
        for name in base.enum_keys().flatten() {
            let Ok(item) = base.open_subkey(&name) else {
                continue;
            };
            let uninstall_str = item
                .get_value::<String, _>("UninstallString")
                .ok()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());
            let Some(cmd) = uninstall_str else {
                continue;
            };

            let install_loc = item
                .get_value::<String, _>("InstallLocation")
                .ok()
                .map(|s| norm(&s))
                .filter(|s| !s.is_empty());
            let display_name = item
                .get_value::<String, _>("DisplayName")
                .ok()
                .map(|s| s.trim().to_ascii_lowercase())
                .unwrap_or_default();

            let dir_match = match (&target_dir, &install_loc) {
                (Some(td), Some(il)) => td == il,
                _ => false,
            };
            let name_match = !target_title.is_empty() && display_name == target_title;

            if dir_match || name_match {
                return Some(cmd);
            }
        }
    }

    None
}

fn spawn_uninstall_command(raw_cmd: &str) -> Result<(), String> {
    let trimmed = raw_cmd.trim();
    if trimmed.is_empty() {
        return Err("Comando de desinstalação vazio.".to_string());
    }

    let parts = launcher::split_args(trimmed);
    if parts.is_empty() {
        return Err("Comando de desinstalação inválido.".to_string());
    }

    let mut cmd = Command::new(&parts[0]);
    if parts.len() > 1 {
        cmd.args(&parts[1..]);
    }
    cmd.spawn()
        .map_err(|e| format!("Falha ao iniciar desinstalador: {}", e))?;
    Ok(())
}
