use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

/// Lightweight zero-dependency in-memory TTL cache with bounded capacity.
pub struct TtlCache<V: Clone> {
    inner: Mutex<HashMap<String, (Instant, V)>>,
    ttl: Duration,
    max_entries: usize,
}

impl<V: Clone> TtlCache<V> {
    pub fn new(ttl: Duration, max_entries: usize) -> Self {
        Self {
            inner: Mutex::new(HashMap::new()),
            ttl,
            max_entries: max_entries.max(8),
        }
    }

    pub fn get(&self, key: &str) -> Option<V> {
        let mut map = self.inner.lock().ok()?;
        if let Some((inserted_at, val)) = map.get(key) {
            if inserted_at.elapsed() <= self.ttl {
                return Some(val.clone());
            }
            map.remove(key);
        }
        None
    }

    pub fn insert(&self, key: String, value: V) {
        if let Ok(mut map) = self.inner.lock() {
            let now = Instant::now();
            if map.len() >= self.max_entries {
                // First prune expired entries
                map.retain(|_, (ts, _)| now.duration_since(*ts) <= self.ttl);
                // If still at capacity, evict the oldest entry
                if map.len() >= self.max_entries {
                    if let Some(oldest_key) = map
                        .iter()
                        .min_by_key(|(_, (ts, _))| *ts)
                        .map(|(k, _)| k.clone())
                    {
                        map.remove(&oldest_key);
                    }
                }
            }
            map.insert(key, (now, value));
        }
    }
}
