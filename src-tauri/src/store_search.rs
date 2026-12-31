use crate::models::{FreebieOffer, StoreOffer, StoreSearchResponse, WishlistItem};
use crate::net_cache::TtlCache;
use crate::storage;
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::io::Write;
use std::os::windows::process::CommandExt;
use std::process::{Command, Stdio};
use std::sync::OnceLock;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use winreg::enums::{HKEY_CLASSES_ROOT, HKEY_CURRENT_USER};
use winreg::RegKey;

const CREATE_NO_WINDOW: u32 = 0x08000000;
const BROWSER_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

static LAUNCHERS_CACHE: OnceLock<InstalledLaunchers> = OnceLock::new();
static SEARCH_CACHE: OnceLock<TtlCache<StoreSearchResponse>> = OnceLock::new();
static FREEBIES_CACHE: OnceLock<TtlCache<Vec<FreebieOffer>>> = OnceLock::new();
static STEAM_SALE_END_CACHE: OnceLock<TtlCache<Option<String>>> = OnceLock::new();

fn search_cache() -> &'static TtlCache<StoreSearchResponse> {
    SEARCH_CACHE.get_or_init(|| TtlCache::new(Duration::from_secs(480), 48))
}

fn freebies_cache() -> &'static TtlCache<Vec<FreebieOffer>> {
    FREEBIES_CACHE.get_or_init(|| TtlCache::new(Duration::from_secs(900), 4))
}

fn steam_sale_end_cache() -> &'static TtlCache<Option<String>> {
    STEAM_SALE_END_CACHE.get_or_init(|| TtlCache::new(Duration::from_secs(1800), 120))
}

#[derive(Debug, Clone, Default)]
struct InstalledLaunchers {
    steam: bool,
    epic: bool,
    gog: bool,
    xbox: bool,
}

fn has_protocol_handler(scheme: &str) -> bool {
    RegKey::predef(HKEY_CLASSES_ROOT).open_subkey(scheme).is_ok()
}

fn detect_installed_launchers() -> InstalledLaunchers {
    LAUNCHERS_CACHE
        .get_or_init(|| {
            let steam = has_protocol_handler("steam")
                || RegKey::predef(HKEY_CURRENT_USER)
                    .open_subkey("Software\\Valve\\Steam")
                    .is_ok();
            let epic = has_protocol_handler("com.epicgames.launcher");
            let gog = has_protocol_handler("goggalaxy");
            let xbox =
                has_protocol_handler("ms-windows-store") || has_protocol_handler("msxbox");

            InstalledLaunchers {
                steam,
                epic,
                gog,
                xbox,
            }
        })
        .clone()
}

pub fn search_all_stores(query: &str) -> StoreSearchResponse {
    let started = Instant::now();
    let trimmed = query.trim();
    let stores_checked = vec![
        "steam".to_string(),
        "epic".to_string(),
        "nuuvem".to_string(),
        "ubisoft".to_string(),
        "gog".to_string(),
        "xbox".to_string(),
    ];

    if trimmed.is_empty() {
        return StoreSearchResponse {
            query: String::new(),
            offers: Vec::new(),
            stores_found: Vec::new(),
            stores_checked,
            duration_ms: 0,
        };
    }

    let cache_key = normalize_search_text(trimmed);
    if !cache_key.is_empty() {
        if let Some(mut cached) = search_cache().get(&cache_key) {
            cached.duration_ms = started.elapsed().as_millis() as u64;
            return cached;
        }
    }

    let installed = detect_installed_launchers();
    let mut offers: Vec<StoreOffer> = Vec::new();

    std::thread::scope(|s| {
        let h_steam = s.spawn(|| search_steam(trimmed, installed.steam));
        let h_epic = s.spawn(|| search_epic(trimmed, installed.epic));
        let h_nuuvem = s.spawn(|| search_nuuvem(trimmed));
        let h_ubisoft = s.spawn(|| search_ubisoft(trimmed));
        let h_gog = s.spawn(|| search_gog(trimmed, installed.gog));
        let h_xbox = s.spawn(|| search_xbox(trimmed, installed.xbox));

        for handle in [h_steam, h_epic, h_nuuvem, h_ubisoft, h_gog, h_xbox] {
            if let Ok(batch) = handle.join() {
                offers.extend(batch);
            }
        }
    });

    // Strict relevance filtering so unrelated store recommendations never pollute results
    let query_tokens = significant_tokens(trimmed);
    let query_norm = normalize_search_text(trimmed);
    if !query_tokens.is_empty() {
        for offer in &mut offers {
            offer.relevance = compute_relevance(&offer.title, &query_norm, &query_tokens);
        }
        offers.retain(|o| o.relevance > 0);
    }

    // Deduplicate identical (store_id, web_url) AND identical (store_id, normalized title, price)
    let mut seen_urls: HashSet<String> = HashSet::new();
    let mut seen_titles: HashSet<String> = HashSet::new();
    offers.retain(|o| {
        let url_key = format!("{}|{}", o.store_id, o.web_url.to_ascii_lowercase());
        let title_key = format!(
            "{}|{}|{}",
            o.store_id,
            normalize_search_text(&o.title),
            o.final_price_cents
        );
        seen_urls.insert(url_key) && seen_titles.insert(title_key)
    });

    // If the user didn't search for a DLC/pack and we have real game editions, drop micro-DLC noise
    let user_wants_addon = is_dlc_or_addon(trimmed);
    let has_full_games = offers.iter().any(|o| !is_dlc_or_addon(&o.title));
    if !user_wants_addon && has_full_games {
        offers.retain(|o| !is_dlc_or_addon(&o.title));
    }

    // Cap per store to top 5 most relevant items so UI stays crisp and scannable
    offers.sort_by(|a, b| {
        b.relevance
            .cmp(&a.relevance)
            .then_with(|| a.final_price_cents.cmp(&b.final_price_cents))
    });
    let mut per_store_count: HashMap<String, usize> = HashMap::new();
    offers.retain(|o| {
        let entry = per_store_count.entry(o.store_id.clone()).or_insert(0);
        if *entry >= 5 {
            false
        } else {
            *entry += 1;
            true
        }
    });

    // Default presentation sort: best relevance tier first, then lowest price
    offers.sort_by(|a, b| {
        let tier_a = a.relevance / 40;
        let tier_b = b.relevance / 40;
        tier_b
            .cmp(&tier_a)
            .then_with(|| a.final_price_cents.cmp(&b.final_price_cents))
            .then_with(|| b.discount_percent.cmp(&a.discount_percent))
    });

    // Collect ONLY stores that actually found at least 1 matching offer
    let mut found_set: HashSet<String> = HashSet::new();
    for o in &offers {
        found_set.insert(o.store_id.clone());
    }
    let stores_found: Vec<String> = stores_checked
        .iter()
        .filter(|id| found_set.contains(*id))
        .cloned()
        .collect();

    let resp = StoreSearchResponse {
        query: trimmed.to_string(),
        offers,
        stores_found,
        stores_checked,
        duration_ms: started.elapsed().as_millis() as u64,
    };
    if !cache_key.is_empty() && !resp.offers.is_empty() {
        search_cache().insert(cache_key, resp.clone());
    }
    resp
}

// ============================================================
// 1. STEAM STORE (BRL + Exact Promotion End Date)
// ============================================================

fn search_steam(query: &str, launcher_installed: bool) -> Vec<StoreOffer> {
    let encoded = url_encode(query);
    let url = format!(
        "https://store.steampowered.com/api/storesearch/?term={}&l=brazilian&cc=BR",
        encoded
    );

    let Some(json) = fetch_json(&url, 8) else {
        return Vec::new();
    };
    let Some(items) = json.get("items").and_then(|v| v.as_array()) else {
        return Vec::new();
    };

    let mut offers: Vec<(u64, StoreOffer)> = Vec::new();
    for item in items.iter().take(10) {
        let Some(app_id) = item.get("id").and_then(|v| v.as_u64()) else {
            continue;
        };
        let title = item
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if title.is_empty() {
            continue;
        }

        // Skip entries without pricing (unreleased / unavailable for purchase)
        let Some(price) = item.get("price") else {
            continue;
        };
        let currency = price
            .get("currency")
            .and_then(|v| v.as_str())
            .unwrap_or("BRL")
            .to_string();
        let initial = price.get("initial").and_then(|v| v.as_u64()).unwrap_or(0);
        let final_c = price.get("final").and_then(|v| v.as_u64()).unwrap_or(initial);
        let original_c = initial.max(final_c);
        let discount_pct = calc_discount_percent(original_c, final_c);

        let image_url = Some(format!(
            "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{}/header.jpg",
            app_id
        ));

        offers.push((
            app_id,
            StoreOffer {
                store_id: "steam".to_string(),
                store_name: "Steam".to_string(),
                title,
                edition: None,
                currency,
                original_price_cents: original_c,
                final_price_cents: final_c,
                discount_percent: discount_pct,
                is_free: final_c == 0,
                sale_end_iso: None,
                sale_end_label: None,
                image_url,
                web_url: format!("https://store.steampowered.com/app/{}/", app_id),
                launcher_uri: Some(format!("steam://store/{}", app_id)),
                launcher_installed,
                relevance: 0,
            },
        ));
    }

    // Fetch exact promotion end dates for up to 3 discounted Steam items in parallel!
    let discounted_ids: Vec<u64> = offers
        .iter()
        .filter(|(_, o)| o.discount_percent > 0)
        .take(3)
        .map(|(id, _)| *id)
        .collect();

    if !discounted_ids.is_empty() {
        let mut end_labels: HashMap<u64, String> = HashMap::new();
        std::thread::scope(|s| {
            let handles: Vec<_> = discounted_ids
                .into_iter()
                .map(|id| (id, s.spawn(move || fetch_steam_sale_end(id))))
                .collect();
            for (id, h) in handles {
                if let Ok(Some(label)) = h.join() {
                    end_labels.insert(id, label);
                }
            }
        });

        for (id, offer) in &mut offers {
            if let Some(label) = end_labels.get(id) {
                offer.sale_end_label = Some(label.clone());
            }
        }
    }

    offers.into_iter().map(|(_, o)| o).collect()
}

fn fetch_steam_sale_end(app_id: u64) -> Option<String> {
    let key = app_id.to_string();
    if let Some(cached) = steam_sale_end_cache().get(&key) {
        return cached;
    }

    let url = format!(
        "https://store.steampowered.com/app/{}/?cc=br&l=brazilian",
        app_id
    );
    let output = Command::new("curl.exe")
        .args([
            "-sSL",
            "--max-time",
            "5",
            "-H",
            "Cookie: birthtime=568022401; wants_mature_content=1",
            "-A",
            BROWSER_UA,
            &url,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    if !output.status.success() {
        return None;
    }
    let html = String::from_utf8_lossy(&output.stdout);
    let marker = "game_purchase_discount_countdown";
    let result = (|| {
        let idx = html.find(marker)?;
        let slice = &html[idx..];
        let gt = slice.find('>')?;
        let after = &slice[gt + 1..];
        let lt = after.find('<')?;
        let raw = decode_html_entities(&after[..lt]).trim().to_string();
        if raw.is_empty() {
            return None;
        }
        let cleaned = raw
            .trim_start_matches("PROMOÇÃO ESPECIAL!")
            .trim_start_matches("OFERTA DO DIA!")
            .trim_start_matches("OFERTA DE FIM DE SEMANA!")
            .trim_start_matches("PROMOÇÃO DA SEMANA!")
            .trim()
            .to_string();
        Some(if cleaned.is_empty() { raw } else { cleaned })
    })();
    steam_sale_end_cache().insert(key, result.clone());
    result
}

// ============================================================
// 2. EPIC GAMES STORE (GraphQL BRL + Exact ISO End Date)
// ============================================================

fn search_epic(query: &str, launcher_installed: bool) -> Vec<StoreOffer> {
    let payload = serde_json::json!({
        "query": "query searchStoreQuery($country: String!, $locale: String, $keywords: String) { Catalog { searchStore(count: 10, country: $country, locale: $locale, keywords: $keywords, category: \"games/edition/base|bundles/games|games/edition\") { elements { title productSlug urlSlug catalogNs { mappings(pageType: \"productHome\") { pageSlug } } keyImages { type url } price(country: $country) { totalPrice { discountPrice originalPrice discount currencyCode } lineOffers { appliedRules { endDate } } } } } } }",
        "variables": {
            "country": "BR",
            "locale": "pt-BR",
            "keywords": query
        }
    });

    let Some(json) = post_json(
        "https://store.epicgames.com/graphql",
        &payload.to_string(),
        &[("Origin", "https://store.epicgames.com")],
        9,
    ) else {
        return Vec::new();
    };

    let Some(elements) = json
        .pointer("/data/Catalog/searchStore/elements")
        .and_then(|v| v.as_array())
    else {
        return Vec::new();
    };

    let mut out = Vec::new();
    for el in elements {
        let title = el
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if title.is_empty() {
            continue;
        }

        let slug = el
            .pointer("/catalogNs/mappings/0/pageSlug")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .or_else(|| el.get("productSlug").and_then(|v| v.as_str()).filter(|s| !s.is_empty()))
            .or_else(|| el.get("urlSlug").and_then(|v| v.as_str()).filter(|s| !s.is_empty()));
        let Some(raw_slug) = slug else {
            continue;
        };
        let clean_slug = raw_slug.trim_end_matches("/home");

        let total = match el.pointer("/price/totalPrice") {
            Some(t) => t,
            None => continue,
        };
        let original_c = total
            .get("originalPrice")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        let final_c = total
            .get("discountPrice")
            .and_then(|v| v.as_u64())
            .unwrap_or(original_c);
        let currency = total
            .get("currencyCode")
            .and_then(|v| v.as_str())
            .unwrap_or("BRL")
            .to_string();
        let discount_pct = calc_discount_percent(original_c, final_c);

        // Extract exact ISO promotion end date from lineOffers[].appliedRules[].endDate
        let mut sale_end_iso: Option<String> = None;
        if discount_pct > 0 {
            if let Some(line_offers) = el.pointer("/price/lineOffers").and_then(|v| v.as_array()) {
                'outer: for lo in line_offers {
                    if let Some(rules) = lo.get("appliedRules").and_then(|v| v.as_array()) {
                        for r in rules {
                            if let Some(end) = r.get("endDate").and_then(|v| v.as_str()) {
                                if is_valid_future_iso(end) {
                                    sale_end_iso = Some(end.to_string());
                                    break 'outer;
                                }
                            }
                        }
                    }
                }
            }
        }

        let image_url = pick_epic_image(el.get("keyImages"));
        let web_url = format!("https://store.epicgames.com/pt-BR/p/{}", clean_slug);
        let launcher_uri = Some(format!("com.epicgames.launcher://store/p/{}", clean_slug));

        out.push(StoreOffer {
            store_id: "epic".to_string(),
            store_name: "Epic Games".to_string(),
            title,
            edition: None,
            currency,
            original_price_cents: original_c,
            final_price_cents: final_c,
            discount_percent: discount_pct,
            is_free: final_c == 0,
            sale_end_label: sale_end_iso.as_deref().and_then(format_iso_end_ptbr),
            sale_end_iso,
            image_url,
            web_url,
            launcher_uri,
            launcher_installed,
            relevance: 0,
        });
    }

    out
}

fn pick_epic_image(val: Option<&Value>) -> Option<String> {
    let arr = val?.as_array()?;
    for preferred in [
        "OfferImageWide",
        "DieselStoreFrontWide",
        "Thumbnail",
        "OfferImageTall",
        "DieselStoreFrontTall",
    ] {
        for img in arr {
            if img.get("type").and_then(|v| v.as_str()) == Some(preferred) {
                if let Some(u) = img.get("url").and_then(|v| v.as_str()) {
                    if u.starts_with("http") {
                        return Some(u.to_string());
                    }
                }
            }
        }
    }
    arr.iter()
        .filter_map(|i| i.get("url").and_then(|v| v.as_str()))
        .find(|u| u.starts_with("http"))
        .map(String::from)
}

// ============================================================
// 3. NUUVEM (PC BR Store — BRL + DRM Activation + Sale End)
// ============================================================

fn search_nuuvem(query: &str) -> Vec<StoreOffer> {
    let encoded = url_encode(query);
    let url = format!(
        "https://www.nuuvem.com/br-pt/catalog/platforms/pc/search/{}",
        encoded
    );

    let Some(html) = fetch_text(&url, 10) else {
        return Vec::new();
    };
    parse_nuuvem_html(&html)
}

fn parse_nuuvem_html(html: &str) -> Vec<StoreOffer> {
    let mut out = Vec::new();
    let mut cursor = 0usize;

    while let Some(rel_start) = html[cursor..].find("data-component=\"product-card\"") {
        let abs_marker = cursor + rel_start;
        let article_end = match html[abs_marker..].find("</article>") {
            Some(e) => abs_marker + e,
            None => break,
        };
        let card = &html[abs_marker..article_end];
        cursor = article_end + 10;

        let Some(raw_prod_json) =
            extract_attr_value(card, "data-wishlist-button-product-data-value")
        else {
            continue;
        };
        let decoded_json = decode_html_entities(&raw_prod_json);
        let Ok(prod) = serde_json::from_str::<Value>(&decoded_json) else {
            continue;
        };

        let title = prod
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let web_url = prod
            .get("url")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if title.is_empty() || web_url.is_empty() {
            continue;
        }

        let image_url = prod
            .get("image_url")
            .and_then(|v| v.as_str())
            .filter(|u| u.starts_with("http"))
            .map(String::from);

        let drm = prod
            .pointer("/ga4_item/item_category3")
            .and_then(|v| v.as_str())
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .map(|s| format!("Ativa em {}", s));

        // Parse exact price + optional base price + optional promo end timestamp ("e")
        let fallback_cents = prod
            .get("price")
            .and_then(|v| v.as_f64())
            .map(|f| (f * 100.0).round() as u64)
            .unwrap_or(0);

        let mut final_cents = fallback_cents;
        let mut original_cents = fallback_cents;
        let mut sale_end_label: Option<String> = None;

        if let Some(raw_dp) = extract_attr_value(card, "data-price") {
            let dec = decode_html_entities(&raw_dp);
            if let Ok(dp) = serde_json::from_str::<Value>(&dec) {
                if let Some(v) = dp.get("v").and_then(|x| x.as_u64()) {
                    final_cents = v;
                }
                if let Some(exp_secs) = dp.get("e").and_then(|x| x.as_u64()) {
                    if exp_secs > now_unix() {
                        sale_end_label = Some(format_unix_end_ptbr(exp_secs));
                    }
                }
            }
        }

        if let Some(raw_bp) = extract_attr_value(card, "data-base-price") {
            let dec = decode_html_entities(&raw_bp);
            if let Ok(bp) = serde_json::from_str::<Value>(&dec) {
                if let Some(v) = bp.get("v").and_then(|x| x.as_u64()) {
                    original_cents = v.max(final_cents);
                }
            }
        } else {
            original_cents = original_cents.max(final_cents);
        }

        let discount_pct = calc_discount_percent(original_cents, final_cents);

        out.push(StoreOffer {
            store_id: "nuuvem".to_string(),
            store_name: "Nuuvem".to_string(),
            title,
            edition: drm,
            currency: "BRL".to_string(),
            original_price_cents: original_cents,
            final_price_cents: final_cents,
            discount_percent: discount_pct,
            is_free: final_cents == 0,
            sale_end_iso: None,
            sale_end_label,
            image_url,
            web_url,
            launcher_uri: None,
            launcher_installed: false,
            relevance: 0,
        });

        if out.len() >= 10 {
            break;
        }
    }

    out
}

// ============================================================
// 4. UBISOFT STORE BR (BRL Prices & Editions)
// ============================================================

fn search_ubisoft(query: &str) -> Vec<StoreOffer> {
    let encoded = url_encode(query);
    let url = format!(
        "https://store.ubisoft.com/on/demandware.store/Sites-br_ubisoft-Site/pt_BR/Search-Show?q={}",
        encoded
    );

    let Some(html) = fetch_text(&url, 10) else {
        return Vec::new();
    };
    parse_ubisoft_html(&html)
}

fn parse_ubisoft_html(html: &str) -> Vec<StoreOffer> {
    let mut out = Vec::new();
    let mut cursor = 0usize;

    while let Some(rel_start) = html[cursor..].find("class=\"product-tile") {
        let abs_start = cursor + rel_start;
        // Each tile ends at the next product-tile or </li>
        let next_tile = html[abs_start + 20..]
            .find("class=\"product-tile")
            .map(|i| abs_start + 20 + i)
            .unwrap_or_else(|| (abs_start + 12_000).min(html.len()));
        let tile = &html[abs_start..next_tile];
        cursor = next_tile;

        let Some(raw_tc) = extract_attr_value(tile, "data-tc100") else {
            continue;
        };
        let dec_tc = decode_html_entities(&raw_tc);
        let Ok(tc) = serde_json::from_str::<Value>(&dec_tc) else {
            continue;
        };

        let platform = tc
            .get("platform")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        if !platform.is_empty()
            && (platform.contains("ps4")
                || platform.contains("ps5")
                || platform.contains("xbox")
                || platform.contains("switch")
                || platform.contains("nintendo"))
        {
            continue;
        }

        let prod_name = tc
            .get("productName")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if prod_name.is_empty() {
            continue;
        }

        let edition = tc
            .get("edition")
            .and_then(|v| v.as_str())
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let title = match &edition {
            Some(ed) if !prod_name.to_ascii_lowercase().contains(&ed.to_ascii_lowercase()) => {
                format!("{} - {}", prod_name, ed)
            }
            _ => prod_name,
        };

        let raw_href = extract_attr_value(tile, "data-link")
            .or_else(|| extract_attr_value(tile, "href"))
            .unwrap_or_default();
        if raw_href.is_empty() {
            continue;
        }
        let web_url = if raw_href.starts_with("http") {
            decode_html_entities(&raw_href)
        } else {
            format!("https://store.ubisoft.com{}", decode_html_entities(&raw_href))
        };

        let image_url = extract_attr_value(tile, "data-desktop-src")
            .or_else(|| extract_attr_value(tile, "data-src"))
            .map(|u| decode_html_entities(&u))
            .filter(|u| u.starts_with("http"));

        let sales_text = extract_tag_text_after_class(tile, "price-sales");
        let Some(final_cents) = sales_text.as_deref().and_then(parse_brl_cents) else {
            continue;
        };

        let std_text = extract_tag_text_after_class(tile, "price-item")
            .or_else(|| extract_tag_text_after_class(tile, "price-standard"));
        let original_cents = std_text
            .as_deref()
            .and_then(parse_brl_cents)
            .map(|v| v.max(final_cents))
            .unwrap_or(final_cents);

        let discount_pct = calc_discount_percent(original_cents, final_cents);

        out.push(StoreOffer {
            store_id: "ubisoft".to_string(),
            store_name: "Ubisoft Store".to_string(),
            title,
            edition: Some(
                edition
                    .map(|e| format!("PC - {}", e))
                    .unwrap_or_else(|| "PC - Ubisoft Connect".to_string()),
            ),
            currency: "BRL".to_string(),
            original_price_cents: original_cents,
            final_price_cents: final_cents,
            discount_percent: discount_pct,
            is_free: final_cents == 0,
            sale_end_iso: None,
            sale_end_label: None,
            image_url,
            web_url,
            launcher_uri: None,
            launcher_installed: false,
            relevance: 0,
        });

        if out.len() >= 10 {
            break;
        }
    }

    out
}

// ============================================================
// 5. GOG CATALOG (BRL Prices + GOG Galaxy URI)
// ============================================================

fn search_gog(query: &str, launcher_installed: bool) -> Vec<StoreOffer> {
    let encoded = url_encode(query);
    let url = format!(
        "https://catalog.gog.com/v1/catalog?limit=10&query=like:{}&productType=in:game,pack&countryCode=BR&currencyCode=BRL",
        encoded
    );

    let Some(json) = fetch_json(&url, 8) else {
        return Vec::new();
    };
    let Some(products) = json.get("products").and_then(|v| v.as_array()) else {
        return Vec::new();
    };

    let mut out = Vec::new();
    for prod in products {
        let title = prod
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let slug = prod
            .get("slug")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if title.is_empty() || slug.is_empty() {
            continue;
        }

        let Some(price) = prod.get("price") else {
            continue;
        };
        let final_str = price
            .pointer("/finalMoney/amount")
            .and_then(|v| v.as_str())
            .unwrap_or("");
        let base_str = price
            .pointer("/baseMoney/amount")
            .and_then(|v| v.as_str())
            .unwrap_or(final_str);

        let Some(final_cents) = parse_decimal_cents(final_str) else {
            continue;
        };
        let original_cents = parse_decimal_cents(base_str)
            .unwrap_or(final_cents)
            .max(final_cents);
        let discount_pct = calc_discount_percent(original_cents, final_cents);

        let image_url = prod
            .get("coverHorizontal")
            .and_then(|v| v.as_str())
            .or_else(|| prod.get("coverVertical").and_then(|v| v.as_str()))
            .filter(|u| !u.is_empty())
            .map(String::from);

        let web_url = format!("https://www.gog.com/en/game/{}", slug);
        let launcher_uri = Some(format!("goggalaxy://openStoreUrl/{}", web_url));

        out.push(StoreOffer {
            store_id: "gog".to_string(),
            store_name: "GOG".to_string(),
            title,
            edition: Some("DRM-Free".to_string()),
            currency: "BRL".to_string(),
            original_price_cents: original_cents,
            final_price_cents: final_cents,
            discount_percent: discount_pct,
            is_free: final_cents == 0,
            sale_end_iso: None,
            sale_end_label: None,
            image_url,
            web_url,
            launcher_uri,
            launcher_installed,
            relevance: 0,
        });
    }

    out
}

// ============================================================
// 6. XBOX / MICROSOFT STORE BR (BRL + Exact ISO Promo End Date)
// ============================================================

fn search_xbox(query: &str, launcher_installed: bool) -> Vec<StoreOffer> {
    let encoded = url_encode(query);
    let suggest_url = format!(
        "https://www.microsoft.com/msstoreapiprod/api/autosuggest?market=pt-br&clientId=7F27B536-CF6B-4C65-8638-A0F8CBDFCA65&sources=DCatAll-Products&counts=8&query={}",
        encoded
    );

    let Some(sjson) = fetch_json(&suggest_url, 8) else {
        return Vec::new();
    };

    let mut big_ids: Vec<String> = Vec::new();
    if let Some(sets) = sjson.get("ResultSets").and_then(|v| v.as_array()) {
        for set in sets {
            if let Some(suggests) = set.get("Suggests").and_then(|v| v.as_array()) {
                for item in suggests {
                    let src = item.get("Source").and_then(|v| v.as_str()).unwrap_or("");
                    if !src.eq_ignore_ascii_case("Jogo") && !src.eq_ignore_ascii_case("Game") {
                        continue;
                    }
                    if let Some(metas) = item.get("Metas").and_then(|v| v.as_array()) {
                        for m in metas {
                            if m.get("Key").and_then(|v| v.as_str()) == Some("BigCatalogId") {
                                if let Some(id) = m.get("Value").and_then(|v| v.as_str()) {
                                    if !id.is_empty() && !big_ids.contains(&id.to_string()) {
                                        big_ids.push(id.to_string());
                                    }
                                }
                            }
                        }
                    }
                    if big_ids.len() >= 6 {
                        break;
                    }
                }
            }
        }
    }

    if big_ids.is_empty() {
        return Vec::new();
    }

    let catalog_url = format!(
        "https://displaycatalog.mp.microsoft.com/v7.0/products?bigIds={}&market=BR&languages=pt-BR",
        big_ids.join(",")
    );
    let Some(cjson) = fetch_json(&catalog_url, 9) else {
        return Vec::new();
    };
    let Some(products) = cjson.get("Products").and_then(|v| v.as_array()) else {
        return Vec::new();
    };

    let mut out = Vec::new();
    for prod in products {
        let product_id = prod
            .get("ProductId")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let lp = match prod.pointer("/LocalizedProperties/0") {
            Some(v) => v,
            None => continue,
        };
        let title = lp
            .get("ProductTitle")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if title.is_empty() || product_id.is_empty() {
            continue;
        }

        // Find best purchasable availability with real price (skip Game Pass / Redeem-only R$ 0 placeholders)
        let mut chosen_list: Option<f64> = None;
        let mut chosen_msrp: Option<f64> = None;
        let mut chosen_end: Option<String> = None;

        if let Some(skus) = prod.get("DisplaySkuAvailabilities").and_then(|v| v.as_array()) {
            for sku in skus {
                if let Some(avails) = sku.get("Availabilities").and_then(|v| v.as_array()) {
                    for av in avails {
                        let has_purchase = av
                            .get("Actions")
                            .and_then(|v| v.as_array())
                            .map(|a| a.iter().any(|x| x.as_str() == Some("Purchase")))
                            .unwrap_or(false);
                        if !has_purchase {
                            continue;
                        }
                        if let Some(price) = av.pointer("/OrderManagementData/Price") {
                            let Some(lp_val) = price.get("ListPrice").and_then(|v| v.as_f64())
                            else {
                                continue;
                            };
                            let msrp = price.get("MSRP").and_then(|v| v.as_f64());
                            let end_date = av
                                .pointer("/Conditions/EndDate")
                                .and_then(|v| v.as_str())
                                .filter(|d| is_valid_future_iso(d))
                                .map(String::from);

                            // Prefer a paid purchase entry over a 0.00 subscription/trial entry
                            let should_take = match chosen_list {
                                None => true,
                                Some(prev) if prev == 0.0 && lp_val > 0.0 => true,
                                Some(prev) if lp_val > 0.0 && lp_val < prev => true,
                                _ => false,
                            };
                            if should_take {
                                chosen_list = Some(lp_val);
                                chosen_msrp = msrp;
                                chosen_end = end_date;
                            }
                        }
                    }
                }
            }
        }

        let Some(list_val) = chosen_list else {
            continue;
        };
        let final_cents = (list_val * 100.0).round() as u64;
        let original_cents = chosen_msrp
            .map(|m| (m * 100.0).round() as u64)
            .unwrap_or(final_cents)
            .max(final_cents);
        let discount_pct = calc_discount_percent(original_cents, final_cents);

        // Only show sale_end if item is actually discounted!
        let sale_end_iso = if discount_pct > 0 { chosen_end } else { None };
        let sale_end_label = sale_end_iso.as_deref().and_then(format_iso_end_ptbr);

        let image_url = pick_xbox_image(lp.get("Images"));

        out.push(StoreOffer {
            store_id: "xbox".to_string(),
            store_name: "Xbox / Microsoft Store".to_string(),
            title,
            edition: Some("Microsoft Store".to_string()),
            currency: "BRL".to_string(),
            original_price_cents: original_cents,
            final_price_cents: final_cents,
            discount_percent: discount_pct,
            is_free: final_cents == 0,
            sale_end_iso,
            sale_end_label,
            image_url,
            web_url: format!("https://www.xbox.com/pt-BR/games/store/-/{}", product_id),
            launcher_uri: Some(format!("ms-windows-store://pdp/?ProductId={}", product_id)),
            launcher_installed,
            relevance: 0,
        });
    }

    out
}

fn pick_xbox_image(val: Option<&Value>) -> Option<String> {
    let arr = val?.as_array()?;
    for purpose in ["BrandedKeyArt", "Poster", "BoxArt", "SuperHeroArt", "Tile"] {
        for img in arr {
            if img.get("ImagePurpose").and_then(|v| v.as_str()) == Some(purpose) {
                if let Some(u) = img.get("Uri").and_then(|v| v.as_str()) {
                    let full = if u.starts_with("//") {
                        format!("https:{}", u)
                    } else {
                        u.to_string()
                    };
                    return Some(format!("{}?w=460", full.split('?').next().unwrap_or(&full)));
                }
            }
        }
    }
    None
}

// ============================================================
// HELPERS: HTTP, HTML PARSING, BRL FORMATTING, RELEVANCE
// ============================================================

fn fetch_text(url: &str, max_secs: u32) -> Option<String> {
    let timeout = max_secs.to_string();
    let output = Command::new("curl.exe")
        .args(["-sSL", "--fail", "--max-time", &timeout, "-A", BROWSER_UA, url])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    if !output.status.success() || output.stdout.is_empty() {
        return None;
    }
    Some(String::from_utf8_lossy(&output.stdout).to_string())
}

fn fetch_json(url: &str, max_secs: u32) -> Option<Value> {
    let text = fetch_text(url, max_secs)?;
    serde_json::from_str::<Value>(&text).ok()
}

fn post_json(
    url: &str,
    body: &str,
    extra_headers: &[(&str, &str)],
    max_secs: u32,
) -> Option<Value> {
    let timeout = max_secs.to_string();
    let mut cmd = Command::new("curl.exe");
    cmd.args([
        "-sSL",
        "--fail",
        "--max-time",
        &timeout,
        "-H",
        "Content-Type: application/json",
        "-A",
        BROWSER_UA,
    ]);
    for (k, v) in extra_headers {
        cmd.arg("-H").arg(format!("{}: {}", k, v));
    }
    cmd.args(["--data-binary", "@-", url]);
    cmd.stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW);

    let mut child = cmd.spawn().ok()?;
    if let Some(mut stdin) = child.stdin.take() {
        let _ = stdin.write_all(body.as_bytes());
    }
    let out = child.wait_with_output().ok()?;
    if !out.status.success() || out.stdout.is_empty() {
        return None;
    }
    serde_json::from_slice::<Value>(&out.stdout).ok()
}

fn extract_attr_value(fragment: &str, attr_name: &str) -> Option<String> {
    let needle = format!("{}=\"", attr_name);
    let idx = fragment.find(&needle)?;
    let start = idx + needle.len();
    let rest = &fragment[start..];
    let end = rest.find('"')?;
    Some(rest[..end].to_string())
}

fn extract_tag_text_after_class(fragment: &str, class_substr: &str) -> Option<String> {
    let idx = fragment.find(class_substr)?;
    let after = &fragment[idx..];
    let gt = after.find('>')?;
    let rest = &after[gt + 1..];
    let lt = rest.find('<')?;
    let text = decode_html_entities(&rest[..lt]).trim().to_string();
    if text.is_empty() {
        None
    } else {
        Some(text)
    }
}

fn decode_html_entities(input: &str) -> String {
    input
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&#x27;", "'")
        .replace("&#8217;", "'")
        .replace("&#x2019;", "'")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&nbsp;", " ")
        .replace('\u{00a0}', " ")
}

fn parse_brl_cents(raw: &str) -> Option<u64> {
    let cleaned = raw
        .replace("R$", "")
        .replace('\u{00a0}', "")
        .trim()
        .to_string();
    if cleaned.is_empty() {
        return None;
    }
    if cleaned.to_ascii_lowercase().contains("grát") || cleaned.to_ascii_lowercase().contains("free")
    {
        return Some(0);
    }
    // Keep only digits, comma, dot
    let filtered: String = cleaned
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == ',' || *c == '.')
        .collect();
    if filtered.is_empty() {
        return None;
    }
    // Brazilian format: 1.299,90 -> remove '.', replace ',' with '.'
    let normalized = if filtered.contains(',') {
        filtered.replace('.', "").replace(',', ".")
    } else {
        filtered
    };
    parse_decimal_cents(&normalized)
}

fn parse_decimal_cents(raw: &str) -> Option<u64> {
    let f = raw.trim().parse::<f64>().ok()?;
    if f < 0.0 || !f.is_finite() {
        return None;
    }
    Some((f * 100.0).round() as u64)
}

fn calc_discount_percent(original: u64, final_c: u64) -> u8 {
    if original == 0 || final_c >= original {
        return 0;
    }
    let diff = original - final_c;
    let pct = ((diff as f64 / original as f64) * 100.0).round() as u64;
    pct.min(100) as u8
}

fn is_valid_future_iso(iso: &str) -> bool {
    let trimmed = iso.trim();
    if trimmed.len() < 10 {
        return false;
    }
    let year: u32 = trimmed[0..4].parse().unwrap_or(0);
    // Reject far-future placeholder dates like 9999-12-30 or 2099-01-01
    year >= 2024 && year <= 2035
}

fn format_iso_end_ptbr(iso: &str) -> Option<String> {
    if !is_valid_future_iso(iso) {
        return None;
    }
    let year = &iso[0..4];
    let month = &iso[5..7];
    let day = &iso[8..10];
    Some(format!("Oferta até {}/{}/{}", day, month, year))
}

fn now_unix() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn format_unix_end_ptbr(unix_secs: u64) -> String {
    let days = (unix_secs / 86_400) as i64;
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if m <= 2 { y + 1 } else { y };
    format!("Oferta até {:02}/{:02}/{}", d, m, year)
}

fn normalize_search_text(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        let c = match ch {
            'á' | 'à' | 'â' | 'ã' | 'ä' | 'Á' | 'À' | 'Â' | 'Ã' | 'Ä' => 'a',
            'é' | 'è' | 'ê' | 'ë' | 'É' | 'È' | 'Ê' | 'Ë' => 'e',
            'í' | 'ì' | 'î' | 'ï' | 'Í' | 'Ì' | 'Î' | 'Ï' => 'i',
            'ó' | 'ò' | 'ô' | 'õ' | 'ö' | 'Ó' | 'Ò' | 'Ô' | 'Õ' | 'Ö' => 'o',
            'ú' | 'ù' | 'û' | 'ü' | 'Ú' | 'Ù' | 'Û' | 'Ü' => 'u',
            'ç' | 'Ç' => 'c',
            'ñ' | 'Ñ' => 'n',
            '’' | '\'' | '®' | '™' => continue,
            other => other.to_ascii_lowercase(),
        };
        if c.is_ascii_alphanumeric() {
            out.push(c);
        } else {
            out.push(' ');
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn significant_tokens(input: &str) -> Vec<String> {
    normalize_search_text(input)
        .split_whitespace()
        .filter(|t| {
            t.len() >= 2
                && !matches!(
                    *t,
                    "the" | "of" | "and" | "for" | "edition" | "edicao" | "game" | "de" | "do" | "da"
                )
        })
        .map(String::from)
        .collect()
}

fn compute_relevance(title: &str, query_norm: &str, query_tokens: &[String]) -> u32 {
    let title_norm = normalize_search_text(title);
    if title_norm.is_empty() {
        return 0;
    }

    let mut hits = 0usize;
    for tok in query_tokens {
        if title_norm.contains(tok) {
            hits += 1;
        }
    }

    // Require strong token overlap so unrelated games are never shown
    let needed = if query_tokens.len() <= 2 {
        query_tokens.len()
    } else {
        (query_tokens.len() * 2 + 2) / 3
    };

    if hits < needed {
        return 0;
    }

    let mut score: u32 = (hits as u32) * 25;
    if title_norm == query_norm {
        score += 100;
    } else if title_norm.contains(query_norm) {
        score += 60;
    }

    if is_dlc_or_addon(title) {
        score = score.saturating_sub(60);
    }

    score.max(1)
}

fn is_dlc_or_addon(title: &str) -> bool {
    let lower = normalize_search_text(title);
    let keywords = [
        "soundtrack",
        "ost",
        "artbook",
        "pack",
        "pacote",
        "personagem",
        "personagens",
        "navio",
        "credits",
        "creditos",
        "season pass",
        "passe de temporada",
        "dlc",
        "upgrade",
        "skin",
        "traje",
        "costume",
        "helix",
        "coins",
        "moedas",
        "resource",
        "mapa",
        "time saver",
    ];
    keywords.iter().any(|k| lower.contains(k))
}

fn url_encode(input: &str) -> String {
    let mut encoded = String::with_capacity(input.len() * 2);
    for byte in input.as_bytes() {
        match *byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                encoded.push(*byte as char);
            }
            b' ' => encoded.push_str("%20"),
            b => encoded.push_str(&format!("%{:02X}", b)),
        }
    }
    encoded
}

// ============================================================
// FREE GAMES RADAR (Epic Weekly Freebies + Steam 100% OFF)
// ============================================================

pub fn fetch_free_games() -> Vec<FreebieOffer> {
    if let Some(cached) = freebies_cache().get("freebies_br") {
        return cached;
    }

    let installed = detect_installed_launchers();
    let mut results: Vec<FreebieOffer> = Vec::new();

    std::thread::scope(|s| {
        let h_epic = s.spawn(|| fetch_epic_freebies(installed.epic));
        let h_steam = s.spawn(|| fetch_steam_freebies(installed.steam));

        if let Ok(ep) = h_epic.join() {
            results.extend(ep);
        }
        if let Ok(st) = h_steam.join() {
            results.extend(st);
        }
    });

    // Active freebies first, then upcoming
    results.sort_by(|a, b| {
        let rank = |s: &str| if s == "active" { 0 } else { 1 };
        rank(&a.status).cmp(&rank(&b.status))
    });

    if !results.is_empty() {
        freebies_cache().insert("freebies_br".to_string(), results.clone());
    }
    results
}

fn fetch_epic_freebies(launcher_installed: bool) -> Vec<FreebieOffer> {
    let url = "https://store-site-backend-static.ak.epicgames.com/freeGamesPromotions?locale=pt-BR&country=BR&allowCountries=BR";
    let Some(json) = fetch_json(url, 9) else {
        return Vec::new();
    };
    let Some(elements) = json
        .pointer("/data/Catalog/searchStore/elements")
        .and_then(|v| v.as_array())
    else {
        return Vec::new();
    };

    let mut out = Vec::new();
    for el in elements {
        let title = el
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        if title.is_empty() {
            continue;
        }

        let active_offer = el
            .pointer("/promotions/promotionalOffers/0/promotionalOffers")
            .and_then(|v| v.as_array())
            .and_then(|arr| {
                arr.iter().find(|o| {
                    o.pointer("/discountSetting/discountPercentage")
                        .and_then(|x| x.as_u64())
                        == Some(0)
                })
            });

        let upcoming_offer = el
            .pointer("/promotions/upcomingPromotionalOffers/0/promotionalOffers")
            .and_then(|v| v.as_array())
            .and_then(|arr| {
                arr.iter().find(|o| {
                    o.pointer("/discountSetting/discountPercentage")
                        .and_then(|x| x.as_u64())
                        == Some(0)
                })
            });

        let (status, date_label) = if let Some(act) = active_offer {
            let label = act
                .get("endDate")
                .and_then(|v| v.as_str())
                .and_then(format_iso_date_short)
                .map(|d| format!("Grátis até {}", d))
                .unwrap_or_else(|| "Grátis agora".to_string());
            ("active".to_string(), label)
        } else if let Some(up) = upcoming_offer {
            let label = up
                .get("startDate")
                .and_then(|v| v.as_str())
                .and_then(format_iso_date_short)
                .map(|d| format!("Grátis em {}", d))
                .unwrap_or_else(|| "Em breve".to_string());
            ("upcoming".to_string(), label)
        } else {
            continue;
        };

        let slug = el
            .pointer("/catalogNs/mappings/0/pageSlug")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .or_else(|| {
                el.pointer("/offerMappings/0/pageSlug")
                    .and_then(|v| v.as_str())
                    .filter(|s| !s.is_empty())
            })
            .or_else(|| {
                el.get("productSlug")
                    .and_then(|v| v.as_str())
                    .filter(|s| !s.is_empty())
            })
            .map(|s| s.trim_end_matches("/home"));

        let is_mystery = title.to_ascii_lowercase().contains("mystery game");
        let (web_url, launcher_uri) = match slug {
            Some(s) if !is_mystery => (
                format!("https://store.epicgames.com/pt-BR/p/{}", s),
                Some(format!("com.epicgames.launcher://store/p/{}", s)),
            ),
            _ => (
                "https://store.epicgames.com/pt-BR/free-games".to_string(),
                Some("com.epicgames.launcher://store/pt-BR/free-games".to_string()),
            ),
        };

        out.push(FreebieOffer {
            store_id: "epic".to_string(),
            store_name: "Epic Games".to_string(),
            title,
            status,
            date_label,
            image_url: pick_epic_image(el.get("keyImages")),
            web_url,
            launcher_uri,
            launcher_installed,
        });
    }

    out
}

fn fetch_steam_freebies(launcher_installed: bool) -> Vec<FreebieOffer> {
    let url = "https://store.steampowered.com/search/results/?query&maxprice=free&specials=1&json=1&cc=BR&l=brazilian";
    let Some(json) = fetch_json(url, 8) else {
        return Vec::new();
    };
    let Some(items) = json.get("items").and_then(|v| v.as_array()) else {
        return Vec::new();
    };

    let mut candidate_ids: Vec<(u64, String)> = Vec::new();
    for item in items.iter().take(6) {
        let name = item
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .trim()
            .to_string();
        let logo = item.get("logo").and_then(|v| v.as_str()).unwrap_or("");
        if let Some(app_id) = extract_steam_appid_from_url(logo) {
            if !name.is_empty() && !candidate_ids.iter().any(|(id, _)| *id == app_id) {
                candidate_ids.push((app_id, name));
            }
        }
    }

    if candidate_ids.is_empty() {
        return Vec::new();
    }

    let ids_csv: String = candidate_ids
        .iter()
        .map(|(id, _)| id.to_string())
        .collect::<Vec<_>>()
        .join(",");
    let details_url = format!(
        "https://store.steampowered.com/api/appdetails?appids={}&cc=BR&filters=price_overview",
        ids_csv
    );
    let Some(djson) = fetch_json(&details_url, 8) else {
        return Vec::new();
    };

    let mut out = Vec::new();
    for (app_id, name) in candidate_ids {
        let key = app_id.to_string();
        let discount = djson
            .get(&key)
            .and_then(|v| v.pointer("/data/price_overview/discount_percent"))
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        if discount == 100 {
            out.push(FreebieOffer {
                store_id: "steam".to_string(),
                store_name: "Steam".to_string(),
                title: name,
                status: "active".to_string(),
                date_label: "100% OFF por tempo limitado".to_string(),
                image_url: Some(format!(
                    "https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/{}/header.jpg",
                    app_id
                )),
                web_url: format!("https://store.steampowered.com/app/{}/", app_id),
                launcher_uri: Some(format!("steam://store/{}", app_id)),
                launcher_installed,
            });
        }
    }

    out
}

fn extract_steam_appid_from_url(url: &str) -> Option<u64> {
    let idx = url.find("/apps/")?;
    let rest = &url[idx + 6..];
    let end = rest.find('/')?;
    rest[..end].parse::<u64>().ok()
}

fn format_iso_date_short(iso: &str) -> Option<String> {
    if !is_valid_future_iso(iso) {
        return None;
    }
    Some(format!("{}/{}/{}", &iso[8..10], &iso[5..7], &iso[0..4]))
}

// ============================================================
// WISHLIST PRICE CHECKER
// ============================================================

pub fn check_wishlist_prices(items: Vec<WishlistItem>) -> Vec<WishlistItem> {
    let now = storage::now_unix_secs();
    let mut updated = Vec::with_capacity(items.len());

    // Process up to 3 items in parallel per batch to stay fast and polite to store APIs
    for chunk in items.chunks(3) {
        let mut batch_res: Vec<WishlistItem> = Vec::with_capacity(chunk.len());
        std::thread::scope(|s| {
            let handles: Vec<_> = chunk
                .iter()
                .cloned()
                .map(|mut item| {
                    s.spawn(move || {
                        let resp = search_all_stores(&item.query);
                        if let Some(best) = resp
                            .offers
                            .into_iter()
                            .min_by_key(|o| (o.final_price_cents, std::cmp::Reverse(o.discount_percent)))
                        {
                            item.best_price_cents = Some(best.final_price_cents);
                            item.best_original_cents = Some(best.original_price_cents);
                            item.best_discount_percent = best.discount_percent;
                            item.best_store_id = Some(best.store_id);
                            item.best_store_name = Some(best.store_name);
                            item.best_web_url = Some(best.web_url);
                            item.best_launcher_uri = best.launcher_uri;
                            item.best_launcher_installed = best.launcher_installed;
                            item.best_sale_end_label = best.sale_end_label;
                            if item.image_url.is_none() {
                                item.image_url = best.image_url;
                            }
                        }
                        item.last_checked_at = Some(now);
                        item.alert_triggered = storage::compute_wishlist_alert(
                            item.best_price_cents,
                            item.best_discount_percent,
                            item.target_price_cents,
                        );
                        item
                    })
                })
                .collect();

            for h in handles {
                if let Ok(it) = h.join() {
                    batch_res.push(it);
                }
            }
        });
        updated.extend(batch_res);
    }

    updated
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_brl_prices_and_discounts() {
        assert_eq!(parse_brl_cents("R$ 224,99"), Some(22499));
        assert_eq!(parse_brl_cents("R$\u{00a0}1.299,90"), Some(129990));
        assert_eq!(parse_decimal_cents("105.99"), Some(10599));
        assert_eq!(calc_discount_percent(29999, 22499), 25);
        assert_eq!(
            format_iso_end_ptbr("2027-01-07T16:00:00.000Z").as_deref(),
            Some("Oferta até 07/01/2027")
        );
        assert_eq!(format_iso_end_ptbr("9999-12-30T00:00:00Z"), None);
    }

    #[test]
    fn live_search_assassins_creed_black_flag() {
        let res = search_all_stores("Assassin's Creed Black Flag");
        println!(
            "Live Store Search ('{}') -> {} ofertas em {:?} ({} ms)",
            res.query,
            res.offers.len(),
            res.stores_found,
            res.duration_ms
        );
        for o in &res.offers {
            println!(
                "  [{}] {} | R$ {:.2} (de R$ {:.2}, -{}%) | end={:?} | launcher={}",
                o.store_name,
                o.title,
                (o.final_price_cents as f64) / 100.0,
                (o.original_price_cents as f64) / 100.0,
                o.discount_percent,
                o.sale_end_label,
                o.launcher_installed
            );
        }
        assert!(
            !res.offers.is_empty(),
            "Deve encontrar ofertas reais para Assassin's Creed Black Flag"
        );
        assert!(
            res.stores_found.len() >= 2,
            "Deve retornar resultados de múltiplas lojas (ex.: Steam, Nuuvem, Ubisoft, Xbox)"
        );
    }

    #[test]
    fn live_fetch_free_games_returns_epic_freebies() {
        let freebies = fetch_free_games();
        println!("Freebies Radar: {} jogos grátis/em breve", freebies.len());
        for f in &freebies {
            println!("  [{}] ({}) {} | {}", f.store_name, f.status, f.title, f.date_label);
        }
        assert!(
            !freebies.is_empty(),
            "Radar de jogos grátis deve retornar ao menos os jogos semanais da Epic"
        );
    }
}
