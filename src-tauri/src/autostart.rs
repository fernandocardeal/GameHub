use winreg::enums::*;
use winreg::RegKey;

const RUN_SUBKEY: &str = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const VALUE_NAME: &str = "GameHub";

pub fn apply_autostart(enabled: bool, minimized: bool) -> Result<(), String> {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (key, _) = hkcu
        .create_subkey(RUN_SUBKEY)
        .map_err(|e| format!("Falha ao acessar chave Run do Registro: {}", e))?;

    if !enabled {
        match key.delete_value(VALUE_NAME) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(format!("Falha ao remover inicialização automática: {}", e)),
        }
    } else {
        let exe = std::env::current_exe()
            .map_err(|e| format!("Falha ao identificar executável atual: {}", e))?;
        let exe_str = exe.to_string_lossy();
        let command = if minimized {
            format!("\"{}\" --minimized", exe_str)
        } else {
            format!("\"{}\"", exe_str)
        };
        key.set_value(VALUE_NAME, &command)
            .map_err(|e| format!("Falha ao gravar inicialização automática: {}", e))?;
        Ok(())
    }
}

pub fn read_autostart_state() -> (bool, bool) {
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let Ok(key) = hkcu.open_subkey(RUN_SUBKEY) else {
        return (false, false);
    };
    match key.get_value::<String, _>(VALUE_NAME) {
        Ok(val) if !val.trim().is_empty() => {
            let minimized = val.to_ascii_lowercase().contains("--minimized");
            (true, minimized)
        }
        _ => (false, false),
    }
}
