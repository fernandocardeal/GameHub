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

const PT_COLLATOR = new Intl.Collator("pt-BR", { sensitivity: "base" });

const STATIC_FILTER_TITLES = {
  all: "Biblioteca",
  favorites: "Favoritos",
  recent: "Recentes",
  stats: "Estatísticas",
  deals: "Ofertas nas Lojas",
  wishlist: "Lista de Desejos",
  hidden: "Jogos Ocultos",
  external: "Jogos Locais",
};

const STATUS_DEFS = {
  playing: { label: "Jogando", color: "#15803d" },
  completed: { label: "Zerado", color: "#0284c7" },
  coop: { label: "Co-op", color: "#7c3aed" },
  paused: { label: "Pausado", color: "#d97706" },
  backlog: { label: "Backlog", color: "#64748b" },
};

const LEGACY_THEME_MAP = {
  obsidian: "atelier-paper",
  "arctic-light": "atelier-paper",
  "emerald-deck": "sage-sand",
  "crimson-forge": "copper-dusk",
  "cyber-neon": "nordic-slate",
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
  lastLibraryFilter: "all",
  search: "",
  selectedGameId: null,
  drawerTab: "overview",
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
  wishlistEditingId: null,
  playtimeEditGameId: null,
  statsStoreMetric: "playtime",
  lastStatsSnapshot: null,
  lastSpotlightKey: "",
  commandItems: [],
  commandIndex: 0,
  lastFocusedBeforeOverlay: null,
  settings: {
    theme: "atelier-paper",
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
  btnBrandHome: document.getElementById("btn-brand-home"),
  totalCountLabel: document.getElementById("total-count-label"),
  libraryFilterRibbon: document.getElementById("library-filter-ribbon"),
  navHiddenItem: document.getElementById("nav-hidden-item"),
  btnStoresPopover: document.getElementById("btn-stores-popover"),
  storesPopoverLabel: document.getElementById("stores-popover-label"),
  storesPopover: document.getElementById("stores-popover"),
  dynamicStoresList: document.getElementById("dynamic-stores-list"),
  btnCollectionsPopover: document.getElementById("btn-collections-popover"),
  collectionsPopoverLabel: document.getElementById("collections-popover-label"),
  collectionsPopover: document.getElementById("collections-popover"),
  dynamicCollectionsList: document.getElementById("dynamic-collections-list"),
  btnNewCollection: document.getElementById("btn-new-collection"),
  btnClearSubfilter: document.getElementById("btn-clear-subfilter"),
  activeFilterLabel: document.getElementById("active-filter-label"),
  btnAddMenu: document.getElementById("btn-add-menu"),
  addPopover: document.getElementById("add-popover"),
  btnOpenCommand: document.getElementById("btn-open-command"),
  commandBackdrop: document.getElementById("command-backdrop"),
  commandInput: document.getElementById("command-input"),
  commandResults: document.getElementById("command-results"),
  inputHud: document.getElementById("input-hud"),
  libraryScroll: document.getElementById("library-scroll"),
  viewContextBar: document.getElementById("view-context-bar"),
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
  freebiesCountPill: document.getElementById("freebies-count-pill"),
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
  btnEmptyAdd: document.getElementById("btn-empty-add"),
  btnEmptySecondary: document.getElementById("btn-empty-secondary"),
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
  activeSessionText: document.getElementById("active-session-text"),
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
  drawerTabs: document.getElementById("drawer-tabs"),
  drawerRunningBanner: document.getElementById("drawer-running-banner"),
  drawerRunningLabel: document.getElementById("drawer-running-label"),
  btnDrawerExternalSession: document.getElementById("btn-drawer-external-session"),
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
  btnDrawerHide: document.getElementById("btn-drawer-hide"),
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
let searchDebounceTimer = null;

// ============================================================================
// INTERSECTION OBSERVER LAZY COVER LOADER (Decodes only visible posters!)
// ============================================================================

const coverObserver =
  typeof IntersectionObserver !== "undefined"
    ? new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const host = entry.target;
            coverObserver.unobserve(host);
            loadObservedCover(host);
          }
        },
        { root: el.libraryScroll, rootMargin: "280px 0px", threshold: 0.01 }
      )
    : null;

async function loadObservedCover(host) {
  const img = host.querySelector("img[data-cover-path]");
  if (!img) return;
  const path = img.dataset.coverPath;
  if (!path || img.dataset.loadedPath === path) return;
  img.dataset.loadedPath = path;

  const url = await api.loadCoverImage(path);
  if (!url || !img.isConnected) return;
  img.decoding = "async";
  img.src = url;
  try {
    if (img.decode) await img.decode();
  } catch {
    // Fallback if decode rejects on abort
  }
  if (!img.isConnected) return;
  img.classList.add("loaded");
  const fb = host.querySelector(".poster-fallback, .row-thumb-fallback");
  if (fb) fb.style.opacity = "0";
}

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

function closeAllPopovers() {
  el.themePopover.classList.add("hidden");
  el.addPopover.classList.add("hidden");
  el.storesPopover.classList.add("hidden");
  el.collectionsPopover.classList.add("hidden");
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
    btn.type = "button";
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
      closeAllPopovers();
    });
    el.themeGrid.appendChild(btn);
  }
}

function populateStoreSelector() {
  el.formStore.innerHTML = "";
  const extOpt = document.createElement("option");
  extOpt.value = "external";
  extOpt.textContent = "Jogo local (sem loja)";
  el.formStore.appendChild(extOpt);

  const majorGroup = document.createElement("optgroup");
  majorGroup.label = "Principais plataformas";
  const otherGroup = document.createElement("optgroup");
  otherGroup.label = `Outros launchers (${state.launchers.length} no catálogo)`;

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

// ============================================================================
// CONTEXTUAL INPUT HUD (Auto-shown only for Gamepad / Keyboard Navigation)
// ============================================================================

function showInputHud(mode) {
  let hints = "";
  if (!el.commandBackdrop.classList.contains("hidden")) {
    hints = `<kbd>Enter</kbd> Abrir · <kbd>Shift+Enter</kbd> Jogar · <kbd>Esc</kbd> Fechar`;
  } else if (!el.detailDrawer.classList.contains("hidden")) {
    hints =
      mode === "gamepad"
        ? `<kbd>A</kbd> Jogar · <kbd>Y</kbd> Favoritar · <kbd>LB/RB</kbd> Abas · <kbd>B</kbd> Voltar`
        : `<kbd>Esc</kbd> Fechar painel`;
  } else if (!el.settingsBackdrop.classList.contains("hidden")) {
    hints =
      mode === "gamepad"
        ? `<kbd>LB/RB</kbd> Abas · <kbd>B</kbd> Fechar`
        : `<kbd>Esc</kbd> Fechar`;
  } else if (!isSpecialSection(state.filter)) {
    hints =
      mode === "gamepad"
        ? `<kbd>A</kbd> Abrir · <kbd>X</kbd> Jogar · <kbd>Y</kbd> Favoritar · <kbd>LB/RB</kbd> Filtros · <kbd>Start</kbd> Roleta`
        : `<kbd>Setas</kbd> Navegar · <kbd>Enter</kbd> Abrir · <kbd>Shift+Enter</kbd> Jogar · <kbd>F</kbd> Favoritar · <kbd>R</kbd> Roleta`;
  } else {
    hints = `<kbd>LB/RB</kbd> Alternar seção · <kbd>Ctrl K</kbd> Busca rápida`;
  }

  el.inputHud.innerHTML = hints;
  el.inputHud.classList.remove("hidden");
}

function hideInputHud() {
  el.inputHud.classList.add("hidden");
}

// ============================================================================
// NAVIGATION, FILTERS & POPOVERS
// ============================================================================

function isSpecialSection(filterId) {
  return filterId === "stats" || filterId === "deals" || filterId === "wishlist";
}

function renderDynamicCollectionsPopover() {
  el.dynamicCollectionsList.innerHTML = "";
  const visible = state.games.filter((g) => !g.is_hidden);

  for (const [key, def] of Object.entries(STATUS_DEFS)) {
    const count = visible.filter((g) => g.status === key).length;
    if (count === 0) continue;
    const filterId = `status:${key}`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `pop-item${state.filter === filterId ? " active" : ""}`;
    btn.dataset.filter = filterId;
    btn.innerHTML = `
      <span class="status-dot" style="background: ${def.color}"></span>
      <span class="pop-item-label">${escapeHtml(def.label)}</span>
      <span class="pop-item-count">${count}</span>
    `;
    btn.addEventListener("click", () => {
      closeAllPopovers();
      selectFilter(filterId);
    });
    el.dynamicCollectionsList.appendChild(btn);
  }

  for (const colName of state.collections) {
    const count = visible.filter((g) =>
      (g.tags || []).some((t) => t.toLowerCase() === colName.toLowerCase())
    ).length;
    const filterId = `tag:${colName}`;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `pop-item${state.filter === filterId ? " active" : ""}`;
    btn.dataset.filter = filterId;
    btn.dataset.collectionName = colName;
    btn.innerHTML = `
      <span style="color: var(--accent); display:inline-flex">${UI_ICONS.tag}</span>
      <span class="pop-item-label">${escapeHtml(colName)}</span>
      <span class="pop-item-count">${count}</span>
    `;
    btn.addEventListener("click", () => {
      closeAllPopovers();
      selectFilter(filterId);
    });
    el.dynamicCollectionsList.appendChild(btn);
  }

  if (el.dynamicCollectionsList.children.length === 0) {
    const hint = document.createElement("div");
    hint.className = "tags-empty-hint";
    hint.style.padding = "8px 10px";
    hint.textContent = "Defina um status ou crie uma coleção em + Nova.";
    el.dynamicCollectionsList.appendChild(hint);
  }
}

function renderDynamicStoresPopover() {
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

  const isBase =
    ["all", "favorites", "recent", "stats", "deals", "wishlist", "hidden"].includes(state.filter) ||
    state.filter.startsWith("status:") ||
    state.filter.startsWith("tag:");

  if (!isBase && !activeStoreIds.includes(state.filter)) {
    state.filter = "all";
  }

  for (const id of activeStoreIds) {
    const count = state.storeCounts[id] || 0;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `pop-item${state.filter === id ? " active" : ""}`;
    btn.dataset.filter = id;
    btn.innerHTML = `
      <span style="color: ${storeColor(id)}; display:inline-flex">${storeIcon(id)}</span>
      <span class="pop-item-label">${escapeHtml(id === "external" ? "Jogos locais" : storeLabel(id))}</span>
      <span class="pop-item-count">${count}</span>
    `;
    btn.addEventListener("click", () => {
      closeAllPopovers();
      selectFilter(id);
    });
    el.dynamicStoresList.appendChild(btn);
  }

  syncNavigationState();
}

function selectFilter(filterId) {
  state.filter = filterId;
  if (!isSpecialSection(filterId)) {
    state.lastLibraryFilter = filterId;
  }
  syncNavigationState();

  if (filterId === "stats") {
    el.dealsView.classList.add("hidden");
    el.wishlistView.classList.add("hidden");
    renderStatsView();
  } else if (filterId === "deals") {
    el.statsDashboard.classList.add("hidden");
    el.wishlistView.classList.add("hidden");
    openDealsView();
  } else if (filterId === "wishlist") {
    el.statsDashboard.classList.add("hidden");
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

function syncNavigationState() {
  const section = isSpecialSection(state.filter) ? state.filter : "library";

  document.querySelectorAll(".primary-tab[data-section]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.section === section);
  });

  // Hide library filter ribbon cleanly in Stats / Deals / Wishlist!
  el.libraryFilterRibbon.classList.toggle("hidden", section !== "library");

  document.querySelectorAll(".filter-pill[data-filter]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.filter === state.filter);
  });

  const isStatusOrTag =
    state.filter.startsWith("status:") || state.filter.startsWith("tag:");
  const isStoreFilter =
    !isSpecialSection(state.filter) &&
    !["all", "favorites", "recent", "hidden"].includes(state.filter) &&
    !isStatusOrTag;

  el.btnStoresPopover.classList.toggle("has-active", isStoreFilter);
  el.storesPopoverLabel.textContent = isStoreFilter
    ? state.filter === "external"
      ? "Jogos locais"
      : storeLabel(state.filter)
    : "Lojas";

  el.btnCollectionsPopover.classList.toggle("has-active", isStatusOrTag);
  if (state.filter.startsWith("status:")) {
    const key = state.filter.slice(7);
    el.collectionsPopoverLabel.textContent = STATUS_DEFS[key]?.label || key;
  } else if (state.filter.startsWith("tag:")) {
    el.collectionsPopoverLabel.textContent = state.filter.slice(4);
  } else {
    el.collectionsPopoverLabel.textContent = "Coleções";
  }

  const showClear = isStoreFilter || isStatusOrTag;
  el.btnClearSubfilter.classList.toggle("hidden", !showClear);
  if (showClear) {
    el.activeFilterLabel.textContent = isStoreFilter
      ? el.storesPopoverLabel.textContent
      : el.collectionsPopoverLabel.textContent;
  }

  // Sync popover active markers
  el.dynamicStoresList.querySelectorAll(".pop-item").forEach((item) => {
    item.classList.toggle("active", item.dataset.filter === state.filter);
  });
  el.dynamicCollectionsList.querySelectorAll(".pop-item").forEach((item) => {
    item.classList.toggle("active", item.dataset.filter === state.filter);
  });
}

function applyTheme(themeId, persist = false) {
  const normalized = LEGACY_THEME_MAP[themeId] || themeId || "atelier-paper";
  const valid = THEMES.some((t) => t.id === normalized) ? normalized : "atelier-paper";
  document.documentElement.setAttribute("data-theme", valid);
  state.settings.theme = valid;
  el.themeGrid.querySelectorAll(".theme-option").forEach((b) => {
    b.classList.toggle("active", b.dataset.themeId === valid);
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

// ============================================================================
// FORMATTING HELPERS
// ============================================================================

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "—";
  const tb = bytes / (1024 * 1024 * 1024 * 1024);
  if (tb >= 1) return `${tb.toFixed(2).replace(".", ",")} TB`;
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1).replace(".", ",")} GB`;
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
  let runningCount = 0;
  let primary = null;

  for (let i = 0; i < state.games.length; i++) {
    const g = state.games[i];
    if (g.is_running) {
      runningCount += 1;
      if (!primary) primary = g;
    }
  }

  if (runningCount === 0 || !primary) {
    if (!el.activeSessionPill.classList.contains("hidden")) {
      el.activeSessionPill.classList.add("hidden");
    }
    return;
  }

  const primaryElapsed = formatSessionElapsed(primary.session_started_at);
  el.activeSessionPill.classList.remove("hidden");
  el.activeSessionPill.classList.toggle("is-external", Boolean(primary.is_external_session));
  el.activeSessionPill.dataset.gameId = primary.id;
  el.activeSessionText.textContent =
    runningCount === 1
      ? `${primary.is_external_session ? "Externa · " : ""}${primary.title} (${primaryElapsed})`
      : `${runningCount} sessões ativas (${primaryElapsed})`;

  for (let i = 0; i < state.games.length; i++) {
    const game = state.games[i];
    if (!game.is_running) continue;
    const label = formatSessionElapsed(game.session_started_at);
    const node = el.gamesContainer.querySelector(
      `[data-game-id="${CSS.escape(game.id)}"] [data-session-timer]`
    );
    if (node) node.textContent = label;
  }

  if (state.selectedGameId) {
    const sel = state.games.find((g) => g.id === state.selectedGameId && g.is_running);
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
    return `Total: ${formatPlaytime(game.playtime_seconds, "0 min")} (${platformTimeLabel(game)}: ${formatPlaytime(nat, "0 min")} · Externa: ${formatPlaytime(ext, "0 min")})`;
  }
  return playtimeSourceLabel(game.playtime_source);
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

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// ============================================================================
// SNAPSHOT APPLICATION & BACKGROUND SIZING
// ============================================================================

function applySnapshot(snapshot, triggerBackgroundSizing = true) {
  state.games = snapshot.games || [];
  state.storeCounts = snapshot.store_counts || {};
  state.collections = snapshot.collections || [];
  state.portableFolders = snapshot.portable_folders || [];
  state.wishlist = snapshot.wishlist || state.wishlist;
  state.storageInfo = snapshot.storage_info || state.storageInfo;
  state.scanDurationMs = snapshot.scan_duration_ms || 0;
  state.coversDir = snapshot.covers_dir || "";
  state.lastSpotlightKey = "";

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
  renderDynamicCollectionsPopover();
  renderDynamicStoresPopover();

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

  el.totalCountLabel.textContent = String(visible.length);
  setCount("count-all", visible.length);
  setCount("count-favorites", favs);
  setCount("count-recent", recents);
  setCount("count-hidden", hiddenCount);
  updateWishlistBadge();

  el.navHiddenItem.classList.toggle("hidden", hiddenCount === 0 && state.filter !== "hidden");
  if (hiddenCount === 0 && state.filter === "hidden") {
    state.filter = "all";
    syncNavigationState();
  }
}

function setCount(id, val) {
  const node = document.getElementById(id);
  if (node) node.textContent = String(val);
}

// ============================================================================
// LIBRARY FILTERING, SPOTLIGHT & SURGICAL DOM PATCHING
// ============================================================================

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
      return (b.playtime_seconds || 0) - (a.playtime_seconds || 0) || PT_COLLATOR.compare(a.title, b.title);
    }
    if (sortBy === "last_played") {
      return (b.last_played || 0) - (a.last_played || 0) || PT_COLLATOR.compare(a.title, b.title);
    }
    if (sortBy === "store") {
      return PT_COLLATOR.compare(storeLabel(a.store), storeLabel(b.store)) || PT_COLLATOR.compare(a.title, b.title);
    }
    if (sortBy === "size") {
      return (b.size_bytes || 0) - (a.size_bytes || 0) || PT_COLLATOR.compare(a.title, b.title);
    }
    return PT_COLLATOR.compare(a.title, b.title);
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
    state.lastSpotlightKey = "";
    return;
  }

  const visible = state.games.filter((g) => !g.is_hidden);
  if (visible.length === 0) {
    el.spotlightBanner.classList.add("hidden");
    state.lastSpotlightKey = "";
    return;
  }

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
    state.lastSpotlightKey = "";
    return;
  }

  const ptText = formatPlaytime(featured.playtime_seconds, "Novo na biblioteca");
  const sizeText = formatBytes(featured.size_bytes);
  const spotKey = `${featured.id}|${featured.is_running}|${featured.is_external_session}|${ptText}|${sizeText}|${featured.cover_path || ""}`;
  if (spotKey === state.lastSpotlightKey && !el.spotlightBanner.classList.contains("hidden")) {
    return;
  }
  state.lastSpotlightKey = spotKey;

  const kicker = featured.is_running
    ? featured.is_external_session
      ? "Sessão externa em andamento"
      : "Em execução agora"
    : recent && featured.id === recent.id
    ? "Continuar jogando"
    : "Mais jogado";
  const color = storeColor(featured.store);
  const icon = storeIcon(featured.store);
  const label = storeLabel(featured.store);

  el.spotlightBanner.innerHTML = `
    <div class="spotlight-art-edge" id="spotlight-art-edge"></div>
    <div class="spotlight-left">
      <div class="spotlight-poster" id="spotlight-cover-slot" style="color: ${color}">${icon}</div>
      <div class="spotlight-copy">
        <div class="spotlight-kicker">${escapeHtml(kicker)}</div>
        <div class="spotlight-title">${escapeHtml(featured.title)}</div>
        <div class="spotlight-meta">
          <span class="spotlight-store-inline" style="color: ${color}">${icon}<span style="color: var(--text-primary)">${escapeHtml(label)}</span></span>
          <span class="spotlight-sep">·</span>
          <span>${escapeHtml(ptText)}</span>
          ${sizeText !== "—" ? `<span class="spotlight-sep">·</span><span>${escapeHtml(sizeText)}</span>` : ""}
        </div>
      </div>
    </div>
    <div class="spotlight-actions">
      <button type="button" class="btn-primary${featured.is_running ? " is-stop" : ""}" id="btn-spotlight-play">
        ${featured.is_running ? UI_ICONS.stop : UI_ICONS.play}
        <span>${featured.is_running ? "Parar" : "Jogar agora"}</span>
      </button>
      <button type="button" class="btn-secondary" id="btn-spotlight-details">Detalhes</button>
    </div>
  `;

  el.spotlightBanner.classList.remove("hidden");

  const artPath = featured.hero_path || featured.cover_path;
  if (artPath) {
    api.loadCoverImage(artPath).then((uri) => {
      if (!uri) return;
      const bg = el.spotlightBanner.querySelector("#spotlight-art-edge");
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

function renderContextualEmptyState() {
  el.emptyState.classList.remove("hidden");
  el.btnEmptySecondary.classList.add("hidden");
  el.btnEmptyAdd.classList.remove("hidden");

  if (state.search.trim()) {
    el.emptyTitle.textContent = `Nada encontrado para "${state.search.trim()}"`;
    el.emptyDesc.textContent = "Tente outro termo ou limpe a busca atual.";
    el.btnEmptyAdd.classList.add("hidden");
    el.btnEmptySecondary.textContent = "Limpar busca";
    el.btnEmptySecondary.onclick = () => {
      state.search = "";
      el.searchInput.value = "";
      el.searchClear.classList.add("hidden");
      renderLibrary();
    };
    el.btnEmptySecondary.classList.remove("hidden");
    return;
  }

  if (state.filter === "favorites") {
    el.emptyTitle.textContent = "Nenhum favorito ainda";
    el.emptyDesc.textContent = "Marque jogos com a estrela ou aperte F no teclado.";
    el.btnEmptyAdd.classList.add("hidden");
    el.btnEmptySecondary.textContent = "Ver todos os jogos";
    el.btnEmptySecondary.onclick = () => selectFilter("all");
    el.btnEmptySecondary.classList.remove("hidden");
    return;
  }

  if (state.filter === "recent") {
    el.emptyTitle.textContent = "Nenhuma sessão recente";
    el.emptyDesc.textContent = "Inicie um jogo pelo GameHub para acompanhar suas horas aqui.";
    el.btnEmptyAdd.classList.add("hidden");
    el.btnEmptySecondary.textContent = "Explorar biblioteca";
    el.btnEmptySecondary.onclick = () => selectFilter("all");
    el.btnEmptySecondary.classList.remove("hidden");
    return;
  }

  if (state.filter === "hidden") {
    el.emptyTitle.textContent = "Nenhum jogo oculto";
    el.emptyDesc.textContent = "Jogos ocultados da biblioteca principal aparecem aqui.";
    el.btnEmptyAdd.classList.add("hidden");
    el.btnEmptySecondary.textContent = "Voltar para biblioteca";
    el.btnEmptySecondary.onclick = () => selectFilter("all");
    el.btnEmptySecondary.classList.remove("hidden");
    return;
  }

  el.emptyTitle.textContent = "Nenhum jogo nesta visualização";
  el.emptyDesc.textContent = "Adicione um executável manualmente ou escaneie uma pasta de jogos portáteis.";
  el.btnEmptyAdd.textContent = "Adicionar jogo";
  el.btnEmptySecondary.textContent = "Escanear pasta";
  el.btnEmptySecondary.onclick = openPortableModal;
  el.btnEmptySecondary.classList.remove("hidden");
}

function renderLibrary() {
  if (isSpecialSection(state.filter)) return;

  el.statsDashboard.classList.add("hidden");
  el.dealsView.classList.add("hidden");
  el.wishlistView.classList.add("hidden");
  el.gamesContainer.classList.remove("hidden");

  const filtered = getFilteredGames();
  const totalBytes = filtered.reduce((acc, g) => acc + (g.size_bytes || 0), 0);
  const sizePart = totalBytes > 0 ? ` · ${formatBytes(totalBytes)}` : "";

  // Show compact context header ONLY on filtered subviews, never redundant "Todos os Jogos" on main canvas!
  const showContext = state.filter !== "all" || state.search.trim().length > 0;
  el.viewContextBar.classList.toggle("hidden", !showContext);
  if (showContext) {
    el.currentViewTitle.textContent = state.search.trim()
      ? `Busca: "${state.search.trim()}"`
      : currentFilterHeading();
    el.currentViewMeta.textContent =
      (filtered.length === 1 ? "1 jogo" : `${filtered.length} jogos`) + sizePart;
  }

  renderSpotlightBanner();

  if (coverObserver) coverObserver.disconnect();
  el.gamesContainer.innerHTML = "";

  if (filtered.length === 0) {
    renderContextualEmptyState();
    return;
  }

  el.emptyState.classList.add("hidden");

  const isList = state.settings.view_mode === "list";
  const frag = document.createDocumentFragment();
  for (const game of filtered) {
    const node = isList ? createListRow(game) : createGridCard(game);
    frag.appendChild(node);
  }
  el.gamesContainer.appendChild(frag);

  // Observe visible posters for lazy decoding
  if (coverObserver) {
    el.gamesContainer.querySelectorAll("[data-game-id]").forEach((node) => {
      if (node.querySelector("img[data-cover-path]")) {
        coverObserver.observe(node);
      }
    });
  } else {
    el.gamesContainer.querySelectorAll("[data-game-id]").forEach((node) => loadObservedCover(node));
  }

  gamepadController?.syncAfterRender();
}

/**
 * Surgical DOM Patcher (<1 ms): mutates an existing card/row in-place
 * without wiping `#games-container` or reloading cover images!
 */
function patchGameCard(game) {
  const node = el.gamesContainer.querySelector(`[data-game-id="${CSS.escape(game.id)}"]`);
  if (!node) return false;

  const isList = state.settings.view_mode === "list";

  // Favorite button
  const favBtn = node.querySelector(isList ? ".btn-fav" : ".fav-btn-overlay");
  if (favBtn) {
    favBtn.classList.toggle("active", Boolean(game.is_favorite));
    favBtn.innerHTML = game.is_favorite ? UI_ICONS.starFilled : UI_ICONS.star;
  }

  // Play / Stop button
  const playBtn = node.querySelector(isList ? ".btn-row-play" : ".btn-card-play");
  if (playBtn) {
    playBtn.classList.toggle("is-stop", Boolean(game.is_running));
    playBtn.innerHTML = `${game.is_running ? UI_ICONS.stop : UI_ICONS.play}<span>${
      game.is_running ? "Parar" : "Jogar"
    }</span>`;
  }

  if (isList) {
    const ptSlot = node.querySelector("[data-playtime-slot]");
    if (ptSlot) {
      ptSlot.title = playtimeTooltipText(game);
      ptSlot.innerHTML = game.is_running
        ? `<span class="row-running-tag"><span class="running-dot"></span><span data-session-timer>${formatSessionElapsed(
            game.session_started_at
          )}</span></span>`
        : escapeHtml(formatPlaytime(game.playtime_seconds, "—"));
    }
    const titleEl = node.querySelector(".row-title");
    if (titleEl) {
      titleEl.innerHTML = `${escapeHtml(game.title)} ${createStatusBadgeHtml(game.status)}`;
    }
  } else {
    // Running pill on poster
    const poster = node.querySelector(".card-poster");
    if (poster) {
      let runPill = poster.querySelector(".running-pill");
      if (game.is_running) {
        if (!runPill) {
          runPill = document.createElement("div");
          poster.appendChild(runPill);
        }
        runPill.className = `running-pill${game.is_external_session ? " is-external" : ""}`;
        runPill.innerHTML = `<span class="running-dot"></span>${
          game.is_external_session ? "<span>Externa </span>" : ""
        }<span data-session-timer>${formatSessionElapsed(game.session_started_at)}</span>`;
      } else if (runPill) {
        runPill.remove();
      }
    }

    // Footer metadata line (Status dot + Store + Playtime)
    const metaSlot = node.querySelector("[data-card-meta-left]");
    if (metaSlot) {
      metaSlot.innerHTML = buildCardMetaLeftHtml(game);
      metaSlot.title = playtimeTooltipText(game);
    }
  }

  return true;
}

function createStatusBadgeHtml(status) {
  const def = STATUS_DEFS[status];
  if (!def) return "";
  return `<span class="status-badge-pill status-${escapeHtml(status)}">${escapeHtml(def.label)}</span>`;
}

function buildCardMetaLeftHtml(game) {
  const statusDef = STATUS_DEFS[game.status];
  const dot = statusDef
    ? `<span class="card-status-dot" style="background: ${statusDef.color}" title="${escapeHtml(statusDef.label)}"></span>`
    : "";
  const ptText = formatPlaytime(game.playtime_seconds, "");
  const label = storeLabel(game.store);
  const storeSpan = `<span class="card-store-name">${escapeHtml(label)}</span>`;
  const ptSpan = ptText ? `<span class="card-playtime">· ${escapeHtml(ptText)}</span>` : "";
  return `${dot}${storeSpan}${ptSpan}`;
}

function createGridCard(game) {
  const card = document.createElement("article");
  card.className = "game-card";
  card.tabIndex = 0;
  card.dataset.gameId = game.id;

  const icon = storeIcon(game.store);
  const label = storeLabel(game.store);
  const color = storeColor(game.store);
  const sessionText = game.is_running ? formatSessionElapsed(game.session_started_at) : "";
  const runPill = game.is_running
    ? `<div class="running-pill${game.is_external_session ? " is-external" : ""}"><span class="running-dot"></span>${game.is_external_session ? "<span>Externa </span>" : ""}<span data-session-timer>${sessionText}</span></div>`
    : "";

  const imgAttr = game.cover_path
    ? `data-cover-path="${escapeHtml(game.cover_path)}"`
    : "";

  card.innerHTML = `
    <div class="card-poster">
      <div class="poster-fallback" data-store="${escapeHtml(game.store)}">
        <div class="poster-fallback-icon" style="color: ${color}">${icon}</div>
        <div class="poster-fallback-title">${escapeHtml(game.title)}</div>
      </div>
      <img alt="${escapeHtml(game.title)}" ${imgAttr} />
      <div class="origin-badge" style="color: ${color}" title="${escapeHtml(label)}">
        ${icon}
      </div>
      ${runPill}
      <button type="button" class="fav-btn-overlay ${game.is_favorite ? "active" : ""}" title="Favoritar" tabindex="-1">
        ${game.is_favorite ? UI_ICONS.starFilled : UI_ICONS.star}
      </button>
      <div class="card-hover-bar">
        <button type="button" class="btn-card-play${game.is_running ? " is-stop" : ""}" tabindex="-1">
          ${game.is_running ? UI_ICONS.stop : UI_ICONS.play}
          <span>${game.is_running ? "Parar" : "Jogar"}</span>
        </button>
      </div>
    </div>
    <div class="card-footer">
      <div class="card-title" title="${escapeHtml(game.title)}">${escapeHtml(game.title)}</div>
      <div class="card-sub">
        <span class="card-meta-left" data-card-meta-left title="${escapeHtml(playtimeTooltipText(game))}">
          ${buildCardMetaLeftHtml(game)}
        </span>
        <span data-size-slot>${formatBytes(game.size_bytes)}</span>
      </div>
    </div>
  `;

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
  row.tabIndex = 0;
  row.dataset.gameId = game.id;

  const icon = storeIcon(game.store);
  const label = storeLabel(game.store);
  const color = storeColor(game.store);
  const ptCell = game.is_running
    ? `<span class="row-running-tag"><span class="running-dot"></span><span data-session-timer>${formatSessionElapsed(game.session_started_at)}</span></span>`
    : escapeHtml(formatPlaytime(game.playtime_seconds, "—"));
  const statusPill = createStatusBadgeHtml(game.status);
  const imgAttr = game.cover_path
    ? `data-cover-path="${escapeHtml(game.cover_path)}"`
    : "";

  row.innerHTML = `
    <div class="row-thumb">
      <div class="row-thumb-fallback" style="color: ${color}">${icon}</div>
      <img alt="${escapeHtml(game.title)}" ${imgAttr} />
    </div>
    <div class="row-main">
      <div class="row-title">${escapeHtml(game.title)} ${statusPill}</div>
      <div class="row-path">${escapeHtml(game.install_dir || "Origem via launcher")}</div>
    </div>
    <div class="row-store-pill" style="color: ${color}" title="${escapeHtml(label)}">
      ${icon}
      <span style="color: var(--text-secondary)">${escapeHtml(label)}</span>
    </div>
    <div class="row-playtime" data-playtime-slot title="${escapeHtml(playtimeTooltipText(game))}">${ptCell}</div>
    <div class="row-size" data-size-slot>${formatBytes(game.size_bytes)}</div>
    <div class="row-actions">
      <button type="button" class="btn-row-icon btn-edit" title="Editar inicializador" tabindex="-1">${UI_ICONS.edit}</button>
      <button type="button" class="btn-row-icon btn-fav ${game.is_favorite ? "active" : ""}" title="Favoritar" tabindex="-1">
        ${game.is_favorite ? UI_ICONS.starFilled : UI_ICONS.star}
      </button>
      <button type="button" class="btn-row-play${game.is_running ? " is-stop" : ""}" tabindex="-1">
        ${game.is_running ? UI_ICONS.stop : UI_ICONS.play}
        <span>${game.is_running ? "Parar" : "Jogar"}</span>
      </button>
    </div>
  `;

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

// ============================================================================
// EDITORIAL ASYMMETRIC STATISTICS DASHBOARD
// ============================================================================

async function renderStatsView() {
  el.spotlightBanner.classList.add("hidden");
  el.gamesContainer.classList.add("hidden");
  el.emptyState.classList.add("hidden");
  el.statsDashboard.classList.remove("hidden");

  el.viewContextBar.classList.remove("hidden");
  el.currentViewTitle.textContent = "Estatísticas";
  el.currentViewMeta.textContent = "Horas jogadas, histórico semanal, armazenamento e plataformas";

  try {
    const stats = await api.getLibraryStats(new Date().getTimezoneOffset());
    state.lastStatsSnapshot = stats;
    paintStatsDashboard(stats);
  } catch (err) {
    el.statsDashboard.innerHTML = `<div class="portable-empty">Erro ao carregar estatísticas: ${escapeHtml(err)}</div>`;
  }
}

function paintStatsDashboard(stats) {
  const topGames = stats.top_games || [];
  const totalPt = Math.max(1, stats.total_playtime_seconds || 0);
  const top1 = topGames[0] || null;

  // Proportional Top-4 + Outros spectrum bar
  const spectrumColors = ["#C8431D", "#0284c7", "#15803d", "#d97706", "#7c3aed"];
  let usedSpectrum = 0;
  const spectrumSegs = topGames.slice(0, 4).map((g, idx) => {
    const pct = Math.max(2, Math.round((g.playtime_seconds / totalPt) * 100));
    usedSpectrum += g.playtime_seconds;
    return { title: g.title, pct, color: spectrumColors[idx % spectrumColors.length] };
  });
  if (stats.total_playtime_seconds > usedSpectrum) {
    const remPct = Math.max(2, Math.round(((stats.total_playtime_seconds - usedSpectrum) / totalPt) * 100));
    spectrumSegs.push({ title: "Outros", pct: remPct, color: "var(--border-strong)" });
  }

  const spectrumHtml =
    stats.total_playtime_seconds > 0
      ? `
      <div class="spectrum-wrap">
        <div class="spectrum-bar">
          ${spectrumSegs
            .map(
              (s) =>
                `<div class="spectrum-seg" style="flex: ${s.pct}; background: ${s.color}" title="${escapeHtml(s.title)} (${s.pct}%)"></div>`
            )
            .join("")}
        </div>
        <div class="spectrum-legend">
          ${spectrumSegs
            .map(
              (s) =>
                `<span class="spectrum-legend-item"><span class="legend-swatch" style="background: ${s.color}"></span>${escapeHtml(
                  s.title.length > 18 ? s.title.slice(0, 17) + "…" : s.title
                )} (${s.pct}%)</span>`
            )
            .join("")}
        </div>
      </div>`
      : "";

  const top1Pct = top1 ? Math.round((top1.playtime_seconds / totalPt) * 100) : 0;
  const top1Sub = top1
    ? `Jogo #1: ${top1.title} (${formatPlaytime(top1.playtime_seconds, "0 min")} · ${top1Pct}% do total)`
    : `Últimos 7 dias: ${formatPlaytime(stats.week_playtime_seconds, "0 min")}`;

  // Accessible Top 5 Most Played
  const maxTop = Math.max(1, ...topGames.map((g) => g.playtime_seconds));
  const topGamesHtml =
    topGames.length > 0
      ? topGames
          .map((g, i) => {
            const pct = Math.max(4, Math.round((g.playtime_seconds / maxTop) * 100));
            const share = Math.round((g.playtime_seconds / totalPt) * 100);
            const sessionsPart = g.play_count > 0 ? ` · ${g.play_count} sess.` : "";
            return `
              <button type="button" class="top-game-row" data-stats-game-id="${escapeHtml(g.id)}">
                <div class="top-game-head">
                  <div class="top-game-name">
                    <span class="top-game-rank">#${i + 1}</span>
                    <span class="top-game-thumb" data-top-cover="${escapeHtml(g.cover_path || "")}"></span>
                    <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(g.title)}</span>
                  </div>
                  <span class="top-game-hours">${escapeHtml(formatPlaytime(g.playtime_seconds, "0 min"))}${sessionsPart} · ${share}%</span>
                </div>
                <div class="bar-track"><div class="bar-fill" style="width: ${pct}%; background: ${storeColor(g.store)}"></div></div>
              </button>
            `;
          })
          .join("")
      : `<div class="portable-empty">Nenhum tempo de jogo registrado ainda.</div>`;

  // Weekly Timeline (zero phantom bars on 0s, dashed daily avg line, Today highlighted!)
  const days = stats.weekly_days || [];
  const maxWeek = Math.max(60, ...days.map((d) => d.duration_seconds));
  const avgDaily = (stats.week_playtime_seconds || 0) / 7;
  const avgPct = avgDaily > 0 ? Math.min(92, Math.round((avgDaily / maxWeek) * 100)) : 0;

  const weeklyHtml = days
    .map((d, idx) => {
      const isToday = idx === days.length - 1;
      const hasTime = d.duration_seconds > 0;
      const pct = hasTime ? Math.max(6, Math.round((d.duration_seconds / maxWeek) * 100)) : 0;
      const valText = hasTime ? formatPlaytime(d.duration_seconds, "") : "";
      return `
        <div class="week-col${isToday ? " is-today" : ""}" title="${escapeHtml(d.date_label)}: ${escapeHtml(valText || "Sem sessões")} (${d.session_count} sessões)">
          <span class="week-bar-val">${escapeHtml(valText)}</span>
          <div class="week-bar-track">
            ${
              hasTime
                ? `<div class="week-bar-fill" style="height: ${pct}%"></div>`
                : `<div class="week-bar-empty"></div>`
            }
          </div>
          <span class="week-day-label">${isToday ? "Hoje" : escapeHtml(d.weekday_label)}</span>
          <span class="week-date-label">${escapeHtml(d.date_label)}</span>
        </div>
      `;
    })
    .join("");

  // Real 3-Segment Stacked Disk Usage Bars (Jogos | Outros | Livre)
  const drivesHtml =
    stats.drive_usage && stats.drive_usage.length > 0
      ? stats.drive_usage
          .map((d) => {
            const total = Math.max(1, d.total_bytes || 0);
            const usedBytes = d.total_bytes > 0 ? Math.max(0, d.total_bytes - d.free_bytes) : 0;
            const otherBytes = Math.max(0, usedBytes - d.games_bytes);
            const gamesPct = d.total_bytes > 0 ? Math.min(100, (d.games_bytes / total) * 100) : 0;
            const otherPct = d.total_bytes > 0 ? Math.min(100 - gamesPct, (otherBytes / total) * 100) : 0;
            const freePct = d.total_bytes > 0 ? Math.round((d.free_bytes / total) * 100) : 100;
            const freeClass = freePct < 8 ? "drive-crit" : freePct < 15 ? "drive-warn" : "";
            return `
              <div class="drive-item">
                <div class="drive-item-head">
                  <span class="drive-label">${UI_ICONS.hardDrive} Disco ${escapeHtml(d.drive)}</span>
                  <strong class="tabular">${escapeHtml(formatBytes(d.games_bytes))} em jogos (${d.game_count})</strong>
                </div>
                <div class="drive-bar-stacked">
                  <div class="drive-seg-games" style="width: ${gamesPct.toFixed(1)}%" title="Jogos: ${escapeHtml(formatBytes(d.games_bytes))}"></div>
                  <div class="drive-seg-other" style="width: ${otherPct.toFixed(1)}%" title="Outros arquivos: ${escapeHtml(formatBytes(otherBytes))}"></div>
                </div>
                <div class="drive-meta">
                  <span class="${freeClass}">Livre: ${escapeHtml(formatBytes(d.free_bytes))} (${freePct}%)</span>
                  <span>Total: ${escapeHtml(formatBytes(d.total_bytes))}</span>
                </div>
              </div>
            `;
          })
          .join("")
      : `<div class="portable-empty">Calculando espaço em disco...</div>`;

  // Store Breakdown with selectable metric (playtime | games | disk)
  const metric = state.statsStoreMetric || "playtime";
  const storeRows = [...(stats.store_breakdown || [])].sort((a, b) => {
    if (metric === "playtime") return (b.playtime_seconds || 0) - (a.playtime_seconds || 0);
    if (metric === "disk") return (b.total_bytes || 0) - (a.total_bytes || 0);
    return b.game_count - a.game_count;
  });
  const metricVal = (s) =>
    metric === "playtime" ? s.playtime_seconds || 0 : metric === "disk" ? s.total_bytes || 0 : s.game_count;
  const maxStoreVal = Math.max(1, ...storeRows.map(metricVal));

  const storesHtml = storeRows
    .map((s) => {
      const val = metricVal(s);
      const pct = val > 0 ? Math.max(5, Math.round((val / maxStoreVal) * 100)) : 0;
      const rightLabel =
        metric === "playtime"
          ? `${formatPlaytime(s.playtime_seconds, "0 min")} · ${s.game_count} ${s.game_count === 1 ? "jogo" : "jogos"}`
          : metric === "disk"
          ? `${formatBytes(s.total_bytes)} · ${s.game_count} ${s.game_count === 1 ? "jogo" : "jogos"}`
          : `${s.game_count} ${s.game_count === 1 ? "jogo" : "jogos"} · ${formatBytes(s.total_bytes)}`;
      return `
        <div class="drive-item">
          <div class="drive-item-head">
            <span class="drive-label" style="color: ${storeColor(s.store)}">
              ${storeIcon(s.store)}
              <span style="color: var(--text-primary)">${escapeHtml(storeLabel(s.store))}</span>
            </span>
            <span class="tabular" style="font-size:12px; color: var(--text-secondary)">${escapeHtml(rightLabel)}</span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width: ${pct}%; background: ${storeColor(s.store)}"></div></div>
        </div>
      `;
    })
    .join("");

  el.statsDashboard.innerHTML = `
    <div class="stats-hero-band">
      <div class="stats-anchor-left">
        <div class="stats-dominant-poster" id="stats-dominant-poster" style="color: ${
          top1 ? storeColor(top1.store) : "var(--accent)"
        }">
          ${top1 ? storeIcon(top1.store) : UI_ICONS.chart}
        </div>
        <div class="stats-anchor-copy">
          <div class="stats-kicker">Tempo total jogado</div>
          <div class="stats-big-number">${escapeHtml(formatPlaytime(stats.total_playtime_seconds, "0 h"))}</div>
          <div class="stats-anchor-sub">${escapeHtml(top1Sub)}</div>
        </div>
      </div>

      <div class="stats-secondary-strip">
        <div class="stats-inline-kpis">
          <div class="inline-kpi">
            <span class="inline-kpi-label">Biblioteca</span>
            <span class="inline-kpi-val">${stats.visible_games}</span>
            <span class="inline-kpi-sub">${stats.store_breakdown.length} plataformas</span>
          </div>
          <div class="inline-kpi">
            <span class="inline-kpi-label">Disco</span>
            <span class="inline-kpi-val">${escapeHtml(stats.total_disk_bytes > 0 ? formatBytes(stats.total_disk_bytes) : "0 GB")}</span>
            <span class="inline-kpi-sub">${stats.drive_usage.length} ${stats.drive_usage.length === 1 ? "unidade" : "unidades"}</span>
          </div>
          <div class="inline-kpi">
            <span class="inline-kpi-label">Sessões</span>
            <span class="inline-kpi-val">${stats.total_launches}</span>
            <span class="inline-kpi-sub">Hoje: ${escapeHtml(formatPlaytime(stats.today_playtime_seconds, "0 min"))}</span>
          </div>
        </div>
        ${spectrumHtml}
      </div>
    </div>

    <div class="stats-asymmetric-row">
      <div class="stats-panel">
        <div class="stats-panel-header">
          <span class="stats-panel-title">Top 5 mais jogados</span>
          <span class="stats-panel-meta">Tempo · Sessões · Fatia</span>
        </div>
        <div class="top-games-list">${topGamesHtml}</div>
      </div>

      <div class="stats-panel">
        <div class="stats-panel-header">
          <span class="stats-panel-title">Últimos 7 dias</span>
          <span class="stats-panel-meta tabular">${escapeHtml(formatPlaytime(stats.week_playtime_seconds, "0 min"))} na semana</span>
        </div>
        <div class="weekly-chart-wrap">
          ${
            avgPct > 5
              ? `<div class="week-avg-line" style="bottom: calc(36px + ${avgPct}% * 0.72)"><span class="week-avg-tag">Média ${escapeHtml(
                  formatPlaytime(Math.round(avgDaily), "0 min")
                )}</span></div>`
              : ""
          }
          <div class="weekly-chart">${weeklyHtml}</div>
        </div>
      </div>
    </div>

    <div class="stats-asymmetric-row">
      <div class="stats-panel">
        <div class="stats-panel-header">
          <span class="stats-panel-title">Armazenamento por disco</span>
          <div class="disk-legend">
            <span><span class="legend-swatch" style="background: var(--accent)"></span>Jogos</span>
            <span><span class="legend-swatch" style="background: var(--border-strong)"></span>Outros</span>
            <span><span class="legend-swatch" style="background: var(--bg-input)"></span>Livre</span>
          </div>
        </div>
        <div class="drives-list">${drivesHtml}</div>
      </div>

      <div class="stats-panel">
        <div class="stats-panel-header">
          <span class="stats-panel-title">Plataformas</span>
          <div class="segmented" id="stats-store-metric-toggle">
            <button type="button" class="seg-btn${metric === "playtime" ? " active" : ""}" data-metric="playtime">Horas</button>
            <button type="button" class="seg-btn${metric === "games" ? " active" : ""}" data-metric="games">Jogos</button>
            <button type="button" class="seg-btn${metric === "disk" ? " active" : ""}" data-metric="disk">Disco</button>
          </div>
        </div>
        <div class="stores-breakdown-list">${storesHtml}</div>
      </div>
    </div>
  `;

  // Load dominant #1 poster and Top 5 mini covers asynchronously
  if (top1?.cover_path) {
    api.loadCoverImage(top1.cover_path).then((uri) => {
      if (!uri) return;
      const slot = el.statsDashboard.querySelector("#stats-dominant-poster");
      if (slot) slot.innerHTML = `<img src="${uri}" alt="${escapeHtml(top1.title)}" />`;
    });
  }
  el.statsDashboard.querySelectorAll("[data-top-cover]").forEach((thumb) => {
    const p = thumb.dataset.topCover;
    if (!p) return;
    api.loadCoverImage(p).then((uri) => {
      if (uri && thumb.isConnected) thumb.innerHTML = `<img src="${uri}" alt="" />`;
    });
  });

  el.statsDashboard.querySelectorAll("[data-stats-game-id]").forEach((row) => {
    row.addEventListener("click", () => {
      const g = state.games.find((x) => x.id === row.dataset.statsGameId);
      if (g) openDrawer(g);
    });
  });

  el.statsDashboard.querySelectorAll("#stats-store-metric-toggle .seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.statsStoreMetric = btn.dataset.metric;
      if (state.lastStatsSnapshot) paintStatsDashboard(state.lastStatsSnapshot);
    });
  });
}

// ============================================================================
// DEALS COMPARISON TABLE & COMPACT 1-LINE FREEBIES RADAR
// ============================================================================

function updateWishlistBadge() {
  const list = state.wishlist || [];
  const alerts = list.filter((w) => w.alert_triggered).length;
  const node = document.getElementById("count-wishlist");
  if (!node) return;
  node.textContent = alerts > 0 ? `${alerts} !` : String(list.length);
  node.classList.toggle("has-alert", alerts > 0);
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

function isPromoEndingSoon(label) {
  if (!label) return false;
  const lower = label.toLowerCase();
  if (lower.includes("hora") || lower.includes("hoje") || lower.includes("amanhã")) return true;
  const m = label.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (m) {
    const dt = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 23, 59, 59);
    const diffHours = (dt.getTime() - Date.now()) / 3600000;
    return diffHours > 0 && diffHours <= 48;
  }
  return false;
}

async function loadFreebies(force = false) {
  if (state.freebiesLoading) return;
  if (state.freebies !== null && !force) {
    renderFreebies();
    return;
  }
  state.freebiesLoading = true;
  el.btnRefreshFreebies.disabled = true;
  el.freebiesStrip.innerHTML = `<span class="freebies-loading">Consultando jogos grátis...</span>`;
  try {
    state.freebies = await api.getFreeGames();
    renderFreebies();
  } catch {
    el.freebiesStrip.innerHTML = `<span class="freebies-loading">Não foi possível consultar jogos grátis agora.</span>`;
  } finally {
    state.freebiesLoading = false;
    el.btnRefreshFreebies.disabled = false;
  }
}

function renderFreebies() {
  const list = state.freebies || [];
  const activeCount = list.filter((i) => i.status === "active").length;
  el.freebiesCountPill.textContent =
    activeCount > 0 ? `${activeCount} grátis agora` : `${list.length} no radar`;

  el.freebiesStrip.innerHTML = "";
  if (list.length === 0) {
    el.freebiesStrip.innerHTML = `<span class="freebies-loading">Nenhum jogo 100% gratuito por tempo limitado encontrado agora.</span>`;
    return;
  }

  const frag = document.createDocumentFragment();
  for (const item of list) {
    const color = storeColor(item.store_id);
    const icon = storeIcon(item.store_id);
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = `freebie-chip${item.status === "active" ? "" : " upcoming"}`;
    chip.title = `${item.title} (${item.store_name}) · ${item.date_label}`;
    chip.innerHTML = `
      <span class="freebie-thumb" style="color: ${color}">
        ${item.image_url ? `<img src="${escapeHtml(item.image_url)}" alt="" loading="lazy" />` : icon}
      </span>
      <span class="freebie-copy">
        <span class="freebie-name">${escapeHtml(item.title)}</span>
        <span class="freebie-meta">${
          item.status === "active" ? "<strong>Grátis agora</strong>" : "Em breve"
        } · ${escapeHtml(item.store_name)} · ${escapeHtml(item.date_label)}</span>
      </span>
    `;
    chip.addEventListener("click", () => {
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
    frag.appendChild(chip);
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

  el.viewContextBar.classList.remove("hidden");
  el.currentViewTitle.textContent = "Ofertas";
  if (state.dealsResponse) {
    renderDealsResults();
  } else {
    el.currentViewMeta.textContent =
      "Compare preços em R$ na Steam, Epic, Nuuvem, Ubisoft, GOG e Xbox";
    el.dealsControlsRow.classList.add("hidden");
    el.dealsBestBanner.classList.add("hidden");
    el.dealsResultsGrid.innerHTML = "";
    el.dealsResultsGrid.classList.add("hidden");
    el.dealsStatus.textContent = "Digite o nome de um jogo acima para comparar preços nas principais lojas.";
    el.dealsStatus.classList.remove("hidden");
  }
  if (autoFocus) setTimeout(() => el.dealsSearchInput.focus(), 40);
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
  el.btnDealsSubmit.textContent = "Buscando...";
  el.dealsControlsRow.classList.add("hidden");
  el.dealsBestBanner.classList.add("hidden");
  el.dealsResultsGrid.innerHTML = "";
  el.dealsResultsGrid.classList.add("hidden");
  el.dealsStatus.textContent = `Consultando "${query}" nas lojas...`;
  el.dealsStatus.classList.remove("hidden");
  el.currentViewMeta.textContent = `Consultando "${query}"...`;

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
    el.btnDealsSubmit.textContent = "Comparar lojas";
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
        ? `Abrindo no launcher ${offer.store_name}`
        : `Abrindo na ${offer.store_name}`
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
    el.currentViewMeta.textContent = `Sem resultados para "${res.query}" (${res.duration_ms}ms)`;
    el.dealsControlsRow.classList.add("hidden");
    el.dealsBestBanner.classList.add("hidden");
    el.dealsResultsGrid.innerHTML = "";
    el.dealsResultsGrid.classList.add("hidden");
    el.dealsStatus.textContent = `Nenhuma loja encontrou "${res.query}" à venda. Tente um termo mais curto.`;
    el.dealsStatus.classList.remove("hidden");
    return;
  }

  el.currentViewMeta.textContent = `${allOffers.length} ${
    allOffers.length === 1 ? "oferta" : "ofertas"
  } em ${foundStores.length} ${foundStores.length === 1 ? "loja" : "lojas"} · ${res.duration_ms}ms`;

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

  makeChip("all", "Todas", allOffers.length);
  for (const sid of foundStores) {
    const count = allOffers.filter((o) => o.store_id === sid).length;
    if (count > 0) {
      const sample = allOffers.find((o) => o.store_id === sid);
      makeChip(sid, sample?.store_name || storeLabel(sid), count);
    }
  }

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

  // Pick best offer among top-relevance items so cheap DLC never steals "Melhor oferta"
  const maxRel = Math.max(0, ...list.map((o) => o.relevance || 0));
  const bestPool = list.filter((o) => (o.relevance || 0) >= maxRel - 35);
  let bestOffer = null;
  for (const o of bestPool.length ? bestPool : list) {
    if (!bestOffer || o.final_price_cents < bestOffer.final_price_cents) bestOffer = o;
  }

  if (bestOffer && list.length > 1) {
    const maxPrice = Math.max(...(bestPool.length ? bestPool : list).map((o) => o.final_price_cents));
    const savingsCents = maxPrice > bestOffer.final_price_cents ? maxPrice - bestOffer.final_price_cents : 0;
    const priceLabel = bestOffer.is_free ? "Gratuito" : formatBrlCents(bestOffer.final_price_cents);
    const savingsPart = savingsCents > 100 ? ` · Economize até ${formatBrlCents(savingsCents)}` : "";
    const endPart = bestOffer.sale_end_label ? ` · ${bestOffer.sale_end_label}` : "";

    el.dealsBestBanner.innerHTML = `
      <div class="deals-best-left">
        <span class="deals-best-tag">Melhor oferta</span>
        <div class="deals-best-info">
          <strong class="tabular">${escapeHtml(bestOffer.title)} — ${escapeHtml(priceLabel)}${
            bestOffer.discount_percent > 0 ? ` (-${bestOffer.discount_percent}%)` : ""
          }</strong>
          <span>${escapeHtml(bestOffer.store_name)}${escapeHtml(savingsPart)}${escapeHtml(endPart)}</span>
        </div>
      </div>
      <button type="button" class="btn-primary btn-sm" id="btn-deals-best-open">
        ${bestOffer.launcher_installed && bestOffer.launcher_uri ? "Abrir no launcher" : "Ir para a loja"}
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
    el.dealsResultsGrid.classList.add("hidden");
    el.dealsStatus.textContent = "Nenhuma oferta corresponde aos filtros selecionados.";
    el.dealsStatus.classList.remove("hidden");
    return;
  }

  el.dealsStatus.classList.add("hidden");
  el.dealsResultsGrid.classList.remove("hidden");

  const bestKey = bestOffer ? `${bestOffer.store_id}|${bestOffer.web_url}` : "";
  const frag = document.createDocumentFragment();

  for (const offer of list) {
    const isBest = list.length > 1 && `${offer.store_id}|${offer.web_url}` === bestKey;
    const isPromo = offer.discount_percent > 0 && offer.original_price_cents > offer.final_price_cents;
    const icon = storeIcon(offer.store_id);
    const color = storeColor(offer.store_id);
    const urgent = isPromo && isPromoEndingSoon(offer.sale_end_label);
    const canOpenLauncher = Boolean(offer.launcher_installed && offer.launcher_uri);
    const inWish = isOfferInWishlist(offer.title);

    const row = document.createElement("div");
    row.className = `deal-row${isBest ? " is-best" : ""}`;
    row.innerHTML = `
      <div class="deal-row-thumb" style="color: ${color}">
        ${offer.image_url ? `<img src="${escapeHtml(offer.image_url)}" alt="" loading="lazy" />` : icon}
      </div>
      <div class="deal-row-main">
        <div class="deal-title-line">
          <span class="deal-title" title="${escapeHtml(offer.title)}">${escapeHtml(offer.title)}</span>
          ${isBest ? `<span class="deal-best-pill">Menor preço</span>` : ""}
        </div>
        <div class="deal-sub-line">
          ${offer.edition ? `<span>${escapeHtml(offer.edition)}</span>` : ""}
          ${
            isPromo && offer.sale_end_label
              ? `<span class="deal-promo-end${urgent ? " is-urgent" : ""}">${UI_ICONS.clock}<span>${escapeHtml(offer.sale_end_label)}</span></span>`
              : ""
          }
        </div>
      </div>
      <div class="deal-store-cell" style="color: ${color}">
        ${icon}
        <span style="color: var(--text-primary)">${escapeHtml(offer.store_name.split(" / ")[0])}</span>
      </div>
      <div class="deal-price-cell">
        ${
          offer.is_free
            ? `<span class="deal-price-final promo">Gratuito</span>`
            : isPromo
            ? `<div class="deal-price-top">
                 <span class="deal-price-old">${escapeHtml(formatBrlCents(offer.original_price_cents))}</span>
                 <span class="deal-discount-badge">-${offer.discount_percent}%</span>
               </div>
               <span class="deal-price-final promo">${escapeHtml(formatBrlCents(offer.final_price_cents))}</span>`
            : `<span class="deal-price-final">${escapeHtml(formatBrlCents(offer.final_price_cents))}</span>`
        }
      </div>
      <div class="deal-row-actions">
        <button type="button" class="btn-primary btn-sm btn-deal-primary">
          <span>${canOpenLauncher ? "Launcher" : "Comprar"}</span>
        </button>
        <button type="button" class="btn-secondary btn-sm btn-deal-wish${inWish ? " saved" : ""}" title="${inWish ? "Salvo em Desejos" : "Salvar em Desejos"}">
          ${inWish ? UI_ICONS.heartFilled : UI_ICONS.heart}
        </button>
        ${
          canOpenLauncher
            ? `<button type="button" class="btn-ghost btn-sm btn-deal-web" title="Abrir no navegador">${UI_ICONS.globe}</button>`
            : ""
        }
      </div>
    `;

    row.querySelector(".btn-deal-primary").addEventListener("click", () => handleOpenStoreOffer(offer, true));
    row.querySelector(".btn-deal-wish").addEventListener("click", async () => {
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
        showToast("Salvo na lista de desejos");
      } catch (err) {
        showToast(String(err), true);
      }
    });
    const webBtn = row.querySelector(".btn-deal-web");
    if (webBtn) webBtn.addEventListener("click", () => handleOpenStoreOffer(offer, false));

    frag.appendChild(row);
  }

  el.dealsResultsGrid.appendChild(frag);
}

// ============================================================================
// WISHLIST ROWS (Inline Target Edit On Demand)
// ============================================================================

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

  el.viewContextBar.classList.remove("hidden");
  el.currentViewTitle.textContent = "Lista de Desejos";
  el.currentViewMeta.textContent =
    alertsCount > 0
      ? `${list.length} monitorados · ${alertsCount} em oferta ou na meta`
      : `${list.length} ${list.length === 1 ? "jogo monitorado" : "jogos monitorados"}`;

  el.wishlistEmpty.classList.toggle("hidden", list.length > 0);
  el.wishlistGrid.classList.toggle("hidden", list.length === 0);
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
      ? "Na meta"
      : isPromo
      ? `-${item.best_discount_percent}%`
      : null;

    const isEditingTarget = state.wishlistEditingId === item.id;
    const targetValue = item.target_price_cents
      ? (item.target_price_cents / 100).toFixed(2).replace(".", ",")
      : "";

    const priceColHtml =
      item.best_price_cents === null || item.best_price_cents === undefined
        ? `<span style="font-size:12px;color:var(--text-muted)">Aguardando consulta</span>`
        : isPromo && item.best_original_cents > item.best_price_cents
        ? `<div class="deal-price-top">
             <span class="deal-price-old">${escapeHtml(formatBrlCents(item.best_original_cents))}</span>
             <span class="deal-discount-badge">-${item.best_discount_percent}%</span>
           </div>
           <span class="deal-price-final promo">${escapeHtml(formatBrlCents(item.best_price_cents))}</span>`
        : `<span class="deal-price-final">${
            item.best_price_cents === 0 ? "Gratuito" : escapeHtml(formatBrlCents(item.best_price_cents))
          }</span>`;

    const row = document.createElement("div");
    row.className = `wish-row${item.alert_triggered ? " alert-hit" : ""}`;
    row.innerHTML = `
      <div class="wish-thumb">
        ${item.image_url ? `<img src="${escapeHtml(item.image_url)}" alt="" loading="lazy" />` : UI_ICONS.heart}
      </div>
      <div class="deal-row-main">
        <div class="deal-title-line">
          <span class="wish-title">${escapeHtml(item.title)}</span>
          ${alertLabel ? `<span class="wish-alert-pill">${escapeHtml(alertLabel)}</span>` : ""}
        </div>
        <div class="deal-sub-line">
          <span>${escapeHtml(item.best_store_name || "Sem loja consultada")}</span>
          ${item.best_sale_end_label ? `<span>· ${escapeHtml(item.best_sale_end_label)}</span>` : ""}
        </div>
      </div>
      <div class="wish-target-cell">
        ${
          isEditingTarget
            ? `<div class="wish-target-inline">
                 <input type="text" class="wish-target-edit" value="${escapeHtml(targetValue)}" placeholder="R$ 49,90" />
                 <button type="button" class="btn-primary btn-sm btn-wish-save-target">OK</button>
               </div>`
            : `<button type="button" class="wish-target-pill btn-wish-edit-target">
                 ${item.target_price_cents ? `Meta: ${escapeHtml(formatBrlCents(item.target_price_cents))}` : "+ Definir meta"}
               </button>`
        }
      </div>
      <div class="deal-price-cell">${priceColHtml}</div>
      <div class="wish-actions">
        ${
          item.best_web_url
            ? `<button type="button" class="btn-primary btn-sm btn-wish-buy">Comprar</button>`
            : ""
        }
        <button type="button" class="btn-secondary btn-sm btn-wish-compare">Comparar</button>
        <button type="button" class="btn-ghost btn-sm btn-wish-remove" title="Remover">${UI_ICONS.trash}</button>
      </div>
    `;

    const buyBtn = row.querySelector(".btn-wish-buy");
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

    row.querySelector(".btn-wish-compare").addEventListener("click", () => {
      selectFilter("deals");
      runDealsSearch(item.query || item.title);
    });

    const editPill = row.querySelector(".btn-wish-edit-target");
    if (editPill) {
      editPill.addEventListener("click", () => {
        state.wishlistEditingId = item.id;
        renderWishlistView();
        const inp = el.wishlistGrid.querySelector(".wish-target-edit");
        if (inp) {
          inp.focus();
          inp.select();
        }
      });
    }

    const saveBtn = row.querySelector(".btn-wish-save-target");
    if (saveBtn) {
      const commitTarget = async () => {
        const raw = row.querySelector(".wish-target-edit").value;
        const cents = parseBrlInputToCents(raw);
        try {
          state.wishlistEditingId = null;
          state.wishlist = await api.updateWishlistTarget(item.id, cents);
          updateWishlistBadge();
          renderWishlistView();
          showToast(cents ? `Meta definida: ${formatBrlCents(cents)}` : "Meta removida");
        } catch (err) {
          showToast(String(err), true);
        }
      };
      saveBtn.addEventListener("click", commitTarget);
      row.querySelector(".wish-target-edit").addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") commitTarget();
        else if (ev.key === "Escape") {
          state.wishlistEditingId = null;
          renderWishlistView();
        }
      });
    }

    row.querySelector(".btn-wish-remove").addEventListener("click", async () => {
      try {
        state.wishlist = await api.removeWishlistItem(item.id);
        updateWishlistBadge();
        renderWishlistView();
        showToast("Removido da lista de desejos");
      } catch (err) {
        showToast(String(err), true);
      }
    });

    frag.appendChild(row);
  }

  el.wishlistGrid.appendChild(frag);
}

async function runCheckWishlistPrices(silent = false) {
  if (state.wishlistChecking || !state.wishlist || state.wishlist.length === 0) return;
  state.wishlistChecking = true;
  el.btnWishlistCheck.disabled = true;
  if (!silent) showToast("Atualizando preços dos desejos...");

  try {
    state.wishlist = await api.checkWishlistPrices();
    updateWishlistBadge();
    if (state.filter === "wishlist") renderWishlistView();
    const hits = state.wishlist.filter((w) => w.alert_triggered);
    if (hits.length > 0) {
      showToast(
        hits.length === 1
          ? `Alerta de desejo: ${hits[0].title} em oferta`
          : `${hits.length} desejos em oferta ou na meta`
      );
    } else if (!silent) {
      showToast("Preços atualizados");
    }
  } catch (err) {
    if (!silent) showToast(String(err), true);
  } finally {
    state.wishlistChecking = false;
    el.btnWishlistCheck.disabled = false;
  }
}

// ============================================================================
// FLOATING COMMAND PALETTE (Ctrl+K)
// ============================================================================

function openCommandPalette() {
  closeAllPopovers();
  state.lastFocusedBeforeOverlay = document.activeElement;
  el.commandInput.value = "";
  state.commandIndex = 0;
  renderCommandResults("");
  el.commandBackdrop.classList.remove("hidden");
  setTimeout(() => el.commandInput.focus(), 20);
}

function closeCommandPalette() {
  el.commandBackdrop.classList.add("hidden");
  restorePreviousFocus();
}

function renderCommandResults(rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  const visibleGames = state.games.filter((g) => !g.is_hidden);

  const gameMatches = visibleGames
    .filter((g) => {
      if (!q) return Boolean(g.last_played || g.is_favorite);
      return (
        g.title.toLowerCase().includes(q) ||
        storeLabel(g.store).toLowerCase().includes(q) ||
        (g.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => (b.last_played || 0) - (a.last_played || 0) || PT_COLLATOR.compare(a.title, b.title))
    .slice(0, 7);

  const commands = [
    { id: "cmd:roulette", label: "Roleta: O que jogar?", meta: "Atalho R", icon: UI_ICONS.dice, run: openRouletteModal },
    { id: "cmd:add", label: "Adicionar jogo", meta: "Manual", icon: UI_ICONS.plus, run: () => openEditorModal(null) },
    { id: "cmd:portable", label: "Escanear pasta portátil", meta: "Importar", icon: UI_ICONS.folderSearch, run: openPortableModal },
    { id: "cmd:deals", label: "Comparar ofertas nas lojas", meta: "Ofertas", icon: UI_ICONS.shoppingBag, run: () => selectFilter("deals") },
    { id: "cmd:stats", label: "Ver estatísticas", meta: "Horas e disco", icon: UI_ICONS.chart, run: () => selectFilter("stats") },
    { id: "cmd:wishlist", label: "Abrir lista de desejos", meta: "Alertas", icon: UI_ICONS.heart, run: () => selectFilter("wishlist") },
    { id: "cmd:settings", label: "Configurações", meta: "OneDrive, Tray, Discord", icon: UI_ICONS.settings, run: () => openSettingsModal("general") },
    { id: "cmd:refresh", label: "Atualizar biblioteca", meta: "F5", icon: UI_ICONS.refresh, run: () => refreshLibrary(true) },
  ].filter((c) => !q || c.label.toLowerCase().includes(q) || c.meta.toLowerCase().includes(q));

  state.commandItems = [];
  el.commandResults.innerHTML = "";

  if (gameMatches.length > 0) {
    const hdr = document.createElement("div");
    hdr.className = "cmd-group-label";
    hdr.textContent = q ? "Jogos" : "Recentes e favoritos";
    el.commandResults.appendChild(hdr);

    for (const g of gameMatches) {
      const idx = state.commandItems.length;
      state.commandItems.push({ kind: "game", game: g });
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `cmd-item${idx === state.commandIndex ? " selected" : ""}`;
      btn.dataset.cmdIdx = String(idx);
      btn.innerHTML = `
        <span class="cmd-item-ico" style="color: ${storeColor(g.store)}">${storeIcon(g.store)}</span>
        <span class="cmd-item-main">${escapeHtml(g.title)}</span>
        <span class="cmd-item-meta">${escapeHtml(formatPlaytime(g.playtime_seconds, storeLabel(g.store)))}</span>
      `;
      btn.addEventListener("click", (ev) => {
        closeCommandPalette();
        if (ev.shiftKey) handleLaunchGame(g);
        else openDrawer(g);
      });
      el.commandResults.appendChild(btn);
    }
  }

  if (commands.length > 0) {
    const hdr = document.createElement("div");
    hdr.className = "cmd-group-label";
    hdr.textContent = "Ações";
    el.commandResults.appendChild(hdr);

    for (const cmd of commands) {
      const idx = state.commandItems.length;
      state.commandItems.push({ kind: "action", run: cmd.run });
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `cmd-item${idx === state.commandIndex ? " selected" : ""}`;
      btn.dataset.cmdIdx = String(idx);
      btn.innerHTML = `
        <span class="cmd-item-ico">${cmd.icon}</span>
        <span class="cmd-item-main">${escapeHtml(cmd.label)}</span>
        <span class="cmd-item-meta">${escapeHtml(cmd.meta)}</span>
      `;
      btn.addEventListener("click", () => {
        closeCommandPalette();
        cmd.run();
      });
      el.commandResults.appendChild(btn);
    }
  }

  if (state.commandItems.length === 0) {
    el.commandResults.innerHTML = `<div class="portable-empty">Nenhum jogo ou comando encontrado.</div>`;
  }
}

function updateCommandSelection(nextIdx) {
  if (state.commandItems.length === 0) return;
  state.commandIndex = (nextIdx + state.commandItems.length) % state.commandItems.length;
  el.commandResults.querySelectorAll(".cmd-item").forEach((n) => {
    const isSel = Number(n.dataset.cmdIdx) === state.commandIndex;
    n.classList.toggle("selected", isSel);
    if (isSel) n.scrollIntoView({ block: "nearest" });
  });
}

// ============================================================================
// CORE GAME ACTIONS (With Surgical DOM Patching!)
// ============================================================================

async function handleLaunchGame(game) {
  try {
    await api.launchGame(game.id);
    showToast(`Iniciando ${game.title}`);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function handleStartExternalSession(game) {
  try {
    await api.startExternalSession(game.id);
    showToast(`Sessão externa iniciada · ${game.title}`);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function handleStopGame(game) {
  try {
    const wasExt = Boolean(game.is_external_session);
    await api.stopGame(game.id);
    showToast(wasExt ? `Sessão externa salva · ${game.title}` : `${game.title} encerrado`);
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
    showToast(`Abrindo no launcher (${label})`);
  } catch (err) {
    showToast(String(err), true);
  }
}

async function handleToggleFavorite(game) {
  try {
    const newVal = await api.toggleFavorite(game.id);
    game.is_favorite = newVal;
    updateCounts();
    if (state.filter === "favorites") {
      renderLibrary();
    } else {
      patchGameCard(game);
    }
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
    showToast(wasHidden ? "Jogo restaurado na biblioteca" : "Jogo ocultado da biblioteca");
  } catch (err) {
    showToast(String(err), true);
  }
}

async function handleSetStatus(game, statusKey) {
  const nextStatus = game.status === statusKey ? "" : statusKey;
  try {
    const saved = await api.setGameStatus(game.id, nextStatus);
    game.status = saved;
    renderDynamicCollectionsPopover();
    if (state.filter.startsWith("status:")) {
      renderLibrary();
    } else {
      patchGameCard(game);
    }
    if (state.selectedGameId === game.id) renderDrawer(game);
    const label = STATUS_DEFS[saved]?.label;
    showToast(label ? `Status: ${label}` : "Status removido");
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

async function handleUninstallGame(game) {
  try {
    const msg = await api.uninstallGame(game.id);
    showToast(msg);
  } catch (err) {
    showToast(String(err), true);
  }
}

// ============================================================================
// 3-TAB INSPECTOR SHEET (DETAIL DRAWER)
// ============================================================================

function switchDrawerTab(tabId) {
  state.drawerTab = tabId;
  el.drawerTabs.querySelectorAll(".drawer-tab").forEach((t) => {
    t.classList.toggle("active", t.dataset.drawerTab === tabId);
  });
  el.detailDrawer.querySelectorAll(".drawer-pane").forEach((p) => {
    p.classList.toggle("hidden", p.dataset.drawerPane !== tabId);
  });
}

function restorePreviousFocus() {
  const prev = state.lastFocusedBeforeOverlay;
  state.lastFocusedBeforeOverlay = null;
  if (prev && prev.isConnected && typeof prev.focus === "function") {
    prev.focus();
  }
}

function openDrawer(game) {
  state.lastFocusedBeforeOverlay = document.activeElement;
  state.selectedGameId = game.id;
  switchDrawerTab("overview");
  renderDrawer(game);
  el.drawerBackdrop.classList.remove("hidden");
  el.detailDrawer.classList.remove("hidden");
}

function closeDrawer() {
  state.selectedGameId = null;
  el.drawerBackdrop.classList.add("hidden");
  el.detailDrawer.classList.add("hidden");
  restorePreviousFocus();
}

function renderDrawer(game) {
  const icon = storeIcon(game.store);
  const label = storeLabel(game.store);
  const color = storeColor(game.store);

  el.drawerTitle.textContent = game.title;
  el.drawerStorePill.innerHTML = `<span style="color: ${color}; display:inline-flex">${icon}</span><span>${escapeHtml(label)}</span>`;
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
    const prefix = game.is_external_session ? "Sessão externa · " : "Em execução · ";
    el.drawerRunningLabel.innerHTML = `${prefix}<strong id="drawer-session-timer">${formatSessionElapsed(game.session_started_at)}</strong>`;
  }

  el.btnDrawerPlay.classList.toggle("is-stop", Boolean(game.is_running));
  el.btnDrawerPlay.innerHTML = game.is_running
    ? `${UI_ICONS.stop}<span>${game.is_external_session ? "Parar sessão externa" : "Parar execução"}</span>`
    : `${UI_ICONS.play}<span>Jogar agora</span>`;

  const isLocalRunning = Boolean(game.is_running && !game.is_external_session);
  const isExtRunning = Boolean(game.is_running && game.is_external_session);
  el.btnDrawerExternalSession.classList.toggle("hidden", isLocalRunning);
  el.btnDrawerExternalSession.classList.toggle("is-active", isExtRunning);
  el.btnDrawerExternalSession.innerHTML = isExtRunning
    ? `${UI_ICONS.stop}<span>Parar contador externo</span>`
    : `${UI_ICONS.clock}<span>Cronometrar sessão externa</span>`;

  const nativeSecs = Number(game.native_playtime_seconds ?? game.playtime_seconds ?? 0);
  const extSecs = Number(game.external_playtime_seconds || 0);
  const showBreakdown = extSecs > 0 || isExtRunning;
  el.drawerPlaytimeBreakdown.classList.toggle("hidden", !showBreakdown);
  if (showBreakdown) {
    const sum = Math.max(1, nativeSecs + extSecs);
    const natPct = Math.round((nativeSecs / sum) * 100);
    el.drawerSplitNative.style.width = `${natPct}%`;
    el.drawerSplitExternal.style.width = `${100 - natPct}%`;
    el.drawerNativeTimeLabel.textContent = platformTimeLabel(game);
    el.drawerNativeTimeValue.textContent = formatPlaytime(nativeSecs, "0 min");
    el.drawerExternalTimeValue.textContent = formatPlaytime(extSecs, "0 min");
  }

  el.drawerStatusPicker.querySelectorAll(".status-chip").forEach((chip) => {
    chip.classList.toggle("active", chip.dataset.status === game.status);
  });

  el.drawerTagsPicker.innerHTML = "";
  const allCols = Array.from(new Set([...state.collections, ...(game.tags || [])]));
  if (allCols.length === 0) {
    el.drawerTagsPicker.innerHTML = `<span class="tags-empty-hint">Nenhuma coleção criada.</span>`;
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
  const artPath = game.hero_path || game.cover_path;
  if (artPath) {
    api.loadCoverImage(artPath).then((uri) => {
      if (uri && state.selectedGameId === game.id) {
        el.drawerHero.style.backgroundImage = `url("${uri}")`;
      }
    });
  }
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
      const dt = snap.created_at ? new Date(snap.created_at * 1000).toLocaleString("pt-BR") : "—";
      const row = document.createElement("div");
      row.className = "save-snap-row";
      row.innerHTML = `
        <div class="save-snap-meta">
          <strong>${escapeHtml(dt)}</strong>
          <span class="save-snap-sub">${snap.file_count} arquivos · ${escapeHtml(formatBytes(snap.size_bytes))}</span>
        </div>
        <button type="button" class="btn-secondary btn-sm btn-restore-snap">Restaurar</button>
      `;
      row.querySelector(".btn-restore-snap").addEventListener("click", async () => {
        try {
          const count = await api.restoreGameSaveBackup(game.id, snap.filename);
          showToast(`Saves restaurados (${count} arquivos)`);
        } catch (err) {
          showToast(String(err), true);
        }
      });
      el.drawerSavesList.appendChild(row);
    }
  } catch (err) {
    el.drawerSavesList.innerHTML = `<span class="tags-empty-hint">Erro ao listar backups: ${escapeHtml(err)}</span>`;
  }
}

// ============================================================================
// MANUAL PLAYTIME EDIT MODAL
// ============================================================================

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

// ============================================================================
// ROULETTE, PORTABLE SCANNER, COLLECTIONS & CHANGELOG MODALS
// ============================================================================

function openRouletteModal() {
  state.rouletteWinner = null;
  state.rouletteSpinning = false;
  el.rouletteStage.classList.remove("spinning", "winner");
  el.btnRoulettePlay.classList.add("hidden");
  el.btnRouletteDetails.classList.add("hidden");
  el.rouletteCoverImg.classList.remove("visible");
  el.rouletteCoverImg.src = "";
  el.rouletteCoverFallback.innerHTML = UI_ICONS.dice;
  el.rouletteStoreBadge.textContent = "Pronto";
  el.rouletteGameName.textContent = "Gire para sortear um jogo";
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
    return isSpecialSection(state.filter) || state.filter === "hidden" ? visible : getFilteredGames();
  }
  if (state.roulettePool === "unplayed") {
    return visible.filter((g) => !g.playtime_seconds || g.status === "backlog");
  }
  return visible;
}

function updateRoulettePoolCount() {
  const pool = getRoulettePoolGames();
  if (!state.rouletteWinner && !state.rouletteSpinning) {
    el.rouletteGameMeta.textContent = `${pool.length} ${pool.length === 1 ? "jogo elegível" : "jogos elegíveis"}`;
  }
}

function showRouletteCandidate(game) {
  const icon = storeIcon(game.store);
  const label = storeLabel(game.store);
  const color = storeColor(game.store);

  el.rouletteStoreBadge.innerHTML = `<span style="color: ${color}; display:inline-flex">${icon}</span><span>${escapeHtml(label)}</span>`;
  el.rouletteGameName.textContent = game.title;
  const pt = formatPlaytime(game.playtime_seconds, "Ainda não jogado");
  el.rouletteGameMeta.textContent = `${pt} · ${formatBytes(game.size_bytes)}`;
  el.rouletteCoverFallback.innerHTML = `<span style="color:${color}; width:34px; height:34px; display:flex">${icon}</span>`;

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
    showToast("Nenhum jogo elegível neste filtro.", true);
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
  const totalSteps = pool.length === 1 ? 1 : 16;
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
    const delay = 40 + Math.floor(Math.pow(step / totalSteps, 2) * 180);
    setTimeout(tick, delay);
  }

  tick();
}

function openPortableModal() {
  closeAllPopovers();
  renderPortableFolders();
  el.portableBackdrop.classList.remove("hidden");
  if (state.portableFolders.length > 0) runPortableScan();
  else {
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
    el.portableFoldersList.innerHTML = `<div class="portable-empty">Nenhuma pasta monitorada. Clique em Adicionar pasta.</div>`;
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
        showToast("Pasta removida");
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
  el.portableResultsTitle.textContent = `Jogos detectados (${list.length})`;
  el.portableSelectAllWrap.classList.toggle("hidden", list.length === 0);
  el.btnPortableImport.classList.toggle("hidden", list.length === 0);

  if (list.length === 0) {
    el.portableResultsList.innerHTML = `<div class="portable-empty">${
      state.portableFolders.length === 0
        ? "Adicione uma pasta acima e clique em Escanear."
        : "Nenhum jogo portátil novo encontrado."
    }</div>`;
    return;
  }

  el.portableSelectAll.checked = true;
  const storeOptionsHtml = [
    `<option value="external">Jogo local</option>`,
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
  el.portableResultsList.innerHTML = `<div class="portable-empty">Escaneando executáveis...</div>`;
  try {
    state.portableCandidates = await api.scanPortableFolders();
    renderPortableCandidates();
  } catch (err) {
    showToast(String(err), true);
  } finally {
    el.btnPortableScan.disabled = false;
  }
}

function openCollectionModal(assignToGameId = null) {
  closeAllPopovers();
  state.collectionAssignGameId = assignToGameId;
  el.collectionNameInput.value = "";
  el.collectionBackdrop.classList.remove("hidden");
  setTimeout(() => el.collectionNameInput.focus(), 40);
}

function closeCollectionModal() {
  state.collectionAssignGameId = null;
  el.collectionBackdrop.classList.add("hidden");
}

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
      if (inList) { html += "</ul>"; inList = false; }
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
  el.changelogTitle.textContent = `GameHub v${info.latest_version}`;
  let datePart = "";
  if (info.published_at) {
    const dt = new Date(info.published_at);
    if (!Number.isNaN(dt.getTime())) datePart = ` · ${dt.toLocaleDateString("pt-BR")}`;
  }
  el.changelogSubtitle.textContent = `Atual: v${info.current_version} → Nova: v${info.latest_version}${datePart}`;
  el.changelogBody.innerHTML = renderReleaseMarkdown(info.release_notes);
  el.btnChangelogInstall.disabled = !info.installer_url;
  el.changelogBackdrop.classList.remove("hidden");
}

function closeChangelogModal() {
  el.changelogBackdrop.classList.add("hidden");
}

// ============================================================================
// UNIFIED EDIT LAUNCHER / ADD GAME MODAL & ONLINE COVER BROWSER
// ============================================================================

function syncModalHeaderStoreIcon(storeId) {
  el.modalStoreIcon.style.color = storeColor(storeId);
  el.modalStoreIcon.innerHTML = storeIcon(storeId);
}

function openEditorModal(existingGame = null, defaultStoreId = "external") {
  closeAllPopovers();
  el.customGameForm.reset();
  state.editingGame = existingGame;

  if (!existingGame) {
    el.formMode.value = "add-external";
    el.formGameId.value = "";
    el.formStoreField.classList.remove("hidden");
    el.formStore.value = defaultStoreId || "external";
    syncModalHeaderStoreIcon(el.formStore.value);
    el.modalTitle.textContent = "Adicionar jogo";
    el.formDefaultLauncherBox.classList.add("hidden");
    el.formExeLabel.textContent = "Executável (.exe) *";
    el.formExe.required = true;
    el.formExeHint.classList.add("hidden");
    el.btnModalSave.textContent = "Adicionar";
    state.editorDraftCover = null;
    updateEditorCoverPreview(null);
  } else if (existingGame.is_manual) {
    el.formMode.value = "edit-external";
    el.formGameId.value = existingGame.id;
    el.formStoreField.classList.remove("hidden");
    el.formStore.value = existingGame.store || "external";
    syncModalHeaderStoreIcon(existingGame.store || "external");
    el.modalTitle.textContent = "Editar jogo";
    el.formTitle.value = existingGame.title;
    el.formExe.value = existingGame.custom_launch_exe || existingGame.launch?.path || "";
    el.formArgs.value = existingGame.custom_launch_args || (existingGame.launch?.args || []).join(" ");
    el.formNotes.value = existingGame.notes || "";
    el.formDefaultLauncherBox.classList.add("hidden");
    el.formExeLabel.textContent = "Executável (.exe) *";
    el.formExe.required = true;
    el.formExeHint.classList.add("hidden");
    el.btnModalSave.textContent = "Salvar";
    state.editorDraftCover = existingGame.cover_path || null;
    updateEditorCoverPreview(state.editorDraftCover);
  } else {
    el.formMode.value = "edit-store";
    el.formGameId.value = existingGame.id;
    el.formStoreField.classList.add("hidden");
    syncModalHeaderStoreIcon(existingGame.store);
    const label = storeLabel(existingGame.store);
    el.modalTitle.textContent = `Editar · ${label}`;
    el.formTitle.value = existingGame.title;
    el.formDefaultLauncherBox.classList.remove("hidden");
    el.formDefaultLauncherText.textContent = existingGame.default_launch_label || "—";
    el.formExeLabel.textContent = "Executável customizado (opcional)";
    el.formExe.required = false;
    el.formExeHint.classList.remove("hidden");
    el.formExe.value = existingGame.custom_launch_exe || "";
    el.formArgs.value = existingGame.custom_launch_args || "";
    el.formNotes.value = existingGame.notes || "";
    el.btnResetLaunch.classList.toggle("hidden", !el.formExe.value.trim());
    el.btnModalSave.textContent = "Salvar";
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
    el.formCoverSource.textContent = inCache ? "Capa salva no GameHub" : "Capa local";
    el.btnResetCover.classList.remove("hidden");
    el.btnResetCoverLabel.textContent = isStoreGame ? `Restaurar (${label})` : "Remover capa";
  } else if (isStoreGame && g.default_cover_path) {
    el.formCoverSource.textContent = `Capa padrão (${label})`;
    el.btnResetCover.classList.add("hidden");
  } else {
    el.formCoverSource.textContent = "Sem capa";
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

function openOnlineCoverBrowser({ mode, gameId, defaultQuery }) {
  state.coverSearchTarget = { mode, gameId, defaultQuery };
  state.coverSearchSource = "all";
  el.coverSearchInput.value = defaultQuery || "";
  el.coverDirectUrl.value = "";

  el.coverSourceChips.querySelectorAll(".chip").forEach((c) => {
    c.classList.toggle("active", c.dataset.source === "all");
  });

  el.coverSearchBackdrop.classList.remove("hidden");
  if (defaultQuery && defaultQuery.trim()) runOnlineCoverSearch();
  else {
    el.coverResultsGrid.innerHTML = "";
    el.coverResultsStatus.textContent = "Digite o nome do jogo acima para buscar capas.";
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
  el.coverResultsStatus.textContent = `Buscando capas para "${query}"...`;
  el.coverResultsStatus.classList.remove("hidden");
  el.btnCoverSearchSubmit.disabled = true;

  try {
    const candidates = await api.searchOnlineCovers(query, state.coverSearchSource);
    if (!candidates || candidates.length === 0) {
      el.coverResultsStatus.textContent = `Nenhuma capa encontrada para "${query}".`;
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
        <div class="cover-choice-title" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
        <div class="cover-choice-kind">${escapeHtml(item.kind)}</div>
      `;
      card.querySelector("img").addEventListener("error", () => card.remove());
      card.addEventListener("click", () => applyDownloadedCover(item.download_url, card));
      frag.appendChild(card);
    }
    el.coverResultsGrid.appendChild(frag);
  } catch (err) {
    el.coverResultsStatus.textContent = `Erro na busca: ${err}`;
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
      showToast("Capa baixada · clique em Salvar");
    } else {
      const snapshot = await api.setGameCover(gameId, savedPath);
      applySnapshot(snapshot, false);
      closeOnlineCoverBrowser();
      showToast("Capa aplicada");
    }
  } catch (err) {
    showToast(String(err), true);
  } finally {
    if (cardEl) cardEl.classList.remove("downloading");
    el.btnCoverDirectDownload.disabled = false;
  }
}

async function refreshLibrary(showFeedback = false) {
  el.btnRefresh.classList.add("spinning");
  try {
    const snapshot = await api.getLibrary();
    applySnapshot(snapshot, false);
    if (showFeedback) {
      showToast(`Biblioteca atualizada · ${snapshot.games.length} jogos (${snapshot.scan_duration_ms}ms)`);
    }
    resolveMissingDiskSizes(showFeedback);
  } catch (err) {
    showToast(`Erro ao escanear biblioteca: ${err}`, true);
  } finally {
    el.btnRefresh.classList.remove("spinning");
  }
}

// ============================================================================
// CUSTOM DESKTOP CONTEXT MENU
// ============================================================================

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
  el.contextMenu.style.left = `${Math.min(Math.max(pad, x), window.innerWidth - rect.width - pad)}px`;
  el.contextMenu.style.top = `${Math.min(Math.max(pad, y), window.innerHeight - rect.height - pad)}px`;
}

function handleContextMenu(e) {
  e.preventDefault();
  closeAllPopovers();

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
    items.push({ label: "Selecionar tudo", icon: UI_ICONS.edit, action: () => { inputTarget.focus(); inputTarget.select(); } });
    showContextMenu(e.clientX, e.clientY, items);
    return;
  }

  const gameEl = e.target.closest("[data-game-id]");
  if (gameEl) {
    const game = state.games.find((g) => g.id === gameEl.dataset.gameId);
    if (game) {
      const items = [
        game.is_running
          ? {
              label: game.is_external_session
                ? `Parar sessão externa (${formatSessionElapsed(game.session_started_at)})`
                : `Parar execução (${formatSessionElapsed(game.session_started_at)})`,
              icon: UI_ICONS.stop,
              variant: "danger",
              action: () => handleStopGame(game),
            }
          : {
              label: "Jogar agora",
              icon: UI_ICONS.play,
              variant: "primary",
              action: () => handleLaunchGame(game),
            },
        ...(!game.is_running
          ? [
              {
                label: "Cronometrar sessão externa",
                icon: UI_ICONS.clock,
                action: () => handleStartExternalSession(game),
              },
            ]
          : []),
        { label: "Editar inicializador", icon: UI_ICONS.edit, action: () => openEditorModal(game) },
        {
          label: "Buscar capa online",
          icon: UI_ICONS.globe,
          action: () => openOnlineCoverBrowser({ mode: "direct", gameId: game.id, defaultQuery: game.title }),
        },
        {
          label: game.store === "external" ? "Abrir na Steam" : `Abrir no launcher (${storeLabel(game.store)})`,
          icon: UI_ICONS.externalLink,
          action: () => handleOpenStorePage(game),
        },
        { type: "divider" },
        {
          label: game.is_favorite ? "Remover dos favoritos" : "Favoritar",
          icon: game.is_favorite ? UI_ICONS.starFilled : UI_ICONS.star,
          action: () => handleToggleFavorite(game),
        },
        {
          label: game.status === "playing" ? "Desmarcar: Jogando" : "Marcar: Jogando",
          icon: game.status === "playing" ? UI_ICONS.check : UI_ICONS.tag,
          action: () => handleSetStatus(game, "playing"),
        },
        {
          label: game.status === "completed" ? "Desmarcar: Zerado" : "Marcar: Zerado",
          icon: game.status === "completed" ? UI_ICONS.check : UI_ICONS.tag,
          action: () => handleSetStatus(game, "completed"),
        },
        { label: "Ver detalhes", icon: UI_ICONS.info, action: () => openDrawer(game) },
      ];

      if (game.install_dir) {
        items.push({ label: "Abrir pasta", icon: UI_ICONS.folder, action: () => handleOpenFolder(game) });
      }

      items.push({ type: "divider" });
      items.push({ label: "Ajustar tempo jogado", icon: UI_ICONS.clock, action: () => openPlaytimeModal(game) });
      items.push({
        label: game.is_hidden ? "Restaurar na biblioteca" : "Ocultar da biblioteca",
        icon: game.is_hidden ? UI_ICONS.eye : UI_ICONS.eyeOff,
        action: () => handleToggleHidden(game),
      });
      items.push({ label: "Desinstalar", icon: UI_ICONS.trash, variant: "danger", action: () => handleUninstallGame(game) });

      if (game.is_manual) {
        items.push({
          label: "Remover da biblioteca",
          icon: UI_ICONS.trash,
          variant: "danger",
          action: async () => {
            try {
              const snapshot = await api.deleteCustomGame(game.id);
              if (state.selectedGameId === game.id) closeDrawer();
              applySnapshot(snapshot, false);
              showToast("Jogo removido");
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

  // Empty area
  const isGrid = state.settings.view_mode !== "list";
  showContextMenu(e.clientX, e.clientY, [
    { label: "Atualizar biblioteca", icon: UI_ICONS.refresh, action: () => refreshLibrary(true) },
    { label: "Recarregar interface", icon: UI_ICONS.reset, action: () => window.location.reload() },
    { type: "divider" },
    { label: "Busca rápida (Ctrl+K)", icon: UI_ICONS.search, action: openCommandPalette },
    { label: "Roleta: O que jogar?", icon: UI_ICONS.dice, action: openRouletteModal },
    { label: "Adicionar jogo", icon: UI_ICONS.plus, action: () => openEditorModal(null) },
    { label: "Escanear pasta portátil", icon: UI_ICONS.folderSearch, action: openPortableModal },
    {
      label: isGrid ? "Alternar para lista" : "Alternar para grade",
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

// ============================================================================
// SETTINGS MODAL (3 Balanced Tabs) & UPDATES
// ============================================================================

function switchSettingsTab(tabId) {
  el.settingsTabs.querySelectorAll(".settings-tab").forEach((t) => {
    t.classList.toggle("active", t.dataset.tab === tabId);
  });
  el.settingsBackdrop.querySelectorAll(".settings-pane").forEach((p) => {
    p.classList.toggle("hidden", p.dataset.pane !== tabId);
  });
  if (tabId === "integrations") refreshDiscordStatusUI();
  if (tabId === "storage") refreshStorageInfoUI();
}

function syncSettingsPortableSummary() {
  const count = (state.portableFolders || []).length;
  el.settingsPortableSummary.textContent =
    count === 0
      ? "Nenhuma pasta configurada"
      : count === 1
      ? `1 pasta (${state.portableFolders[0]})`
      : `${count} pastas configuradas`;
}

async function refreshStorageInfoUI() {
  try {
    const info = await api.getStorageInfo();
    state.storageInfo = info;
    el.storageActiveBadge.innerHTML = info.using_onedrive
      ? `${UI_ICONS.cloud}<span>OneDrive ativo</span>`
      : `${UI_ICONS.hardDrive}<span>Armazenamento local</span>`;
    el.storageActiveBadge.classList.toggle("onedrive", Boolean(info.using_onedrive));
    el.storageActivePath.textContent = info.active_dir;
    el.storageOnedriveHint.textContent = info.onedrive_available
      ? `OneDrive detectado em ${info.onedrive_dir}`
      : "OneDrive não detectado neste PC. Usando AppData\\Roaming\\GameHub.";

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
  closeAllPopovers();
  syncSettingsModalUI();
  switchSettingsTab(initialTab);
  el.settingsBackdrop.classList.remove("hidden");
}

function closeSettingsModal() {
  el.settingsBackdrop.classList.add("hidden");
}

async function checkUpdates(manual = false) {
  if (manual) {
    el.btnCheckUpdate.disabled = true;
    el.settingsUpdateStatus.textContent = "Consultando GitHub...";
  }
  try {
    const info = await api.checkForUpdate();
    el.settingsVersionLabel.textContent = `GameHub v${info.current_version}`;
    if (info.update_available && info.installer_url) {
      state.availableUpdate = info;
      el.updateBannerTitle.textContent = `Nova versão v${info.latest_version} disponível`;
      const firstLine = (info.release_notes || "")
        .split("\n")
        .map((l) => l.replace(/^[#*\-\s]+/, "").trim())
        .find((l) => l.length > 0);
      el.updateBannerSub.textContent = firstLine
        ? firstLine.slice(0, 110)
        : "Atualize sem perder jogos, capas ou horas.";
      el.updateBanner.classList.remove("hidden");
      el.settingsUpdateStatus.textContent = `Versão v${info.latest_version} disponível.`;
      el.btnSettingsViewChangelog.classList.remove("hidden");
      if (manual) showToast(`Nova versão v${info.latest_version} disponível`);
    } else {
      state.availableUpdate = null;
      el.updateBanner.classList.add("hidden");
      el.btnSettingsViewChangelog.classList.add("hidden");
      el.settingsUpdateStatus.textContent = `Versão mais recente instalada (v${info.current_version}).`;
      if (manual) showToast("GameHub já está atualizado");
    }
  } catch (err) {
    if (manual) {
      el.settingsUpdateStatus.textContent = "Não foi possível consultar o GitHub.";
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
    el.btnInstallUpdate.textContent = "Atualizar";
    showToast(String(err), true);
  }
}

// ============================================================================
// OVERLAYS, KEYBOARD NAVIGATION & EVENT BINDINGS
// ============================================================================

function isAnyModalOpen() {
  return (
    !el.commandBackdrop.classList.contains("hidden") ||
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
  if (!el.commandBackdrop.classList.contains("hidden")) { closeCommandPalette(); return true; }
  if (!el.coverSearchBackdrop.classList.contains("hidden")) { closeOnlineCoverBrowser(); return true; }
  if (!el.changelogBackdrop.classList.contains("hidden")) { closeChangelogModal(); return true; }
  if (!el.collectionBackdrop.classList.contains("hidden")) { closeCollectionModal(); return true; }
  if (!el.playtimeBackdrop.classList.contains("hidden")) { closePlaytimeModal(); return true; }
  if (!el.portableBackdrop.classList.contains("hidden")) { closePortableModal(); return true; }
  if (!el.rouletteBackdrop.classList.contains("hidden")) { closeRouletteModal(); return true; }
  if (!el.settingsBackdrop.classList.contains("hidden")) { closeSettingsModal(); return true; }
  if (!el.modalBackdrop.classList.contains("hidden")) { closeEditorModal(); return true; }
  if (!el.detailDrawer.classList.contains("hidden")) { closeDrawer(); return true; }
  if (
    !el.themePopover.classList.contains("hidden") ||
    !el.addPopover.classList.contains("hidden") ||
    !el.storesPopover.classList.contains("hidden") ||
    !el.collectionsPopover.classList.contains("hidden")
  ) {
    closeAllPopovers();
    return true;
  }
  return false;
}

function handleLibraryArrowKey(key) {
  const cards = Array.from(el.gamesContainer.querySelectorAll("[data-game-id]"));
  if (cards.length === 0) return;

  const active = document.activeElement;
  let idx = cards.indexOf(active);
  const cols = gamepadController ? gamepadController.getCols() : 1;

  if (idx === -1) {
    idx = 0;
  } else {
    if (key === "ArrowRight") idx = Math.min(cards.length - 1, idx + 1);
    else if (key === "ArrowLeft") idx = Math.max(0, idx - 1);
    else if (key === "ArrowDown") idx = Math.min(cards.length - 1, idx + cols);
    else if (key === "ArrowUp") idx = Math.max(0, idx - cols);
  }

  const target = cards[idx];
  if (target) {
    target.focus();
    target.scrollIntoView({ block: "nearest", inline: "nearest" });
    showInputHud("keyboard");
  }
}

function bindEvents() {
  document.addEventListener("contextmenu", handleContextMenu);
  document.addEventListener("mousedown", (e) => {
    if (!el.contextMenu.contains(e.target)) hideContextMenu();
  });
  document.addEventListener("mousemove", hideInputHud, { passive: true });
  window.addEventListener("blur", hideContextMenu);
  window.addEventListener("resize", hideContextMenu);
  el.libraryScroll.addEventListener("scroll", hideContextMenu, { passive: true });

  // Brand Home
  el.btnBrandHome.addEventListener("click", () => selectFilter("all"));

  // Primary 4-Destination Top Tabs
  document.querySelectorAll(".primary-tab[data-section]").forEach((btn) => {
    btn.addEventListener("click", () => {
      closeAllPopovers();
      const sec = btn.dataset.section;
      if (sec === "library") selectFilter(state.lastLibraryFilter || "all");
      else selectFilter(sec);
    });
  });

  // Library Filter Pills
  document.querySelectorAll(".filter-pill[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      closeAllPopovers();
      selectFilter(btn.dataset.filter);
    });
  });

  // Filter & Action Popovers
  const wirePopover = (btn, pop) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const wasHidden = pop.classList.contains("hidden");
      closeAllPopovers();
      if (wasHidden) pop.classList.remove("hidden");
    });
  };
  wirePopover(el.btnThemeToggle, el.themePopover);
  wirePopover(el.btnAddMenu, el.addPopover);
  wirePopover(el.btnStoresPopover, el.storesPopover);
  wirePopover(el.btnCollectionsPopover, el.collectionsPopover);

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".popover-anchor")) closeAllPopovers();
  });

  el.btnClearSubfilter.addEventListener("click", () => selectFilter("all"));

  // Command Palette
  el.btnOpenCommand.addEventListener("click", openCommandPalette);
  el.commandBackdrop.addEventListener("click", (e) => {
    if (e.target === el.commandBackdrop) closeCommandPalette();
  });
  el.commandInput.addEventListener("input", () => {
    state.commandIndex = 0;
    renderCommandResults(el.commandInput.value);
  });
  el.commandInput.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      updateCommandSelection(state.commandIndex + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      updateCommandSelection(state.commandIndex - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = state.commandItems[state.commandIndex];
      if (!item) return;
      closeCommandPalette();
      if (item.kind === "game") {
        if (e.shiftKey) handleLaunchGame(item.game);
        else openDrawer(item.game);
      } else if (item.run) {
        item.run();
      }
    }
  });

  // Drawer Tabs
  el.drawerTabs.querySelectorAll(".drawer-tab").forEach((tab) => {
    tab.addEventListener("click", () => switchDrawerTab(tab.dataset.drawerTab));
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
      renderDynamicCollectionsPopover();
      if (assignGameId) {
        const g = state.games.find((x) => x.id === assignGameId);
        if (g) await handleToggleGameTag(g, name);
      }
      showToast(`Coleção "${name}" criada`);
    } catch (err) {
      showToast(String(err), true);
    }
  });

  // Debounced Inline Library Search (140ms)
  el.searchInput.addEventListener("input", () => {
    const val = el.searchInput.value;
    el.searchClear.classList.toggle("hidden", !val);
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      state.search = val;
      if (isSpecialSection(state.filter)) selectFilter("all");
      else renderLibrary();
    }, 140);
  });
  el.searchClear.addEventListener("click", () => {
    clearTimeout(searchDebounceTimer);
    state.search = "";
    el.searchInput.value = "";
    el.searchClear.classList.add("hidden");
    renderLibrary();
    el.searchInput.focus();
  });

  // Freebies & Wishlist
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
      showToast("Adicionado · consultando preços...");
      await runCheckWishlistPrices(true);
    } catch (err) {
      showToast(String(err), true);
    }
  });

  // Playtime Edit Modal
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
      if (state.settings.sort_by === "playtime") renderLibrary();
      else if (g) patchGameCard(g);
      renderSpotlightBanner();
      if (g && state.selectedGameId === gid) renderDrawer(g);
      showToast(`Tempo salvo · ${formatPlaytime(totalSaved, "0 min")}`);
    } catch (err) {
      showToast(String(err), true);
    }
  });

  // Save Backups in Drawer
  el.btnDrawerPickSaveDir.addEventListener("click", async () => {
    const g = state.games.find((x) => x.id === state.selectedGameId);
    if (!g) return;
    try {
      const folder = await api.pickFolder();
      if (!folder) return;
      const snapshot = await api.setGameSaveConfig(g.id, folder, true);
      applySnapshot(snapshot, false);
      showToast("Pasta vinculada · backup automático ativo");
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
      showToast(`Saves salvos (${rec.file_count} arquivos)`);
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
      showToast("Pasta de saves desvinculada");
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

  // Global Keyboard Shortcuts & Grid Arrow Navigation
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
      if (el.commandBackdrop.classList.contains("hidden")) openCommandPalette();
      else closeCommandPalette();
      return;
    }
    if (e.key === "Escape") {
      if (document.activeElement === el.searchInput && el.searchInput.value) {
        el.searchClear.click();
        return;
      }
      closeTopOverlay();
      return;
    }

    const inInput = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
    if (inInput || isAnyModalOpen()) return;

    if (e.key === "/") {
      e.preventDefault();
      openCommandPalette();
      return;
    }
    if (key === "r" && el.detailDrawer.classList.contains("hidden")) {
      e.preventDefault();
      openRouletteModal();
      return;
    }

    if (!el.detailDrawer.classList.contains("hidden")) return;
    if (isSpecialSection(state.filter)) return;

    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      handleLibraryArrowKey(e.key);
      return;
    }

    const focusedCard = document.activeElement?.closest?.("[data-game-id]");
    if (focusedCard) {
      const game = state.games.find((g) => g.id === focusedCard.dataset.gameId);
      if (!game) return;
      if (e.key === "Enter") {
        e.preventDefault();
        if (e.shiftKey) {
          if (game.is_running) handleStopGame(game);
          else handleLaunchGame(game);
        } else {
          openDrawer(game);
        }
      } else if (key === "f") {
        e.preventDefault();
        handleToggleFavorite(game);
      }
    }
  });

  // Sort / View / Columns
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
      gamepadController?.syncAfterRender();
    });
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
      showToast("Pasta adicionada · escaneando...");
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
      if (!row.querySelector(".portable-cand-check").checked) return;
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
        notes: "Importado via scanner portátil",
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
      showToast(`${items.length} ${items.length === 1 ? "jogo importado" : "jogos importados"}`);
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
      showToast(radio.value === "tray" ? "Modo bandeja ativado" : "Modo encerrar ativado");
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
          ? "Início com o Windows ativado"
          : "Início com o Windows desativado"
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
          ? "Abrirá minimizado na bandeja"
          : "Abrirá com janela visível"
      );
    } catch (err) {
      state.settings.start_minimized = prev;
      syncSettingsModalUI();
      showToast(String(err), true);
    }
  });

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
            ? "Dados sincronizados com OneDrive"
            : "Dados mantidos localmente"
        );
      } catch (err) {
        showToast(String(err), true);
        refreshStorageInfoUI();
      }
    });
  });

  el.btnOpenDataFolder.addEventListener("click", () => {
    api.openDataFolder().catch((err) => showToast(String(err), true));
  });

  el.btnExportBackup.addEventListener("click", async () => {
    el.btnExportBackup.disabled = true;
    try {
      const summary = await api.exportBackupZip();
      if (summary) showToast(`Backup exportado (${summary.covers_count} capas)`);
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
        showToast(`Backup restaurado (${summary.covers_count} capas)`);
      }
    } catch (err) {
      showToast(String(err), true);
    } finally {
      el.btnImportBackup.disabled = false;
    }
  });

  el.toggleDiscordRpc.addEventListener("change", async () => {
    state.settings.discord_rpc_enabled = el.toggleDiscordRpc.checked;
    await persistSettings();
    await refreshDiscordStatusUI();
    showToast(state.settings.discord_rpc_enabled ? "Discord RPC ativado" : "Discord RPC desativado");
  });

  el.btnSaveDiscordId.addEventListener("click", async () => {
    state.settings.discord_app_id = el.inputDiscordAppId.value.trim();
    await persistSettings();
    await refreshDiscordStatusUI();
    showToast("Discord App ID salvo");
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
      showToast("Jogo removido");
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
      closeEditorModal();
      applySnapshot(snapshot, true);
      showToast("Alterações salvas");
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
      showToast("Cole uma URL de imagem válida.", true);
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
    isSettingsOpen: () => !el.settingsBackdrop.classList.contains("hidden"),
    isRouletteOpen: () => !el.rouletteBackdrop.classList.contains("hidden"),
    isStatsView: () => isSpecialSection(state.filter),
    isListView: () => state.settings.view_mode === "list",
    closeTopOverlay,
    openRoulette: openRouletteModal,
    onGamepadInput: () => showInputHud("gamepad"),
    cycleDrawerTab: (delta) => {
      const order = ["overview", "saves", "launcher"];
      const idx = order.indexOf(state.drawerTab);
      switchDrawerTab(order[(idx + delta + order.length) % order.length]);
    },
    cycleSettingsTab: (delta) => {
      const tabs = Array.from(el.settingsTabs.querySelectorAll(".settings-tab"));
      const idx = tabs.findIndex((t) => t.classList.contains("active"));
      const next = tabs[(idx + delta + tabs.length) % tabs.length];
      if (next) switchSettingsTab(next.dataset.tab);
    },
    toggleDrawerFavorite: () => {
      const g = state.games.find((x) => x.id === state.selectedGameId);
      if (g) handleToggleFavorite(g);
    },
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
      const order = ["all", "favorites", "recent", "stats", "deals", "wishlist"];
      const curIdx = order.indexOf(state.filter);
      const base = curIdx === -1 ? 0 : curIdx;
      selectFilter(order[(base + delta + order.length) % order.length]);
    },
    onConnectionChange: (connected, name) => {
      el.gamepadPill.classList.toggle("hidden", !connected);
      if (connected) {
        const shortName = name ? name.split("(")[0].trim().slice(0, 28) : "Gamepad";
        showToast(`Controle conectado · ${shortName}`);
      }
    },
  });
}

// ============================================================================
// BOOTSTRAP
// ============================================================================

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
  if (state.filter === "stats") {
    renderStatsView();
  } else if (state.settings.sort_by === "playtime" || state.settings.sort_by === "last_played") {
    renderLibrary();
  } else {
    patchGameCard(game);
    renderSpotlightBanner();
  }
  updateLiveSessionTimers();
  if (state.selectedGameId === game.id) renderDrawer(game);
  if (wasRunning && !game.is_running && !wasExternal) {
    showToast(`${game.title} encerrado · tempo atualizado`);
  }
});

api.onSavesBackedUp((payload) => {
  showToast(`Saves sincronizados · ${payload.title} (${payload.file_count} arquivos)`);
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
