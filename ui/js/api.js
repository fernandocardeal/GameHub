// Tauri v2 Global Bridge + Bounded LRU Blob Cover Cache (zero heap bloat, deduplicated IPC)

function getInvoke() {
  const fn = window.__TAURI__?.core?.invoke;
  if (!fn) {
    throw new Error("Tauri runtime não encontrado. Execute pelo aplicativo GameHub.");
  }
  return fn;
}

class BoundedCoverCache {
  constructor(maxEntries = 120) {
    this.maxEntries = maxEntries;
    this.map = new Map();
    this.inFlight = new Map();
  }

  get(key) {
    if (!this.map.has(key)) return undefined;
    const val = this.map.get(key);
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  set(key, objectUrl) {
    if (this.map.has(key)) {
      const prev = this.map.get(key);
      if (prev && prev !== objectUrl && prev.startsWith("blob:")) {
        URL.revokeObjectURL(prev);
      }
      this.map.delete(key);
    }
    this.map.set(key, objectUrl);
    while (this.map.size > this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      const oldestUrl = this.map.get(oldestKey);
      this.map.delete(oldestKey);
      if (oldestUrl && oldestUrl.startsWith("blob:")) {
        URL.revokeObjectURL(oldestUrl);
      }
    }
  }

  delete(key) {
    if (!key) return;
    const prev = this.map.get(key);
    if (prev && prev.startsWith("blob:")) {
      URL.revokeObjectURL(prev);
    }
    this.map.delete(key);
    this.inFlight.delete(key);
  }

  clear() {
    for (const url of this.map.values()) {
      if (url && url.startsWith("blob:")) {
        URL.revokeObjectURL(url);
      }
    }
    this.map.clear();
    this.inFlight.clear();
  }
}

const coverCache = new BoundedCoverCache(120);

async function dataUriToBlobUrl(dataUri) {
  try {
    const resp = await fetch(dataUri);
    const blob = await resp.blob();
    return URL.createObjectURL(blob);
  } catch {
    return dataUri;
  }
}

export const api = {
  getLibrary: () => getInvoke()("get_library"),

  computeMissingSizes: (force = false) =>
    getInvoke()("compute_missing_sizes", { force }),

  launchGame: (gameId) => getInvoke()("launch_game", { gameId }),

  startExternalSession: (gameId) =>
    getInvoke()("start_external_session", { gameId }),

  stopGame: (gameId) => getInvoke()("stop_game", { gameId }),

  openGameFolder: (gameId) => getInvoke()("open_game_folder", { gameId }),

  openStorePage: (gameId) => getInvoke()("open_store_page", { gameId }),

  openExternalUrl: (url) => getInvoke()("open_external_url", { url }),

  searchStoreOffers: (query) => getInvoke()("search_store_offers", { query }),

  openStoreOffer: (launcherUri, webUrl, preferLauncher = true) =>
    getInvoke()("open_store_offer", { launcherUri, webUrl, preferLauncher }),

  getFreeGames: () => getInvoke()("get_free_games"),

  addWishlistItem: (input) => getInvoke()("add_wishlist_item", { input }),

  updateWishlistTarget: (id, targetPriceCents) =>
    getInvoke()("update_wishlist_target", { id, targetPriceCents }),

  removeWishlistItem: (id) => getInvoke()("remove_wishlist_item", { id }),

  checkWishlistPrices: () => getInvoke()("check_wishlist_prices"),

  setGamePlaytime: (gameId, baseSeconds, externalSeconds) =>
    getInvoke()("set_game_playtime", { gameId, baseSeconds, externalSeconds }),

  setGameSaveConfig: (gameId, saveDir, autoBackup) =>
    getInvoke()("set_game_save_config", { gameId, saveDir, autoBackup }),

  backupGameSaves: (gameId) => getInvoke()("backup_game_saves", { gameId }),

  listGameSaveBackups: (gameId) => getInvoke()("list_game_save_backups", { gameId }),

  restoreGameSaveBackup: (gameId, filename) =>
    getInvoke()("restore_game_save_backup", { gameId, filename }),

  uninstallGame: (gameId) => getInvoke()("uninstall_game", { gameId }),

  toggleFavorite: (gameId) => getInvoke()("toggle_favorite", { gameId }),

  toggleHidden: (gameId) => getInvoke()("toggle_hidden", { gameId }),

  setGameStatus: (gameId, status) =>
    getInvoke()("set_game_status", { gameId, status }),

  setGameTags: (gameId, tags) =>
    getInvoke()("set_game_tags", { gameId, tags }),

  createCollection: (name) => getInvoke()("create_collection", { name }),

  deleteCollection: (name) => getInvoke()("delete_collection", { name }),

  saveCustomGame: (input) => getInvoke()("save_custom_game", { input }),

  saveGameOverride: (input) => getInvoke()("save_game_override", { input }),

  deleteCustomGame: (gameId) => getInvoke()("delete_custom_game", { gameId }),

  setGameCover: (gameId, coverPath) =>
    getInvoke()("set_game_cover", { gameId, coverPath }),

  searchOnlineCovers: (query, source = "all") =>
    getInvoke()("search_online_covers", { query, source }),

  downloadCoverImage: (gameId, url) =>
    getInvoke()("download_cover_image", { gameId, url }),

  saveSettings: (settings) => getInvoke()("save_settings", { settings }),

  pickExecutable: () => getInvoke()("pick_executable"),

  pickImageFile: () => getInvoke()("pick_image_file"),

  pickFolder: () => getInvoke()("pick_folder"),

  addPortableFolder: (folder) => getInvoke()("add_portable_folder", { folder }),

  removePortableFolder: (folder) => getInvoke()("remove_portable_folder", { folder }),

  scanPortableFolders: () => getInvoke()("scan_portable_folders"),

  importPortableGames: (items) => getInvoke()("import_portable_games", { items }),

  getLibraryStats: (tzOffsetMinutes = new Date().getTimezoneOffset()) =>
    getInvoke()("get_library_stats", { tzOffsetMinutes }),

  getStorageInfo: () => getInvoke()("get_storage_info"),

  setStorageMode: (mode) => getInvoke()("set_storage_mode", { mode }),

  openDataFolder: () => getInvoke()("open_data_folder"),

  exportBackupZip: () => getInvoke()("export_backup_zip"),

  importBackupZip: () => getInvoke()("import_backup_zip"),

  getDiscordStatus: () => getInvoke()("get_discord_status"),

  testDiscordRpc: (appId) => getInvoke()("test_discord_rpc", { appId }),

  getAppVersion: () => getInvoke()("get_app_version"),

  checkForUpdate: () => getInvoke()("check_for_update"),

  installUpdate: (installerUrl, installerName = null) =>
    getInvoke()("install_update", { installerUrl, installerName }),

  closeApp: () => getInvoke()("close_app"),

  onPlaytimeChanged(handler) {
    const listen = window.__TAURI__?.event?.listen;
    if (!listen) return Promise.resolve(() => {});
    return listen("playtime-changed", (event) => {
      if (event?.payload) handler(event.payload);
    });
  },

  onSavesBackedUp(handler) {
    const listen = window.__TAURI__?.event?.listen;
    if (!listen) return Promise.resolve(() => {});
    return listen("saves-backed-up", (event) => {
      if (event?.payload) handler(event.payload);
    });
  },

  invalidateCoverCache(path) {
    coverCache.delete(path);
  },

  clearCoverCache() {
    coverCache.clear();
  },

  async loadCoverImage(path) {
    if (!path) return null;
    const cached = coverCache.get(path);
    if (cached) return cached;

    if (coverCache.inFlight.has(path)) {
      return coverCache.inFlight.get(path);
    }

    const promise = (async () => {
      try {
        const dataUri = await getInvoke()("load_cover_image", { path });
        if (!dataUri) return null;
        const blobUrl = await dataUriToBlobUrl(dataUri);
        coverCache.set(path, blobUrl);
        return blobUrl;
      } catch {
        // Never cache transient failure permanently so retries succeed
        return null;
      } finally {
        coverCache.inFlight.delete(path);
      }
    })();

    coverCache.inFlight.set(path, promise);
    return promise;
  },
};
