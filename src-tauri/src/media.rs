use base64::{engine::general_purpose::STANDARD, Engine};
use std::fs::File;
use std::io::Read;
use std::path::Path;

const MAX_IMAGE_BYTES: u64 = 10 * 1024 * 1024; // 10 MB safety cap

fn detect_mime_from_magic(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() < 4 {
        return None;
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Some("image/jpeg");
    }
    if bytes.len() >= 8 && bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Some("image/png");
    }
    if bytes.len() >= 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("image/webp");
    }
    if bytes.starts_with(b"GIF8") {
        return Some("image/gif");
    }
    if bytes.starts_with(b"BM") {
        return Some("image/bmp");
    }
    if bytes.starts_with(&[0x00, 0x00, 0x01, 0x00]) {
        return Some("image/x-icon");
    }
    None
}

pub fn read_image_as_data_uri(path_str: &str) -> Result<String, String> {
    let path = Path::new(path_str);
    let mut file = File::open(path).map_err(|_| format!("Imagem não encontrada: {}", path_str))?;
    let meta = file
        .metadata()
        .map_err(|e| format!("Erro ao ler metadados: {}", e))?;

    if !meta.is_file() {
        return Err(format!("Caminho inválido: {}", path_str));
    }
    let len = meta.len();
    if len == 0 {
        return Err("Arquivo de imagem vazio.".to_string());
    }
    if len > MAX_IMAGE_BYTES {
        return Err("Imagem excede o limite de 10 MB.".to_string());
    }

    let mut bytes = Vec::with_capacity(len as usize);
    file.read_to_end(&mut bytes)
        .map_err(|e| format!("Erro ao ler imagem: {}", e))?;

    let mime = detect_mime_from_magic(&bytes).ok_or_else(|| {
        let ext = path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("desconhecido");
        format!("Formato de imagem inválido ou não suportado: .{}", ext)
    })?;

    let prefix = format!("data:{};base64,", mime);
    let b64_len = ((bytes.len() + 2) / 3) * 4;
    let mut out = String::with_capacity(prefix.len() + b64_len);
    out.push_str(&prefix);
    STANDARD.encode_string(&bytes, &mut out);
    Ok(out)
}
