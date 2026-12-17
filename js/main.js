// Main game bootstrap, Pointer Lock lifecycle, input bindings, auto-save & fixed-step loop
(function() {
  const canvas = document.getElementById("game-canvas");

  let renderer;
  try {
    renderer = new MC.Renderer(canvas);
  } catch (err) {
    alert(err.message);
    return;
  }

  const world = new MC.World();
  const player = new MC.Player(world);
  const ui = new MC.UI(world, player, renderer);

  // Load saved Skyblock or generate fresh classic Skyblock
  const savedPlayer = world.load();
  if (savedPlayer) {
    player.restore(savedPlayer);
    ui.renderHotbar(false);
    ui.syncButtons();
  } else {
    world.generateClassicSkyblock();
    player.resetSpawn();
  }

  let saveTimer = null;
  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      world.save(player.serialize());
    }, 1200);
  }

  // Wire callbacks
  player.onHotbarChange = (showName) => {
    ui.renderHotbar(showName);
    scheduleSave();
  };
  player.onToast = (msg) => ui.showToast(msg);
  player.onBreakBlock = (x, y, z, id) => renderer.spawnBlockParticles(x, y, z, id, 14);
  player.onWorldMutate = () => scheduleSave();
  player.onOpenChest = () => {
    MC.Audio.playChest(true);
    exitPointerLock();
    ui.setModal("chest");
  };
  player.onOpenCraft = () => {
    MC.Audio.playClick();
    exitPointerLock();
    ui.setModal("inventory");
  };

  world.onCobbleGen = (x, y, z) => {
    MC.Audio.playFizz();
    renderer.spawnBlockParticles(x, y, z, MC.BLOCK.COBBLESTONE, 10);
    scheduleSave();
  };
  world.onTreeGrow = (x, y, z) => {
    MC.Audio.playPop();
    renderer.spawnBlockParticles(x, y + 2, z, MC.BLOCK.OAK_LEAVES, 18);
    ui.showToast("橡木樹苗長成大樹了！");
    scheduleSave();
  };

  let isLocked = false;
  let fallbackMode = false;
  let fallbackDrag = false;
  let suppressNextUnlockMenu = false;

  function requestPointerLock() {
    ui.hasStarted = true;
    ui.setModal(null);
    if (canvas.requestPointerLock) {
      try {
        const res = canvas.requestPointerLock();
        if (res && typeof res.catch === "function") {
          res.catch(() => {
            fallbackMode = true;
            ui.showToast("無法鎖定滑鼠：可按住滑鼠右鍵拖曳轉視角，或直接用獨立瀏覽器開啟");
          });
        }
      } catch (e) {
        fallbackMode = true;
      }
    } else {
      fallbackMode = true;
    }
  }

  document.addEventListener("pointerlockerror", () => {
    fallbackMode = true;
  });

  function exitPointerLock() {
    if (document.pointerLockElement === canvas && document.exitPointerLock) {
      suppressNextUnlockMenu = true;
      document.exitPointerLock();
    }
  }

  document.addEventListener("pointerlockchange", () => {
    isLocked = (document.pointerLockElement === canvas);
    if (!isLocked) {
      player.clearInputs();
      if (suppressNextUnlockMenu) {
        suppressNextUnlockMenu = false;
      } else if (ui.activeModal === null) {
        ui.setModal("menu");
        world.save(player.serialize());
      }
    }
  });

  // Menu & Modal buttons
  ui.el.btnPlay.addEventListener("click", () => {
    MC.Audio.playClick();
    requestPointerLock();
  });

  ui.el.btnMode.addEventListener("click", () => {
    MC.Audio.playClick();
    player.creative = !player.creative;
    if (!player.creative) player.flying = false;
    ui.syncButtons();
    ui.renderHotbar(true);
    scheduleSave();
  });

  ui.el.btnTime.addEventListener("click", () => {
    MC.Audio.playClick();
    const order = ["day", "sunset", "night"];
    renderer.timeMode = order[(order.indexOf(renderer.timeMode) + 1) % order.length];
    ui.syncButtons();
  });

  ui.el.btnSound.addEventListener("click", () => {
    MC.Audio.setEnabled(!MC.Audio.enabled);
    if (MC.Audio.enabled) MC.Audio.playClick();
    ui.syncButtons();
  });

  ui.el.btnReset.addEventListener("click", () => {
    MC.Audio.playClick();
    world.clearSave();
    world.generateClassicSkyblock();
    player.hotbar = player.createDefaultHotbar();
    player.selectedSlot = 0;
    player.creative = false;
    player.resetSpawn();
    ui.syncButtons();
    ui.renderHotbar(false);
    ui.showToast("空島已重置為初始狀態！");
  });

  const closeModalAndResume = () => {
    MC.Audio.playClick();
    requestPointerLock();
  };

  ui.el.btnCloseInv.addEventListener("click", closeModalAndResume);
  ui.el.btnCloseChest.addEventListener("click", () => {
    MC.Audio.playChest(false);
    closeModalAndResume();
  });
  ui.el.btnChestDone.addEventListener("click", () => {
    MC.Audio.playChest(false);
    closeModalAndResume();
  });
  ui.el.btnTakeAll.addEventListener("click", () => {
    let taken = 0;
    for (let i = world.chestItems.length - 1; i >= 0; i--) {
      const it = world.chestItems[i];
      if (player.addItem(it.id, it.count)) {
        world.chestItems.splice(i, 1);
        taken++;
      }
    }
    if (taken > 0) {
      MC.Audio.playPop();
      ui.showToast(`已從儲物箱領取 ${taken} 組物品！`);
    } else {
      ui.showToast("快捷欄已滿或箱子已空");
    }
    ui.renderChestModal();
    ui.renderHotbar(false);
    scheduleSave();
  });

  // Canvas click re-locks if HUD is active
  canvas.addEventListener("click", () => {
    if (ui.activeModal === null && !isLocked) {
      requestPointerLock();
    }
  });

  // Mouse controls
  window.addEventListener("mousemove", (e) => {
    if (ui.activeModal !== null) return;
    if (isLocked || (fallbackMode && fallbackDrag)) {
      player.onMouseMove(e.movementX || 0, e.movementY || 0);
    }
  });

  window.addEventListener("mousedown", (e) => {
    if (ui.activeModal !== null) return;
    if (!isLocked && !fallbackMode) return;
    if (fallbackMode && e.button === 2) fallbackDrag = true;
    if (e.button === 0) {
      player.mouseLeft = true;
      player.triggerSwing();
    } else if (e.button === 1) {
      e.preventDefault();
      player.pickBlock();
    } else if (e.button === 2) {
      player.mouseRight = true;
      player.placeCooldown = 0; // Immediate placement on click
    }
  });

  window.addEventListener("mouseup", (e) => {
    if (e.button === 0) player.mouseLeft = false;
    if (e.button === 2) {
      player.mouseRight = false;
      fallbackDrag = false;
    }
  });

  window.addEventListener("contextmenu", (e) => {
    e.preventDefault();
  });

  window.addEventListener("wheel", (e) => {
    if (ui.activeModal !== null) return;
    if (e.deltaY > 0) player.selectSlot(player.selectedSlot + 1);
    else if (e.deltaY < 0) player.selectSlot(player.selectedSlot - 1);
  }, { passive: true });

  // Keyboard controls
  window.addEventListener("keydown", (e) => {
    // Prevent browser defaults for game keys
    if (["Space", "F3", "Tab"].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === "F3") {
      ui.showDebug = !ui.showDebug;
      return;
    }

    if (e.code === "KeyE") {
      if (ui.activeModal === null) {
        MC.Audio.playClick();
        exitPointerLock();
        ui.setModal("inventory");
      } else if (ui.activeModal === "inventory" || ui.activeModal === "chest") {
        if (ui.activeModal === "chest") MC.Audio.playChest(false);
        requestPointerLock();
      }
      return;
    }

    if (e.code === "Escape") {
      if (ui.activeModal === "inventory" || ui.activeModal === "chest") {
        if (ui.activeModal === "chest") MC.Audio.playChest(false);
        requestPointerLock();
      } else if (ui.activeModal === "menu" && ui.hasStarted) {
        requestPointerLock();
      }
      return;
    }

    if (e.code === "KeyG" && ui.activeModal === null) {
      player.creative = !player.creative;
      if (!player.creative) player.flying = false;
      ui.syncButtons();
      ui.renderHotbar(true);
      MC.Audio.playClick();
      ui.showToast(player.creative ? "已切換為：創造模式（連按兩下 Space 可飛行）" : "已切換為：生存模式");
      scheduleSave();
      return;
    }

    if (e.code === "KeyR" && ui.activeModal === null) {
      player.resetSpawn();
      ui.showToast("已回到空島重生點");
      return;
    }

    if (ui.activeModal === null && (isLocked || fallbackMode)) {
      player.onKeyDown(e.code);
    }
  });

  window.addEventListener("keyup", (e) => {
    player.onKeyUp(e.code);
  });

  window.addEventListener("beforeunload", () => {
    world.save(player.serialize());
  });

  // Main animation loop
  let lastTime = performance.now();
  let fpsSmooth = 60;
  let debugTick = 0;

  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (dt > 0) fpsSmooth = fpsSmooth * 0.9 + (1 / dt) * 0.1;

    const playing = (ui.activeModal === null && (isLocked || fallbackMode));

    let camOverride = null;
    // Scenic slow orbit around the Skyblock island on the initial title screen
    if (ui.activeModal === "menu" && !ui.hasStarted) {
      const t = now * 0.00024;
      camOverride = {
        eye: [2.5 + Math.cos(t) * 9.5, 6.8, 2.5 + Math.sin(t) * 9.5],
        target: [2.5, 3.6, 2.2]
      };
    } else {
      player.update(dt, playing);
    }

    world.tick(dt);
    renderer.render(world, player, dt, camOverride);
    ui.updateFluidTint();

    debugTick += dt;
    if (debugTick >= 0.12) {
      debugTick = 0;
      ui.updateDebug(fpsSmooth);
    }

    requestAnimationFrame(frame);
  }

  ui.setModal("menu");
  requestAnimationFrame(frame);
})();
