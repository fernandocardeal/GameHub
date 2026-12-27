use crate::models::{Game, LaunchMethod};
use std::collections::HashMap;
use std::ffi::OsString;
use std::os::windows::ffi::OsStringExt;
use std::path::Path;
use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
use windows_sys::Win32::System::Diagnostics::ToolHelp::{
    CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
};
use windows_sys::Win32::System::Threading::{
    OpenProcess, QueryFullProcessImageNameW, TerminateProcess, PROCESS_QUERY_LIMITED_INFORMATION,
    PROCESS_TERMINATE,
};

#[derive(Debug, Clone)]
pub struct RunningProcess {
    pub pid: u32,
    pub norm_path: String,
}

/// Takes a single lightweight Win32 snapshot of all running user processes with their normalized exe paths.
pub fn snapshot_running_processes() -> Vec<RunningProcess> {
    let self_pid = std::process::id();
    let mut out = Vec::new();

    unsafe {
        let snapshot = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snapshot == INVALID_HANDLE_VALUE {
            return out;
        }

        let mut entry: PROCESSENTRY32W = std::mem::zeroed();
        entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;

        if Process32FirstW(snapshot, &mut entry) != 0 {
            loop {
                let pid = entry.th32ProcessID;
                if pid > 4 && pid != self_pid {
                    if let Some(full_path) = query_process_image_path(pid) {
                        out.push(RunningProcess {
                            pid,
                            norm_path: normalize_win_path(&full_path),
                        });
                    }
                }
                if Process32NextW(snapshot, &mut entry) == 0 {
                    break;
                }
            }
        }

        CloseHandle(snapshot);
    }

    out
}

/// Matches a process snapshot against all games in the library and returns `game_id -> Vec<pid>`.
pub fn match_running_games(
    games: &[Game],
    procs: &[RunningProcess],
) -> HashMap<String, Vec<u32>> {
    let mut matches: HashMap<String, Vec<u32>> = HashMap::new();

    for game in games {
        let exe_norm = match &game.launch {
            LaunchMethod::Executable { path, .. } if !path.trim().is_empty() => {
                Some(normalize_win_path(path))
            }
            _ => None,
        };
        let dir_prefix = game.install_dir.as_deref().and_then(normalize_dir_prefix);

        if exe_norm.is_none() && dir_prefix.is_none() {
            continue;
        }

        let mut pids = Vec::new();
        for p in procs {
            let matched_exe = exe_norm
                .as_deref()
                .map(|target| p.norm_path == target)
                .unwrap_or(false);
            let matched_dir = dir_prefix
                .as_deref()
                .map(|dir| p.norm_path.starts_with(dir) && !is_ignored_helper_exe(&p.norm_path))
                .unwrap_or(false);

            if matched_exe || matched_dir {
                pids.push(p.pid);
            }
        }

        if !pids.is_empty() {
            matches.insert(game.id.clone(), pids);
        }
    }

    matches
}

/// Terminates all active processes matching the given game (direct exe + processes inside install_dir).
pub fn terminate_game_processes(game: &Game, extra_pids: &[u32]) -> Result<usize, String> {
    let procs = snapshot_running_processes();
    let mut matched = match_running_games(std::slice::from_ref(game), &procs)
        .remove(&game.id)
        .unwrap_or_default();

    for &pid in extra_pids {
        if pid > 4 && !matched.contains(&pid) {
            matched.push(pid);
        }
    }

    if matched.is_empty() {
        return Err("Nenhum processo ativo encontrado para este jogo.".to_string());
    }

    let mut terminated = 0usize;
    for pid in matched {
        unsafe {
            let handle = OpenProcess(PROCESS_TERMINATE, 0, pid);
            if !handle.is_null() {
                if TerminateProcess(handle, 0) != 0 {
                    terminated += 1;
                }
                CloseHandle(handle);
            }
        }
    }

    if terminated == 0 {
        return Err(
            "Não foi possível encerrar o processo (o jogo pode estar rodando como Administrador)."
                .to_string(),
        );
    }

    Ok(terminated)
}

fn query_process_image_path(pid: u32) -> Option<String> {
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
        if handle.is_null() {
            return None;
        }
        let mut buf = [0u16; 1024];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(handle, 0, buf.as_mut_ptr(), &mut len);
        CloseHandle(handle);
        if ok != 0 && len > 0 {
            Some(
                OsString::from_wide(&buf[..len as usize])
                    .to_string_lossy()
                    .to_string(),
            )
        } else {
            None
        }
    }
}

fn is_ignored_helper_exe(norm_path: &str) -> bool {
    let file = Path::new(norm_path)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("");
    file.contains("crashreport")
        || file.contains("crashhandler")
        || file.contains("unins")
        || file.contains("redist")
        || file.contains("vc_redist")
        || file.contains("easyanticheat_setup")
        || file.contains("battleye")
}

pub fn normalize_win_path(p: &str) -> String {
    p.trim()
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_ascii_lowercase()
}

pub fn normalize_dir_prefix(dir: &str) -> Option<String> {
    let norm = normalize_win_path(dir);
    // Safety: never match whole drive roots or generic top-level program folders
    if norm.len() < 8
        || norm.ends_with(':')
        || norm == r"c:\program files"
        || norm == r"c:\program files (x86)"
    {
        return None;
    }
    Some(format!("{}\\", norm))
}
