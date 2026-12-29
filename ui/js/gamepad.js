// Native WebView2 Gamepad Navigation (Xbox, PlayStation DualSense/DualShock & XInput controllers)

export function createGamepadController(hooks) {
  let rafId = null;
  let connectedCount = 0;
  let focusedIndex = -1;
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

  function clearFocus() {
    document.querySelectorAll(".gamepad-focus").forEach((n) => n.classList.remove("gamepad-focus"));
    focusedIndex = -1;
  }

  function focusIndex(idx) {
    const cards = getGameCards();
    if (cards.length === 0) {
      clearFocus();
      return;
    }
    const clamped = Math.max(0, Math.min(idx, cards.length - 1));
    focusedIndex = clamped;
    document.querySelectorAll(".gamepad-focus").forEach((n) => n.classList.remove("gamepad-focus"));
    const target = cards[clamped];
    if (target) {
      target.classList.add("gamepad-focus");
      target.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
    }
  }

  function computeColumns(cards) {
    if (cards.length <= 1) return 1;
    const firstTop = Math.round(cards[0].getBoundingClientRect().top);
    let cols = 0;
    for (const c of cards) {
      if (Math.abs(Math.round(c.getBoundingClientRect().top) - firstTop) <= 8) {
        cols += 1;
      } else {
        break;
      }
    }
    return Math.max(1, cols);
  }

  function navigateDirection(dir) {
    if (hooks.isModalOpen()) return;
    if (hooks.isStatsView()) return;

    const cards = getGameCards();
    if (cards.length === 0) return;

    if (focusedIndex < 0 || focusedIndex >= cards.length) {
      focusIndex(0);
      return;
    }

    const cols = hooks.isListView() ? 1 : computeColumns(cards);
    let next = focusedIndex;

    if (dir === "right") next = Math.min(cards.length - 1, focusedIndex + 1);
    else if (dir === "left") next = Math.max(0, focusedIndex - 1);
    else if (dir === "down") next = Math.min(cards.length - 1, focusedIndex + cols);
    else if (dir === "up") next = Math.max(0, focusedIndex - cols);

    focusIndex(next);
  }

  function getFocusedGameId() {
    const cards = getGameCards();
    if (focusedIndex >= 0 && focusedIndex < cards.length) {
      return cards[focusedIndex].dataset.gameId || null;
    }
    return null;
  }

  function handleButtonPress(btnIndex) {
    // B / Circle (1) -> Back / Close drawer or modal
    if (btnIndex === 1) {
      if (hooks.closeTopOverlay()) return;
      clearFocus();
      return;
    }

    // Start (9) -> Open Roulette "O que jogar?"
    if (btnIndex === 9) {
      if (!hooks.isModalOpen()) {
        hooks.openRoulette();
      }
      return;
    }

    // LB (4) / RB (5) -> Cycle sidebar filters
    if (btnIndex === 4 && !hooks.isModalOpen()) {
      hooks.cycleFilter(-1);
      setTimeout(() => focusIndex(0), 30);
      return;
    }
    if (btnIndex === 5 && !hooks.isModalOpen()) {
      hooks.cycleFilter(1);
      setTimeout(() => focusIndex(0), 30);
      return;
    }

    // A / Cross (0) -> Confirm / Open Drawer / Launch if Drawer already open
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
      if (gameId) {
        hooks.openGameById(gameId);
      } else {
        focusIndex(0);
      }
      return;
    }

    // X / Square (2) -> Quick Launch focused game directly!
    if (btnIndex === 2 && !hooks.isModalOpen()) {
      const gameId = getFocusedGameId();
      if (gameId) hooks.launchGameById(gameId);
      return;
    }

    // Y / Triangle (3) -> Toggle Favorite on focused game
    if (btnIndex === 3 && !hooks.isModalOpen()) {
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

  function poll(now) {
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    if (pads.length !== connectedCount) {
      connectedCount = pads.length;
      hooks.onConnectionChange(connectedCount > 0, pads[0]?.id || "");
    }

    if (pads.length === 0) {
      rafId = null;
      return;
    }

    const gp = pads[0];

    // Direction handling with smooth repeat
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

    // Action buttons (edge-triggered)
    const watched = [0, 1, 2, 3, 4, 5, 9];
    for (const b of watched) {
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
    if (!rafId) {
      rafId = requestAnimationFrame(poll);
    }
  }

  window.addEventListener("gamepadconnected", (e) => {
    connectedCount = Math.max(1, connectedCount + 1);
    hooks.onConnectionChange(true, e.gamepad?.id || "Controle");
    ensurePolling();
  });

  window.addEventListener("gamepaddisconnected", () => {
    const pads = navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
    connectedCount = pads.length;
    if (connectedCount === 0) {
      clearFocus();
      hooks.onConnectionChange(false, "");
    }
  });

  // Hide gamepad focus ring as soon as user moves the mouse
  window.addEventListener("mousemove", () => {
    if (focusedIndex !== -1) clearFocus();
  });

  // Check if a gamepad was already connected before page load
  const initialPads = navigator.getGamepads
    ? Array.from(navigator.getGamepads()).filter(Boolean)
    : [];
  if (initialPads.length > 0) {
    connectedCount = initialPads.length;
    hooks.onConnectionChange(true, initialPads[0]?.id || "Controle");
    ensurePolling();
  }

  return {
    clearFocus,
    syncAfterRender() {
      if (focusedIndex !== -1) {
        const cards = getGameCards();
        if (cards.length > 0) {
          focusIndex(Math.min(focusedIndex, cards.length - 1));
        } else {
          clearFocus();
        }
      }
    },
  };
}
