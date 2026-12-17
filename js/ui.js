// Authentic Minecraft HUD, Hotbar, Hearts/Hunger SVG pixel bars, Inventory/Crafting & Chest modals
window.MC = window.MC || {};

MC.UI = class UI {
  constructor(world, player, renderer) {
    this.world = world;
    this.player = player;
    this.renderer = renderer;

    this.el = {
      crosshair: document.getElementById("crosshair"),
      screenTint: document.getElementById("screen-tint"),
      debugHud: document.getElementById("debug-hud"),
      toastArea: document.getElementById("toast-area"),
      topHint: document.getElementById("top-hint"),
      modeBadge: document.getElementById("mode-badge"),
      hudBottom: document.getElementById("hud-bottom"),
      itemBanner: document.getElementById("item-name-banner"),
      statusBars: document.getElementById("status-bars"),
      heartsBar: document.getElementById("hearts-bar"),
      hungerBar: document.getElementById("hunger-bar"),
      hotbar: document.getElementById("hotbar"),
      menuOverlay: document.getElementById("menu-overlay"),
      btnPlay: document.getElementById("btn-play"),
      btnMode: document.getElementById("btn-mode"),
      btnTime: document.getElementById("btn-time"),
      btnSound: document.getElementById("btn-sound"),
      btnReset: document.getElementById("btn-reset"),
      invOverlay: document.getElementById("inventory-overlay"),
      invTitle: document.getElementById("inv-title"),
      invPaletteLabel: document.getElementById("inv-palette-label"),
      invGrid: document.getElementById("inv-grid"),
      craftList: document.getElementById("craft-list"),
      invHotbarMirror: document.getElementById("inv-hotbar-mirror"),
      btnCloseInv: document.getElementById("btn-close-inv"),
      chestOverlay: document.getElementById("chest-overlay"),
      chestGrid: document.getElementById("chest-grid"),
      btnCloseChest: document.getElementById("btn-close-chest"),
      btnTakeAll: document.getElementById("btn-take-all"),
      btnChestDone: document.getElementById("btn-chest-done")
    };

    this.bannerTimer = null;
    this.showDebug = false;
    this.activeModal = "menu"; // "menu" | "inventory" | "chest" | null

    this.renderStatusIcons();
    this.renderHotbar(false);
    this.syncButtons();
  }

  renderStatusIcons() {
    // Crisp pixel-art SVG hearts and drumsticks
    const heartSvg = `<svg class="heart-icon" viewBox="0 0 9 9"><path fill="#111" d="M1 1h2v1h1v1h1V2h1V1h2v1h1v3H8v1H7v1H6v1H5v1H4V8H3V7H2V6H1V5H0V2h1V1z"/><path fill="#d81b1b" d="M1 2h2v1h1v1h1V3h1V2h2v3H7v1H6v1H5v1H4V7H3V6H2V5H1V2z"/><path fill="#ff7d7d" d="M2 2h1v1H2V2z"/></svg>`;
    const hungerSvg = `<svg class="hunger-icon" viewBox="0 0 9 9"><path fill="#111" d="M5 0h3v1h1v3H8v1H7v1H5v1H4v1H3v1H1V8H0V6h1V5h1V4h1V2h1V1h1V0z"/><path fill="#c47a37" d="M5 1h3v3H7v1H5v1H4V4H3V2h2V1z"/><path fill="#e3a668" d="M6 2h1v1H6V2z"/><path fill="#eae0d2" d="M1 6h2v2H1V6z"/></svg>`;
    this.el.heartsBar.innerHTML = heartSvg.repeat(10);
    this.el.hungerBar.innerHTML = hungerSvg.repeat(10);
  }

  cloneIcon(blockId) {
    const src = MC.Textures.getBlockIcon(blockId);
    const c = document.createElement("canvas");
    c.width = src.width;
    c.height = src.height;
    c.className = "block-icon";
    c.getContext("2d").drawImage(src, 0, 0);
    return c;
  }

  renderHotbar(showName = false) {
    this.el.hotbar.innerHTML = "";
    for (let i = 0; i < 9; i++) {
      const slot = this.player.hotbar[i];
      const div = document.createElement("div");
      div.className = "hotbar-slot" + (i === this.player.selectedSlot ? " active" : "");

      const keyTag = document.createElement("span");
      keyTag.className = "slot-key";
      keyTag.textContent = String(i + 1);
      div.appendChild(keyTag);

      if (slot && slot.id !== MC.BLOCK.AIR && (this.player.creative || slot.count > 0)) {
        div.appendChild(this.cloneIcon(slot.id));
        if (!this.player.creative && slot.count > 1) {
          const cnt = document.createElement("span");
          cnt.className = "slot-count";
          cnt.textContent = String(slot.count);
          div.appendChild(cnt);
        }
      }
      this.el.hotbar.appendChild(div);
    }

    this.el.statusBars.classList.toggle("hidden", this.player.creative);

    if (showName) {
      const cur = this.player.getSelectedSlot();
      const def = cur && MC.BLOCKS[cur.id];
      if (def && cur.id !== MC.BLOCK.AIR && (this.player.creative || cur.count > 0)) {
        this.el.itemBanner.textContent = def.name;
        this.el.itemBanner.classList.add("visible");
        clearTimeout(this.bannerTimer);
        this.bannerTimer = setTimeout(() => {
          this.el.itemBanner.classList.remove("visible");
        }, 1800);
      } else {
        this.el.itemBanner.classList.remove("visible");
      }
    }

    if (this.activeModal === "inventory") {
      this.renderInventoryModal();
    }
  }

  syncButtons() {
    this.el.btnMode.textContent = this.player.creative ? "模式：創造（無限方塊）" : "模式：生存";
    this.el.modeBadge.textContent = this.player.creative ? "創造模式" : "生存模式";
    this.el.modeBadge.classList.toggle("creative", this.player.creative);

    const timeLabels = { day: "時間：白天", sunset: "時間：黃昏", night: "時間：夜晚" };
    this.el.btnTime.textContent = timeLabels[this.renderer.timeMode] || "時間：白天";
    this.el.btnSound.textContent = MC.Audio.enabled ? "音效：開" : "音效：關";
  }

  showToast(msg) {
    const div = document.createElement("div");
    div.className = "toast-msg";
    div.textContent = msg;
    this.el.toastArea.appendChild(div);
    setTimeout(() => div.remove(), 3500);
  }

  setModal(mode) {
    this.activeModal = mode;
    this.el.menuOverlay.classList.toggle("hidden", mode !== "menu");
    this.el.invOverlay.classList.toggle("hidden", mode !== "inventory");
    this.el.chestOverlay.classList.toggle("hidden", mode !== "chest");

    const playing = mode === null;
    this.el.crosshair.classList.toggle("hidden", !playing);
    this.el.hudBottom.classList.toggle("hidden", mode === "menu");
    this.el.topHint.classList.toggle("hidden", !playing);

    if (mode === "menu") {
      this.el.btnPlay.textContent = this.hasStarted ? "回到空島" : "進入空島";
      this.syncButtons();
    } else if (mode === "inventory") {
      this.renderInventoryModal();
    } else if (mode === "chest") {
      this.renderChestModal();
    }
  }

  renderInventoryModal() {
    this.el.invTitle.textContent = this.player.creative ? "創造模式方塊庫" : "背包與簡易合成";
    this.el.invPaletteLabel.textContent = this.player.creative
      ? "所有方塊（點擊直接裝備至目前快捷欄格）"
      : "所有方塊（創造模式可任意領取；生存模式請透過採集、開箱或下方合成取得）";

    // Block Palette Grid
    this.el.invGrid.innerHTML = "";
    for (const id of MC.PALETTE_BLOCKS) {
      const def = MC.BLOCKS[id];
      const slot = document.createElement("div");
      slot.className = "inv-slot";
      slot.appendChild(this.cloneIcon(id));

      const tip = document.createElement("span");
      tip.className = "slot-tooltip";
      tip.textContent = def.name;
      slot.appendChild(tip);

      slot.addEventListener("click", () => {
        MC.Audio.playClick();
        if (this.player.creative) {
          this.player.hotbar[this.player.selectedSlot] = { id, count: 64 };
          this.renderHotbar(true);
        } else {
          // In survival, clicking a block you already have moves it to selected slot; otherwise inform user
          const idx = this.player.hotbar.findIndex(s => s.id === id && s.count > 0);
          if (idx >= 0) {
            const tmp = this.player.hotbar[this.player.selectedSlot];
            this.player.hotbar[this.player.selectedSlot] = this.player.hotbar[idx];
            this.player.hotbar[idx] = tmp;
            this.renderHotbar(true);
          } else {
            this.showToast("生存模式需先採集或合成；按 G 可切換創造模式自由拿取！");
          }
        }
      });
      this.el.invGrid.appendChild(slot);
    }

    // Crafting recipes list
    this.el.craftList.innerHTML = "";
    for (const rec of MC.RECIPES) {
      const canCraft = rec.req.every(r => this.player.countItem(r.id) >= r.count);
      const outDef = MC.BLOCKS[rec.out];
      const btn = document.createElement("button");
      btn.className = "craft-btn";
      btn.disabled = !canCraft;
      btn.appendChild(this.cloneIcon(rec.out));

      const info = document.createElement("div");
      info.className = "craft-info";
      info.innerHTML = `<strong>${outDef.name} ×${rec.outCount}</strong><span>${rec.desc}</span>`;
      btn.appendChild(info);

      btn.addEventListener("click", () => {
        if (!rec.req.every(r => this.player.countItem(r.id) >= r.count)) return;
        for (const r of rec.req) this.player.consumeItem(r.id, r.count);
        this.player.addItem(rec.out, rec.outCount);
        MC.Audio.playPop();
        this.showToast(`已合成 ${outDef.name} ×${rec.outCount}`);
        this.renderInventoryModal();
      });
      this.el.craftList.appendChild(btn);
    }

    // Hotbar mirror (click to pick target hotbar slot)
    this.el.invHotbarMirror.innerHTML = "";
    for (let i = 0; i < 9; i++) {
      const s = this.player.hotbar[i];
      const div = document.createElement("div");
      div.className = "inv-slot" + (i === this.player.selectedSlot ? " selected-target" : "");
      if (s && s.id !== MC.BLOCK.AIR && (this.player.creative || s.count > 0)) {
        div.appendChild(this.cloneIcon(s.id));
        if (!this.player.creative && s.count > 1) {
          const cnt = document.createElement("span");
          cnt.className = "slot-count";
          cnt.textContent = String(s.count);
          div.appendChild(cnt);
        }
        const tip = document.createElement("span");
        tip.className = "slot-tooltip";
        tip.textContent = MC.BLOCKS[s.id].name;
        div.appendChild(tip);
      }
      div.addEventListener("click", () => {
        MC.Audio.playClick();
        this.player.selectSlot(i);
        this.renderInventoryModal();
      });
      this.el.invHotbarMirror.appendChild(div);
    }
  }

  renderChestModal() {
    this.el.chestGrid.innerHTML = "";
    const totalSlots = 18;
    for (let i = 0; i < totalSlots; i++) {
      const item = this.world.chestItems[i];
      const slot = document.createElement("div");
      slot.className = "inv-slot";

      if (item && item.id !== MC.BLOCK.AIR && item.count > 0) {
        const def = MC.BLOCKS[item.id];
        slot.appendChild(this.cloneIcon(item.id));
        if (item.count > 1) {
          const cnt = document.createElement("span");
          cnt.className = "slot-count";
          cnt.textContent = String(item.count);
          slot.appendChild(cnt);
        }
        const tip = document.createElement("span");
        tip.className = "slot-tooltip";
        tip.textContent = `${def.name} ×${item.count}`;
        slot.appendChild(tip);

        slot.addEventListener("click", () => {
          if (this.player.addItem(item.id, item.count)) {
            this.world.chestItems.splice(i, 1);
            MC.Audio.playPop();
            this.renderChestModal();
            this.renderHotbar(true);
          } else {
            this.showToast("快捷欄已滿！請先消耗或清空一格");
          }
        });
      }
      this.el.chestGrid.appendChild(slot);
    }
  }

  updateFluidTint() {
    const f = this.player.headFluid;
    this.el.screenTint.classList.toggle("hidden", !f);
    this.el.screenTint.classList.toggle("water", f === "water");
    this.el.screenTint.classList.toggle("lava", f === "lava");
  }

  updateDebug(fps) {
    this.el.debugHud.classList.toggle("hidden", !this.showDebug);
    if (!this.showDebug) return;

    const p = this.player;
    const deg = (((p.yaw * 180) / Math.PI) % 360 + 360) % 360;
    const facing = deg < 45 || deg >= 315 ? "北 (-Z)"
      : (deg < 135 ? "東 (+X)" : (deg < 225 ? "南 (+Z)" : "西 (-X)"));
    const tgt = p.target
      ? `${MC.BLOCKS[p.target.id].name} (${p.target.x}, ${p.target.y}, ${p.target.z})`
      : "無";

    this.el.debugHud.textContent =
      `Minecraft Skyblock WebGL2 | FPS: ${Math.round(fps)}\n` +
      `XYZ: ${p.x.toFixed(2)} / ${p.y.toFixed(2)} / ${p.z.toFixed(2)}\n` +
      `面向: ${facing}  狀態: ${p.flying ? "飛行" : (p.sneaking ? "潛行" : (p.sprinting ? "疾跑" : "站立"))}\n` +
      `準心方塊: ${tgt}\n` +
      `世界方塊數: ${this.world.blocks.size}  生物群系: 空島 (Skyblock)`;
  }
};
