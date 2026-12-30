import { api } from "./api.js";
import { createGamepadController } from "./gamepad.js";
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
  stats: "Estatísticas da Biblioteca",
  deals: "Pesquisar Ofertas nas Lojas",
  wishlist: "Lista de Desejos",
  hidden: "Jogos Ocultos",
  external: "Jogos Externos",
};

const STATUS_DEFS = {
  playing: { label: "Jogando", color: "#10b981" },
  completed: { label: "Zerado", color: "#38bdf8" },
  coop: { label: "Co-op", color: "#a855f7" },
  paused: { label: "Pausado", color: "#f59e0b" },
  backlog: { label: "Backlog", color: "#94a3b8" },
};

const state = {
  games: [],
  launchers: [],
  launcherMap: new Map(),
  storeCounts: {},
  collections: [],
  portableFolders: [],
  portableCandidates: [],
  storageInfo: null,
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
  roulettePool: "all",
  rouletteWinner: null,
  rouletteSpinning: false,
  collectionAssignGameId: null,
  dealsQuery: "",
  dealsResponse: null,
  dealsStoreFilter: "all",
  dealsSort: "relevance",
  dealsOnlyPromo: false,
  dealsLoading: false,
  freebies: null,
  freebiesLoading: false,
  wishlist: [],
  wishlistChecking: false,
  playtimeEditGameId: null,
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
    discord_rpc_enabled: true,
    discord_app_id: "",
    storage_mode: "auto",
  },
};

const el = {
  brandLogo: document.getElementById("brand-logo"),
  totalCountLabel: document.getElementById("total-count-label"),
  navHiddenItem: document.getElementById("nav-hidden-item"),
  dynamicCollectionsList: document.getElementById("dynamic-collections-list"),
  dynamicStoresList: document.getElementById("dynamic-stores-list"),
  btnNewCollection: document.getElementById("btn-new-collection"),
  gamesContainer: document.getElementById("games-container"),
  statsDashboard: document.getElementById("stats-dashboard"),
  dealsView: document.getElementById("deals-view"),
  dealsSearchForm: document.getElementById("deals-search-form"),
  dealsSearchInput: document.getElementById("deals-search-input"),
  btnDealsSubmit: document.getElementById("btn-deals-submit"),
  dealsSuggestions: document.getElementById("deals-suggestions"),
  dealsControlsRow: document.getElementById("deals-controls-row"),
  dealsStoreChips: document.getElementById("deals-store-chips"),
  dealsOnlyPromo: document.getElementById("deals-only-promo"),
  dealsSortSelect: document.getElementById("deals-sort-select"),
  dealsBestBanner: document.getElementById("deals-best-banner"),
  dealsStatus: document.getElementById("deals-status"),
  dealsResultsGrid: document.getElementById("deals-results-grid"),
  freebiesStrip: document.getElementById("freebies-strip"),
  btnRefreshFreebies: document.getElementById("btn-refresh-freebies"),
  wishlistView: document.getElementById("wishlist-view"),
  wishlistAddForm: document.getElementById("wishlist-add-form"),
  wishlistAddTitle: document.getElementById("wishlist-add-title"),
  wishlistAddTarget: document.getElementById("wishlist-add-target"),
  btnWishlistCheck: document.getElementById("btn-wishlist-check"),
  wishlistEmpty: document.getElementById("wishlist-empty"),
  wishlistGrid: document.getElementById("wishlist-grid"),
  emptyState: document.getElementById("empty-state"),
  emptyIcon: document.getElementById("empty-icon"),
  emptyTitle: document.getElementById("empty-title"),
  emptyDesc: document.getElementById("empty-desc"),
  currentViewTitle: document.getElementById("current-view-title"),
  currentViewMeta: document.getElementById("current-view-meta"),
  spotlightBanner: document.getElementById("spotlight-banner"),
  gamepadPill: document.getElementById("gamepad-pill"),
  searchInput: document.getElementById("search-input"),
  searchClear: document.getElementById("search-clear"),
  btnRoulette: document.getElementById("btn-roulette"),
  sortSelect: document.getElementById("sort-select"),
  columnsControl: document.getElementById("columns-control"),
  viewModeControl: document.getElementById("view-mode-control"),
  btnThemeToggle: document.getElementById("btn-theme-toggle"),
  themePopover: document.getElementById("theme-popover"),
  themeGrid: document.getElementById("theme-grid"),
  btnSettings: document.getElementById("btn-settings"),
  btnRefresh: document.getElementById("btn-refresh"),
  activeSessionPill: document.getElementById("active-session-pill"),
  // Update Banner & Changelog
  updateBanner: document.getElementById("update-banner"),
  updateBannerInfo: document.getElementById("update-banner-info"),
  updateBannerTitle: document.getElementById("update-banner-title"),
  updateBannerSub: document.getElementById("update-banner-sub"),
  btnViewChangelog: document.getElementById("btn-view-changelog"),
  btnInstallUpdate: document.getElementById("btn-install-update"),
  btnDismissUpdate: document.getElementById("btn-dismiss-update"),
  changelogBackdrop: document.getElementById("changelog-backdrop"),
  changelogTitle: document.getElementById("changelog-title"),
  changelogSubtitle: document.getElementById("changelog-subtitle"),
  changelogBody: document.getElementById("changelog-body"),
  btnChangelogClose: document.getElementById("btn-changelog-close"),
  btnChangelogGithub: document.getElementById("btn-changelog-github"),
  btnChangelogLater: document.getElementById("btn-changelog-later"),
  btnChangelogInstall: document.getElementById("btn-changelog-install"),
  // Settings Modal
  settingsBackdrop: document.getElementById("settings-backdrop"),
  settingsTabs: document.getElementById("settings-tabs"),
  btnSettingsClose: document.getElementById("btn-settings-close"),
  btnSettingsDone: document.getElementById("btn-settings-done"),
  radioCardExit: document.getElementById("radio-card-exit"),
  radioCardTray: document.getElementById("radio-card-tray"),
  toggleStartWindows: document.getElementById("toggle-start-windows"),
  toggleStartMinimized: document.getElementById("toggle-start-minimized"),
  rowStartMinimized: document.getElementById("row-start-minimized"),
  settingsPortableSummary: document.getElementById("settings-portable-summary"),
  btnSettingsOpenPortable: document.getElementById("btn-settings-open-portable"),
  storageActiveBadge: document.getElementById("storage-active-badge"),
  storageActivePath: document.getElementById("storage-active-path"),
  storageOnedriveHint: document.getElementById("storage-onedrive-hint"),
  radioStorageAuto: document.getElementById("radio-storage-auto"),
  radioStorageRoaming: document.getElementById("radio-storage-roaming"),
  btnOpenDataFolder: document.getElementById("btn-open-data-folder"),
  btnExportBackup: document.getElementById("btn-export-backup"),
  btnImportBackup: document.getElementById("btn-import-backup"),
  toggleDiscordRpc: document.getElementById("toggle-discord-rpc"),
  discordDot: document.getElementById("discord-dot"),
  discordStatusText: document.getElementById("discord-status-text"),
  inputDiscordAppId: document.getElementById("input-discord-app-id"),
  btnTestDiscord: document.getElementById("btn-test-discord"),
  btnSaveDiscordId: document.getElementById("btn-save-discord-id"),
  btnOpenDiscordPortal: document.getElementById("btn-open-discord-portal"),
  settingsVersionLabel: document.getElementById("settings-version-label"),
  settingsUpdateStatus: document.getElementById("settings-update-status"),
  btnCheckUpdate: document.getElementById("btn-check-update"),
  btnSettingsViewChangelog: document.getElementById("btn-settings-view-changelog"),
  // Drawer
  drawerBackdrop: document.getElementById("drawer-backdrop"),
  detailDrawer: document.getElementById("detail-drawer"),
  drawerHero: document.getElementById("drawer-hero"),
  drawerStorePill: document.getElementById("drawer-store-pill"),
  drawerTitle: document.getElementById("drawer-title"),
  drawerRunningBanner: document.getElementById("drawer-running-banner"),
  drawerRunningLabel: document.getElementById("drawer-running-label"),
  drawerSessionTimer: document.getElementById("drawer-session-timer"),
  btnDrawerExternalSession: document.getElementById("btn-drawer-external-session"),
  btnDrawerExternalSessionLabel: document.getElementById("btn-drawer-external-session-label"),
  drawerPlaytimeBreakdown: document.getElementById("drawer-playtime-breakdown"),
  drawerSplitNative: document.getElementById("drawer-split-native"),
  drawerSplitExternal: document.getElementById("drawer-split-external"),
  drawerNativeTimeLabel: document.getElementById("drawer-native-time-label"),
  drawerNativeTimeValue: document.getElementById("drawer-native-time-value"),
  drawerExternalTimeValue: document.getElementById("drawer-external-time-value"),
  drawerStatusPicker: document.getElementById("drawer-status-picker"),
  drawerTagsPicker: document.getElementById("drawer-tags-picker"),
  btnDrawerAddTag: document.getElementById("btn-drawer-add-tag"),
  btnDrawerFav: document.getElementById("btn-drawer-fav"),
  btnDrawerPlay: document.getElementById("btn-drawer-play"),
  btnDrawerFolder: document.getElementById("btn-drawer-folder"),
  btnDrawerOnlineCover: document.getElementById("btn-drawer-online-cover"),
  btnDrawerStore: document.getElementById("btn-drawer-store"),
  btnDrawerStorePage: document.getElementById("btn-drawer-store-page"),
  btnDrawerHide: document.getElementById("btn-drawer-hide"),
  btnDrawerHideLabel: document.getElementById("btn-drawer-hide-label"),
  btnDrawerUninstall: document.getElementById("btn-drawer-uninstall"),
  btnDrawerEditPlaytime: document.getElementById("btn-drawer-edit-playtime"),
  btnDrawerPickSaveDir: document.getElementById("btn-drawer-pick-save-dir"),
  drawerSaveDir: document.getElementById("drawer-save-dir"),
  drawerSavesControls: document.getElementById("drawer-saves-controls"),
  toggleDrawerAutoSave: document.getElementById("toggle-drawer-auto-save"),
  btnDrawerBackupSave: document.getElementById("btn-drawer-backup-save"),
  btnDrawerClearSaveDir: document.getElementById("btn-drawer-clear-save-dir"),
  drawerSavesList: document.getElementById("drawer-saves-list"),
  playtimeBackdrop: document.getElementById("playtime-backdrop"),
  playtimeModalGame: document.getElementById("playtime-modal-game"),
  playtimeForm: document.getElementById("playtime-form"),
  playtimeBaseHeading: document.getElementById("playtime-base-heading"),
  playtimeOverrideWrap: document.getElementById("playtime-override-wrap"),
  playtimeOverrideNative: document.getElementById("playtime-override-native"),
  playtimeHoursInput: document.getElementById("playtime-hours-input"),
  playtimeMinutesInput: document.getElementById("playtime-minutes-input"),
  playtimeExtHoursInput: document.getElementById("playtime-ext-hours-input"),
  playtimeExtMinutesInput: document.getElementById("playtime-ext-minutes-input"),
  btnPlaytimeClose: document.getElementById("btn-playtime-close"),
  btnPlaytimeCancel: document.getElementById("btn-playtime-cancel"),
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
  btnOpenPortableModal: document.getElementById("btn-open-portable-modal"),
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
  // Roulette Modal
  rouletteBackdrop: document.getElementById("roulette-backdrop"),
  btnRouletteClose: document.getElementById("btn-roulette-close"),
  roulettePoolChips: document.getElementById("roulette-pool-chips"),
  rouletteStage: document.getElementById("roulette-stage"),
  rouletteCoverFallback: document.getElementById("roulette-cover-fallback"),
  rouletteCoverImg: document.getElementById("roulette-cover-img"),
  rouletteStoreBadge: document.getElementById("roulette-store-badge"),
  rouletteGameName: document.getElementById("roulette-game-name"),
  rouletteGameMeta: document.getElementById("roulette-game-meta"),
  btnRouletteSpin: document.getElementById("btn-roulette-spin"),
  btnRoulettePlay: document.getElementById("btn-roulette-play"),
  btnRouletteDetails: document.getElementById("btn-roulette-details"),
  // Portable Scanner Modal
  portableBackdrop: document.getElementById("portable-backdrop"),
  btnPortableClose: document.getElementById("btn-portable-close"),
  btnPortableCancel: document.getElementById("btn-portable-cancel"),
  btnPortableAddFolder: document.getElementById("btn-portable-add-folder"),
  btnPortableScan: document.getElementById("btn-portable-scan"),
  portableFoldersList: document.getElementById("portable-folders-list"),
  portableResultsTitle: document.getElementById("portable-results-title"),
  portableSelectAllWrap: document.getElementById("portable-select-all-wrap"),
  portableSelectAll: document.getElementById("portable-select-all"),
  portableResultsList: document.getElementById("portable-results-list"),
  btnPortableImport: document.getElementById("btn-portable-import"),
  // Collection Modal
  collectionBackdrop: document.getElementById("collection-backdrop"),
  collectionForm: document.getElementById("collection-form"),
  collectionNameInput: document.getElementById("collection-name-input"),
  btnCollectionClose: document.getElementById("btn-collection-close"),
  btnCollectionCancel: document.getElementById("btn-collection-cancel"),
  contextMenu: document.getElementById("context-menu"),
  toastContainer: document.getElementById("toast-container"),
};

let gamepadController = null;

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
  el.rouletteCoverFallback.innerHTML = UI_ICONS.dice;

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
      <span class="theme-option-meta">
        <span>${escapeHtml(theme.name)}</span>
        <span class="theme-option-tag">${escapeHtml(theme.tag || "")}</span>
      </span>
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
  extOpt.textContent = "Externo (Pirata)";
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

function renderDynamicSidebarCollections() {
  el.dynamicCollectionsList.innerHTML = "";
  const visible = state.games.filter((g) => !g.is_hidden);

  // Active status counters
  for (const [key, def] of Object.entries(STATUS_DEFS)) {
    const count = visible.filter((g) => g.status === key).length;
    if (count === 0) continue;
    const filterId = `status:${key}`;
    const btn = document.createElement("button");
    btn.className = `nav-item${state.filter === filterId ? " active" : ""}`;
    btn.dataset.filter = filterId;
    btn.innerHTML = `
      <span class="nav-icon"><span class="status-dot" style="background: ${def.color}"></span></span>
      <span class="nav-label">${escapeHtml(def.label)}</span>
      <span class="nav-badge">${count}</span>
    `;
    btn.addEventListener("click", () => selectFilter(filterId));
    el.dynamicCollectionsList.appendChild(btn);
  }

  // Custom collections
  for (const colName of state.collections) {
    const count = visible.filter((g) => (g.tags || []).some((t) => t.toLowerCase() === colName.toLowerCase())).length;
    const filterId = `tag:${colName}`;
    const btn = document.createElement("button");
    btn.className = `nav-item${state.filter === filterId ? " active" : ""}`;
    btn.dataset.filter = filterId;
    btn.dataset.collectionName = colName;
    btn.innerHTML = `
      <span class="nav-icon" style="color: var(--accent)">${UI_ICONS.tag}</span>
      <span class="nav-label">${escapeHtml(colName)}</span>
      <span class="nav-badge">${count}</span>
    `;
    btn.addEventListener("click", () => selectFilter(filterId));
    el.dynamicCollectionsList.appendChild(btn);
  }

  if (el.dynamicCollectionsList.children.length === 0) {
    const hint = document.createElement("div");
    hint.className = "tags-empty-hint";
    hint.style.padding = "4px 10px 2px";
    hint.style.fontSize = "11.5px";
    hint.textContent = "Clique em + ou defina um status nos jogos.";
    el.dynamicCollectionsList.appendChild(hint);
  }
}

function renderDynamicSidebarStores() {
  el.dynamicStoresList.innerHTML = "";

  const activeStoreIds = Object.entries(state.storeCounts)
    .filter(([, count]) => count > 0)
    .map(([id]) => id);

  const orderIndex = new Map();
  state.launchers.forEach((l, idx) => orderIndex.set(l.id, idx));

  activeStoreIds.sort((a, b) => {
    if (a === "external") return 1;
    if (b === "external") return -1;
    const ia = orderIndex.has(a) ? orderIndex.get(a) : 999;
    const ib = orderIndex.has(b) ? orderIndex.get(b) : 999;
    return ia - ib;
  });

  const isSpecial =
    ["all", "favorites", "recent", "stats", "deals", "wishlist", "hidden"].includes(state.filter) ||
    state.filter.startsWith("status:") ||
    state.filter.startsWith("tag:");

  if (!isSpecial && !activeStoreIds.includes(state.filter)) {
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
  if (filterId === "stats") {
    el.dealsView.classList.add("hidden");
    el.wishlistView.classList.add("hidden");
    renderStatsView();
  } else if (filterId === "deals") {
    el.wishlistView.classList.add("hidden");
    openDealsView();
  } else if (filterId === "wishlist") {
    el.dealsView.classList.add("hidden");
    openWishlistView();
  } else {
    el.statsDashboard.classList.add("hidden");
    el.dealsView.classList.add("hidden");
    el.wishlistView.classList.add("hidden");
    el.gamesContainer.classList.remove("hidden");
    renderLibrary();
  }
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
  }, 3200);
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "-";
  const tb = bytes / (1024 * 1024 * 1024 * 1024);
  if (tb >= 1) return `${tb.toFixed(2)} TB`;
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
  const singlePrefix = primary.is_external_session ? "Sessão externa:" : "Jogando";
  el.activeSessionPill.innerHTML =
    running.length === 1
      ? `<span class="running-dot" style="background: var(--success)"></span><span>${singlePrefix} ${escapeHtml(primary.title)} (${primaryElapsed})</span>`
      : `<span class="running-dot" style="background: var(--success)"></span><span>${running.length} sessões ativas (${primaryElapsed})</span>`;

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
      const timerNode = document.getElementById("drawer-session-timer");
      if (timerNode) timerNode.textContent = formatSessionElapsed(sel.session_started_at);
    }
  }
}

function platformTimeLabel(game) {
  if (game.playtime_source === "steam") return "Tempo na Steam";
  if (game.playtime_source === "epic") return "Tempo na Epic Games";
  return `Tempo no PC (${storeLabel(game.store)})`;
}

function playtimeTooltipText(game) {
  const ext = Number(game.external_playtime_seconds || 0);
  const nat = Number(game.native_playtime_seconds ?? game.playtime_seconds ?? 0);
  if (ext > 0) {
    return `Total: ${formatPlaytime(game.playtime_seconds, "0 min")} (${platformTimeLabel(game)}: ${formatPlaytime(nat, "0 min")} | Sessão externa: ${formatPlaytime(ext, "0 min")})`;
  }
  return playtimeSourceLabel(game.playtime_source);
}

function playtimeSourceLabel(src) {
  if (src === "steam") return "Sincronizado da Steam";
  if (src === "epic") return "Sincronizado da Epic Games";
  return "Monitorado pelo GameHub";
}

function describeLaunchMethod(launch) {
  if (!launch) return "-";
  if (launch.kind === "uri") return launch.uri;
  if (launch.kind === "xbox_app") return `Xbox App (${launch.aumid})`;
  if (launch.kind === "executable") {
    const args = launch.args && launch.args.length ? ` ${launch.args.join(" ")}` : "";
    return `${launch.path}${args}`;
  }
  return "-";
}

function applySnapshot(snapshot, triggerBackgroundSizing = true) {
  state.games = snapshot.games || [];
  state.storeCounts = snapshot.store_counts || {};
  state.collections = snapshot.collections || [];
  state.portableFolders = snapshot.portable_folders || [];
  state.wishlist = snapshot.wishlist || state.wishlist;
  state.storageInfo = snapshot.storage_info || state.storageInfo;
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
  renderDynamicSidebarCollections();
  renderDynamicSidebarStores();

  if (state.filter === "stats") {
    renderStatsView();
  } else if (state.filter === "deals") {
    openDealsView(false);
  } else if (state.filter === "wishlist") {
    openWishlistView();
  } else {
    renderLibrary();
  }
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

    if (state.filter === "stats") {
      renderStatsView();
    } else if (state.settings.sort_by === "size") {
      renderLibrary();
    }
  } catch (err) {
    console.error("Erro ao calcular tamanhos em background:", err);
  }
}

function updateCounts() {
  const visible = state.games.filter((g) => !g.is_hidden);
  const hiddenCount = state.games.length - visible.length;
  const favs = visible.filter((g) => g.is_favorite).length;
  const recents = visible.filter((g) => g.last_played).length;

  el.totalCountLabel.textContent = `${visible.length} ${visible.length === 1 ? "jogo instalado" : "jogos instalados"}`;

  setCount("count-all", visible.length);
  setCount("count-favorites", favs);
  setCount("count-recent", recents);
  setCount("count-hidden", hiddenCount);
  updateWishlistBadge();

  el.navHiddenItem.classList.toggle("hidden", hiddenCount === 0 && state.filter !== "hidden");
  if (hiddenCount === 0 && state.filter === "hidden") {
    state.filter = "all";
    syncSidebarActiveState();
  }
}

function setCount(id, val) {
  const node = document.getElementById(id);
  if (node) node.textContent = String(val);
}

function getFilteredGames() {
  const query = state.search.trim().toLowerCase();

  let list = state.games.filter((g) => {
    if (state.filter === "hidden") {
      if (!g.is_hidden) return false;
    } else {
      if (g.is_hidden) return false;
      if (state.filter === "favorites" && !g.is_favorite) return false;
      else if (state.filter === "recent" && !g.last_played) return false;
      else if (state.filter.startsWith("status:")) {
        const want = state.filter.slice(7);
        if (g.status !== want) return false;
      } else if (state.filter.startsWith("tag:")) {
        const wantTag = state.filter.slice(4).toLowerCase();
        if (!(g.tags || []).some((t) => t.toLowerCase() === wantTag)) return false;
      } else if (
        state.filter !== "all" &&
        state.filter !== "favorites" &&
        state.filter !== "recent" &&
        g.store !== state.filter
      ) {
        return false;
      }
    }

    if (query) {
      const sName = storeLabel(g.store).toLowerCase();
      const statusName = STATUS_DEFS[g.status]?.label?.toLowerCase() || "";
      const tagsStr = (g.tags || []).join(" ").toLowerCase();
      return (
        g.title.toLowerCase().includes(query) ||
        sName.includes(query) ||
        statusName.includes(query) ||
        tagsStr.includes(query) ||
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

function currentFilterHeading() {
  if (state.filter.startsWith("status:")) {
    const key = state.filter.slice(7);
    return `Status: ${STATUS_DEFS[key]?.label || key}`;
  }
  if (state.filter.startsWith("tag:")) {
    return `Coleção: ${state.filter.slice(4)}`;
  }
  return STATIC_FILTER_TITLES[state.filter] || storeLabel(state.filter) || "Biblioteca";
}

function renderSpotlightBanner() {
  if (state.filter !== "all" || state.search.trim().length > 0) {
    el.spotlightBanner.classList.add("hidden");
    return;
  }

  const visible = state.games.filter((g) => !g.is_hidden);
  if (visible.length === 0) {
    el.spotlightBanner.classList.add("hidden");
    return;
  }

  // Pick currently running game -> else most recently played -> else most played overall
  const running = visible.find((g) => g.is_running);
  const recent = [...visible]
    .filter((g) => g.last_played)
    .sort((a, b) => (b.last_played || 0) - (a.last_played || 0))[0];
  const mostPlayed = [...visible]
    .filter((g) => g.playtime_seconds > 0)
    .sort((a, b) => (b.playtime_seconds || 0) - (a.playtime_seconds || 0))[0];

  const featured = running || recent || mostPlayed;
  if (!featured) {
    el.spotlightBanner.classList.add("hidden");
    return;
  }

  const kicker = featured.is_running
    ? "Em Execução Agora"
    : recent && featured.id === recent.id
    ? "Continuar Jogando"
    : "Mais Jogado da Biblioteca";
  const color = storeColor(featured.store);
  const icon = storeIcon(featured.store);
  const label = storeLabel(featured.store);
  const ptText = formatPlaytime(featured.playtime_seconds, "Novo na biblioteca");
  const sizeText = formatBytes(featured.size_bytes);

  el.spotlightBanner.innerHTML = `
    <div class="spotlight-backdrop" id="spotlight-bg"></div>
    <div class="spotlight-scrim"></div>
    <div class="spotlight-left">
      <div class="spotlight-cover" id="spotlight-cover-slot" style="color: ${color}">${icon}</div>
      <div class="spotlight-copy">
        <div class="spotlight-kicker">${escapeHtml(kicker)}</div>
        <div class="spotlight-title">${escapeHtml(featured.title)}</div>
        <div class="spotlight-meta">
          <span class="spotlight-store-inline" style="color: ${color}">${icon}<span style="color: var(--text-primary)">${escapeHtml(label)}</span></span>
          <span class="spotlight-sep">|</span>
          <span>${escapeHtml(ptText)}</span>
          ${sizeText !== "-" ? `<span class="spotlight-sep">|</span><span>${escapeHtml(sizeText)}</span>` : ""}
        </div>
      </div>
    </div>
    <div class="spotlight-actions">
      <button type="button" class="btn-primary${featured.is_running ? " is-stop" : ""}" id="btn-spotlight-play">
        ${featured.is_running ? UI_ICONS.stop : UI_ICONS.play}
        <span>${featured.is_running ? "Parar" : "Jogar Agora"}</span>
      </button>
      <button type="button" class="btn-secondary" id="btn-spotlight-details">Detalhes</button>
    </div>
  `;

  el.spotlightBanner.classList.remove("hidden");

  const artPath = featured.has_custom_cover
    ? featured.cover_path
    : featured.hero_path || featured.cover_path;
  if (artPath) {
    api.loadCoverImage(artPath).then((uri) => {
      if (!uri) return;
      const bg = el.spotlightBanner.querySelector("#spotlight-bg");
      if (bg) bg.style.backgroundImage = `url("${uri}")`;
    });
  }
  if (featured.cover_path) {
    api.loadCoverImage(featured.cover_path).then((uri) => {
      if (!uri) return;
      const slot = el.spotlightBanner.querySelector("#spotlight-cover-slot");
      if (slot) slot.innerHTML = `<img src="${uri}" alt="${escapeHtml(featured.title)}" />`;
    });
  }

  el.spotlightBanner.querySelector("#btn-spotlight-play").addEventListener("click", () => {
    if (featured.is_running) handleStopGame(featured);
    else handleLaunchGame(featured);
  });
  el.spotlightBanner.querySelector("#btn-spotlight-details").addEventListener("click", () => {
    openDrawer(featured);
  });
}

function renderLibrary() {
  if (state.filter === "stats" || state.filter === "deals" || state.filter === "wishlist") return;

  el.statsDashboard.classList.add("hidden");
  el.dealsView.classList.add("hidden");
  el.wishlistView.classList.add("hidden");
  el.gamesContainer.classList.remove("hidden");

  const filtered = getFilteredGames();
  const totalBytes = filtered.reduce((acc, g) => acc + (g.size_bytes || 0), 0);
  const sizePart = totalBytes > 0 ? ` | ${formatBytes(totalBytes)} em disco` : "";
  el.currentViewTitle.textContent = currentFilterHeading();
  el.currentViewMeta.textContent =
    (filtered.length === 1 ? "1 jogo" : `${filtered.length} jogos`) + sizePart;

  renderSpotlightBanner();

  el.gamesContainer.innerHTML = "";

  if (filtered.length === 0) {
    el.emptyState.classList.remove("hidden");
    el.emptyTitle.textContent = state.search
      ? `Sem resultados para "${state.search}"`
      : "Nenhum jogo nesta categoria";
    el.emptyDesc.textContent =
      state.filter === "hidden"
        ? "Nenhum jogo oculto no momento."
        : state.filter === "external"
        ? "Adicione jogos externos ou use o scanner de pastas portáteis."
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
  gamepadController?.syncAfterRender();
}

function createStatusBadgeHtml(status, extraClass = "") {
  const def = STATUS_DEFS[status];
  if (!def) return "";
  return `<span class="status-badge-pill status-${escapeHtml(status)} ${extraClass}">${escapeHtml(def.label)}</span>`;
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
    ? `<div class="card-playtime-pill" data-playtime-slot title="${escapeHtml(playtimeTooltipText(game))}">${UI_ICONS.clock}<span>${escapeHtml(ptText)}</span></div>`
    : "";
  const sessionText = game.is_running ? formatSessionElapsed(game.session_started_at) : "";
  const runPill = game.is_running
    ? `<div class="running-pill${game.is_external_session ? " is-external" : ""}"><span class="running-dot"></span>${game.is_external_session ? "<span>Externa </span>" : ""}<span data-session-timer>${sessionText}</span></div>`
    : "";
  const statusBadge = createStatusBadgeHtml(game.status, "card-status-badge");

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
      ${statusBadge}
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
    : escapeHtml(formatPlaytime(game.playtime_seconds, "-"));
  const statusPill = createStatusBadgeHtml(game.status);

  row.innerHTML = `
    <div class="row-thumb">
      <div class="row-thumb-fallback" style="color: ${color}">${icon}</div>
      <img alt="${escapeHtml(game.title)}" loading="lazy" />
    </div>
    <div class="row-main">
      <div class="row-title">${escapeHtml(game.title)} ${statusPill}</div>
      <div class="row-path">${escapeHtml(game.install_dir || "Origem via launcher")}</div>
    </div>
    <div class="row-store-pill" style="color: ${color}" title="${escapeHtml(label)}">
      ${icon}
      <span>${escapeHtml(label)}</span>
    </div>
    <div class="row-playtime" data-playtime-slot title="${escapeHtml(playtimeTooltipText(game))}">${ptCell}</div>
    <div class="row-size" data-size-slot>${formatBytes(game.size_bytes)}</div>
    <div class="row-actions">
      <button class="btn-row-icon btn-edit" title="Editar inicializador">${UI_ICONS.edit}</button>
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

// ============================================================
// STATISTICS DASHBOARD
// ============================================================

async function renderStatsView() {
  el.spotlightBanner.classList.add("hidden");
  el.gamesContainer.classList.add("hidden");
  el.emptyState.classList.add("hidden");
  el.statsDashboard.classList.remove("hidden");

  el.currentViewTitle.textContent = "Estatísticas da Biblioteca";
  el.currentViewMeta.textContent = "Resumo de horas jogadas, sessões recentes, lojas e espaço em disco";

  try {
    const stats = await api.getLibraryStats(new Date().getTimezoneOffset());

    const maxTop = Math.max(1, ...(stats.top_games || []).map((g) => g.playtime_seconds));
    const maxWeek = Math.max(60, ...(stats.weekly_days || []).map((d) => d.duration_seconds));

    const topGamesHtml =
      stats.top_games && stats.top_games.length > 0
        ? stats.top_games
            .map((g, i) => {
              const pct = Math.max(4, Math.round((g.playtime_seconds / maxTop) * 100));
              return `
                <div class="top-game-row" data-stats-game-id="${escapeHtml(g.id)}">
                  <div class="top-game-head">
                    <div class="top-game-name">
                      <span class="top-game-rank">#${i + 1}</span>
                      <span style="color: ${storeColor(g.store)}; width: 15px; height: 15px; display:inline-flex">${storeIcon(g.store)}</span>
                      <span>${escapeHtml(g.title)}</span>
                    </div>
                    <span class="top-game-hours">${escapeHtml(formatPlaytime(g.playtime_seconds, "0 min"))}</span>
                  </div>
                  <div class="bar-track"><div class="bar-fill" style="width: ${pct}%"></div></div>
                </div>
              `;
            })
            .join("")
        : `<div class="portable-empty">Nenhum tempo de jogo registrado ainda. Inicie um jogo pelo GameHub!</div>`;

    const weeklyHtml = (stats.weekly_days || [])
      .map((d) => {
        const pct = d.duration_seconds > 0 ? Math.max(6, Math.round((d.duration_seconds / maxWeek) * 100)) : 0;
        const valText = d.duration_seconds > 0 ? formatPlaytime(d.duration_seconds, "") : "-";
        return `
          <div class="week-col" title="${escapeHtml(d.date_label)}: ${escapeHtml(valText)} (${d.session_count} sessões)">
            <span class="week-bar-val">${escapeHtml(valText)}</span>
            <div class="week-bar-track">
              <div class="week-bar-fill" style="height: ${pct}%"></div>
            </div>
            <span class="week-day-label">${escapeHtml(d.weekday_label)}</span>
            <span class="week-date-label">${escapeHtml(d.date_label)}</span>
          </div>
        `;
      })
      .join("");

    const drivesHtml =
      stats.drive_usage && stats.drive_usage.length > 0
        ? stats.drive_usage
            .map((d) => {
              const usedBytes = d.total_bytes > 0 ? Math.max(0, d.total_bytes - d.free_bytes) : 0;
              const usedPct = d.total_bytes > 0 ? Math.min(100, Math.round((usedBytes / d.total_bytes) * 100)) : 0;
              const gamesPct = d.total_bytes > 0 ? Math.min(100, Math.round((d.games_bytes / d.total_bytes) * 100)) : 0;
              return `
                <div class="drive-item">
                  <div class="drive-item-head">
                    <span class="drive-label">${UI_ICONS.hardDrive} Disco ${escapeHtml(d.drive)}</span>
                    <strong>${escapeHtml(formatBytes(d.games_bytes))} em jogos (${d.game_count})</strong>
                  </div>
                  <div class="drive-bar-track">
                    <div class="drive-bar-used" style="width: ${usedPct}%"></div>
                    <div class="drive-bar-games" style="width: ${gamesPct}%"></div>
                  </div>
                  <div class="drive-meta">
                    <span>Livre: ${escapeHtml(formatBytes(d.free_bytes))}</span>
                    <span>Total do disco: ${escapeHtml(formatBytes(d.total_bytes))}</span>
                  </div>
                </div>
              `;
            })
            .join("")
        : `<div class="portable-empty">Os tamanhos em disco aparecerão assim que o cálculo em segundo plano finalizar.</div>`;

    const maxStore = Math.max(1, ...(stats.store_breakdown || []).map((s) => s.game_count));
    const storesHtml = (stats.store_breakdown || [])
      .map((s) => {
        const pct = Math.max(6, Math.round((s.game_count / maxStore) * 100));
        return `
          <div class="drive-item">
            <div class="drive-item-head">
              <span class="drive-label" style="color: ${storeColor(s.store)}">
                ${storeIcon(s.store)}
                <span style="color: var(--text-primary)">${escapeHtml(storeLabel(s.store))}</span>
              </span>
              <span>${s.game_count} ${s.game_count === 1 ? "jogo" : "jogos"} | ${escapeHtml(formatBytes(s.total_bytes))}</span>
            </div>
            <div class="bar-track"><div class="bar-fill" style="width: ${pct}%; background: ${storeColor(s.store)}"></div></div>
          </div>
        `;
      })
      .join("");

    el.statsDashboard.innerHTML = `
      <div class="stats-kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">Jogos na Biblioteca</span>
          <span class="kpi-value">${stats.visible_games}</span>
          <span class="kpi-sub">${stats.hidden_games > 0 ? `${stats.hidden_games} ocultos` : `${stats.store_breakdown.length} plataformas ativas`}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Total de Horas</span>
          <span class="kpi-value">${escapeHtml(formatPlaytime(stats.total_playtime_seconds, "0 h"))}</span>
          <span class="kpi-sub">Últimos 7 dias: ${escapeHtml(formatPlaytime(stats.week_playtime_seconds, "0 min"))}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Espaço em Jogos</span>
          <span class="kpi-value">${escapeHtml(formatBytes(stats.total_disk_bytes))}</span>
          <span class="kpi-sub">Em ${stats.drive_usage.length} ${stats.drive_usage.length === 1 ? "unidade" : "unidades"}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Execuções pelo Hub</span>
          <span class="kpi-value">${stats.total_launches}</span>
          <span class="kpi-sub">Hoje: ${escapeHtml(formatPlaytime(stats.today_playtime_seconds, "0 min"))}</span>
        </div>
      </div>

      <div class="stats-two-col">
        <div class="stats-panel">
          <div class="stats-panel-header">
            <span class="stats-panel-title">Top 5 Mais Jogados</span>
            <span class="stats-panel-meta">Clique para abrir detalhes</span>
          </div>
          <div class="top-games-list">${topGamesHtml}</div>
        </div>

        <div class="stats-panel">
          <div class="stats-panel-header">
            <span class="stats-panel-title">Histórico Semanal de Sessões</span>
            <span class="stats-panel-meta">Últimos 7 dias</span>
          </div>
          <div class="weekly-chart">${weeklyHtml}</div>
        </div>
      </div>

      <div class="stats-two-col">
        <div class="stats-panel">
          <div class="stats-panel-header">
            <span class="stats-panel-title">Espaço Ocupado por Disco</span>
            <span class="stats-panel-meta">Destaque em cor = Jogos</span>
          </div>
          <div class="drives-list">${drivesHtml}</div>
        </div>

        <div class="stats-panel">
          <div class="stats-panel-header">
            <span class="stats-panel-title">Distribuição por Loja</span>
            <span class="stats-panel-meta">Jogos e tamanho</span>
          </div>
          <div class="stores-breakdown-list">${storesHtml}</div>
        </div>
      </div>
    `;

    el.statsDashboard.querySelectorAll("[data-stats-game-id]").forEach((row) => {
      row.addEventListener("click", () => {
        const g = state.games.find((x) => x.id === row.dataset.statsGameId);
        if (g) openDrawer(g);
      });
    });
  } catch (err) {
    el.statsDashboard.innerHTML = `<div class="portable-empty">Erro ao carregar estatísticas: ${escapeHtml(err)}</div>`;
  }
}

function updateWishlistBadge() {
  const list = state.wishlist || [];
  const alerts = list.filter((w) => w.alert_triggered).length;
  const node = document.getElementById("count-wishlist");
  if (!node) return;
  node.textContent = alerts > 0 ? `${alerts} !` : String(list.length);
  node.classList.toggle("has-alert", alerts > 0);
  node.title =
    alerts > 0
      ? `${alerts} ${alerts === 1 ? "jogo em oferta ou na meta" : "jogos em oferta ou na meta"}`
      : `${list.length} na Lista de Desejos`;
}

function parseBrlInputToCents(raw) {
  const clean = String(raw || "")
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "")
    .trim();
  if (!clean) return null;
  const normalized = clean.includes(",")
    ? clean.replace(/\./g, "").replace(",", ".")
    : clean;
  const val = Number(normalized);
  if (!Number.isFinite(val) || val <= 0) return null;
  return Math.round(val * 100);
}

function isOfferInWishlist(title) {
  const norm = String(title || "").trim().toLowerCase();
  return (state.wishlist || []).some((w) => w.title.trim().toLowerCase() === norm);
}

async function loadFreebies(force = false) {
  if (state.freebiesLoading) return;
  if (state.freebies !== null && !force) {
    renderFreebies();
    return;
  }
  state.freebiesLoading = true;
  el.btnRefreshFreebies.disabled = true;
  el.freebiesStrip.innerHTML = `<div class="freebies-loading">Consultando jogos grátis da semana...</div>`;
  try {
    state.freebies = await api.getFreeGames();
    renderFreebies();
  } catch (err) {
    el.freebiesStrip.innerHTML = `<div class="freebies-loading">Não foi possível consultar jogos grátis agora.</div>`;
  } finally {
    state.freebiesLoading = false;
    el.btnRefreshFreebies.disabled = false;
  }
}

function renderFreebies() {
  const list = state.freebies || [];
  el.freebiesStrip.innerHTML = "";
  if (list.length === 0) {
    el.freebiesStrip.innerHTML = `<div class="freebies-loading">Nenhum jogo 100% gratuito por tempo limitado encontrado agora.</div>`;
    return;
  }
  const frag = document.createDocumentFragment();
  for (const item of list) {
    const color = storeColor(item.store_id);
    const icon = storeIcon(item.store_id);
    const card = document.createElement("div");
    card.className = "freebie-card";
    card.title = item.launcher_installed && item.launcher_uri
      ? `Abrir ${item.title} no launcher ${item.store_name}`
      : `Resgatar ${item.title} no site da ${item.store_name}`;
    card.innerHTML = `
      <div class="freebie-thumb" style="color: ${color}">
        ${item.image_url ? `<img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}" loading="lazy" />` : icon}
      </div>
      <div class="freebie-info">
        <div class="freebie-tag-row">
          <span class="freebie-status-tag ${item.status === "active" ? "active" : "upcoming"}">
            ${item.status === "active" ? "Grátis Agora" : "Em Breve"}
          </span>
          <span class="freebie-store-mini">${escapeHtml(item.store_name)}</span>
        </div>
        <div class="freebie-name">${escapeHtml(item.title)}</div>
        <div class="freebie-date">${escapeHtml(item.date_label)}</div>
      </div>
    `;
    card.addEventListener("click", () => {
      handleOpenStoreOffer(
        {
          title: item.title,
          store_name: item.store_name,
          launcher_uri: item.launcher_uri,
          launcher_installed: item.launcher_installed,
          web_url: item.web_url,
        },
        true
      );
    });
    frag.appendChild(card);
  }
  el.freebiesStrip.appendChild(frag);
}

function openDealsView(autoFocus = true) {
  el.spotlightBanner.classList.add("hidden");
  el.gamesContainer.classList.add("hidden");
  el.emptyState.classList.add("hidden");
  el.statsDashboard.classList.add("hidden");
  el.wishlistView.classList.add("hidden");
  el.dealsView.classList.remove("hidden");

  loadFreebies(false);

  el.currentViewTitle.textContent = "Pesquisar Ofertas nas Lojas";
  if (state.dealsResponse) {
    renderDealsResults();
  } else {
    el.currentViewMeta.textContent =
      "Compare preços em R$ na Steam, Epic Games, Nuuvem, Ubisoft Store, GOG e Xbox Store";
    el.dealsControlsRow.classList.add("hidden");
    el.dealsBestBanner.classList.add("hidden");
    el.dealsResultsGrid.innerHTML = "";
    el.dealsStatus.textContent =
      'Digite o nome de um jogo acima (ex.: "Assassin\'s Creed Black Flag") para buscar nas principais lojas online.';
    el.dealsStatus.classList.remove("hidden");
  }
  if (autoFocus) {
    setTimeout(() => el.dealsSearchInput.focus(), 40);
  }
}

function formatBrlCents(cents) {
  const num = Number(cents || 0) / 100;
  return `R$ ${num.toFixed(2).replace(".", ",")}`;
}

async function runDealsSearch(forcedQuery = null) {
  const query = (forcedQuery !== null ? forcedQuery : el.dealsSearchInput.value).trim();
  if (!query) {
    showToast("Digite o nome de um jogo para pesquisar.", true);
    return;
  }

  el.dealsSearchInput.value = query;
  state.dealsQuery = query;
  state.dealsStoreFilter = "all";
  state.dealsLoading = true;

  el.btnDealsSubmit.disabled = true;
  el.btnDealsSubmit.textContent = "Pesquisando...";
  el.dealsControlsRow.classList.add("hidden");
  el.dealsBestBanner.classList.add("hidden");
  el.dealsResultsGrid.innerHTML = "";
  el.dealsStatus.textContent = `Pesquisando "${query}" na Steam, Epic Games, Nuuvem, Ubisoft Store, GOG e Xbox Store...`;
  el.dealsStatus.classList.remove("hidden");
  el.currentViewMeta.textContent = `Consultando lojas para "${query}"...`;

  try {
    const response = await api.searchStoreOffers(query);
    state.dealsResponse = response;
    renderDealsResults();
  } catch (err) {
    el.dealsStatus.textContent = `Erro ao pesquisar ofertas: ${err}`;
    el.dealsStatus.classList.remove("hidden");
    showToast(String(err), true);
  } finally {
    state.dealsLoading = false;
    el.btnDealsSubmit.disabled = false;
    el.btnDealsSubmit.textContent = "Pesquisar nas Lojas";
  }
}

async function handleOpenStoreOffer(offer, preferLauncher = true) {
  try {
    const mode = await api.openStoreOffer(
      offer.launcher_uri || null,
      offer.web_url,
      preferLauncher && Boolean(offer.launcher_installed && offer.launcher_uri)
    );
    showToast(
      mode === "launcher"
        ? `Abrindo "${offer.title}" no launcher ${offer.store_name}...`
        : `Abrindo "${offer.title}" no site da ${offer.store_name}...`
    );
  } catch (err) {
    showToast(String(err), true);
  }
}

function renderDealsResults() {
  const res = state.dealsResponse;
  if (!res) return;

  const allOffers = res.offers || [];
  const foundStores = res.stores_found || [];

  if (allOffers.length === 0) {
    el.currentViewMeta.textContent = `Nenhuma oferta encontrada para "${res.query}" (${res.duration_ms}ms)`;
    el.dealsControlsRow.classList.add("hidden");
    el.dealsBestBanner.classList.add("hidden");
    el.dealsResultsGrid.innerHTML = "";
    el.dealsStatus.textContent = `Nenhuma das lojas consultadas encontrou "${res.query}" à venda. Tente simplificar o nome do jogo.`;
    el.dealsStatus.classList.remove("hidden");
    return;
  }

  el.currentViewMeta.textContent = `${allOffers.length} ${
    allOffers.length === 1 ? "oferta encontrada" : "ofertas encontradas"
  } em ${foundStores.length} ${foundStores.length === 1 ? "loja" : "lojas"} (${res.duration_ms}ms)`;

  // Build dynamic store chips ONLY for stores that actually returned matches!
  el.dealsControlsRow.classList.remove("hidden");
  el.dealsStoreChips.innerHTML = "";

  const makeChip = (id, label, count) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `chip${state.dealsStoreFilter === id ? " active" : ""}`;
    btn.textContent = `${label} (${count})`;
    btn.addEventListener("click", () => {
      state.dealsStoreFilter = id;
      renderDealsResults();
    });
    el.dealsStoreChips.appendChild(btn);
  };

  makeChip("all", "Todas as Lojas", allOffers.length);
  for (const sid of foundStores) {
    const count = allOffers.filter((o) => o.store_id === sid).length;
    if (count > 0) {
      const sample = allOffers.find((o) => o.store_id === sid);
      makeChip(sid, sample?.store_name || storeLabel(sid), count);
    }
  }

  // Filter & sort visible offers
  let list = allOffers.filter((o) => {
    if (state.dealsStoreFilter !== "all" && o.store_id !== state.dealsStoreFilter) return false;
    if (state.dealsOnlyPromo && !(o.discount_percent > 0)) return false;
    return true;
  });

  if (state.dealsSort === "price_asc") {
    list = [...list].sort(
      (a, b) => a.final_price_cents - b.final_price_cents || b.discount_percent - a.discount_percent
    );
  } else if (state.dealsSort === "discount_desc") {
    list = [...list].sort(
      (a, b) => b.discount_percent - a.discount_percent || a.final_price_cents - b.final_price_cents
    );
  }

  // Best price across currently shown offers
  let bestOffer = null;
  for (const o of list) {
    if (!bestOffer || o.final_price_cents < bestOffer.final_price_cents) {
      bestOffer = o;
    }
  }

  if (bestOffer && list.length > 1) {
    const priceLabel = bestOffer.is_free ? "Gratuito" : formatBrlCents(bestOffer.final_price_cents);
    const promoPart =
      bestOffer.discount_percent > 0 ? ` (-${bestOffer.discount_percent}%)` : "";
    const endPart = bestOffer.sale_end_label ? ` | ${bestOffer.sale_end_label}` : "";
    el.dealsBestBanner.innerHTML = `
      <div class="deals-best-left">
        <span class="deals-best-tag">Menor Preço</span>
        <div class="deals-best-info">
          <strong>${escapeHtml(bestOffer.title)} - ${escapeHtml(priceLabel)}${escapeHtml(promoPart)}</strong>
          <span>Disponível em ${escapeHtml(bestOffer.store_name)}${escapeHtml(endPart)}</span>
        </div>
      </div>
      <button type="button" class="btn-primary btn-sm" id="btn-deals-best-open">
        ${bestOffer.launcher_installed && bestOffer.launcher_uri ? "Abrir no Launcher" : "Ir para a Loja"}
      </button>
    `;
    el.dealsBestBanner.classList.remove("hidden");
    el.dealsBestBanner
      .querySelector("#btn-deals-best-open")
      .addEventListener("click", () => handleOpenStoreOffer(bestOffer, true));
  } else {
    el.dealsBestBanner.classList.add("hidden");
  }

  el.dealsResultsGrid.innerHTML = "";
  if (list.length === 0) {
    el.dealsStatus.textContent = "Nenhuma oferta corresponde aos filtros selecionados (ex.: só promoções).";
    el.dealsStatus.classList.remove("hidden");
    return;
  }

  el.dealsStatus.classList.add("hidden");
  const bestKey = bestOffer ? `${bestOffer.store_id}|${bestOffer.web_url}` : "";
  const frag = document.createDocumentFragment();

  for (const offer of list) {
    const isBest = list.length > 1 && `${offer.store_id}|${offer.web_url}` === bestKey;
    const isPromo = offer.discount_percent > 0 && offer.original_price_cents > offer.final_price_cents;
    const icon = storeIcon(offer.store_id);
    const color = storeColor(offer.store_id);

    const priceHtml = offer.is_free
      ? `<div class="deal-price-row"><span class="deal-price-final promo">Gratuito</span></div>`
      : isPromo
      ? `
        <div class="deal-price-row">
          <div class="deal-price-values">
            <span class="deal-price-old">${escapeHtml(formatBrlCents(offer.original_price_cents))}</span>
            <span class="deal-price-final promo">${escapeHtml(formatBrlCents(offer.final_price_cents))}</span>
          </div>
          <span class="deal-discount-badge">-${offer.discount_percent}%</span>
        </div>
      `
      : `<div class="deal-price-row"><span class="deal-price-final">${escapeHtml(formatBrlCents(offer.final_price_cents))}</span></div>`;

    const saleEndHtml =
      isPromo && offer.sale_end_label
        ? `<div class="deal-promo-end">${UI_ICONS.clock}<span>${escapeHtml(offer.sale_end_label)}</span></div>`
        : "";

    const canOpenLauncher = Boolean(offer.launcher_installed && offer.launcher_uri);
    const primaryLabel = canOpenLauncher
      ? `Abrir na ${offer.store_name.split(" / ")[0]}`
      : `Comprar na ${offer.store_name.split(" / ")[0]}`;
    const inWish = isOfferInWishlist(offer.title);

    const card = document.createElement("article");
    card.className = `deal-card${isBest ? " is-best" : ""}`;
    card.innerHTML = `
      <div class="deal-thumb">
        <div class="deal-thumb-fallback" style="color: ${color}">${icon}</div>
        ${offer.image_url ? `<img src="${escapeHtml(offer.image_url)}" alt="${escapeHtml(offer.title)}" loading="lazy" />` : ""}
        <div class="deal-store-pill" style="color: ${color}">
          ${icon}
          <span style="color: #fff">${escapeHtml(offer.store_name)}</span>
        </div>
        ${isBest ? `<span class="deal-best-pill">Menor Preço</span>` : ""}
      </div>
      <div class="deal-body">
        <div class="deal-title-wrap">
          <div class="deal-title" title="${escapeHtml(offer.title)}">${escapeHtml(offer.title)}</div>
          ${offer.edition ? `<div class="deal-edition">${escapeHtml(offer.edition)}</div>` : ""}
        </div>
        <div class="deal-pricing-box">
          ${priceHtml}
          ${saleEndHtml}
        </div>
        <div class="deal-actions">
          <button type="button" class="btn-primary btn-deal-primary">
            ${UI_ICONS.externalLink}
            <span>${escapeHtml(primaryLabel)}</span>
          </button>
          <button type="button" class="btn-secondary btn-deal-wish${inWish ? " saved" : ""}" title="${inWish ? "Salvo na Lista de Desejos" : "Salvar na Lista de Desejos"}">
            ${inWish ? UI_ICONS.heartFilled : UI_ICONS.heart}
          </button>
          ${
            canOpenLauncher
              ? `<button type="button" class="btn-secondary btn-deal-web" title="Abrir página no navegador">${UI_ICONS.globe}</button>`
              : ""
          }
        </div>
      </div>
    `;

    const img = card.querySelector(".deal-thumb img");
    if (img) {
      const fb = card.querySelector(".deal-thumb-fallback");
      img.addEventListener("load", () => {
        if (fb) fb.style.display = "none";
      });
      img.addEventListener("error", () => {
        img.remove();
      });
    }

    card.querySelector(".btn-deal-primary").addEventListener("click", () => {
      handleOpenStoreOffer(offer, true);
    });
    card.querySelector(".btn-deal-wish").addEventListener("click", async () => {
      try {
        state.wishlist = await api.addWishlistItem({
          title: offer.title,
          query: state.dealsQuery || offer.title,
          image_url: offer.image_url || null,
          target_price_cents: null,
          best_price_cents: offer.final_price_cents,
          best_original_cents: offer.original_price_cents,
          best_discount_percent: offer.discount_percent,
          best_store_id: offer.store_id,
          best_store_name: offer.store_name,
          best_web_url: offer.web_url,
          best_launcher_uri: offer.launcher_uri || null,
          best_launcher_installed: Boolean(offer.launcher_installed),
          best_sale_end_label: offer.sale_end_label || null,
        });
        updateWishlistBadge();
        renderDealsResults();
        showToast(`"${offer.title}" salvo na Lista de Desejos!`);
      } catch (err) {
        showToast(String(err), true);
      }
    });
    const webBtn = card.querySelector(".btn-deal-web");
    if (webBtn) {
      webBtn.addEventListener("click", () => {
        handleOpenStoreOffer(offer, false);
      });
    }

    frag.appendChild(card);
  }

  el.dealsResultsGrid.appendChild(frag);
}

// ============================================================
// WISHLIST & PRICE ALERT TRACKER VIEW
// ============================================================

function openWishlistView() {
  el.spotlightBanner.classList.add("hidden");
  el.gamesContainer.classList.add("hidden");
  el.emptyState.classList.add("hidden");
  el.statsDashboard.classList.add("hidden");
  el.dealsView.classList.add("hidden");
  el.wishlistView.classList.remove("hidden");

  renderWishlistView();
}

function renderWishlistView() {
  const list = state.wishlist || [];
  const alertsCount = list.filter((w) => w.alert_triggered).length;
  el.currentViewTitle.textContent = "Lista de Desejos";
  el.currentViewMeta.textContent =
    alertsCount > 0
      ? `${list.length} jogos monitorados | ${alertsCount} em oferta ou na meta!`
      : `${list.length} ${list.length === 1 ? "jogo monitorado" : "jogos monitorados"}`;

  el.wishlistEmpty.classList.toggle("hidden", list.length > 0);
  el.wishlistGrid.innerHTML = "";
  if (list.length === 0) return;

  const sorted = [...list].sort((a, b) => Number(b.alert_triggered) - Number(a.alert_triggered));
  const frag = document.createDocumentFragment();

  for (const item of sorted) {
    const targetHit =
      item.target_price_cents &&
      item.best_price_cents !== null &&
      item.best_price_cents !== undefined &&
      item.best_price_cents <= item.target_price_cents;
    const isPromo = item.best_discount_percent > 0;
    const alertLabel = targetHit
      ? "Meta de Preço Atingida"
      : isPromo
      ? `Em Promoção (-${item.best_discount_percent}%)`
      : null;

    const priceHtml =
      item.best_price_cents === null || item.best_price_cents === undefined
        ? `<div class="deal-price-row"><span class="deal-edition">Clique em "Verificar Preços" para buscar nas lojas</span></div>`
        : isPromo && item.best_original_cents > item.best_price_cents
        ? `
          <div class="deal-price-row">
            <div class="deal-price-values">
              <span class="deal-price-old">${escapeHtml(formatBrlCents(item.best_original_cents))}</span>
              <span class="deal-price-final promo">${escapeHtml(formatBrlCents(item.best_price_cents))}</span>
            </div>
            <span class="deal-discount-badge">-${item.best_discount_percent}%</span>
          </div>
          <div class="deal-edition">Menor preço em ${escapeHtml(item.best_store_name || "Loja")}${
            item.best_sale_end_label ? ` | ${escapeHtml(item.best_sale_end_label)}` : ""
          }</div>
        `
        : `
          <div class="deal-price-row">
            <span class="deal-price-final">${item.best_price_cents === 0 ? "Gratuito" : escapeHtml(formatBrlCents(item.best_price_cents))}</span>
            <span class="deal-edition">${escapeHtml(item.best_store_name || "")}</span>
          </div>
        `;

    const targetValue = item.target_price_cents
      ? (item.target_price_cents / 100).toFixed(2).replace(".", ",")
      : "";

    const card = document.createElement("article");
    card.className = `wish-card${item.alert_triggered ? " alert-hit" : ""}`;
    card.innerHTML = `
      <div class="wish-top">
        <div class="wish-thumb">
          ${item.image_url ? `<img src="${escapeHtml(item.image_url)}" alt="${escapeHtml(item.title)}" loading="lazy" />` : UI_ICONS.heart}
        </div>
        <div class="wish-head-copy">
          <div class="wish-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
          ${alertLabel ? `<span class="wish-alert-pill">${escapeHtml(alertLabel)}</span>` : ""}
        </div>
      </div>

      <div class="deal-pricing-box">${priceHtml}</div>

      <div class="wish-target-row">
        <span>Meta de alerta (R$):</span>
        <div class="wish-target-inline">
          <input type="text" class="wish-target-edit" value="${escapeHtml(targetValue)}" placeholder="Sem meta" />
          <button type="button" class="btn-secondary btn-sm btn-wish-save-target">Salvar</button>
        </div>
      </div>

      <div class="wish-actions">
        ${
          item.best_web_url
            ? `<button type="button" class="btn-primary btn-wish-buy">${UI_ICONS.externalLink}<span>Abrir Oferta</span></button>`
            : ""
        }
        <button type="button" class="btn-secondary btn-wish-compare">Comparar Lojas</button>
        <button type="button" class="btn-ghost btn-wish-remove" title="Remover da Lista de Desejos">${UI_ICONS.trash}</button>
      </div>
    `;

    const buyBtn = card.querySelector(".btn-wish-buy");
    if (buyBtn) {
      buyBtn.addEventListener("click", () => {
        handleOpenStoreOffer(
          {
            title: item.title,
            store_name: item.best_store_name || "Loja",
            launcher_uri: item.best_launcher_uri,
            launcher_installed: item.best_launcher_installed,
            web_url: item.best_web_url,
          },
          true
        );
      });
    }

    card.querySelector(".btn-wish-compare").addEventListener("click", () => {
      selectFilter("deals");
      runDealsSearch(item.query || item.title);
    });

    card.querySelector(".btn-wish-save-target").addEventListener("click", async () => {
      const raw = card.querySelector(".wish-target-edit").value;
      const cents = parseBrlInputToCents(raw);
      try {
        state.wishlist = await api.updateWishlistTarget(item.id, cents);
        updateWishlistBadge();
        renderWishlistView();
        showToast(cents ? `Meta de alerta definida: ${formatBrlCents(cents)}` : "Meta de preço removida.");
      } catch (err) {
        showToast(String(err), true);
      }
    });

    card.querySelector(".btn-wish-remove").addEventListener("click", async () => {
      try {
        state.wishlist = await api.removeWishlistItem(item.id);
        updateWishlistBadge();
        renderWishlistView();
        showToast(`"${item.title}" removido da Lista de Desejos.`);
      } catch (err) {
        showToast(String(err), true);
      }
    });

    frag.appendChild(card);
  }

  el.wishlistGrid.appendChild(frag);
}

async function runCheckWishlistPrices(silent = false) {
  if (state.wishlistChecking || !state.wishlist || state.wishlist.length === 0) return;
  state.wishlistChecking = true;
  el.btnWishlistCheck.disabled = true;
  if (!silent) showToast("Verificando preços da Lista de Desejos nas lojas...");

  try {
    state.wishlist = await api.checkWishlistPrices();
    updateWishlistBadge();
    if (state.filter === "wishlist") renderWishlistView();
    const hits = state.wishlist.filter((w) => w.alert_triggered);
    if (hits.length > 0) {
      showToast(
        hits.length === 1
          ? `Alerta na Lista de Desejos: "${hits[0].title}" está em oferta!`
          : `Alerta na Lista de Desejos: ${hits.length} jogos em oferta ou na meta!`
      );
    } else if (!silent) {
      showToast("Preços da Lista de Desejos atualizados!");
    }
  } catch (err) {
    if (!silent) showToast(String(err), true);
  } finally {
    state.wishlistChecking = false;
    el.btnWishlistCheck.disabled = false;
  }
}

// ============================================================
// MANUAL PLAYTIME EDIT, SAVE BACKUPS & UNINSTALL
// ============================================================

function openPlaytimeModal(game) {
  state.playtimeEditGameId = game.id;
  const nativeSecs = Number(game.native_playtime_seconds ?? game.playtime_seconds ?? 0);
  const extSecs = Number(game.external_playtime_seconds || 0);
  const baseMins = Math.floor(nativeSecs / 60);
  const extMins = Math.floor(extSecs / 60);
  const isStoreSynced = game.playtime_source === "steam" || game.playtime_source === "epic";

  el.playtimeModalGame.textContent = game.title;
  el.playtimeBaseHeading.textContent = platformTimeLabel(game);
  el.playtimeOverrideWrap.classList.toggle("hidden", !isStoreSynced);
  el.playtimeOverrideNative.checked = !isStoreSynced;
  el.playtimeHoursInput.disabled = isStoreSynced;
  el.playtimeMinutesInput.disabled = isStoreSynced;

  el.playtimeHoursInput.value = String(Math.floor(baseMins / 60));
  el.playtimeMinutesInput.value = String(baseMins % 60);
  el.playtimeExtHoursInput.value = String(Math.floor(extMins / 60));
  el.playtimeExtMinutesInput.value = String(extMins % 60);

  el.playtimeBackdrop.classList.remove("hidden");
  setTimeout(
    () => (isStoreSynced ? el.playtimeExtHoursInput : el.playtimeHoursInput).focus(),
    40
  );
}

function closePlaytimeModal() {
  state.playtimeEditGameId = null;
  el.playtimeBackdrop.classList.add("hidden");
}

async function refreshDrawerSaveBackups(game) {
  if (!game.save_dir) {
    el.drawerSaveDir.textContent = "Nenhuma pasta de saves vinculada";
    el.drawerSavesControls.classList.add("hidden");
    el.drawerSavesList.innerHTML = "";
    return;
  }
  el.drawerSaveDir.textContent = game.save_dir;
  el.toggleDrawerAutoSave.checked = game.auto_backup_saves !== false;
  el.drawerSavesControls.classList.remove("hidden");

  try {
    const backups = await api.listGameSaveBackups(game.id);
    el.drawerSavesList.innerHTML = "";
    if (!backups || backups.length === 0) {
      el.drawerSavesList.innerHTML = `<span class="tags-empty-hint">Nenhum backup salvo ainda.</span>`;
      return;
    }
    for (const snap of backups) {
      const dt = snap.created_at ? new Date(snap.created_at * 1000).toLocaleString("pt-BR") : "-";
      const row = document.createElement("div");
      row.className = "save-snap-row";
      row.innerHTML = `
        <div class="save-snap-meta">
          <strong>${escapeHtml(dt)}</strong>
          <span class="save-snap-sub">${snap.file_count} arquivos | ${escapeHtml(formatBytes(snap.size_bytes))}</span>
        </div>
        <button type="button" class="btn-secondary btn-sm btn-restore-snap">Restaurar</button>
      `;
      row.querySelector(".btn-restore-snap").addEventListener("click", async () => {
        try {
          const count = await api.restoreGameSaveBackup(game.id, snap.filename);
          showToast(`Save restaurado com sucesso (${count} arquivos)!`);
        } catch (err) {
          showToast(String(err), true);
        }
      });
      el.drawerSavesList.appendChild(row);
    }
  } catch {
    el.drawerSavesList.innerHTML = "";
  }
}

async function handleUninstallGame(game) {
  try {
    const msg = await api.uninstallGame(game.id);
    showToast(msg);
  } catch (err) {
    showToast(String(err), true);
  }
}

// ============================================================
// CORE GAME ACTIONS
// ============================================================

async function handleLaunchGame(game) {
  try {
    await api.launchGame(game.id);
    showToast(`Iniciando ${game.title}...`);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function handleStartExternalSession(game) {
  try {
    await api.startExternalSession(game.id);
    showToast(`Contador de sessão externa iniciado para ${game.title}!`);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function handleStopGame(game) {
  try {
    const wasExt = Boolean(game.is_external_session);
    await api.stopGame(game.id);
    showToast(
      wasExt
        ? `Sessão externa de ${game.title} encerrada. Tempo somado ao total!`
        : `${game.title} encerrado.`
    );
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

async function handleToggleHidden(game) {
  try {
    const wasHidden = game.is_hidden;
    const snapshot = await api.toggleHidden(game.id);
    if (state.selectedGameId === game.id && !wasHidden) closeDrawer();
    applySnapshot(snapshot, false);
    showToast(
      wasHidden
        ? `"${game.title}" restaurado na biblioteca.`
        : `"${game.title}" ocultado. Você pode restaurar na aba Ocultos.`
    );
  } catch (err) {
    showToast(String(err), true);
  }
}

async function handleSetStatus(game, statusKey) {
  const nextStatus = game.status === statusKey ? "" : statusKey;
  try {
    const saved = await api.setGameStatus(game.id, nextStatus);
    game.status = saved;
    renderDynamicSidebarCollections();
    renderLibrary();
    if (state.selectedGameId === game.id) renderDrawer(game);
    const label = STATUS_DEFS[saved]?.label;
    showToast(label ? `Status de "${game.title}": ${label}` : `Status removido de "${game.title}".`);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function handleToggleGameTag(game, tagName) {
  const current = new Set(game.tags || []);
  const existingMatch = Array.from(current).find(
    (t) => t.toLowerCase() === tagName.toLowerCase()
  );
  if (existingMatch) current.delete(existingMatch);
  else current.add(tagName);

  try {
    const snapshot = await api.setGameTags(game.id, Array.from(current));
    applySnapshot(snapshot, false);
  } catch (err) {
    showToast(String(err), true);
  }
}

// ============================================================
// DETAIL DRAWER
// ============================================================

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
  el.drawerStatPlaytime.title = playtimeTooltipText(game);
  el.drawerStatPlays.textContent = String(game.play_count || 0);
  el.drawerStatSize.textContent = formatBytes(game.size_bytes);
  el.drawerLaunchInfo.textContent = describeLaunchMethod(game.launch);
  el.drawerPath.textContent = game.install_dir || "Iniciado via protocolo da loja";

  el.drawerRunningBanner.classList.toggle("hidden", !game.is_running);
  if (game.is_running) {
    const prefix = game.is_external_session
      ? "Sessão externa em andamento | Tempo atual: "
      : "Em execução | Sessão atual: ";
    el.drawerRunningLabel.innerHTML = `${prefix}<strong id="drawer-session-timer">${formatSessionElapsed(game.session_started_at)}</strong>`;
  }

  el.btnDrawerPlay.classList.toggle("is-stop", Boolean(game.is_running));
  el.btnDrawerPlay.innerHTML = game.is_running
    ? `${UI_ICONS.stop}<span>${game.is_external_session ? "Parar Sessão Externa" : "Parar Execução"}</span>`
    : `${UI_ICONS.play}<span>Jogar Agora</span>`;

  // External Session Counter Button
  const isLocalRunning = Boolean(game.is_running && !game.is_external_session);
  const isExtRunning = Boolean(game.is_running && game.is_external_session);
  el.btnDrawerExternalSession.classList.toggle("hidden", isLocalRunning);
  el.btnDrawerExternalSession.classList.toggle("is-active", isExtRunning);
  el.btnDrawerExternalSession.innerHTML = isExtRunning
    ? `${UI_ICONS.stop}<span>Parar contador de sessão externa</span>`
    : `${UI_ICONS.clock}<span>Iniciar contador para sessão externa</span>`;

  // Platform vs External Session Breakdown
  const nativeSecs = Number(game.native_playtime_seconds ?? game.playtime_seconds ?? 0);
  const extSecs = Number(game.external_playtime_seconds || 0);
  const showBreakdown = extSecs > 0 || isExtRunning;
  el.drawerPlaytimeBreakdown.classList.toggle("hidden", !showBreakdown);
  if (showBreakdown) {
    const sum = Math.max(1, nativeSecs + extSecs);
    const natPct = Math.round((nativeSecs / sum) * 100);
    const extPct = 100 - natPct;
    el.drawerSplitNative.style.width = `${natPct}%`;
    el.drawerSplitExternal.style.width = `${extPct}%`;
    el.drawerNativeTimeLabel.textContent = platformTimeLabel(game);
    el.drawerNativeTimeValue.textContent = formatPlaytime(nativeSecs, "0 min");
    el.drawerExternalTimeValue.textContent = formatPlaytime(extSecs, "0 min");
  }

  // Status chips
  el.drawerStatusPicker.querySelectorAll(".status-chip").forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.status === game.status);
  });

  // Tags / Collections picker
  el.drawerTagsPicker.innerHTML = "";
  const allCols = Array.from(new Set([...state.collections, ...(game.tags || [])]));
  if (allCols.length === 0) {
    el.drawerTagsPicker.innerHTML = `<span class="tags-empty-hint">Nenhuma coleção criada ainda.</span>`;
  } else {
    for (const col of allCols) {
      const active = (game.tags || []).some((t) => t.toLowerCase() === col.toLowerCase());
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tag-chip${active ? " active" : ""}`;
      btn.textContent = col;
      btn.addEventListener("click", () => handleToggleGameTag(game, col));
      el.drawerTagsPicker.appendChild(btn);
    }
  }

  // Hide / Restore button
  el.btnDrawerHide.innerHTML = game.is_hidden
    ? `${UI_ICONS.eye}<span>Restaurar</span>`
    : `${UI_ICONS.eyeOff}<span>Ocultar</span>`;

  if (game.notes) {
    el.drawerNotesBlock.classList.remove("hidden");
    el.drawerNotes.textContent = game.notes;
  } else {
    el.drawerNotesBlock.classList.add("hidden");
  }

  el.btnDrawerDelete.classList.toggle("hidden", !game.is_manual);
  refreshDrawerSaveBackups(game);

  el.drawerHero.style.backgroundImage = "";
  const artPath = game.has_custom_cover ? game.cover_path : game.hero_path || game.cover_path;
  if (artPath) {
    api.loadCoverImage(artPath).then((uri) => {
      if (uri && state.selectedGameId === game.id) {
        el.drawerHero.style.backgroundImage = `url("${uri}")`;
      }
    });
  }
}

// ============================================================
// ROULETTE "O QUE JOGAR?" MODAL
// ============================================================

function openRouletteModal() {
  state.rouletteWinner = null;
  state.rouletteSpinning = false;
  el.rouletteStage.classList.remove("spinning", "winner");
  el.btnRoulettePlay.classList.add("hidden");
  el.btnRouletteDetails.classList.add("hidden");
  el.rouletteCoverImg.classList.remove("visible");
  el.rouletteCoverImg.src = "";
  el.rouletteCoverFallback.innerHTML = UI_ICONS.dice;
  el.rouletteStoreBadge.textContent = "Pronto para sortear";
  el.rouletteGameName.textContent = "Clique em Girar Roleta!";
  updateRoulettePoolCount();
  el.rouletteBackdrop.classList.remove("hidden");
}

function closeRouletteModal() {
  state.rouletteSpinning = false;
  el.rouletteBackdrop.classList.add("hidden");
}

function getRoulettePoolGames() {
  const visible = state.games.filter((g) => !g.is_hidden);
  if (state.roulettePool === "favorites") return visible.filter((g) => g.is_favorite);
  if (state.roulettePool === "current") {
    return state.filter === "stats" || state.filter === "hidden" ? visible : getFilteredGames();
  }
  if (state.roulettePool === "unplayed") {
    return visible.filter((g) => !g.playtime_seconds || g.status === "backlog");
  }
  return visible;
}

function updateRoulettePoolCount() {
  const pool = getRoulettePoolGames();
  if (!state.rouletteWinner && !state.rouletteSpinning) {
    el.rouletteGameMeta.textContent = `${pool.length} ${pool.length === 1 ? "jogo elegível" : "jogos elegíveis"} neste filtro.`;
  }
}

function showRouletteCandidate(game) {
  const icon = storeIcon(game.store);
  const label = storeLabel(game.store);
  const color = storeColor(game.store);

  el.rouletteStoreBadge.innerHTML = `<span style="color: ${color}; display:inline-flex">${icon}</span><span>${escapeHtml(label)}</span>`;
  el.rouletteGameName.textContent = game.title;
  const pt = formatPlaytime(game.playtime_seconds, "Ainda não jogado");
  el.rouletteGameMeta.textContent = `${pt} | ${formatBytes(game.size_bytes)}`;
  el.rouletteCoverFallback.innerHTML = `<span style="color:${color}; width:38px; height:38px; display:flex">${icon}</span>`;

  if (game.cover_path) {
    api.loadCoverImage(game.cover_path).then((uri) => {
      if (uri) {
        el.rouletteCoverImg.src = uri;
        el.rouletteCoverImg.classList.add("visible");
      } else {
        el.rouletteCoverImg.classList.remove("visible");
      }
    });
  } else {
    el.rouletteCoverImg.classList.remove("visible");
  }
}

function spinRoulette() {
  if (state.rouletteSpinning) return;
  const pool = getRoulettePoolGames();
  if (pool.length === 0) {
    showToast("Nenhum jogo disponível nesse filtro para sortear.", true);
    return;
  }

  state.rouletteSpinning = true;
  state.rouletteWinner = null;
  el.rouletteStage.classList.add("spinning");
  el.rouletteStage.classList.remove("winner");
  el.btnRouletteSpin.disabled = true;
  el.btnRoulettePlay.classList.add("hidden");
  el.btnRouletteDetails.classList.add("hidden");

  const winner = pool[Math.floor(Math.random() * pool.length)];
  const totalSteps = pool.length === 1 ? 1 : 18;
  let step = 0;

  function tick() {
    if (!state.rouletteSpinning) return;
    step += 1;
    if (step >= totalSteps) {
      state.rouletteSpinning = false;
      state.rouletteWinner = winner;
      showRouletteCandidate(winner);
      el.rouletteStage.classList.remove("spinning");
      el.rouletteStage.classList.add("winner");
      el.btnRouletteSpin.disabled = false;
      el.btnRoulettePlay.classList.remove("hidden");
      el.btnRouletteDetails.classList.remove("hidden");
      return;
    }

    const randomPick = pool[Math.floor(Math.random() * pool.length)];
    showRouletteCandidate(randomPick);
    const delay = 45 + Math.floor(Math.pow(step / totalSteps, 2) * 190);
    setTimeout(tick, delay);
  }

  tick();
}

// ============================================================
// PORTABLE GAMES FOLDER SCANNER MODAL
// ============================================================

function openPortableModal() {
  renderPortableFolders();
  el.portableBackdrop.classList.remove("hidden");
  if (state.portableFolders.length > 0) {
    runPortableScan();
  } else {
    state.portableCandidates = [];
    renderPortableCandidates();
  }
}

function closePortableModal() {
  el.portableBackdrop.classList.add("hidden");
}

function renderPortableFolders() {
  el.portableFoldersList.innerHTML = "";
  if (!state.portableFolders || state.portableFolders.length === 0) {
    el.portableFoldersList.innerHTML = `<div class="portable-empty">Nenhuma pasta monitorada ainda. Clique em "Adicionar Pasta" (ex.: D:\\Jogos).</div>`;
    return;
  }

  for (const folder of state.portableFolders) {
    const row = document.createElement("div");
    row.className = "portable-folder-item";
    row.innerHTML = `
      <span class="portable-folder-path" title="${escapeHtml(folder)}">${escapeHtml(folder)}</span>
      <button type="button" class="btn-ghost btn-sm" data-remove-folder="${escapeHtml(folder)}">Remover</button>
    `;
    row.querySelector("[data-remove-folder]").addEventListener("click", async () => {
      try {
        state.portableFolders = await api.removePortableFolder(folder);
        renderPortableFolders();
        syncSettingsPortableSummary();
        showToast("Pasta removida do scanner portátil.");
      } catch (err) {
        showToast(String(err), true);
      }
    });
    el.portableFoldersList.appendChild(row);
  }
}

function renderPortableCandidates() {
  el.portableResultsList.innerHTML = "";
  const list = state.portableCandidates || [];
  el.portableResultsTitle.textContent = `Jogos Detectados (${list.length})`;
  el.portableSelectAllWrap.classList.toggle("hidden", list.length === 0);
  el.btnPortableImport.classList.toggle("hidden", list.length === 0);

  if (list.length === 0) {
    el.portableResultsList.innerHTML = `<div class="portable-empty">${
      state.portableFolders.length === 0
        ? 'Adicione uma pasta acima e clique em "Escanear Agora".'
        : "Nenhum jogo portátil novo encontrado nessas pastas (jogos já cadastrados são ocultados automaticamente)."
    }</div>`;
    return;
  }

  el.portableSelectAll.checked = true;
  const storeOptionsHtml = [
    `<option value="external">Externo (Pirata)</option>`,
    ...state.launchers.map((l) => `<option value="${escapeHtml(l.id)}">${escapeHtml(l.name)}</option>`),
  ].join("");

  list.forEach((cand, idx) => {
    const row = document.createElement("div");
    row.className = "portable-candidate";
    row.dataset.candIdx = String(idx);
    row.innerHTML = `
      <input type="checkbox" class="portable-cand-check" checked />
      <div class="portable-candidate-main">
        <input type="text" class="portable-candidate-title" value="${escapeHtml(cand.title)}" />
        <span class="portable-candidate-exe" title="${escapeHtml(cand.exe_path)}">${escapeHtml(cand.exe_path)}</span>
      </div>
      <select class="portable-candidate-store">${storeOptionsHtml}</select>
      <span class="portable-candidate-size">${escapeHtml(formatBytes(cand.size_bytes))}</span>
    `;
    row.querySelector(".portable-candidate-store").value = cand.suggested_store || "external";
    el.portableResultsList.appendChild(row);
  });
}

async function runPortableScan() {
  if (!state.portableFolders || state.portableFolders.length === 0) {
    showToast("Adicione pelo menos uma pasta antes de escanear.", true);
    return;
  }
  el.btnPortableScan.disabled = true;
  el.portableResultsList.innerHTML = `<div class="portable-empty">Escaneando executáveis nas pastas configuradas...</div>`;
  try {
    state.portableCandidates = await api.scanPortableFolders();
    renderPortableCandidates();
  } catch (err) {
    showToast(String(err), true);
  } finally {
    el.btnPortableScan.disabled = false;
  }
}

// ============================================================
// COLLECTIONS MODAL
// ============================================================

function openCollectionModal(assignToGameId = null) {
  state.collectionAssignGameId = assignToGameId;
  el.collectionNameInput.value = "";
  el.collectionBackdrop.classList.remove("hidden");
  setTimeout(() => el.collectionNameInput.focus(), 40);
}

function closeCollectionModal() {
  state.collectionAssignGameId = null;
  el.collectionBackdrop.classList.add("hidden");
}

// ============================================================
// CHANGELOG MODAL (Markdown Release Notes Renderer)
// ============================================================

function renderReleaseMarkdown(md) {
  if (!md || !md.trim()) {
    return "<p>Esta atualização traz melhorias gerais de estabilidade e desempenho.</p>";
  }
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  let html = "";
  let inList = false;

  const formatInline = (text) =>
    escapeHtml(text)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) {
        html += "</ul>";
        inList = false;
      }
      continue;
    }
    if (line.startsWith("### ")) {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<h4>${formatInline(line.slice(4))}</h4>`;
    } else if (line.startsWith("## ")) {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<h3>${formatInline(line.slice(3))}</h3>`;
    } else if (line.startsWith("# ")) {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<h3>${formatInline(line.slice(2))}</h3>`;
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      if (!inList) { html += "<ul>"; inList = true; }
      html += `<li>${formatInline(line.slice(2))}</li>`;
    } else {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<p>${formatInline(line)}</p>`;
    }
  }
  if (inList) html += "</ul>";
  return html;
}

function openChangelogModal() {
  const info = state.availableUpdate;
  if (!info) return;
  el.changelogTitle.textContent = `Novidades do GameHub v${info.latest_version}`;
  let datePart = "";
  if (info.published_at) {
    const dt = new Date(info.published_at);
    if (!Number.isNaN(dt.getTime())) {
      datePart = ` | Publicado em ${dt.toLocaleDateString("pt-BR")}`;
    }
  }
  el.changelogSubtitle.textContent = `Instalada: v${info.current_version} | Nova: v${info.latest_version}${datePart}`;
  el.changelogBody.innerHTML = renderReleaseMarkdown(info.release_notes);
  el.btnChangelogInstall.disabled = !info.installer_url;
  el.changelogBackdrop.classList.remove("hidden");
}

function closeChangelogModal() {
  el.changelogBackdrop.classList.add("hidden");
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
    el.formMode.value = "edit-store";
    el.formGameId.value = existingGame.id;
    el.formStoreField.classList.add("hidden");
    syncModalHeaderStoreIcon(existingGame.store);
    const label = storeLabel(existingGame.store);
    el.modalTitle.textContent = `Editar Inicializador (${label})`;
    el.modalSubtitle.textContent = "Troque a capa (online/local), personalize o nome ou substitua o executável";
    el.formTitle.value = existingGame.title;
    el.formDefaultLauncherBox.classList.remove("hidden");
    el.formDefaultLauncherText.textContent = existingGame.default_launch_label || "-";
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
      state.coversDir && customPath.toLowerCase().startsWith(state.coversDir.toLowerCase());
    el.formCoverSource.textContent = inCache ? "Capa salva no GameHub" : "Capa local personalizada";
    el.btnResetCover.classList.remove("hidden");
    el.btnResetCoverLabel.textContent = isStoreGame ? `Restaurar padrão (${label})` : "Remover Capa";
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
      card.querySelector("img").addEventListener("error", () => card.remove());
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
      showToast("Capa baixada com sucesso! Clique em Salvar.");
    } else {
      const snapshot = await api.setGameCover(gameId, savedPath);
      applySnapshot(snapshot, false);
      closeOnlineCoverBrowser();
      showToast("Nova capa aplicada e salva!");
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
      showToast(`Biblioteca atualizada (${snapshot.games.length} jogos em ${snapshot.scanDurationMs || snapshot.scan_duration_ms}ms)`);
    }
    resolveMissingDiskSizes(showFeedback);
  } catch (err) {
    showToast(`Erro ao escanear biblioteca: ${err}`, true);
  } finally {
    el.btnRefresh.classList.remove("spinning");
  }
}

// ============================================================
// CUSTOM DESKTOP CONTEXT MENU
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

  // 1. Input / Textarea
  const inputTarget = e.target.closest("input, textarea");
  if (inputTarget && !inputTarget.disabled && !inputTarget.readOnly) {
    const hasSelection =
      typeof inputTarget.selectionStart === "number" &&
      inputTarget.selectionEnd > inputTarget.selectionStart;
    const items = [];
    if (hasSelection) {
      items.push({ label: "Recortar", icon: UI_ICONS.copy, action: () => { inputTarget.focus(); document.execCommand("cut"); } });
      items.push({ label: "Copiar", icon: UI_ICONS.copy, action: () => { inputTarget.focus(); document.execCommand("copy"); } });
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
    items.push({ label: "Selecionar Tudo", icon: UI_ICONS.edit, action: () => { inputTarget.focus(); inputTarget.select(); } });
    showContextMenu(e.clientX, e.clientY, items);
    return;
  }

  // 2. Game Card or List Row
  const gameEl = e.target.closest("[data-game-id]");
  if (gameEl) {
    const game = state.games.find((g) => g.id === gameEl.dataset.gameId);
    if (game) {
      const items = [
        game.is_running
          ? {
              label: game.is_external_session
                ? `Parar Sessão Externa (${formatSessionElapsed(game.session_started_at)})`
                : `Parar Execução (${formatSessionElapsed(game.session_started_at)})`,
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
        ...(!game.is_running
          ? [
              {
                label: "Iniciar contador para sessão externa",
                icon: UI_ICONS.clock,
                action: () => handleStartExternalSession(game),
              },
            ]
          : []),
        { label: "Editar Inicializador", icon: UI_ICONS.edit, action: () => openEditorModal(game) },
        {
          label: "Buscar Capa Online",
          icon: UI_ICONS.globe,
          action: () => openOnlineCoverBrowser({ mode: "direct", gameId: game.id, defaultQuery: game.title }),
        },
        {
          label: game.store === "external" ? "Abrir no Launcher (Buscar na Steam)" : `Abrir no Launcher (${storeLabel(game.store)})`,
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
          label: game.status === "playing" ? "Desmarcar: Jogando" : "Marcar como Jogando",
          icon: game.status === "playing" ? UI_ICONS.check : UI_ICONS.tag,
          action: () => handleSetStatus(game, "playing"),
        },
        {
          label: game.status === "completed" ? "Desmarcar: Zerado" : "Marcar como Zerado",
          icon: game.status === "completed" ? UI_ICONS.check : UI_ICONS.tag,
          action: () => handleSetStatus(game, "completed"),
        },
        {
          label: game.status === "coop" ? "Desmarcar: Co-op" : "Marcar como Co-op",
          icon: game.status === "coop" ? UI_ICONS.check : UI_ICONS.tag,
          action: () => handleSetStatus(game, "coop"),
        },
        { label: "Ver Detalhes & Coleções", icon: UI_ICONS.info, action: () => openDrawer(game) },
      ];

      if (game.install_dir) {
        items.push({ label: "Abrir Pasta de Instalação", icon: UI_ICONS.folder, action: () => handleOpenFolder(game) });
      }

      items.push({ type: "divider" });
      items.push({
        label: "Ajustar Horas Jogadas",
        icon: UI_ICONS.clock,
        action: () => openPlaytimeModal(game),
      });
      items.push({
        label: game.is_hidden ? "Restaurar na Biblioteca" : "Ocultar da Biblioteca",
        icon: game.is_hidden ? UI_ICONS.eye : UI_ICONS.eyeOff,
        action: () => handleToggleHidden(game),
      });
      items.push({
        label: "Desinstalar Jogo",
        icon: UI_ICONS.trash,
        variant: "danger",
        action: () => handleUninstallGame(game),
      });

      if (game.is_manual) {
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

  // 3. Custom Collection in Sidebar
  const colNavEl = e.target.closest("#dynamic-collections-list .nav-item[data-collection-name]");
  if (colNavEl) {
    const colName = colNavEl.dataset.collectionName;
    showContextMenu(
      e.clientX,
      e.clientY,
      [
        { label: `Filtrar por "${colName}"`, icon: UI_ICONS.tag, action: () => selectFilter(`tag:${colName}`) },
        { type: "divider" },
        {
          label: `Excluir coleção "${colName}"`,
          icon: UI_ICONS.trash,
          variant: "danger",
          action: async () => {
            try {
              const snapshot = await api.deleteCollection(colName);
              if (state.filter === `tag:${colName}`) state.filter = "all";
              applySnapshot(snapshot, false);
              showToast(`Coleção "${colName}" removida.`);
            } catch (err) {
              showToast(String(err), true);
            }
          },
        },
      ],
      colName
    );
    return;
  }

  // 4. Store item in Sidebar
  const storeNavEl = e.target.closest("#dynamic-stores-list .nav-item[data-filter]");
  if (storeNavEl) {
    const storeId = storeNavEl.dataset.filter;
    const label = storeLabel(storeId);
    showContextMenu(
      e.clientX,
      e.clientY,
      [
        { label: `Filtrar por ${label}`, icon: UI_ICONS.search, action: () => selectFilter(storeId) },
        { label: `Adicionar jogo em ${label}`, icon: UI_ICONS.plus, action: () => openEditorModal(null, storeId) },
        { type: "divider" },
        { label: "Atualizar Biblioteca", icon: UI_ICONS.refresh, action: () => refreshLibrary(true) },
      ],
      label
    );
    return;
  }

  // 5. Empty area
  const isGrid = state.settings.view_mode !== "list";
  showContextMenu(e.clientX, e.clientY, [
    { label: "Atualizar Biblioteca", icon: UI_ICONS.refresh, action: () => refreshLibrary(true) },
    { label: "Recarregar Página", icon: UI_ICONS.reset, action: () => window.location.reload() },
    { type: "divider" },
    { label: "Roleta: O que jogar?", icon: UI_ICONS.dice, action: openRouletteModal },
    { label: "Pesquisar Ofertas nas Lojas", icon: UI_ICONS.shoppingBag, action: () => selectFilter("deals") },
    { label: "Adicionar Inicializador Manual", icon: UI_ICONS.plus, action: () => openEditorModal(null) },
    { label: "Escanear Pastas Portáteis", icon: UI_ICONS.folderSearch, action: openPortableModal },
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
    { label: "Fechar GameHub", icon: UI_ICONS.power, variant: "danger", action: () => api.closeApp() },
  ]);
}

// ============================================================
// SETTINGS MODAL (Tabbed)
// ============================================================

function switchSettingsTab(tabId) {
  el.settingsTabs.querySelectorAll(".settings-tab").forEach((t) => {
    t.classList.toggle("active", t.dataset.tab === tabId);
  });
  el.settingsBackdrop.querySelectorAll(".settings-pane").forEach((p) => {
    p.classList.toggle("hidden", p.dataset.pane !== tabId);
  });
  if (tabId === "discord") refreshDiscordStatusUI();
  if (tabId === "storage") refreshStorageInfoUI();
}

function syncSettingsPortableSummary() {
  const count = (state.portableFolders || []).length;
  el.settingsPortableSummary.textContent =
    count === 0
      ? "Nenhuma pasta configurada"
      : count === 1
      ? `1 pasta configurada (${state.portableFolders[0]})`
      : `${count} pastas configuradas`;
}

async function refreshStorageInfoUI() {
  try {
    const info = await api.getStorageInfo();
    state.storageInfo = info;
    el.storageActiveBadge.innerHTML = info.using_onedrive
      ? `${UI_ICONS.cloud}<span>OneDrive Ativo (Nuvem)</span>`
      : `${UI_ICONS.hardDrive}<span>Armazenamento Local (Roaming)</span>`;
    el.storageActiveBadge.classList.toggle("onedrive", Boolean(info.using_onedrive));
    el.storageActivePath.textContent = info.active_dir;
    el.storageOnedriveHint.textContent = info.onedrive_available
      ? `OneDrive detectado em: ${info.onedrive_dir}`
      : "OneDrive não detectado neste PC. Usando AppData\\Roaming\\GameHub automaticamente.";

    const selectedMode = info.storage_mode === "roaming" ? "roaming" : "auto";
    el.settingsBackdrop.querySelectorAll('input[name="storage_mode"]').forEach((r) => {
      r.checked = r.value === selectedMode;
    });
    el.radioStorageAuto.classList.toggle("selected", selectedMode === "auto");
    el.radioStorageRoaming.classList.toggle("selected", selectedMode === "roaming");
  } catch (err) {
    console.error("Erro ao consultar armazenamento:", err);
  }
}

async function refreshDiscordStatusUI() {
  try {
    const status = await api.getDiscordStatus();
    el.discordDot.classList.toggle("connected", Boolean(status.connected));
    el.discordStatusText.textContent = status.message;
  } catch {
    el.discordStatusText.textContent = "Status do Discord indisponível.";
  }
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

  el.toggleDiscordRpc.checked = state.settings.discord_rpc_enabled !== false;
  el.inputDiscordAppId.value = state.settings.discord_app_id || "";
  el.btnSettingsViewChangelog.classList.toggle("hidden", !state.availableUpdate);

  syncSettingsPortableSummary();
  refreshStorageInfoUI();
  refreshDiscordStatusUI();
}

function openSettingsModal(initialTab = "general") {
  syncSettingsModalUI();
  switchSettingsTab(initialTab);
  el.settingsBackdrop.classList.remove("hidden");
}

function closeSettingsModal() {
  el.settingsBackdrop.classList.add("hidden");
}

// ============================================================
// UPDATES & CHANGELOG
// ============================================================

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
      const firstLine = (info.release_notes || "")
        .split("\n")
        .map((l) => l.replace(/^[#*\-\s]+/, "").trim())
        .find((l) => l.length > 0);
      el.updateBannerSub.textContent = firstLine
        ? firstLine.slice(0, 120)
        : `Você está na v${info.current_version}. Clique em "Ver Novidades" ou "Atualizar Agora".`;
      el.updateBanner.classList.remove("hidden");
      el.settingsUpdateStatus.textContent = `Nova versão v${info.latest_version} disponível!`;
      el.btnSettingsViewChangelog.classList.remove("hidden");
      if (manual) showToast(`Nova versão v${info.latest_version} encontrada!`);
    } else {
      state.availableUpdate = null;
      el.updateBanner.classList.add("hidden");
      el.btnSettingsViewChangelog.classList.add("hidden");
      el.settingsUpdateStatus.textContent = `Você já está na versão mais recente (v${info.current_version}).`;
      if (manual) showToast("O GameHub já está atualizado!");
    }
  } catch (err) {
    if (manual) {
      el.settingsUpdateStatus.textContent = "Não foi possível consultar o GitHub agora.";
      showToast(String(err), true);
    }
  } finally {
    if (manual) el.btnCheckUpdate.disabled = false;
  }
}

async function runInstallUpdate() {
  const info = state.availableUpdate;
  if (!info || !info.installer_url) return;

  el.btnInstallUpdate.disabled = true;
  el.btnChangelogInstall.disabled = true;
  el.btnInstallUpdate.textContent = "Baixando...";
  showToast(`Baixando GameHub v${info.latest_version}...`);
  try {
    await api.installUpdate(info.installer_url, info.installer_name);
  } catch (err) {
    el.btnInstallUpdate.disabled = false;
    el.btnChangelogInstall.disabled = false;
    el.btnInstallUpdate.textContent = "Atualizar Agora";
    showToast(String(err), true);
  }
}

// ============================================================
// EVENT BINDING & GAMEPAD HOOKS
// ============================================================

function isAnyModalOpen() {
  return (
    !el.coverSearchBackdrop.classList.contains("hidden") ||
    !el.settingsBackdrop.classList.contains("hidden") ||
    !el.modalBackdrop.classList.contains("hidden") ||
    !el.rouletteBackdrop.classList.contains("hidden") ||
    !el.portableBackdrop.classList.contains("hidden") ||
    !el.collectionBackdrop.classList.contains("hidden") ||
    !el.playtimeBackdrop.classList.contains("hidden") ||
    !el.changelogBackdrop.classList.contains("hidden")
  );
}

function closeTopOverlay() {
  if (!el.contextMenu.classList.contains("hidden")) { hideContextMenu(); return true; }
  if (!el.coverSearchBackdrop.classList.contains("hidden")) { closeOnlineCoverBrowser(); return true; }
  if (!el.changelogBackdrop.classList.contains("hidden")) { closeChangelogModal(); return true; }
  if (!el.collectionBackdrop.classList.contains("hidden")) { closeCollectionModal(); return true; }
  if (!el.playtimeBackdrop.classList.contains("hidden")) { closePlaytimeModal(); return true; }
  if (!el.portableBackdrop.classList.contains("hidden")) { closePortableModal(); return true; }
  if (!el.rouletteBackdrop.classList.contains("hidden")) { closeRouletteModal(); return true; }
  if (!el.settingsBackdrop.classList.contains("hidden")) { closeSettingsModal(); return true; }
  if (!el.modalBackdrop.classList.contains("hidden")) { closeEditorModal(); return true; }
  if (!el.detailDrawer.classList.contains("hidden")) { closeDrawer(); return true; }
  if (!el.themePopover.classList.contains("hidden")) { el.themePopover.classList.add("hidden"); return true; }
  return false;
}

function bindEvents() {
  document.addEventListener("contextmenu", handleContextMenu);
  document.addEventListener("mousedown", (e) => {
    if (!el.contextMenu.contains(e.target)) hideContextMenu();
  });
  window.addEventListener("blur", hideContextMenu);
  window.addEventListener("resize", hideContextMenu);
  document.getElementById("library-scroll").addEventListener("scroll", hideContextMenu);

  // Static sidebar filters
  document.querySelectorAll(".nav-item[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => selectFilter(btn.dataset.filter));
  });

  // Collections
  el.btnNewCollection.addEventListener("click", () => openCollectionModal(null));
  el.btnCollectionClose.addEventListener("click", closeCollectionModal);
  el.btnCollectionCancel.addEventListener("click", closeCollectionModal);
  el.collectionBackdrop.addEventListener("click", (e) => {
    if (e.target === el.collectionBackdrop) closeCollectionModal();
  });
  el.collectionForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = el.collectionNameInput.value.trim();
    if (!name) return;
    try {
      const assignGameId = state.collectionAssignGameId;
      state.collections = await api.createCollection(name);
      closeCollectionModal();
      renderDynamicSidebarCollections();
      if (assignGameId) {
        const g = state.games.find((x) => x.id === assignGameId);
        if (g) await handleToggleGameTag(g, name);
      }
      showToast(`Coleção "${name}" criada!`);
    } catch (err) {
      showToast(String(err), true);
    }
  });

  // Search
  el.searchInput.addEventListener("input", () => {
    state.search = el.searchInput.value;
    el.searchClear.classList.toggle("hidden", !state.search);
    if (state.filter === "stats" || state.filter === "deals" || state.filter === "wishlist") selectFilter("all");
    else renderLibrary();
  });

  // Freebies Radar & Wishlist Events
  el.btnRefreshFreebies.addEventListener("click", () => loadFreebies(true));
  el.btnWishlistCheck.addEventListener("click", () => runCheckWishlistPrices(false));
  el.wishlistAddForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = el.wishlistAddTitle.value.trim();
    if (!title) return;
    const targetCents = parseBrlInputToCents(el.wishlistAddTarget.value);
    try {
      state.wishlist = await api.addWishlistItem({
        title,
        query: title,
        image_url: null,
        target_price_cents: targetCents,
        best_price_cents: null,
        best_original_cents: null,
        best_discount_percent: 0,
        best_store_id: null,
        best_store_name: null,
        best_web_url: null,
        best_launcher_uri: null,
        best_launcher_installed: false,
        best_sale_end_label: null,
      });
      el.wishlistAddTitle.value = "";
      el.wishlistAddTarget.value = "";
      updateWishlistBadge();
      renderWishlistView();
      showToast(`"${title}" adicionado! Buscando menor preço nas lojas...`);
      await runCheckWishlistPrices(true);
    } catch (err) {
      showToast(String(err), true);
    }
  });

  // Playtime Edit Modal Events
  el.btnDrawerEditPlaytime.addEventListener("click", () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (g) openPlaytimeModal(g);
  });
  el.btnPlaytimeClose.addEventListener("click", closePlaytimeModal);
  el.btnPlaytimeCancel.addEventListener("click", closePlaytimeModal);
  el.playtimeBackdrop.addEventListener("click", (e) => {
    if (e.target === el.playtimeBackdrop) closePlaytimeModal();
  });
  el.playtimeOverrideNative.addEventListener("change", () => {
    const allow = el.playtimeOverrideNative.checked;
    el.playtimeHoursInput.disabled = !allow;
    el.playtimeMinutesInput.disabled = !allow;
  });
  el.playtimeForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const gid = state.playtimeEditGameId;
    if (!gid) return;
    const hrs = Math.max(0, parseInt(el.playtimeHoursInput.value, 10) || 0);
    const mins = Math.max(0, Math.min(59, parseInt(el.playtimeMinutesInput.value, 10) || 0));
    const extHrs = Math.max(0, parseInt(el.playtimeExtHoursInput.value, 10) || 0);
    const extMins = Math.max(0, Math.min(59, parseInt(el.playtimeExtMinutesInput.value, 10) || 0));

    const updateBase = el.playtimeOverrideNative.checked;
    const baseSecs = updateBase ? hrs * 3600 + mins * 60 : null;
    const extSecs = extHrs * 3600 + extMins * 60;
    try {
      const [totalSaved, nativeSaved, extSaved] = await api.setGamePlaytime(
        gid,
        baseSecs,
        extSecs
      );
      const g = state.games.find((x) => x.id === gid);
      if (g) {
        g.playtime_seconds = totalSaved;
        g.native_playtime_seconds = nativeSaved;
        g.external_playtime_seconds = extSaved;
        if (updateBase) g.playtime_source = "gamehub";
      }
      closePlaytimeModal();
      renderLibrary();
      if (g && state.selectedGameId === gid) renderDrawer(g);
      showToast(`Tempo jogado atualizado! Total: ${formatPlaytime(totalSaved, "0 min")}`);
    } catch (err) {
      showToast(String(err), true);
    }
  });

  // Save Backup Events in Detail Drawer
  el.btnDrawerPickSaveDir.addEventListener("click", async () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (!g) return;
    try {
      const folder = await api.pickFolder();
      if (!folder) return;
      const snapshot = await api.setGameSaveConfig(g.id, folder, true);
      applySnapshot(snapshot, false);
      showToast("Pasta de saves vinculada! Backup automático ativado.");
    } catch (err) {
      showToast(String(err), true);
    }
  });
  el.toggleDrawerAutoSave.addEventListener("change", async () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (!g || !g.save_dir) return;
    try {
      const snapshot = await api.setGameSaveConfig(g.id, g.save_dir, el.toggleDrawerAutoSave.checked);
      applySnapshot(snapshot, false);
    } catch (err) {
      showToast(String(err), true);
    }
  });
  el.btnDrawerBackupSave.addEventListener("click", async () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (!g) return;
    el.btnDrawerBackupSave.disabled = true;
    try {
      const rec = await api.backupGameSaves(g.id);
      g.last_save_backup_at = rec.created_at;
      await refreshDrawerSaveBackups(g);
      showToast(`Backup de saves concluído (${rec.file_count} arquivos)!`);
    } catch (err) {
      showToast(String(err), true);
    } finally {
      el.btnDrawerBackupSave.disabled = false;
    }
  });
  el.btnDrawerClearSaveDir.addEventListener("click", async () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (!g) return;
    try {
      const snapshot = await api.setGameSaveConfig(g.id, null, true);
      applySnapshot(snapshot, false);
      showToast("Pasta de saves desvinculada.");
    } catch (err) {
      showToast(String(err), true);
    }
  });
  el.btnDrawerUninstall.addEventListener("click", () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (g) handleUninstallGame(g);
  });

  // Store Deals Search
  el.dealsSearchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    runDealsSearch();
  });
  el.dealsSuggestions.querySelectorAll("[data-deal-q]").forEach((btn) => {
    btn.addEventListener("click", () => runDealsSearch(btn.dataset.dealQ));
  });
  el.dealsSortSelect.addEventListener("change", () => {
    state.dealsSort = el.dealsSortSelect.value;
    renderDealsResults();
  });
  el.dealsOnlyPromo.addEventListener("change", () => {
    state.dealsOnlyPromo = el.dealsOnlyPromo.checked;
    renderDealsResults();
  });
  el.searchClear.addEventListener("click", () => {
    state.search = "";
    el.searchInput.value = "";
    el.searchClear.classList.add("hidden");
    renderLibrary();
    el.searchInput.focus();
  });

  // Keyboard shortcuts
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
      closeTopOverlay();
    }
  });

  // Sort / View / Columns / Theme
  el.sortSelect.addEventListener("change", () => {
    state.settings.sort_by = el.sortSelect.value;
    persistSettings();
    renderLibrary();
  });
  el.viewModeControl.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.settings.view_mode = btn.dataset.view;
      applyViewSettings(true);
      renderLibrary();
    });
  });
  el.columnsControl.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.settings.grid_columns = btn.dataset.cols;
      applyViewSettings(true);
    });
  });
  el.btnThemeToggle.addEventListener("click", (e) => {
    e.stopPropagation();
    el.themePopover.classList.toggle("hidden");
  });
  document.addEventListener("click", (e) => {
    if (!el.themePopover.contains(e.target) && e.target !== el.btnThemeToggle) {
      el.themePopover.classList.add("hidden");
    }
  });

  // Roulette
  el.btnRoulette.addEventListener("click", openRouletteModal);
  el.btnRouletteClose.addEventListener("click", closeRouletteModal);
  el.rouletteBackdrop.addEventListener("click", (e) => {
    if (e.target === el.rouletteBackdrop) closeRouletteModal();
  });
  el.roulettePoolChips.querySelectorAll(".chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      el.roulettePoolChips.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      state.roulettePool = chip.dataset.pool;
      updateRoulettePoolCount();
    });
  });
  el.btnRouletteSpin.addEventListener("click", spinRoulette);
  el.btnRoulettePlay.addEventListener("click", () => {
    if (!state.rouletteWinner) return;
    const g = state.rouletteWinner;
    closeRouletteModal();
    handleLaunchGame(g);
  });
  el.btnRouletteDetails.addEventListener("click", () => {
    if (!state.rouletteWinner) return;
    const g = state.rouletteWinner;
    closeRouletteModal();
    openDrawer(g);
  });

  // Portable Scanner
  el.btnOpenPortableModal.addEventListener("click", openPortableModal);
  el.btnSettingsOpenPortable.addEventListener("click", () => {
    closeSettingsModal();
    openPortableModal();
  });
  el.btnPortableClose.addEventListener("click", closePortableModal);
  el.btnPortableCancel.addEventListener("click", closePortableModal);
  el.portableBackdrop.addEventListener("click", (e) => {
    if (e.target === el.portableBackdrop) closePortableModal();
  });
  el.btnPortableAddFolder.addEventListener("click", async () => {
    try {
      const folder = await api.pickFolder();
      if (!folder) return;
      state.portableFolders = await api.addPortableFolder(folder);
      renderPortableFolders();
      syncSettingsPortableSummary();
      showToast("Pasta adicionada! Escaneando jogos...");
      await runPortableScan();
    } catch (err) {
      showToast(String(err), true);
    }
  });
  el.btnPortableScan.addEventListener("click", runPortableScan);
  el.portableSelectAll.addEventListener("change", () => {
    el.portableResultsList.querySelectorAll(".portable-cand-check").forEach((cb) => {
      cb.checked = el.portableSelectAll.checked;
    });
  });
  el.btnPortableImport.addEventListener("click", async () => {
    const items = [];
    el.portableResultsList.querySelectorAll(".portable-candidate").forEach((row) => {
      const checked = row.querySelector(".portable-cand-check").checked;
      if (!checked) return;
      const idx = Number(row.dataset.candIdx);
      const cand = state.portableCandidates[idx];
      if (!cand) return;
      items.push({
        id: null,
        title: row.querySelector(".portable-candidate-title").value.trim() || cand.title,
        store: row.querySelector(".portable-candidate-store").value || "external",
        exe_path: cand.exe_path,
        args: "",
        working_dir: cand.folder_path,
        cover_path: null,
        notes: "Importado via Scanner Portátil",
      });
    });

    if (items.length === 0) {
      showToast("Selecione pelo menos um jogo para importar.", true);
      return;
    }

    try {
      const snapshot = await api.importPortableGames(items);
      closePortableModal();
      applySnapshot(snapshot, true);
      showToast(`${items.length} ${items.length === 1 ? "jogo importado" : "jogos importados"} com sucesso!`);
    } catch (err) {
      showToast(String(err), true);
    }
  });

  // Settings Modal
  el.btnSettings.addEventListener("click", () => openSettingsModal("general"));
  el.btnSettingsClose.addEventListener("click", closeSettingsModal);
  el.btnSettingsDone.addEventListener("click", closeSettingsModal);
  el.settingsBackdrop.addEventListener("click", (e) => {
    if (e.target === el.settingsBackdrop) closeSettingsModal();
  });
  el.settingsTabs.querySelectorAll(".settings-tab").forEach((tab) => {
    tab.addEventListener("click", () => switchSettingsTab(tab.dataset.tab));
  });

  el.settingsBackdrop.querySelectorAll('input[name="close_behavior"]').forEach((radio) => {
    radio.addEventListener("change", async () => {
      if (!radio.checked) return;
      state.settings.close_behavior = radio.value;
      syncSettingsModalUI();
      await persistSettings();
      showToast(
        radio.value === "tray"
          ? "Modo Bandeja (Tray) ativado."
          : "Modo Encerrar ativado."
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
          ? "Ao ligar o Windows, abrirá minimizado na bandeja."
          : "Ao ligar o Windows, abrirá com a janela principal visível."
      );
    } catch (err) {
      state.settings.start_minimized = prev;
      syncSettingsModalUI();
      showToast(String(err), true);
    }
  });

  // Storage (OneDrive vs Roaming) & Backup ZIP
  el.settingsBackdrop.querySelectorAll('input[name="storage_mode"]').forEach((radio) => {
    radio.addEventListener("change", async () => {
      if (!radio.checked) return;
      try {
        const snapshot = await api.setStorageMode(radio.value);
        api.clearCoverCache();
        applySnapshot(snapshot, false);
        await refreshStorageInfoUI();
        showToast(
          snapshot.storage_info?.using_onedrive
            ? "Dados migrados para OneDrive\\GameHubData com sucesso!"
            : "Dados salvos localmente em AppData\\Roaming\\GameHub."
        );
      } catch (err) {
        showToast(String(err), true);
        refreshStorageInfoUI();
      }
    });
  });

  el.btnOpenDataFolder.addEventListener("click", async () => {
    try {
      await api.openDataFolder();
    } catch (err) {
      showToast(String(err), true);
    }
  });

  el.btnExportBackup.addEventListener("click", async () => {
    el.btnExportBackup.disabled = true;
    try {
      const summary = await api.exportBackupZip();
      if (summary) {
        showToast(`Backup exportado com ${summary.covers_count} capas e ${summary.custom_games_count} jogos externos!`);
      }
    } catch (err) {
      showToast(String(err), true);
    } finally {
      el.btnExportBackup.disabled = false;
    }
  });

  el.btnImportBackup.addEventListener("click", async () => {
    el.btnImportBackup.disabled = true;
    try {
      const result = await api.importBackupZip();
      if (result) {
        const [snapshot, summary] = result;
        api.clearCoverCache();
        applySnapshot(snapshot, false);
        showToast(`Backup restaurado (${summary.covers_count} capas, ${summary.custom_games_count} jogos externos)!`);
      }
    } catch (err) {
      showToast(String(err), true);
    } finally {
      el.btnImportBackup.disabled = false;
    }
  });

  // Discord RPC
  el.toggleDiscordRpc.addEventListener("change", async () => {
    state.settings.discord_rpc_enabled = el.toggleDiscordRpc.checked;
    await persistSettings();
    await refreshDiscordStatusUI();
    showToast(state.settings.discord_rpc_enabled ? "Discord Rich Presence ativado." : "Discord Rich Presence desativado.");
  });

  el.btnSaveDiscordId.addEventListener("click", async () => {
    state.settings.discord_app_id = el.inputDiscordAppId.value.trim();
    await persistSettings();
    await refreshDiscordStatusUI();
    showToast("Discord Application ID salvo!");
  });

  el.btnTestDiscord.addEventListener("click", async () => {
    const appId = el.inputDiscordAppId.value.trim();
    el.btnTestDiscord.disabled = true;
    try {
      const msg = await api.testDiscordRpc(appId);
      state.settings.discord_app_id = appId;
      await persistSettings();
      await refreshDiscordStatusUI();
      showToast(msg);
    } catch (err) {
      showToast(String(err), true);
      await refreshDiscordStatusUI();
    } finally {
      el.btnTestDiscord.disabled = false;
    }
  });

  el.btnOpenDiscordPortal.addEventListener("click", () => {
    api.openExternalUrl("https://discord.com/developers/applications").catch((e) => showToast(String(e), true));
  });

  el.activeSessionPill.addEventListener("click", () => {
    const g = state.games.find((x) => x.id === el.activeSessionPill.dataset.gameId);
    if (g) openDrawer(g);
  });

  // Updates & Changelog
  el.btnCheckUpdate.addEventListener("click", () => checkUpdates(true));
  el.btnInstallUpdate.addEventListener("click", runInstallUpdate);
  el.btnViewChangelog.addEventListener("click", openChangelogModal);
  el.updateBannerInfo.addEventListener("click", openChangelogModal);
  el.btnSettingsViewChangelog.addEventListener("click", () => {
    closeSettingsModal();
    openChangelogModal();
  });
  el.btnDismissUpdate.addEventListener("click", () => el.updateBanner.classList.add("hidden"));
  el.btnChangelogClose.addEventListener("click", closeChangelogModal);
  el.btnChangelogLater.addEventListener("click", closeChangelogModal);
  el.changelogBackdrop.addEventListener("click", (e) => {
    if (e.target === el.changelogBackdrop) closeChangelogModal();
  });
  el.btnChangelogInstall.addEventListener("click", runInstallUpdate);
  el.btnChangelogGithub.addEventListener("click", () => {
    if (state.availableUpdate?.release_url) {
      api.openExternalUrl(state.availableUpdate.release_url).catch((e) => showToast(String(e), true));
    }
  });

  // Refresh
  el.btnRefresh.addEventListener("click", () => refreshLibrary(true));

  // Drawer actions
  el.btnDrawerClose.addEventListener("click", closeDrawer);
  el.drawerBackdrop.addEventListener("click", closeDrawer);

  el.drawerStatusPicker.querySelectorAll(".status-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const g = state.games.find((x) => x.id === state.selectedGameId);
      if (g) handleSetStatus(g, chip.dataset.status);
    });
  });

  el.btnDrawerAddTag.addEventListener("click", () => {
    if (state.selectedGameId) openCollectionModal(state.selectedGameId);
  });

  el.btnDrawerPlay.addEventListener("click", () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (!g) return;
    if (g.is_running) handleStopGame(g);
    else handleLaunchGame(g);
  });
  el.btnDrawerExternalSession.addEventListener("click", () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (!g) return;
    if (g.is_running && g.is_external_session) handleStopGame(g);
    else if (!g.is_running) handleStartExternalSession(g);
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
    if (g) openOnlineCoverBrowser({ mode: "direct", gameId: g.id, defaultQuery: g.title });
  });
  el.btnDrawerHide.addEventListener("click", () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (g) handleToggleHidden(g);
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
  el.formStore.addEventListener("change", () => syncModalHeaderStoreIcon(el.formStore.value));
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
        if (el.formMode.value === "edit-store") el.btnResetLaunch.classList.remove("hidden");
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
    openOnlineCoverBrowser({ mode: "editor", gameId, defaultQuery: query });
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

  // Online Cover Browser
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

function initGamepad() {
  gamepadController = createGamepadController({
    getGamesContainer: () => el.gamesContainer,
    isModalOpen: () => isAnyModalOpen(),
    isDrawerOpen: () => !el.detailDrawer.classList.contains("hidden"),
    isRouletteOpen: () => !el.rouletteBackdrop.classList.contains("hidden"),
    isStatsView: () => state.filter === "stats" || state.filter === "deals" || state.filter === "wishlist",
    isListView: () => state.settings.view_mode === "list",
    closeTopOverlay,
    openRoulette: openRouletteModal,
    triggerRoulettePrimary: () => {
      if (state.rouletteWinner) {
        const g = state.rouletteWinner;
        closeRouletteModal();
        handleLaunchGame(g);
      } else {
        spinRoulette();
      }
    },
    launchSelectedDrawerGame: () => {
      const g = state.games.find((x) => x.id === state.selectedGameId);
      if (g) {
        if (g.is_running) handleStopGame(g);
        else handleLaunchGame(g);
      }
    },
    openGameById: (id) => {
      const g = state.games.find((x) => x.id === id);
      if (g) openDrawer(g);
    },
    launchGameById: (id) => {
      const g = state.games.find((x) => x.id === id);
      if (g) {
        if (g.is_running) handleStopGame(g);
        else handleLaunchGame(g);
      }
    },
    toggleFavoriteById: (id) => {
      const g = state.games.find((x) => x.id === id);
      if (g) handleToggleFavorite(g);
    },
    cycleFilter: (delta) => {
      const items = Array.from(document.querySelectorAll(".sidebar .nav-item[data-filter]:not(.hidden)"));
      if (items.length === 0) return;
      const curIdx = items.findIndex((b) => b.dataset.filter === state.filter);
      const nextIdx = (curIdx + delta + items.length) % items.length;
      selectFilter(items[nextIdx].dataset.filter);
    },
    onConnectionChange: (connected, name) => {
      el.gamepadPill.classList.toggle("hidden", !connected);
      if (connected) {
        showToast(`Controle conectado${name ? `: ${name.slice(0, 32)}` : ""}! Use D-Pad, A, X, Y, B e LB/RB.`);
      }
    },
  });
}

// Init
hydrateStaticIcons();
buildThemePicker();
bindEvents();
initGamepad();

api.onPlaytimeChanged((payload) => {
  const game = state.games.find((g) => g.id === payload.game_id);
  if (!game) return;
  const wasRunning = game.is_running;
  const wasExternal = Boolean(game.is_external_session);
  game.is_running = Boolean(payload.is_running);
  game.is_external_session = Boolean(payload.is_external_session);
  game.session_started_at = payload.session_started_at || null;
  if (typeof payload.playtime_seconds === "number") game.playtime_seconds = payload.playtime_seconds;
  if (typeof payload.native_playtime_seconds === "number") {
    game.native_playtime_seconds = payload.native_playtime_seconds;
  }
  if (typeof payload.external_playtime_seconds === "number") {
    game.external_playtime_seconds = payload.external_playtime_seconds;
  }
  if (typeof payload.play_count === "number") game.play_count = payload.play_count;
  if (payload.last_played) game.last_played = payload.last_played;

  updateCounts();
  if (state.filter === "stats") renderStatsView();
  else renderLibrary();
  updateLiveSessionTimers();
  if (state.selectedGameId === game.id) renderDrawer(game);
  if (wasRunning && !game.is_running && !wasExternal) {
    showToast(`Sessão de ${game.title} finalizada. Tempo salvo!`);
  }
});

api.onSavesBackedUp((payload) => {
  showToast(`Save de ${payload.title} sincronizado (${payload.file_count} arquivos)!`);
  if (state.selectedGameId === payload.game_id) {
    const g = state.games.find((x) => x.id === payload.game_id);
    if (g) refreshDrawerSaveBackups(g);
  }
});

setInterval(updateLiveSessionTimers, 1000);
refreshLibrary(false);
api.getAppVersion().then((v) => {
  if (v) el.settingsVersionLabel.textContent = `GameHub v${v}`;
}).catch(() => {});
setTimeout(() => checkUpdates(false), 1800);
setTimeout(() => {
  if (!state.wishlist || state.wishlist.length === 0) return;
  const nowSec = Math.floor(Date.now() / 1000);
  const needsCheck = state.wishlist.some(
    (w) => !w.last_checked_at || nowSec - w.last_checked_at > 10800
  );
  if (needsCheck) runCheckWishlistPrices(true);
}, 4500);
