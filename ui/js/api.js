// Tauri v2 Global Bridge (withGlobalTauri: true — zero Node/bundler required)

function getInvoke() {
  const fn = window.__TAURI__?.core?.invoke;
  if (!fn) {
    throw new Error("Tauri runtime não encontrado. Execute pelo aplicativo GameHub.");
  }
  return fn;
}

const coverCache = new Map();

export const api = {
  getLibrary: () => getInvoke()("get_library"),

  computeMissingSizes: (force = false) =>
    getInvoke()("compute_missing_sizes", { force }),

  launchGame: (gameId) => getInvoke()("launch_game", { gameId }),

  stopGame: (gameId) => getInvoke()("stop_game", { gameId }),

  openGameFolder: (gameId) => getInvoke()("open_game_folder", { gameId }),

  openStorePage: (gameId) => getInvoke()("open_store_page", { gameId }),

  toggleFavorite: (gameId) => getInvoke()("toggle_favorite", { gameId }),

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

  invalidateCoverCache(path) {
    if (path) coverCache.delete(path);
  },

  async loadCoverImage(path) {
    if (!path) return null;
    if (coverCache.has(path)) return coverCache.get(path);
    try {
      const dataUri = await getInvoke()("load_cover_image", { path });
      coverCache.set(path, dataUri);
      return dataUri;
    } catch {
      coverCache.set(path, null);
      return null;
    }
  },
};
