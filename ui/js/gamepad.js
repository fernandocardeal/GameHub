// Native WebView2 Gamepad Navigation (Zero-Reflow Cached Grid + Multi-Slot Scan + Drawer/Tab Support)

export function createGamepadController(hooks) {
  let rafId = null;
  let connectedCount = 0;
  let focusedIndex = -1;
  let focusedEl = null;
  let cachedCols = 1;
  let prevButtons = new Map();
  let lastDir = null;
  let lastDirAt = 0;
  let repeatStarted = false;

  const DEADZONE = 0.55;
  const REPEAT_DELAY_MS = 320;
  const REPEAT_RATE_MS = 115;

  function getGameCards() {
    const container = hooks.getGamesContainer();
    if (!container) return [];
    return Array.from(container.querySelectorAll("[data-game-id]"));
  }

  function refreshCachedColumns() {
    if (hooks.isListView()) {
      cachedCols = 1;
      return 1;
    }
    const container = hooks.getGamesContainer();
    if (!container) {
      cachedCols = 1;
      return 1;
    }
    const template = getComputedStyle(container).gridTemplateColumns || "";
    const parts = template.trim().split(/\s+/).filter((p) => p && p !== "none");
    cachedCols = Math.max(1, parts.length || 1);
    return cachedCols;
  }

  // Observe container resizes instead of calling getBoundingClientRect() on every keypress
  const containerEl = hooks.getGamesContainer();
  if (containerEl && typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => refreshCachedColumns());
    ro.observe(containerEl);
  }

  function clearFocus() {
    if (focusedEl) {
      focusedEl.classList.remove("gamepad-focus");
      focusedEl = null;
    }
    focusedIndex = -1;
  }

  function focusIndex(idx, smooth = true) {
    const cards = getGameCards();
    if (cards.length === 0) {
      clearFocus();
      return;
    }
    const clamped = Math.max(0, Math.min(idx, cards.length - 1));
    focusedIndex = clamped;
    if (focusedEl) focusedEl.classList.remove("gamepad-focus");
    const target = cards[clamped];
    if (target) {
      focusedEl = target;
      target.classList.add("gamepad-focus");
      target.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: smooth && !repeatStarted ? "smooth" : "auto",
      });
    }
  }

  function navigateDirection(dir) {
    hooks.onGamepadInput?.();
    if (hooks.isModalOpen()) return;
    if (hooks.isDrawerOpen()) {
      if (dir === "left") hooks.cycleDrawerTab?.(-1);
      else if (dir === "right") hooks.cycleDrawerTab?.(1);
      return;
    }
    if (hooks.isStatsView()) return;

    const cards = getGameCards();
    if (cards.length === 0) return;

    if (focusedIndex < 0 || focusedIndex >= cards.length) {
      focusIndex(0, true);
      return;
    }

    const cols = hooks.isListView() ? 1 : cachedCols;
    let next = focusedIndex;

    if (dir === "right") next = Math.min(cards.length - 1, focusedIndex + 1);
    else if (dir === "left") next = Math.max(0, focusedIndex - 1);
    else if (dir === "down") next = Math.min(cards.length - 1, focusedIndex + cols);
    else if (dir === "up") next = Math.max(0, focusedIndex - cols);

    focusIndex(next, !repeatStarted);
  }

  function getFocusedGameId() {
    if (focusedEl && focusedEl.isConnected && focusedEl.dataset.gameId) {
      return focusedEl.dataset.gameId;
    }
    const cards = getGameCards();
    if (focusedIndex >= 0 && focusedIndex < cards.length) {
      return cards[focusedIndex].dataset.gameId || null;
    }
    return null;
  }

  function handleButtonPress(btnIndex) {
    hooks.onGamepadInput?.();

    // B / Circle (1) -> Back / Close drawer or modal
    if (btnIndex === 1) {
      if (hooks.closeTopOverlay()) return;
      clearFocus();
      return;
    }

    // Start (9) -> Open Roulette
    if (btnIndex === 9) {
      if (!hooks.isModalOpen()) hooks.openRoulette();
      return;
    }

    // LB (4) / RB (5) -> Cycle Settings tabs, Drawer tabs, or Top Nav / Library filters
    if (btnIndex === 4 || btnIndex === 5) {
      const delta = btnIndex === 4 ? -1 : 1;
      if (hooks.isSettingsOpen?.()) {
        hooks.cycleSettingsTab?.(delta);
        return;
      }
      if (hooks.isDrawerOpen()) {
        hooks.cycleDrawerTab?.(delta);
        return;
      }
      if (!hooks.isModalOpen()) {
        hooks.cycleFilter(delta);
        requestAnimationFrame(() => {
          refreshCachedColumns();
          if (!hooks.isStatsView()) focusIndex(0, false);
        });
      }
      return;
    }

    // A / Cross (0) -> Confirm / Open Drawer / Launch if Drawer open
    if (btnIndex === 0) {
      if (hooks.isRouletteOpen()) {
        hooks.triggerRoulettePrimary();
        return;
      }
      if (hooks.isDrawerOpen()) {
        hooks.launchSelectedDrawerGame();
        return;
      }
      if (hooks.isModalOpen()) return;

      const gameId = getFocusedGameId();
      if (gameId) hooks.openGameById(gameId);
      else focusIndex(0, true);
      return;
    }

    // X / Square (2) -> Quick Launch focused game
    if (btnIndex === 2 && !hooks.isModalOpen()) {
      const gameId = getFocusedGameId();
      if (gameId) hooks.launchGameById(gameId);
      return;
    }

    // Y / Triangle (3) -> Toggle Favorite
    if (btnIndex === 3 && !hooks.isModalOpen()) {
      if (hooks.isDrawerOpen()) {
        hooks.toggleDrawerFavorite?.();
        return;
      }
      const gameId = getFocusedGameId();
      if (gameId) hooks.toggleFavoriteById(gameId);
    }
  }

  function readDirection(gp) {
    const up = gp.buttons[12]?.pressed || (gp.axes[1] ?? 0) < -DEADZONE;
    const down = gp.buttons[13]?.pressed || (gp.axes[1] ?? 0) > DEADZONE;
    const left = gp.buttons[14]?.pressed || (gp.axes[0] ?? 0) < -DEADZONE;
    const right = gp.buttons[15]?.pressed || (gp.axes[0] ?? 0) > DEADZONE;
    if (up) return "up";
    if (down) return "down";
    if (left) return "left";
    if (right) return "right";
    return null;
  }

  function pickActiveGamepad(rawPads) {
    if (!rawPads) return { gp: null, count: 0 };
    let count = 0;
    let first = null;
    let active = null;
    for (let i = 0; i < rawPads.length; i++) {
      const p = rawPads[i];
      if (!p) continue;
      count += 1;
      if (!first) first = p;
      if (!active) {
        const hasBtn = p.buttons && p.buttons.some((b) => b && b.pressed);
        const hasAxis = p.axes && p.axes.some((a) => Math.abs(a) > DEADZONE);
        if (hasBtn || hasAxis) active = p;
      }
    }
    return { gp: active || first, count };
  }

  function poll(now) {
    const rawPads = navigator.getGamepads ? navigator.getGamepads() : null;
    const { gp, count } = pickActiveGamepad(rawPads);

    if (count !== connectedCount) {
      connectedCount = count;
      hooks.onConnectionChange(connectedCount > 0, gp?.id || "");
    }

    if (!gp) {
      rafId = null;
      return;
    }

    const dir = readDirection(gp);
    if (dir) {
      if (dir !== lastDir) {
        lastDir = dir;
        lastDirAt = now;
        repeatStarted = false;
        navigateDirection(dir);
      } else {
        const elapsed = now - lastDirAt;
        const threshold = repeatStarted ? REPEAT_RATE_MS : REPEAT_DELAY_MS;
        if (elapsed >= threshold) {
          lastDirAt = now;
          repeatStarted = true;
          navigateDirection(dir);
        }
      }
    } else {
      lastDir = null;
      repeatStarted = false;
    }

    const watched = [0, 1, 2, 3, 4, 5, 9];
    for (let i = 0; i < watched.length; i++) {
      const b = watched[i];
      const pressed = Boolean(gp.buttons[b]?.pressed);
      const wasPressed = Boolean(prevButtons.get(b));
      if (pressed && !wasPressed) {
        handleButtonPress(b);
      }
      prevButtons.set(b, pressed);
    }

    rafId = requestAnimationFrame(poll);
  }

  function ensurePolling() {
    if (!rafId) rafId = requestAnimationFrame(poll);
  }

  window.addEventListener("gamepadconnected", (e) => {
    connectedCount = Math.max(1, connectedCount + 1);
    hooks.onConnectionChange(true, e.gamepad?.id || "Controle");
    ensurePolling();
  });

  window.addEventListener("gamepaddisconnected", () => {
    const rawPads = navigator.getGamepads ? navigator.getGamepads() : null;
    const { count } = pickActiveGamepad(rawPads);
    connectedCount = count;
    if (connectedCount === 0) {
      clearFocus();
      hooks.onConnectionChange(false, "");
    }
  });

  window.addEventListener("mousemove", () => {
    if (focusedIndex !== -1) clearFocus();
  });

  const initial = pickActiveGamepad(navigator.getGamepads ? navigator.getGamepads() : null);
  if (initial.count > 0) {
    connectedCount = initial.count;
    hooks.onConnectionChange(true, initial.gp?.id || "Controle");
    ensurePolling();
  }

  return {
    clearFocus,
    getCols: () => (hooks.isListView() ? 1 : cachedCols),
    syncAfterRender() {
      refreshCachedColumns();
      if (focusedIndex !== -1) {
        const cards = getGameCards();
        if (cards.length > 0) {
          focusIndex(Math.min(focusedIndex, cards.length - 1), false);
        } else {
          clearFocus();
        }
      }
    },
  };
}
