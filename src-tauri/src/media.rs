use base64::{engine::general_purpose::STANDARD, Engine};
use std::fs;
use std::path::Path;

const MAX_IMAGE_BYTES: u64 = 12 * 1024 * 1024; // 12 MB safety cap

pub fn read_image_as_data_uri(path_str: &str) -> Result<String, String> {
    let path = Path::new(path_str);
    if !path.is_file() {
        return Err(format!("Imagem não encontrada: {}", path_str));
    }

    let meta = fs::metadata(path).map_err(|e| format!("Erro ao ler metadados: {}", e))?;
    if meta.len() > MAX_IMAGE_BYTES {
        return Err("Imagem excede o limite de 12 MB.".to_string());
    }

    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|s| s.to_ascii_lowercase())
        .unwrap_or_default();

    let mime = match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "bmp" => "image/bmp",
        "ico" => "image/x-icon",
        "svg" => "image/svg+xml",
        _ => return Err(format!("Formato de imagem não suportado: .{}", ext)),
    };

    let bytes = fs::read(path).map_err(|e| format!("Erro ao ler imagem: {}", e))?;
    let encoded = STANDARD.encode(&bytes);
    Ok(format!("data:{};base64,{}", mime, encoded))
}
