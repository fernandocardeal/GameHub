use crate::models::LauncherDef;
use std::sync::OnceLock;

const LAUNCHERS_JSON: &str = include_str!("../data/launchers.json");

static CATALOG: OnceLock<Vec<LauncherDef>> = OnceLock::new();

pub fn launchers() -> &'static [LauncherDef] {
    CATALOG.get_or_init(|| {
        serde_json::from_str::<Vec<LauncherDef>>(LAUNCHERS_JSON)
            .expect("launchers.json embutido deve ser JSON válido")
    })
}

pub fn find_launcher(id: &str) -> Option<&'static LauncherDef> {
    launchers()
        .iter()
        .find(|l| l.id.eq_ignore_ascii_case(id))
}

pub fn is_valid_store_id(id: &str) -> bool {
    id.eq_ignore_ascii_case("external") || find_launcher(id).is_some()
}
