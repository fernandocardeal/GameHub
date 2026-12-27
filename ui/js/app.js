import { api } from "./api.js";
import {
  getStoreColor,
  getStoreIcon,
  getStoreLabel,
  STORE_ICONS,
  THEMES,
  UI_ICONS,
} from "./icons.js";

const STATIC_FILTER_TITLES = {
  all: "Todos os Jogos",
  favorites: "Favoritos",
  recent: "Jogados Recentemente",
  external: "Jogos Externos",
};

const state = {
  games: [],
  launchers: [],
  launcherMap: new Map(),
  storeCounts: {},
  scanDurationMs: 0,
  coversDir: "",
  filter: "all",
  search: "",
  selectedGameId: null,
  editingGame: null,
  editorDraftCover: null,
  coverSearchTarget: null,
  coverSearchSource: "all",
  availableUpdate: null,
  settings: {
    theme: "obsidian",
    view_mode: "grid",
    grid_columns: "auto",
    card_size: "medium",
    sort_by: "title",
    show_store_badges: true,
    close_behavior: "tray",
    start_with_windows: false,
    start_minimized: false,
  },
};

// DOM references
const el = {
  brandLogo: document.getElementById("brand-logo"),
  totalCountLabel: document.getElementById("total-count-label"),
  dynamicStoresList: document.getElementById("dynamic-stores-list"),
  gamesContainer: document.getElementById("games-container"),
  emptyState: document.getElementById("empty-state"),
  emptyIcon: document.getElementById("empty-icon"),
  emptyTitle: document.getElementById("empty-title"),
  emptyDesc: document.getElementById("empty-desc"),
  currentViewTitle: document.getElementById("current-view-title"),
  currentViewMeta: document.getElementById("current-view-meta"),
  scanPill: document.getElementById("scan-pill"),
  searchInput: document.getElementById("search-input"),
  searchClear: document.getElementById("search-clear"),
  sortSelect: document.getElementById("sort-select"),
  columnsControl: document.getElementById("columns-control"),
  viewModeControl: document.getElementById("view-mode-control"),
  btnThemeToggle: document.getElementById("btn-theme-toggle"),
  themePopover: document.getElementById("theme-popover"),
  themeGrid: document.getElementById("theme-grid"),
  btnSettings: document.getElementById("btn-settings"),
  btnRefresh: document.getElementById("btn-refresh"),
  activeSessionPill: document.getElementById("active-session-pill"),
  // Settings Modal
  settingsBackdrop: document.getElementById("settings-backdrop"),
  btnSettingsClose: document.getElementById("btn-settings-close"),
  btnSettingsDone: document.getElementById("btn-settings-done"),
  radioCardExit: document.getElementById("radio-card-exit"),
  radioCardTray: document.getElementById("radio-card-tray"),
  toggleStartWindows: document.getElementById("toggle-start-windows"),
  toggleStartMinimized: document.getElementById("toggle-start-minimized"),
  rowStartMinimized: document.getElementById("row-start-minimized"),
  settingsVersionLabel: document.getElementById("settings-version-label"),
  settingsUpdateStatus: document.getElementById("settings-update-status"),
  btnCheckUpdate: document.getElementById("btn-check-update"),
  updateBanner: document.getElementById("update-banner"),
  updateBannerTitle: document.getElementById("update-banner-title"),
  updateBannerSub: document.getElementById("update-banner-sub"),
  btnInstallUpdate: document.getElementById("btn-install-update"),
  btnDismissUpdate: document.getElementById("btn-dismiss-update"),
  // Drawer
  drawerBackdrop: document.getElementById("drawer-backdrop"),
  detailDrawer: document.getElementById("detail-drawer"),
  drawerHero: document.getElementById("drawer-hero"),
  drawerStorePill: document.getElementById("drawer-store-pill"),
  drawerTitle: document.getElementById("drawer-title"),
  drawerRunningBanner: document.getElementById("drawer-running-banner"),
  drawerSessionTimer: document.getElementById("drawer-session-timer"),
  btnDrawerFav: document.getElementById("btn-drawer-fav"),
  btnDrawerPlay: document.getElementById("btn-drawer-play"),
  btnDrawerFolder: document.getElementById("btn-drawer-folder"),
  btnDrawerOnlineCover: document.getElementById("btn-drawer-online-cover"),
  btnDrawerStore: document.getElementById("btn-drawer-store"),
  btnDrawerStorePage: document.getElementById("btn-drawer-store-page"),
  drawerStatStore: document.getElementById("drawer-stat-store"),
  drawerStatPlaytime: document.getElementById("drawer-stat-playtime"),
  drawerStatPlays: document.getElementById("drawer-stat-plays"),
  drawerStatSize: document.getElementById("drawer-stat-size"),
  drawerLaunchInfo: document.getElementById("drawer-launch-info"),
  drawerPath: document.getElementById("drawer-path"),
  drawerNotesBlock: document.getElementById("drawer-notes-block"),
  drawerNotes: document.getElementById("drawer-notes"),
  btnDrawerEdit: document.getElementById("btn-drawer-edit"),
  btnDrawerDelete: document.getElementById("btn-drawer-delete"),
  btnDrawerClose: document.getElementById("btn-drawer-close"),
  // Unified Edit / Add Modal
  modalBackdrop: document.getElementById("modal-backdrop"),
  modalStoreIcon: document.getElementById("modal-store-icon"),
  modalTitle: document.getElementById("modal-title"),
  modalSubtitle: document.getElementById("modal-subtitle"),
  customGameForm: document.getElementById("custom-game-form"),
  formGameId: document.getElementById("form-game-id"),
  formMode: document.getElementById("form-mode"),
  formTitle: document.getElementById("form-title"),
  formStoreField: document.getElementById("form-store-field"),
  formStore: document.getElementById("form-store"),
  formDefaultLauncherBox: document.getElementById("form-default-launcher-box"),
  formDefaultLauncherText: document.getElementById("form-default-launcher-text"),
  btnResetLaunch: document.getElementById("btn-reset-launch"),
  formExeLabel: document.getElementById("form-exe-label"),
  formExeHint: document.getElementById("form-exe-hint"),
  formExe: document.getElementById("form-exe"),
  formArgs: document.getElementById("form-args"),
  formCover: document.getElementById("form-cover"),
  formCoverPreview: document.getElementById("form-cover-preview"),
  formCoverEmpty: document.getElementById("form-cover-empty"),
  formCoverSource: document.getElementById("form-cover-source"),
  btnOpenOnlineCover: document.getElementById("btn-open-online-cover"),
  btnPickCover: document.getElementById("btn-pick-cover"),
  btnResetCover: document.getElementById("btn-reset-cover"),
  btnResetCoverLabel: document.getElementById("btn-reset-cover-label"),
  formNotes: document.getElementById("form-notes"),
  btnPickExe: document.getElementById("btn-pick-exe"),
  btnOpenAddModal: document.getElementById("btn-open-add-modal"),
  btnEmptyAdd: document.getElementById("btn-empty-add"),
  btnModalClose: document.getElementById("btn-modal-close"),
  btnModalCancel: document.getElementById("btn-modal-cancel"),
  btnModalSave: document.getElementById("btn-modal-save"),
  // Online Cover Search Modal
  coverSearchBackdrop: document.getElementById("cover-search-backdrop"),
  coverSearchForm: document.getElementById("cover-search-form"),
  coverSearchInput: document.getElementById("cover-search-input"),
  btnCoverSearchSubmit: document.getElementById("btn-cover-search-submit"),
  btnCoverSearchClose: document.getElementById("btn-cover-search-close"),
  coverSourceChips: document.getElementById("cover-source-chips"),
  coverResultsStatus: document.getElementById("cover-results-status"),
  coverResultsGrid: document.getElementById("cover-results-grid"),
  coverDirectUrl: document.getElementById("cover-direct-url"),
  btnCoverDirectDownload: document.getElementById("btn-cover-direct-download"),
  contextMenu: document.getElementById("context-menu"),
  toastContainer: document.getElementById("toast-container"),
};

function storeDef(storeId) {
  return state.launcherMap.get((storeId || "external").toLowerCase()) || null;
}

function storeLabel(storeId) {
  return getStoreLabel(storeId, storeDef(storeId));
}

function storeIcon(storeId) {
  return getStoreIcon(storeId, storeDef(storeId));
}

function storeColor(storeId) {
  return getStoreColor(storeId, storeDef(storeId));
}

function hydrateStaticIcons() {
  el.brandLogo.innerHTML = UI_ICONS.brand;
  el.emptyIcon.innerHTML = STORE_ICONS.external;

  document.querySelectorAll("[data-ui-icon]").forEach((node) => {
    const key = node.getAttribute("data-ui-icon");
    if (UI_ICONS[key]) node.innerHTML = UI_ICONS[key];
  });

  document.querySelectorAll("[data-store-icon]").forEach((node) => {
    const key = node.getAttribute("data-store-icon");
    if (STORE_ICONS[key]) node.innerHTML = STORE_ICONS[key];
  });
}

function buildThemePicker() {
  el.themeGrid.innerHTML = "";
  for (const theme of THEMES) {
    const btn = document.createElement("button");
    btn.className = "theme-option";
    btn.dataset.themeId = theme.id;
    btn.innerHTML = `
      <span class="theme-swatch" style="background: ${theme.swatch}"></span>
      <span>${theme.name}</span>
    `;
    btn.addEventListener("click", () => {
      applyTheme(theme.id, true);
      el.themePopover.classList.add("hidden");
    });
    el.themeGrid.appendChild(btn);
  }
}

function populateStoreSelector() {
  el.formStore.innerHTML = "";

  const extOpt = document.createElement("option");
  extOpt.value = "external";
  extOpt.textContent = "🏴‍☠️ Externo (Bandeira Pirata)";
  el.formStore.appendChild(extOpt);

  const majorGroup = document.createElement("optgroup");
  majorGroup.label = "Principais Lojas";

  const otherGroup = document.createElement("optgroup");
  otherGroup.label = `Outros Launchers (${state.launchers.length} no catálogo)`;

  for (const l of state.launchers) {
    const opt = document.createElement("option");
    opt.value = l.id;
    opt.textContent = l.name;
    if (l.group === "major") majorGroup.appendChild(opt);
    else otherGroup.appendChild(opt);
  }

  if (majorGroup.children.length) el.formStore.appendChild(majorGroup);
  if (otherGroup.children.length) el.formStore.appendChild(otherGroup);
}

function renderDynamicSidebarStores() {
  el.dynamicStoresList.innerHTML = "";

  // Collect ONLY stores that actually have >= 1 game installed or registered
  const activeStoreIds = Object.entries(state.storeCounts)
    .filter(([, count]) => count > 0)
    .map(([id]) => id);

  // Order: catalog order for known launchers, and "external" cleanly at the end
  const orderIndex = new Map();
  state.launchers.forEach((l, idx) => orderIndex.set(l.id, idx));

  activeStoreIds.sort((a, b) => {
    if (a === "external") return 1;
    if (b === "external") return -1;
    const ia = orderIndex.has(a) ? orderIndex.get(a) : 999;
    const ib = orderIndex.has(b) ? orderIndex.get(b) : 999;
    return ia - ib;
  });

  // If currently selected filter store now has 0 games, smoothly reset to "all"
  const isStaticFilter = ["all", "favorites", "recent"].includes(state.filter);
  if (!isStaticFilter && !activeStoreIds.includes(state.filter)) {
    state.filter = "all";
  }

  for (const id of activeStoreIds) {
    const count = state.storeCounts[id] || 0;
    const btn = document.createElement("button");
    btn.className = `nav-item${state.filter === id ? " active" : ""}`;
    btn.dataset.filter = id;
    btn.innerHTML = `
      <span class="nav-icon" style="color: ${storeColor(id)}">${storeIcon(id)}</span>
      <span class="nav-label">${escapeHtml(id === "external" ? "Externos" : storeLabel(id))}</span>
      <span class="nav-badge">${count}</span>
    `;
    btn.addEventListener("click", () => selectFilter(id));
    el.dynamicStoresList.appendChild(btn);
  }

  syncSidebarActiveState();
}

function selectFilter(filterId) {
  state.filter = filterId;
  syncSidebarActiveState();
  renderLibrary();
}

function syncSidebarActiveState() {
  document.querySelectorAll(".nav-item[data-filter]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.filter === state.filter);
  });
}

function applyTheme(themeId, persist = false) {
  document.documentElement.setAttribute("data-theme", themeId);
  state.settings.theme = themeId;
  el.themeGrid.querySelectorAll(".theme-option").forEach((b) => {
    b.classList.toggle("active", b.dataset.themeId === themeId);
  });
  if (persist) persistSettings();
}

function applyViewSettings(persist = false) {
  const isGrid = state.settings.view_mode !== "list";
  el.gamesContainer.classList.toggle("view-grid", isGrid);
  el.gamesContainer.classList.toggle("view-list", !isGrid);
  el.gamesContainer.setAttribute("data-cols", state.settings.grid_columns || "auto");

  el.columnsControl.classList.toggle("hidden", !isGrid);

  el.viewModeControl.querySelectorAll(".seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === state.settings.view_mode);
  });
  el.columnsControl.querySelectorAll(".seg-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.cols === state.settings.grid_columns);
  });
  el.sortSelect.value = state.settings.sort_by || "title";

  if (persist) persistSettings();
}

async function persistSettings() {
  try {
    await api.saveSettings(state.settings);
  } catch (err) {
    console.error("Erro ao salvar configurações:", err);
  }
}

function showToast(message, isError = false) {
  const toast = document.createElement("div");
  toast.className = `toast${isError ? " error" : ""}`;
  toast.textContent = message;
  el.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 220);
  }, 3000);
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "—";
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${Math.round(mb)} MB`;
}

function formatPlaytime(seconds, emptyLabel = "") {
  const s = Number(seconds || 0);
  if (s <= 0) return emptyLabel;
  if (s < 60) return "< 1 min";
  const mins = Math.floor(s / 60);
  if (mins < 60) return `${mins} min`;
  const hours = s / 3600;
  if (hours >= 10) {
    return `${hours.toFixed(1).replace(".", ",")} h`;
  }
  const h = Math.floor(mins / 60);
  const remM = mins % 60;
  return remM > 0 ? `${h}h ${remM}m` : `${h} h`;
}

function formatSessionElapsed(startedAtUnix) {
  if (!startedAtUnix) return "00:00:00";
  const elapsed = Math.max(0, Math.floor(Date.now() / 1000) - startedAtUnix);
  const hours = Math.floor(elapsed / 3600);
  const mins = Math.floor((elapsed % 3600) / 60);
  const secs = elapsed % 60;
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function updateLiveSessionTimers() {
  const running = state.games.filter((g) => g.is_running);

  if (running.length === 0) {
    el.activeSessionPill.classList.add("hidden");
    return;
  }

  const primary = running[0];
  const primaryElapsed = formatSessionElapsed(primary.session_started_at);
  el.activeSessionPill.classList.remove("hidden");
  el.activeSessionPill.dataset.gameId = primary.id;
  el.activeSessionPill.innerHTML =
    running.length === 1
      ? `<span class="running-dot" style="background: var(--success)"></span><span>Jogando ${escapeHtml(primary.title)} · ${primaryElapsed}</span>`
      : `<span class="running-dot" style="background: var(--success)"></span><span>${running.length} jogos em execução · ${primaryElapsed}</span>`;

  for (const game of running) {
    const label = formatSessionElapsed(game.session_started_at);
    const timerNodes = el.gamesContainer.querySelectorAll(
      `[data-game-id="${CSS.escape(game.id)}"] [data-session-timer]`
    );
    timerNodes.forEach((n) => {
      n.textContent = label;
    });
  }

  if (state.selectedGameId) {
    const sel = running.find((g) => g.id === state.selectedGameId);
    if (sel) {
      el.drawerSessionTimer.textContent = formatSessionElapsed(sel.session_started_at);
    }
  }
}

function playtimeSourceLabel(src) {
  if (src === "steam") return "Sincronizado da Steam";
  if (src === "epic") return "Sincronizado da Epic Games";
  return "Monitorado pelo GameHub";
}

function describeLaunchMethod(launch) {
  if (!launch) return "—";
  if (launch.kind === "uri") return launch.uri;
  if (launch.kind === "xbox_app") return `Xbox App (${launch.aumid})`;
  if (launch.kind === "executable") {
    const args = launch.args && launch.args.length ? ` ${launch.args.join(" ")}` : "";
    return `${launch.path}${args}`;
  }
  return "—";
}

function applySnapshot(snapshot, triggerBackgroundSizing = true) {
  state.games = snapshot.games || [];
  state.storeCounts = snapshot.store_counts || {};
  state.scanDurationMs = snapshot.scan_duration_ms || 0;
  state.coversDir = snapshot.covers_dir || "";

  if (snapshot.launchers && snapshot.launchers.length > 0) {
    state.launchers = snapshot.launchers;
    state.launcherMap = new Map(snapshot.launchers.map((l) => [l.id.toLowerCase(), l]));
    populateStoreSelector();
  }

  if (snapshot.settings) {
    state.settings = { ...state.settings, ...snapshot.settings };
  }

  applyTheme(state.settings.theme, false);
  applyViewSettings(false);
  updateCounts();
  renderDynamicSidebarStores();
  renderLibrary();
  updateLiveSessionTimers();

  if (state.selectedGameId) {
    const refreshed = state.games.find((g) => g.id === state.selectedGameId);
    if (refreshed) renderDrawer(refreshed);
    else closeDrawer();
  }

  if (triggerBackgroundSizing) {
    resolveMissingDiskSizes(false);
  }
}

async function resolveMissingDiskSizes(force = false) {
  const hasMissing = force || state.games.some((g) => !g.size_bytes && g.install_dir);
  if (!hasMissing) return;

  try {
    const computed = await api.computeMissingSizes(force);
    const entries = Object.entries(computed || {});
    if (entries.length === 0) return;

    for (const [id, bytes] of entries) {
      const game = state.games.find((g) => g.id === id);
      if (game) game.size_bytes = bytes;
    }

    // Update visible cards/rows smoothly in-place without flickering covers
    for (const [id, bytes] of entries) {
      const formatted = formatBytes(bytes);
      const cardSizeEl = el.gamesContainer.querySelector(
        `[data-game-id="${CSS.escape(id)}"] [data-size-slot]`
      );
      if (cardSizeEl) cardSizeEl.textContent = formatted;
    }

    if (state.selectedGameId && computed[state.selectedGameId]) {
      const g = state.games.find((x) => x.id === state.selectedGameId);
      if (g) renderDrawer(g);
    }

    // If sorted by size, re-render order now that sizes arrived
    if (state.settings.sort_by === "size") {
      renderLibrary();
    }
  } catch (err) {
    console.error("Erro ao calcular tamanhos em background:", err);
  }
}

function updateCounts() {
  const total = state.games.length;
  const favs = state.games.filter((g) => g.is_favorite).length;
  const recents = state.games.filter((g) => g.last_played).length;

  el.totalCountLabel.textContent = `${total} ${total === 1 ? "jogo instalado" : "jogos instalados"}`;
  el.scanPill.textContent = `Rust Scanner · ${state.scanDurationMs}ms · ${state.launchers.length} lojas`;

  setCount("count-all", total);
  setCount("count-favorites", favs);
  setCount("count-recent", recents);
}

function setCount(id, val) {
  const node = document.getElementById(id);
  if (node) node.textContent = String(val);
}

function getFilteredGames() {
  const query = state.search.trim().toLowerCase();

  let list = state.games.filter((g) => {
    if (state.filter === "favorites" && !g.is_favorite) return false;
    if (state.filter === "recent" && !g.last_played) return false;
    if (
      state.filter !== "all" &&
      state.filter !== "favorites" &&
      state.filter !== "recent" &&
      g.store !== state.filter
    ) {
      return false;
    }

    if (query) {
      const sName = storeLabel(g.store).toLowerCase();
      return (
        g.title.toLowerCase().includes(query) ||
        sName.includes(query) ||
        (g.notes || "").toLowerCase().includes(query)
      );
    }
    return true;
  });

  const sortBy = state.settings.sort_by || "title";
  list = [...list].sort((a, b) => {
    if (sortBy === "playtime") {
      return (b.playtime_seconds || 0) - (a.playtime_seconds || 0) || a.title.localeCompare(b.title);
    }
    if (sortBy === "last_played") {
      return (b.last_played || 0) - (a.last_played || 0) || a.title.localeCompare(b.title);
    }
    if (sortBy === "store") {
      return storeLabel(a.store).localeCompare(storeLabel(b.store)) || a.title.localeCompare(b.title);
    }
    if (sortBy === "size") {
      return (b.size_bytes || 0) - (a.size_bytes || 0) || a.title.localeCompare(b.title);
    }
    return a.title.localeCompare(b.title, "pt-BR", { sensitivity: "base" });
  });

  return list;
}

function renderLibrary() {
  const filtered = getFilteredGames();
  el.currentViewTitle.textContent =
    STATIC_FILTER_TITLES[state.filter] || storeLabel(state.filter) || "Biblioteca";
  el.currentViewMeta.textContent =
    filtered.length === 1 ? "1 jogo exibido" : `${filtered.length} jogos exibidos`;

  el.gamesContainer.innerHTML = "";

  if (filtered.length === 0) {
    el.emptyState.classList.remove("hidden");
    el.emptyTitle.textContent = state.search
      ? `Sem resultados para "${state.search}"`
      : "Nenhum jogo nesta categoria";
    el.emptyDesc.textContent =
      state.filter === "external"
        ? "Adicione seus jogos externos para exibi-los aqui com a bandeira pirata!"
        : "Tente outro filtro ou adicione um jogo manualmente.";
    return;
  }

  el.emptyState.classList.add("hidden");

  const isList = state.settings.view_mode === "list";
  const frag = document.createDocumentFragment();

  for (const game of filtered) {
    frag.appendChild(isList ? createListRow(game) : createGridCard(game));
  }
  el.gamesContainer.appendChild(frag);
}

function createGridCard(game) {
  const card = document.createElement("article");
  card.className = "game-card";
  card.dataset.gameId = game.id;

  const icon = storeIcon(game.store);
  const label = storeLabel(game.store);
  const color = storeColor(game.store);
  const ptText = formatPlaytime(game.playtime_seconds, "");
  const ptPill = ptText
    ? `<div class="card-playtime-pill" data-playtime-slot title="${escapeHtml(playtimeSourceLabel(game.playtime_source))}">${UI_ICONS.clock}<span>${escapeHtml(ptText)}</span></div>`
    : "";
  const sessionText = game.is_running ? formatSessionElapsed(game.session_started_at) : "";
  const runPill = game.is_running
    ? `<div class="running-pill"><span class="running-dot"></span><span data-session-timer>${sessionText}</span></div>`
    : "";

  card.innerHTML = `
    <div class="card-poster">
      <div class="poster-fallback" data-store="${escapeHtml(game.store)}">
        <div class="poster-fallback-icon" style="color: ${color}">${icon}</div>
        <div class="poster-fallback-title">${escapeHtml(game.title)}</div>
      </div>
      <img alt="${escapeHtml(game.title)}" loading="lazy" />
      <div class="origin-badge store-${escapeHtml(game.store)}" style="color: ${color}" title="${escapeHtml(label)}">
        ${icon}
      </div>
      ${runPill}
      ${ptPill}
      <button class="fav-btn-overlay ${game.is_favorite ? "active" : ""}" title="Favoritar">
        ${game.is_favorite ? UI_ICONS.starFilled : UI_ICONS.star}
      </button>
      <div class="card-hover-bar">
        <button class="btn-card-play${game.is_running ? " is-stop" : ""}">
          ${game.is_running ? UI_ICONS.stop : UI_ICONS.play}
          <span>${game.is_running ? "Parar" : "Jogar"}</span>
        </button>
      </div>
    </div>
    <div class="card-footer">
      <div class="card-title" title="${escapeHtml(game.title)}">${escapeHtml(game.title)}</div>
      <div class="card-sub">
        <span>${escapeHtml(label)}</span>
        <span data-size-slot>${formatBytes(game.size_bytes)}</span>
      </div>
    </div>
  `;

  const img = card.querySelector("img");
  const fallback = card.querySelector(".poster-fallback");
  if (game.cover_path) {
    api.loadCoverImage(game.cover_path).then((uri) => {
      if (uri) {
        img.src = uri;
        img.onload = () => {
          img.classList.add("loaded");
          fallback.style.opacity = "0";
        };
      }
    });
  }

  card.querySelector(".btn-card-play").addEventListener("click", (e) => {
    e.stopPropagation();
    if (game.is_running) handleStopGame(game);
    else handleLaunchGame(game);
  });

  card.querySelector(".fav-btn-overlay").addEventListener("click", (e) => {
    e.stopPropagation();
    handleToggleFavorite(game);
  });

  card.addEventListener("click", () => openDrawer(game));
  return card;
}

function createListRow(game) {
  const row = document.createElement("div");
  row.className = "game-row";
  row.dataset.gameId = game.id;

  const icon = storeIcon(game.store);
  const label = storeLabel(game.store);
  const color = storeColor(game.store);
  const ptCell = game.is_running
    ? `<span class="row-running-tag"><span class="running-dot" style="background: var(--success)"></span><span data-session-timer>${formatSessionElapsed(game.session_started_at)}</span></span>`
    : escapeHtml(formatPlaytime(game.playtime_seconds, "—"));

  row.innerHTML = `
    <div class="row-thumb">
      <div class="row-thumb-fallback" style="color: ${color}">${icon}</div>
      <img alt="${escapeHtml(game.title)}" loading="lazy" />
    </div>
    <div class="row-main">
      <div class="row-title">${escapeHtml(game.title)}</div>
      <div class="row-path">${escapeHtml(game.install_dir || "Origem via launcher")}</div>
    </div>
    <div class="row-store-pill" style="color: ${color}" title="${escapeHtml(label)}">
      ${icon}
      <span>${escapeHtml(label)}</span>
    </div>
    <div class="row-playtime" data-playtime-slot title="${escapeHtml(playtimeSourceLabel(game.playtime_source))}">${ptCell}</div>
    <div class="row-size" data-size-slot>${formatBytes(game.size_bytes)}</div>
    <div class="row-actions">
      <button class="btn-row-icon btn-edit" title="Editar inicializador">
        ${UI_ICONS.edit}
      </button>
      <button class="btn-row-icon btn-fav ${game.is_favorite ? "active" : ""}" title="Favoritar">
        ${game.is_favorite ? UI_ICONS.starFilled : UI_ICONS.star}
      </button>
      <button class="btn-row-play${game.is_running ? " is-stop" : ""}">
        ${game.is_running ? UI_ICONS.stop : UI_ICONS.play}
        <span>${game.is_running ? "Parar" : "Jogar"}</span>
      </button>
    </div>
  `;

  const img = row.querySelector("img");
  const fallback = row.querySelector(".row-thumb-fallback");
  if (game.cover_path) {
    api.loadCoverImage(game.cover_path).then((uri) => {
      if (uri) {
        img.src = uri;
        img.onload = () => {
          img.classList.add("loaded");
          fallback.style.opacity = "0";
        };
      }
    });
  }

  row.querySelector(".btn-row-play").addEventListener("click", (e) => {
    e.stopPropagation();
    if (game.is_running) handleStopGame(game);
    else handleLaunchGame(game);
  });

  row.querySelector(".btn-fav").addEventListener("click", (e) => {
    e.stopPropagation();
    handleToggleFavorite(game);
  });

  row.querySelector(".btn-edit").addEventListener("click", (e) => {
    e.stopPropagation();
    openEditorModal(game);
  });

  row.addEventListener("click", () => openDrawer(game));
  return row;
}

// Actions
async function handleLaunchGame(game) {
  try {
    await api.launchGame(game.id);
    showToast(`Iniciando ${game.title}...`);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function handleStopGame(game) {
  try {
    await api.stopGame(game.id);
    showToast(`${game.title} encerrado.`);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function handleOpenFolder(game) {
  try {
    await api.openGameFolder(game.id);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function handleOpenStorePage(game) {
  try {
    await api.openStorePage(game.id);
    const label = game.store === "external" ? "Steam" : storeLabel(game.store);
    showToast(`Abrindo ${game.title} no launcher (${label})...`);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function handleToggleFavorite(game) {
  try {
    const newVal = await api.toggleFavorite(game.id);
    game.is_favorite = newVal;
    updateCounts();
    renderLibrary();
    if (state.selectedGameId === game.id) renderDrawer(game);
  } catch (err) {
    showToast(String(err), true);
  }
}

// Detail Drawer
function openDrawer(game) {
  state.selectedGameId = game.id;
  renderDrawer(game);
  el.drawerBackdrop.classList.remove("hidden");
  el.detailDrawer.classList.remove("hidden");
}

function closeDrawer() {
  state.selectedGameId = null;
  el.drawerBackdrop.classList.add("hidden");
  el.detailDrawer.classList.add("hidden");
}

function renderDrawer(game) {
  const icon = storeIcon(game.store);
  const label = storeLabel(game.store);
  const color = storeColor(game.store);

  el.drawerTitle.textContent = game.title;
  el.drawerStorePill.innerHTML = `<span style="color: ${color}">${icon}</span><span>${escapeHtml(label)}</span>`;
  el.btnDrawerFav.innerHTML = game.is_favorite ? UI_ICONS.starFilled : UI_ICONS.star;
  el.btnDrawerFav.style.color = game.is_favorite ? "var(--star-active)" : "";

  el.drawerStatStore.textContent = label;
  el.drawerStatPlaytime.textContent = formatPlaytime(game.playtime_seconds, "Não jogado");
  el.drawerStatPlaytime.title = playtimeSourceLabel(game.playtime_source);
  el.drawerStatPlays.textContent = String(game.play_count || 0);
  el.drawerStatSize.textContent = formatBytes(game.size_bytes);
  el.drawerLaunchInfo.textContent = describeLaunchMethod(game.launch);
  el.drawerPath.textContent = game.install_dir || "Iniciado via protocolo da loja";

  el.drawerRunningBanner.classList.toggle("hidden", !game.is_running);
  if (game.is_running) {
    el.drawerSessionTimer.textContent = formatSessionElapsed(game.session_started_at);
  }

  el.btnDrawerPlay.classList.toggle("is-stop", Boolean(game.is_running));
  el.btnDrawerPlay.innerHTML = game.is_running
    ? `${UI_ICONS.stop}<span>Parar Execução</span>`
    : `${UI_ICONS.play}<span>Jogar Agora</span>`;

  if (game.notes) {
    el.drawerNotesBlock.classList.remove("hidden");
    el.drawerNotes.textContent = game.notes;
  } else {
    el.drawerNotesBlock.classList.add("hidden");
  }

  el.btnDrawerDelete.classList.toggle("hidden", !game.is_manual);

  el.drawerHero.style.backgroundImage = "";
  const artPath = game.has_custom_cover
    ? game.cover_path
    : game.hero_path || game.cover_path;

  if (artPath) {
    api.loadCoverImage(artPath).then((uri) => {
      if (uri && state.selectedGameId === game.id) {
        el.drawerHero.style.backgroundImage = `url("${uri}")`;
      }
    });
  }
}

// ============================================================
// UNIFIED EDIT LAUNCHER / ADD EXTERNAL MODAL
// ============================================================

function syncModalHeaderStoreIcon(storeId) {
  el.modalStoreIcon.className = "modal-store-icon";
  el.modalStoreIcon.style.color = storeColor(storeId);
  el.modalStoreIcon.innerHTML = storeIcon(storeId);
}

function openEditorModal(existingGame = null, defaultStoreId = "external") {
  el.customGameForm.reset();
  state.editingGame = existingGame;

  if (!existingGame) {
    // Adding a brand new manual game (default: External / Pirate, or pre-selected launcher!)
    el.formMode.value = "add-external";
    el.formGameId.value = "";
    el.formStoreField.classList.remove("hidden");
    el.formStore.value = defaultStoreId || "external";
    syncModalHeaderStoreIcon(el.formStore.value);

    el.modalTitle.textContent = "Adicionar Inicializador Manual";
    el.modalSubtitle.textContent = "Cadastre um jogo externo (bandeira pirata) ou vincule a qualquer launcher";

    el.formDefaultLauncherBox.classList.add("hidden");
    el.formExeLabel.textContent = "Executável (.exe) *";
    el.formExe.required = true;
    el.formExeHint.classList.add("hidden");
    el.btnModalSave.textContent = "Adicionar ao GameHub";

    state.editorDraftCover = null;
    updateEditorCoverPreview(null);
  } else if (existingGame.is_manual) {
    // Editing an existing manually added game (can change its assigned store anytime!)
    el.formMode.value = "edit-external";
    el.formGameId.value = existingGame.id;
    el.formStoreField.classList.remove("hidden");
    el.formStore.value = existingGame.store || "external";
    syncModalHeaderStoreIcon(existingGame.store || "external");

    el.modalTitle.textContent = "Editar Inicializador Manual";
    el.modalSubtitle.textContent = "Altere launcher vinculado, executável, argumentos, capa ou notas";

    el.formTitle.value = existingGame.title;
    el.formExe.value = existingGame.custom_launch_exe || existingGame.launch?.path || "";
    el.formArgs.value = existingGame.custom_launch_args || (existingGame.launch?.args || []).join(" ");
    el.formNotes.value = existingGame.notes || "";

    el.formDefaultLauncherBox.classList.add("hidden");
    el.formExeLabel.textContent = "Executável (.exe) *";
    el.formExe.required = true;
    el.formExeHint.classList.add("hidden");
    el.btnModalSave.textContent = "Salvar Alterações";

    state.editorDraftCover = existingGame.cover_path || null;
    updateEditorCoverPreview(state.editorDraftCover);
  } else {
    // Editing ANY auto-detected store game
    el.formMode.value = "edit-store";
    el.formGameId.value = existingGame.id;
    el.formStoreField.classList.add("hidden");
    syncModalHeaderStoreIcon(existingGame.store);

    const label = storeLabel(existingGame.store);
    el.modalTitle.textContent = `Editar Inicializador (${label})`;
    el.modalSubtitle.textContent = "Troque a capa (online/local), personalize o nome ou substitua o executável";

    el.formTitle.value = existingGame.title;
    el.formDefaultLauncherBox.classList.remove("hidden");
    el.formDefaultLauncherText.textContent = existingGame.default_launch_label || "—";

    el.formExeLabel.textContent = "Substituir por Executável Customizado (opcional)";
    el.formExe.required = false;
    el.formExeHint.classList.remove("hidden");
    el.formExe.value = existingGame.custom_launch_exe || "";
    el.formArgs.value = existingGame.custom_launch_args || "";
    el.formNotes.value = existingGame.notes || "";
    el.btnResetLaunch.classList.toggle("hidden", !el.formExe.value.trim());
    el.btnModalSave.textContent = "Salvar Alterações";

    state.editorDraftCover = existingGame.has_custom_cover ? existingGame.cover_path : null;
    updateEditorCoverPreview(state.editorDraftCover);
  }

  el.modalBackdrop.classList.remove("hidden");
  setTimeout(() => el.formTitle.focus(), 40);
}

function closeEditorModal() {
  el.modalBackdrop.classList.add("hidden");
  state.editingGame = null;
  state.editorDraftCover = null;
}

async function updateEditorCoverPreview(customPath) {
  el.formCover.value = customPath || "";
  const g = state.editingGame;
  const isStoreGame = Boolean(g && !g.is_manual);
  const label = g ? storeLabel(g.store) : "";

  const effectivePath = customPath || (isStoreGame ? g.default_cover_path : null);

  if (customPath) {
    const inCache =
      state.coversDir &&
      customPath.toLowerCase().startsWith(state.coversDir.toLowerCase());
    el.formCoverSource.textContent = inCache
      ? "Capa online (AppData\\GameHub\\Covers)"
      : "Capa local personalizada";
    el.btnResetCover.classList.remove("hidden");
    el.btnResetCoverLabel.textContent = isStoreGame
      ? `Restaurar padrão (${label})`
      : "Remover Capa";
  } else if (isStoreGame && g.default_cover_path) {
    el.formCoverSource.textContent = `Capa padrão (${label})`;
    el.btnResetCover.classList.add("hidden");
  } else {
    el.formCoverSource.textContent = "Sem capa definida";
    el.btnResetCover.classList.add("hidden");
  }

  if (effectivePath) {
    const uri = await api.loadCoverImage(effectivePath);
    if (uri) {
      el.formCoverPreview.src = uri;
      el.formCoverPreview.classList.add("visible");
      el.formCoverEmpty.classList.add("hidden");
      return;
    }
  }

  el.formCoverPreview.src = "";
  el.formCoverPreview.classList.remove("visible");
  el.formCoverEmpty.classList.remove("hidden");
}

// ============================================================
// ONLINE COVER SEARCH & DOWNLOAD BROWSER
// ============================================================

function openOnlineCoverBrowser({ mode, gameId, defaultQuery }) {
  state.coverSearchTarget = { mode, gameId, defaultQuery };
  state.coverSearchSource = "all";
  el.coverSearchInput.value = defaultQuery || "";
  el.coverDirectUrl.value = "";

  el.coverSourceChips.querySelectorAll(".chip").forEach((c) => {
    c.classList.toggle("active", c.dataset.source === "all");
  });

  el.coverSearchBackdrop.classList.remove("hidden");
  if (defaultQuery && defaultQuery.trim()) {
    runOnlineCoverSearch();
  } else {
    el.coverResultsGrid.innerHTML = "";
    el.coverResultsStatus.textContent = "Digite o nome do jogo acima para buscar capas nos repositórios online.";
    el.coverResultsStatus.classList.remove("hidden");
    setTimeout(() => el.coverSearchInput.focus(), 40);
  }
}

function closeOnlineCoverBrowser() {
  el.coverSearchBackdrop.classList.add("hidden");
  state.coverSearchTarget = null;
}

async function runOnlineCoverSearch() {
  const query = el.coverSearchInput.value.trim();
  if (!query) {
    el.coverResultsGrid.innerHTML = "";
    el.coverResultsStatus.textContent = "Digite um termo para buscar.";
    el.coverResultsStatus.classList.remove("hidden");
    return;
  }

  el.coverResultsGrid.innerHTML = "";
  el.coverResultsStatus.textContent = `Buscando capas para "${query}" nos repositórios online...`;
  el.coverResultsStatus.classList.remove("hidden");
  el.btnCoverSearchSubmit.disabled = true;

  try {
    const candidates = await api.searchOnlineCovers(query, state.coverSearchSource);
    if (!candidates || candidates.length === 0) {
      el.coverResultsStatus.textContent = `Nenhuma capa encontrada para "${query}". Tente simplificar o nome ou cole uma URL direta abaixo.`;
      el.coverResultsStatus.classList.remove("hidden");
      return;
    }

    el.coverResultsStatus.classList.add("hidden");
    const frag = document.createDocumentFragment();

    for (const item of candidates) {
      const card = document.createElement("div");
      card.className = "cover-choice";
      card.innerHTML = `
        <div class="cover-choice-thumb">
          <img src="${escapeHtml(item.preview_url)}" alt="${escapeHtml(item.title)}" loading="lazy" />
          <span class="cover-choice-badge">${escapeHtml(item.source)}</span>
        </div>
        <div class="cover-choice-meta">
          <div class="cover-choice-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
          <div class="cover-choice-kind">${escapeHtml(item.kind)}</div>
        </div>
      `;

      const img = card.querySelector("img");
      img.addEventListener("error", () => card.remove());

      card.addEventListener("click", () => applyDownloadedCover(item.download_url, card));
      frag.appendChild(card);
    }

    el.coverResultsGrid.appendChild(frag);
  } catch (err) {
    el.coverResultsStatus.textContent = `Erro na busca online: ${err}`;
    el.coverResultsStatus.classList.remove("hidden");
  } finally {
    el.btnCoverSearchSubmit.disabled = false;
  }
}

async function applyDownloadedCover(url, cardEl = null) {
  const target = state.coverSearchTarget;
  if (!target) return;

  const gameId = target.gameId || `custom_${Date.now()}`;
  if (cardEl) cardEl.classList.add("downloading");
  el.btnCoverDirectDownload.disabled = true;

  try {
    const savedPath = await api.downloadCoverImage(gameId, url);
    api.invalidateCoverCache(savedPath);

    if (target.mode === "editor") {
      state.editorDraftCover = savedPath;
      await updateEditorCoverPreview(savedPath);
      closeOnlineCoverBrowser();
      showToast("Capa baixada para AppData\\GameHub\\Covers! Clique em Salvar.");
    } else {
      const snapshot = await api.setGameCover(gameId, savedPath);
      applySnapshot(snapshot, false);
      closeOnlineCoverBrowser();
      showToast("Nova capa aplicada e salva em AppData\\GameHub\\Covers!");
    }
  } catch (err) {
    showToast(String(err), true);
  } finally {
    if (cardEl) cardEl.classList.remove("downloading");
    el.btnCoverDirectDownload.disabled = false;
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function refreshLibrary(showFeedback = false) {
  el.btnRefresh.classList.add("spinning");
  try {
    const snapshot = await api.getLibrary();
    applySnapshot(snapshot, false);
    if (showFeedback) {
      showToast(`Biblioteca atualizada (${snapshot.games.length} jogos em ${snapshot.scan_duration_ms}ms)`);
    }
    resolveMissingDiskSizes(showFeedback);
  } catch (err) {
    showToast(`Erro ao escanear biblioteca: ${err}`, true);
  } finally {
    el.btnRefresh.classList.remove("spinning");
  }
}

// ============================================================
// CUSTOM DESKTOP CONTEXT MENU (Replaces WebView default menu)
// ============================================================

function hideContextMenu() {
  el.contextMenu.classList.add("hidden");
  el.contextMenu.innerHTML = "";
}

function showContextMenu(x, y, items, headerText = null) {
  el.contextMenu.innerHTML = "";

  if (headerText) {
    const hdr = document.createElement("div");
    hdr.className = "ctx-header";
    hdr.textContent = headerText;
    el.contextMenu.appendChild(hdr);
  }

  for (const entry of items) {
    if (entry.type === "divider") {
      const div = document.createElement("div");
      div.className = "ctx-divider";
      el.contextMenu.appendChild(div);
      continue;
    }

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `ctx-item${entry.variant ? ` ${entry.variant}` : ""}`;
    btn.innerHTML = `${entry.icon || ""}<span>${escapeHtml(entry.label)}</span>`;
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      hideContextMenu();
      entry.action();
    });
    el.contextMenu.appendChild(btn);
  }

  el.contextMenu.classList.remove("hidden");

  // Clamp menu cleanly inside window bounds
  const rect = el.contextMenu.getBoundingClientRect();
  const pad = 8;
  const left = Math.min(Math.max(pad, x), window.innerWidth - rect.width - pad);
  const top = Math.min(Math.max(pad, y), window.innerHeight - rect.height - pad);
  el.contextMenu.style.left = `${left}px`;
  el.contextMenu.style.top = `${top}px`;
}

function handleContextMenu(e) {
  e.preventDefault();
  el.themePopover.classList.add("hidden");

  // 1. Right-click inside an input or textarea -> clean edit actions (no Inspect!)
  const inputTarget = e.target.closest("input, textarea");
  if (inputTarget && !inputTarget.disabled && !inputTarget.readOnly) {
    const hasSelection =
      typeof inputTarget.selectionStart === "number" &&
      inputTarget.selectionEnd > inputTarget.selectionStart;

    const items = [];
    if (hasSelection) {
      items.push({
        label: "Recortar",
        icon: UI_ICONS.copy,
        action: () => {
          inputTarget.focus();
          document.execCommand("cut");
        },
      });
      items.push({
        label: "Copiar",
        icon: UI_ICONS.copy,
        action: () => {
          inputTarget.focus();
          document.execCommand("copy");
        },
      });
    }
    items.push({
      label: "Colar",
      icon: UI_ICONS.copy,
      action: async () => {
        inputTarget.focus();
        try {
          const text = await navigator.clipboard.readText();
          if (text) {
            const start = inputTarget.selectionStart ?? inputTarget.value.length;
            const end = inputTarget.selectionEnd ?? inputTarget.value.length;
            inputTarget.setRangeText(text, start, end, "end");
            inputTarget.dispatchEvent(new Event("input", { bubbles: true }));
          }
        } catch {
          document.execCommand("paste");
        }
      },
    });
    items.push({ type: "divider" });
    items.push({
      label: "Selecionar Tudo",
      icon: UI_ICONS.edit,
      action: () => {
        inputTarget.focus();
        inputTarget.select();
      },
    });

    showContextMenu(e.clientX, e.clientY, items);
    return;
  }

  // 2. Right-click on a Game Card or List Row
  const gameEl = e.target.closest("[data-game-id]");
  if (gameEl) {
    const gameId = gameEl.dataset.gameId;
    const game = state.games.find((g) => g.id === gameId);
    if (game) {
      const items = [
        game.is_running
          ? {
              label: `Parar Execução (${formatSessionElapsed(game.session_started_at)})`,
              icon: UI_ICONS.stop,
              variant: "danger",
              action: () => handleStopGame(game),
            }
          : {
              label: "Jogar Agora",
              icon: UI_ICONS.play,
              variant: "primary",
              action: () => handleLaunchGame(game),
            },
        {
          label: "Editar Inicializador",
          icon: UI_ICONS.edit,
          action: () => openEditorModal(game),
        },
        {
          label: "Buscar Capa Online",
          icon: UI_ICONS.globe,
          action: () =>
            openOnlineCoverBrowser({
              mode: "direct",
              gameId: game.id,
              defaultQuery: game.title,
            }),
        },
        {
          label:
            game.store === "external"
              ? "Abrir no Launcher (Buscar na Steam)"
              : `Abrir no Launcher (${storeLabel(game.store)})`,
          icon: UI_ICONS.externalLink,
          action: () => handleOpenStorePage(game),
        },
        { type: "divider" },
        {
          label: game.is_favorite ? "Remover dos Favoritos" : "Adicionar aos Favoritos",
          icon: game.is_favorite ? UI_ICONS.starFilled : UI_ICONS.star,
          action: () => handleToggleFavorite(game),
        },
        {
          label: "Ver Detalhes",
          icon: UI_ICONS.info,
          action: () => openDrawer(game),
        },
      ];

      if (game.install_dir) {
        items.push({
          label: "Abrir Pasta de Instalação",
          icon: UI_ICONS.folder,
          action: () => handleOpenFolder(game),
        });
      }

      if (game.is_manual) {
        items.push({ type: "divider" });
        items.push({
          label: "Remover da Biblioteca",
          icon: UI_ICONS.trash,
          variant: "danger",
          action: async () => {
            try {
              const snapshot = await api.deleteCustomGame(game.id);
              if (state.selectedGameId === game.id) closeDrawer();
              applySnapshot(snapshot, false);
              showToast(`"${game.title}" removido da biblioteca.`);
            } catch (err) {
              showToast(String(err), true);
            }
          },
        });
      }

      showContextMenu(e.clientX, e.clientY, items, game.title);
      return;
    }
  }

  // 3. Right-click on a Store item in the Sidebar
  const storeNavEl = e.target.closest("#dynamic-stores-list .nav-item[data-filter]");
  if (storeNavEl) {
    const storeId = storeNavEl.dataset.filter;
    const label = storeLabel(storeId);
    showContextMenu(
      e.clientX,
      e.clientY,
      [
        {
          label: `Filtrar por ${label}`,
          icon: UI_ICONS.search,
          action: () => selectFilter(storeId),
        },
        {
          label: `Adicionar jogo em ${label}`,
          icon: UI_ICONS.plus,
          action: () => openEditorModal(null, storeId),
        },
        { type: "divider" },
        {
          label: "Atualizar Biblioteca",
          icon: UI_ICONS.refresh,
          action: () => refreshLibrary(true),
        },
      ],
      label
    );
    return;
  }

  // 4. Right-click on empty area (background, toolbar, sidebar space)
  const isGrid = state.settings.view_mode !== "list";
  showContextMenu(e.clientX, e.clientY, [
    {
      label: "Atualizar Biblioteca",
      icon: UI_ICONS.refresh,
      action: () => refreshLibrary(true),
    },
    {
      label: "Recarregar Página",
      icon: UI_ICONS.reset,
      action: () => window.location.reload(),
    },
    { type: "divider" },
    {
      label: "Adicionar Inicializador Manual",
      icon: UI_ICONS.plus,
      action: () => openEditorModal(null),
    },
    {
      label: isGrid ? "Alternar para Lista" : "Alternar para Grade",
      icon: isGrid ? UI_ICONS.list : UI_ICONS.grid,
      action: () => {
        state.settings.view_mode = isGrid ? "list" : "grid";
        applyViewSettings(true);
        renderLibrary();
      },
    },
    { type: "divider" },
    {
      label: "Fechar GameHub",
      icon: UI_ICONS.power,
      variant: "danger",
      action: () => api.closeApp(),
    },
  ]);
}

function syncSettingsModalUI() {
  const mode = state.settings.close_behavior === "exit" ? "exit" : "tray";
  el.settingsBackdrop.querySelectorAll('input[name="close_behavior"]').forEach((r) => {
    r.checked = r.value === mode;
  });
  el.radioCardExit.classList.toggle("selected", mode === "exit");
  el.radioCardTray.classList.toggle("selected", mode === "tray");

  const startWin = Boolean(state.settings.start_with_windows);
  const startMin = Boolean(state.settings.start_minimized);
  el.toggleStartWindows.checked = startWin;
  el.toggleStartMinimized.checked = startMin;
  el.rowStartMinimized.classList.toggle("disabled", !startWin);
}

function openSettingsModal() {
  syncSettingsModalUI();
  el.settingsBackdrop.classList.remove("hidden");
}

function closeSettingsModal() {
  el.settingsBackdrop.classList.add("hidden");
}

async function checkUpdates(manual = false) {
  if (manual) {
    el.btnCheckUpdate.disabled = true;
    el.settingsUpdateStatus.textContent = "Verificando no GitHub...";
  }
  try {
    const info = await api.checkForUpdate();
    el.settingsVersionLabel.textContent = `GameHub v${info.current_version}`;
    if (info.update_available && info.installer_url) {
      state.availableUpdate = info;
      el.updateBannerTitle.textContent = `Nova versão disponível: v${info.latest_version}`;
      el.updateBannerSub.textContent = info.release_notes
        ? info.release_notes.split("\n")[0].slice(0, 120)
        : `Você está na v${info.current_version}. Clique para baixar e instalar automaticamente.`;
      el.updateBanner.classList.remove("hidden");
      el.settingsUpdateStatus.textContent = `Nova versão v${info.latest_version} disponível!`;
      if (manual) {
        showToast(`Nova versão v${info.latest_version} encontrada!`);
      }
    } else {
      state.availableUpdate = null;
      el.updateBanner.classList.add("hidden");
      el.settingsUpdateStatus.textContent = `Você já está na versão mais recente (v${info.current_version}).`;
      if (manual) {
        showToast("O GameHub já está atualizado!");
      }
    }
  } catch (err) {
    if (manual) {
      el.settingsUpdateStatus.textContent = "Não foi possível consultar o GitHub agora.";
      showToast(String(err), true);
    }
  } finally {
    if (manual) {
      el.btnCheckUpdate.disabled = false;
    }
  }
}

async function runInstallUpdate() {
  const info = state.availableUpdate;
  if (!info || !info.installer_url) return;

  el.btnInstallUpdate.disabled = true;
  el.btnInstallUpdate.textContent = "Baixando...";
  showToast(`Baixando GameHub v${info.latest_version}...`);
  try {
    await api.installUpdate(info.installer_url, info.installer_name);
  } catch (err) {
    el.btnInstallUpdate.disabled = false;
    el.btnInstallUpdate.textContent = "Atualizar Agora";
    showToast(String(err), true);
  }
}

function bindEvents() {
  // Custom right-click menu & block WebView DevTools shortcuts (F12, Ctrl+Shift+I/J/C, Ctrl+U)
  document.addEventListener("contextmenu", handleContextMenu);
  document.addEventListener("mousedown", (e) => {
    if (!el.contextMenu.contains(e.target)) {
      hideContextMenu();
    }
  });
  window.addEventListener("blur", hideContextMenu);
  window.addEventListener("resize", hideContextMenu);
  document.getElementById("library-scroll").addEventListener("scroll", hideContextMenu);

  // Static sidebar filters (All, Favorites, Recent)
  document.querySelectorAll(".nav-item[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => selectFilter(btn.dataset.filter));
  });

  // Search
  el.searchInput.addEventListener("input", () => {
    state.search = el.searchInput.value;
    el.searchClear.classList.toggle("hidden", !state.search);
    renderLibrary();
  });

  el.searchClear.addEventListener("click", () => {
    state.search = "";
    el.searchInput.value = "";
    el.searchClear.classList.add("hidden");
    renderLibrary();
    el.searchInput.focus();
  });

  // Keyboard shortcuts (and block browser DevTools keys like F12 / Ctrl+Shift+I)
  window.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    if (
      e.key === "F12" ||
      ((e.ctrlKey || e.metaKey) && e.shiftKey && (key === "i" || key === "j" || key === "c")) ||
      ((e.ctrlKey || e.metaKey) && key === "u")
    ) {
      e.preventDefault();
      return;
    }

    if (e.key === "F5" || ((e.ctrlKey || e.metaKey) && key === "r")) {
      e.preventDefault();
      refreshLibrary(true);
      return;
    }

    if ((e.ctrlKey || e.metaKey) && key === "k") {
      e.preventDefault();
      el.searchInput.focus();
      el.searchInput.select();
    } else if (e.key === "Escape") {
      hideContextMenu();
      if (!el.coverSearchBackdrop.classList.contains("hidden")) {
        closeOnlineCoverBrowser();
      } else if (!el.settingsBackdrop.classList.contains("hidden")) {
        closeSettingsModal();
      } else if (!el.modalBackdrop.classList.contains("hidden")) {
        closeEditorModal();
      } else {
        closeDrawer();
        el.themePopover.classList.add("hidden");
      }
    }
  });

  // Sort
  el.sortSelect.addEventListener("change", () => {
    state.settings.sort_by = el.sortSelect.value;
    persistSettings();
    renderLibrary();
  });

  // View Mode (Grid vs List)
  el.viewModeControl.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.settings.view_mode = btn.dataset.view;
      applyViewSettings(true);
      renderLibrary();
    });
  });

  // Grid Columns (Auto, 4, 5, 6)
  el.columnsControl.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.settings.grid_columns = btn.dataset.cols;
      applyViewSettings(true);
    });
  });

  // Theme Popover
  el.btnThemeToggle.addEventListener("click", (e) => {
    e.stopPropagation();
    el.themePopover.classList.toggle("hidden");
  });

  document.addEventListener("click", (e) => {
    if (!el.themePopover.contains(e.target) && e.target !== el.btnThemeToggle) {
      el.themePopover.classList.add("hidden");
    }
  });

  // Settings Modal
  el.btnSettings.addEventListener("click", openSettingsModal);
  el.btnSettingsClose.addEventListener("click", closeSettingsModal);
  el.btnSettingsDone.addEventListener("click", closeSettingsModal);
  el.settingsBackdrop.addEventListener("click", (e) => {
    if (e.target === el.settingsBackdrop) closeSettingsModal();
  });

  el.settingsBackdrop.querySelectorAll('input[name="close_behavior"]').forEach((radio) => {
    radio.addEventListener("change", async () => {
      if (!radio.checked) return;
      state.settings.close_behavior = radio.value;
      syncSettingsModalUI();
      await persistSettings();
      showToast(
        radio.value === "tray"
          ? "Modo Bandeja (Tray) ativado — fechar ou iniciar jogo minimiza para a bandeja."
          : "Modo Encerrar ativado — fechar a janela encerra o GameHub."
      );
    });
  });

  el.toggleStartWindows.addEventListener("change", async () => {
    const prev = state.settings.start_with_windows;
    state.settings.start_with_windows = el.toggleStartWindows.checked;
    syncSettingsModalUI();
    try {
      await api.saveSettings(state.settings);
      showToast(
        state.settings.start_with_windows
          ? "GameHub configurado para abrir com o Windows!"
          : "Inicialização automática com o Windows desativada."
      );
    } catch (err) {
      state.settings.start_with_windows = prev;
      syncSettingsModalUI();
      showToast(String(err), true);
    }
  });

  el.toggleStartMinimized.addEventListener("change", async () => {
    const prev = state.settings.start_minimized;
    state.settings.start_minimized = el.toggleStartMinimized.checked;
    syncSettingsModalUI();
    try {
      await api.saveSettings(state.settings);
      showToast(
        state.settings.start_minimized
          ? "Ao ligar o Windows, o GameHub abrirá direto na bandeja (Tray)."
          : "Ao ligar o Windows, o GameHub abrirá com a janela principal visível."
      );
    } catch (err) {
      state.settings.start_minimized = prev;
      syncSettingsModalUI();
      showToast(String(err), true);
    }
  });

  el.activeSessionPill.addEventListener("click", () => {
    const id = el.activeSessionPill.dataset.gameId;
    const g = state.games.find((x) => x.id === id);
    if (g) openDrawer(g);
  });

  // Updates
  el.btnCheckUpdate.addEventListener("click", () => checkUpdates(true));
  el.btnInstallUpdate.addEventListener("click", runInstallUpdate);
  el.btnDismissUpdate.addEventListener("click", () => {
    el.updateBanner.classList.add("hidden");
  });

  // Refresh
  el.btnRefresh.addEventListener("click", () => refreshLibrary(true));

  // Drawer actions
  el.btnDrawerClose.addEventListener("click", closeDrawer);
  el.drawerBackdrop.addEventListener("click", closeDrawer);

  el.btnDrawerPlay.addEventListener("click", () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (!g) return;
    if (g.is_running) handleStopGame(g);
    else handleLaunchGame(g);
  });

  el.btnDrawerFav.addEventListener("click", () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (g) handleToggleFavorite(g);
  });

  el.btnDrawerFolder.addEventListener("click", () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (g) handleOpenFolder(g);
  });

  el.btnDrawerStore.addEventListener("click", () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (g) handleOpenStorePage(g);
  });

  el.btnDrawerStorePage.addEventListener("click", () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (g) handleOpenStorePage(g);
  });

  el.btnDrawerOnlineCover.addEventListener("click", () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (!g) return;
    openOnlineCoverBrowser({
      mode: "direct",
      gameId: g.id,
      defaultQuery: g.title,
    });
  });

  el.btnDrawerEdit.addEventListener("click", () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (g) openEditorModal(g);
  });

  el.btnDrawerDelete.addEventListener("click", async () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (!g || !g.is_manual) return;
    try {
      const snapshot = await api.deleteCustomGame(g.id);
      closeDrawer();
      applySnapshot(snapshot, false);
      showToast(`"${g.title}" removido da biblioteca.`);
    } catch (err) {
      showToast(String(err), true);
    }
  });

  // Unified Editor Modal
  el.btnOpenAddModal.addEventListener("click", () => openEditorModal(null));
  el.btnEmptyAdd.addEventListener("click", () => openEditorModal(null));
  el.btnModalClose.addEventListener("click", closeEditorModal);
  el.btnModalCancel.addEventListener("click", closeEditorModal);
  el.modalBackdrop.addEventListener("click", (e) => {
    if (e.target === el.modalBackdrop) closeEditorModal();
  });

  el.formStore.addEventListener("change", () => {
    syncModalHeaderStoreIcon(el.formStore.value);
  });

  el.formExe.addEventListener("input", () => {
    if (el.formMode.value === "edit-store") {
      el.btnResetLaunch.classList.toggle("hidden", !el.formExe.value.trim());
    }
  });

  el.btnResetLaunch.addEventListener("click", () => {
    el.formExe.value = "";
    el.formArgs.value = "";
    el.btnResetLaunch.classList.add("hidden");
  });

  el.btnPickExe.addEventListener("click", async () => {
    try {
      const path = await api.pickExecutable();
      if (path) {
        el.formExe.value = path;
        if (el.formMode.value === "edit-store") {
          el.btnResetLaunch.classList.remove("hidden");
        }
        if (!el.formTitle.value.trim()) {
          const filename = path.split(/[\\/]/).pop() || "";
          el.formTitle.value = filename.replace(/\.[^.]+$/, "");
        }
      }
    } catch (err) {
      showToast(String(err), true);
    }
  });

  el.btnPickCover.addEventListener("click", async () => {
    try {
      const path = await api.pickImageFile();
      if (path) {
        state.editorDraftCover = path;
        await updateEditorCoverPreview(path);
      }
    } catch (err) {
      showToast(String(err), true);
    }
  });

  el.btnResetCover.addEventListener("click", async () => {
    state.editorDraftCover = null;
    await updateEditorCoverPreview(null);
  });

  el.btnOpenOnlineCover.addEventListener("click", () => {
    const gameId = el.formGameId.value || `manual_${Date.now()}`;
    const query = el.formTitle.value.trim() || state.editingGame?.default_title || "";
    openOnlineCoverBrowser({
      mode: "editor",
      gameId,
      defaultQuery: query,
    });
  });

  el.customGameForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const mode = el.formMode.value;

    try {
      let snapshot;
      if (mode === "add-external" || mode === "edit-external") {
        snapshot = await api.saveCustomGame({
          id: el.formGameId.value || null,
          title: el.formTitle.value,
          store: el.formStore.value || "external",
          exe_path: el.formExe.value,
          args: el.formArgs.value,
          working_dir: null,
          cover_path: state.editorDraftCover,
          notes: el.formNotes.value || null,
        });
      } else {
        const editedTitle = el.formTitle.value.trim();
        const isDefaultTitle =
          state.editingGame && editedTitle === state.editingGame.default_title;

        snapshot = await api.saveGameOverride({
          game_id: el.formGameId.value,
          title: isDefaultTitle ? null : editedTitle,
          store: null,
          launch_exe: el.formExe.value.trim() || null,
          launch_args: el.formArgs.value.trim(),
          cover_path: state.editorDraftCover,
          notes: el.formNotes.value.trim() || null,
        });
      }

      const savedTitle = el.formTitle.value.trim();
      closeEditorModal();
      applySnapshot(snapshot, true);
      showToast(`"${savedTitle}" atualizado com sucesso!`);
    } catch (err) {
      showToast(String(err), true);
    }
  });

  // Online Cover Browser events
  el.btnCoverSearchClose.addEventListener("click", closeOnlineCoverBrowser);
  el.coverSearchBackdrop.addEventListener("click", (e) => {
    if (e.target === el.coverSearchBackdrop) closeOnlineCoverBrowser();
  });

  el.coverSearchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    runOnlineCoverSearch();
  });

  el.coverSourceChips.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      el.coverSourceChips.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      state.coverSearchSource = chip.dataset.source;
      runOnlineCoverSearch();
    });
  });

  el.btnCoverDirectDownload.addEventListener("click", () => {
    const url = el.coverDirectUrl.value.trim();
    if (!url) {
      showToast("Cole uma URL de imagem válida primeiro.", true);
      return;
    }
    applyDownloadedCover(url, null);
  });
}

// Init
hydrateStaticIcons();
buildThemePicker();
bindEvents();
api.onPlaytimeChanged((payload) => {
  const game = state.games.find((g) => g.id === payload.game_id);
  if (!game) return;
  const wasRunning = game.is_running;
  game.is_running = Boolean(payload.is_running);
  game.session_started_at = payload.session_started_at || null;
  if (typeof payload.playtime_seconds === "number") {
    game.playtime_seconds = payload.playtime_seconds;
  }
  if (typeof payload.play_count === "number") {
    game.play_count = payload.play_count;
  }
  if (payload.last_played) {
    game.last_played = payload.last_played;
  }
  updateCounts();
  renderLibrary();
  updateLiveSessionTimers();
  if (state.selectedGameId === game.id) {
    renderDrawer(game);
  }
  if (wasRunning && !game.is_running) {
    showToast(`Sessão de ${game.title} finalizada — tempo salvo!`);
  }
});
setInterval(updateLiveSessionTimers, 1000);
refreshLibrary(false);
api.getAppVersion().then((v) => {
  if (v) el.settingsVersionLabel.textContent = `GameHub v${v}`;
}).catch(() => {});
setTimeout(() => checkUpdates(false), 1800);
