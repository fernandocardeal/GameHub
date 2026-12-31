use serde::{Deserialize, Serialize};
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::Command;

const CREATE_NO_WINDOW: u32 = 0x08000000;
const USER_AGENT: &str = "GameHubLauncher/1.0 (Windows Desktop Updater)";

pub const GITHUB_OWNER: &str = "fernandocardeal";
pub const GITHUB_REPO: &str = "GameHub";
pub const CURRENT_VERSION: &str = env!("CARGO_PKG_VERSION");

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_notes: String,
    pub release_url: String,
    pub published_at: Option<String>,
    pub installer_url: Option<String>,
    pub installer_name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GithubRelease {
    tag_name: Option<String>,
    body: Option<String>,
    html_url: Option<String>,
    published_at: Option<String>,
    #[serde(default)]
    assets: Vec<GithubAsset>,
}

#[derive(Debug, Deserialize)]
struct GithubAsset {
    name: Option<String>,
    browser_download_url: Option<String>,
}

pub fn check_for_update() -> Result<UpdateInfo, String> {
    let url = format!(
        "https://api.github.com/repos/{}/{}/releases/latest",
        GITHUB_OWNER, GITHUB_REPO
    );

    let output = Command::new("curl.exe")
        .args([
            "-sSL",
            "--fail",
            "--max-time",
            "10",
            "-H",
            "Accept: application/vnd.github+json",
            "-A",
            USER_AGENT,
            &url,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("Erro ao consultar GitHub: {}", e))?;

    if !output.status.success() || output.stdout.is_empty() {
        return Err("Não foi possível verificar atualizações no GitHub agora.".to_string());
    }

    let release: GithubRelease = serde_json::from_slice(&output.stdout)
        .map_err(|e| format!("Resposta inválida da API de Releases: {}", e))?;

    let raw_tag = release
        .tag_name
        .unwrap_or_else(|| CURRENT_VERSION.to_string());
    let latest_clean = raw_tag.trim().trim_start_matches(['v', 'V']).to_string();

    // Prefer NSIS user-scope installer (*-setup.exe), fallback to .exe or .msi
    let chosen_asset = release
        .assets
        .iter()
        .find(|a| {
            a.name
                .as_deref()
                .map(|n| n.to_ascii_lowercase().ends_with("-setup.exe"))
                .unwrap_or(false)
        })
        .or_else(|| {
            release.assets.iter().find(|a| {
                a.name
                    .as_deref()
                    .map(|n| n.to_ascii_lowercase().ends_with(".exe"))
                    .unwrap_or(false)
            })
        })
        .or_else(|| {
            release.assets.iter().find(|a| {
                a.name
                    .as_deref()
                    .map(|n| n.to_ascii_lowercase().ends_with(".msi"))
                    .unwrap_or(false)
            })
        });

    let installer_url = chosen_asset.and_then(|a| a.browser_download_url.clone());
    let installer_name = chosen_asset.and_then(|a| a.name.clone());

    let update_available = is_newer_version(&latest_clean, CURRENT_VERSION);

    Ok(UpdateInfo {
        current_version: CURRENT_VERSION.to_string(),
        latest_version: latest_clean,
        update_available,
        release_notes: release.body.unwrap_or_default().trim().to_string(),
        release_url: release.html_url.unwrap_or_else(|| {
            format!(
                "https://github.com/{}/{}/releases/latest",
                GITHUB_OWNER, GITHUB_REPO
            )
        }),
        published_at: release.published_at,
        installer_url,
        installer_name,
    })
}

pub fn download_and_launch_installer(
    installer_url: &str,
    installer_name: Option<&str>,
) -> Result<String, String> {
    let trimmed = installer_url.trim();
    if !is_trusted_github_url(trimmed) {
        return Err("URL de atualização fora do domínio oficial do GitHub.".to_string());
    }

    let update_dir = std::env::temp_dir().join("GameHubUpdate");
    fs::create_dir_all(&update_dir)
        .map_err(|e| format!("Falha ao preparar pasta temporária: {}", e))?;

    let raw_name = installer_name
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("GameHub-Update-setup.exe");
    let safe_name: String = raw_name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_') {
                c
            } else {
                '_'
            }
        })
        .collect();
    let dest: PathBuf = update_dir.join(safe_name);
    let dest_str = dest.to_string_lossy().to_string();

    let status = Command::new("curl.exe")
        .args([
            "-sSL",
            "--fail",
            "--max-time",
            "120",
            "-A",
            USER_AGENT,
            "-o",
            &dest_str,
            trimmed,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .status()
        .map_err(|e| format!("Erro ao baixar instalador: {}", e))?;

    if !status.success() || !dest.is_file() {
        return Err("Falha ao baixar o instalador da nova versão.".to_string());
    }

    // Verify valid executable/MSI header before launching
    let head = fs::read(&dest)
        .map_err(|e| format!("Erro ao verificar instalador baixado: {}", e))?;
    let valid_pe = head.len() > 1024 && head.starts_with(b"MZ");
    let valid_msi = head.len() > 1024 && head.starts_with(&[0xD0, 0xCF, 0x11, 0xE0]);
    if !valid_pe && !valid_msi {
        let _ = fs::remove_file(&dest);
        return Err("O arquivo baixado não é um instalador Windows válido.".to_string());
    }

    if dest_str.to_ascii_lowercase().ends_with(".msi") {
        Command::new("msiexec.exe")
            .args(["/i", &dest_str])
            .spawn()
            .map_err(|e| format!("Falha ao abrir instalador MSI: {}", e))?;
    } else {
        Command::new(&dest)
            .spawn()
            .map_err(|e| format!("Falha ao iniciar o instalador de atualização: {}", e))?;
    }

    Ok(dest_str)
}

fn is_trusted_github_url(url: &str) -> bool {
    let lower = url.to_ascii_lowercase();
    lower.starts_with("https://github.com/")
        || lower.starts_with("https://objects.githubusercontent.com/")
        || lower.starts_with("https://release-assets.githubusercontent.com/")
}

fn parse_semver(v: &str) -> (u64, u64, u64) {
    let core = v
        .trim()
        .trim_start_matches(['v', 'V'])
        .split('-')
        .next()
        .unwrap_or("");
    let mut parts = core.split('.');
    let major = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let minor = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    let patch = parts.next().and_then(|s| s.parse().ok()).unwrap_or(0);
    (major, minor, patch)
}

pub fn is_newer_version(latest: &str, current: &str) -> bool {
    parse_semver(latest) > parse_semver(current)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_semver_correctly() {
        assert!(is_newer_version("0.2.0", "0.1.0"));
        assert!(is_newer_version("v0.1.1", "0.1.0"));
        assert!(is_newer_version("1.0.0", "0.9.9"));
        assert!(!is_newer_version("0.1.0", "0.1.0"));
        assert!(!is_newer_version("0.0.9", "0.1.0"));
    }
}
