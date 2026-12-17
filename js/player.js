// Minecraft-accurate first-person player controller, physics, sneak edge-guard, mining & building
window.MC = window.MC || {};

MC.Player = class Player {
  constructor(world) {
    this.world = world;
    this.x = 1.5;
    this.y = 3.05;
    this.z = 1.5;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;

    // Framing the classic Skyblock island: oak tree on left-center, chest on right-center
    this.yaw = 2.22;
    this.pitch = -0.18;

    this.width = 0.6;
    this.height = 1.8;
    this.eyeHeight = 1.62;
    this.curEyeHeight = 1.62;

    this.onGround = false;
    this.inWater = false;
    this.inLava = false;
    this.sneaking = false;
    this.sprinting = false;
    this.creative = false;
    this.flying = false;

    this.health = 20;
    this.hunger = 20;

    this.fov = 72;
    this.walkBob = 0;
    this.bobAmount = 0;
    this.stepDist = 0;

    // Input state
    this.keys = {};
    this.mouseLeft = false;
    this.mouseRight = false;
    this.lastSpaceTime = 0;
    this.lastWTime = 0;

    // Interaction state
    this.target = null;
    this.miningKey = null;
    this.miningProgress = 0;
    this.mineHitSoundTimer = 0;
    this.creativeBreakCooldown = 0;
    this.placeCooldown = 0;
    this.swingAnim = 0;

    // 9-slot Hotbar
    this.selectedSlot = 0;
    this.hotbar = this.createDefaultHotbar();

    // Callbacks
    this.onHotbarChange = null;
    this.onToast = null;
    this.onOpenChest = null;
    this.onOpenCraft = null;
    this.onBreakBlock = null;
    this.onWorldMutate = null;
  }

  createDefaultHotbar() {
    const B = MC.BLOCK;
    return [
      { id: B.GRASS, count: 16 },
      { id: B.DIRT, count: 32 },
      { id: B.COBBLESTONE, count: 32 },
      { id: B.OAK_PLANKS, count: 32 },
      { id: B.OAK_LOG, count: 8 },
      { id: B.GLASS, count: 16 },
      { id: B.TORCH, count: 16 },
      { id: B.WATER, count: 2 },
      { id: B.LAVA, count: 1 }
    ];
  }

  resetSpawn() {
    let sy = 3;
    for (let y = 16; y >= 0; y--) {
      if (this.world.isSolid(1, y, 1)) {
        sy = y + 1.05;
        break;
      }
    }
    this.x = 1.5;
    this.y = sy;
    this.z = 1.5;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = 2.22;
    this.pitch = -0.18;
    this.flying = false;
  }

  getEyePos() {
    return [this.x, this.y + this.curEyeHeight, this.z];
  }

  getLookDir() {
    const cp = Math.cos(this.pitch);
    return [
      Math.sin(this.yaw) * cp,
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * cp
    ];
  }

  getSelectedSlot() {
    return this.hotbar[this.selectedSlot];
  }

  selectSlot(idx) {
    this.selectedSlot = ((idx % 9) + 9) % 9;
    if (this.onHotbarChange) this.onHotbarChange(true);
  }

  addItem(id, count = 1) {
    if (!id || id === MC.BLOCK.AIR || count <= 0) return true;
    // Stack into existing slot first
    for (let i = 0; i < 9; i++) {
      if (this.hotbar[i].id === id && this.hotbar[i].count < 64) {
        const space = 64 - this.hotbar[i].count;
        const add = Math.min(space, count);
        this.hotbar[i].count += add;
        count -= add;
        if (count <= 0) {
          if (this.onHotbarChange) this.onHotbarChange(false);
          return true;
        }
      }
    }
    // Otherwise fill empty slot
    for (let i = 0; i < 9; i++) {
      if (this.hotbar[i].id === MC.BLOCK.AIR || this.hotbar[i].count <= 0) {
        this.hotbar[i] = { id, count: Math.min(64, count) };
        count -= this.hotbar[i].count;
        if (count <= 0) {
          if (this.onHotbarChange) this.onHotbarChange(false);
          return true;
        }
      }
    }
    if (this.onHotbarChange) this.onHotbarChange(false);
    return count <= 0;
  }

  countItem(id) {
    if (this.creative) return 999;
    let total = 0;
    for (const s of this.hotbar) {
      if (s.id === id) total += s.count;
    }
    return total;
  }

  consumeItem(id, count) {
    if (this.creative) return true;
    if (this.countItem(id) < count) return false;
    let rem = count;
    for (let i = 0; i < 9 && rem > 0; i++) {
      if (this.hotbar[i].id === id) {
        const take = Math.min(this.hotbar[i].count, rem);
        this.hotbar[i].count -= take;
        rem -= take;
        if (this.hotbar[i].count <= 0) {
          this.hotbar[i] = { id: MC.BLOCK.AIR, count: 0 };
        }
      }
    }
    if (this.onHotbarChange) this.onHotbarChange(false);
    return true;
  }

  onKeyDown(code) {
    const wasDown = !!this.keys[code];
    this.keys[code] = true;

    const now = performance.now();
    if (code === "Space" && !wasDown && this.creative) {
      if (now - this.lastSpaceTime < 300) {
        this.flying = !this.flying;
        this.vy = 0;
        if (this.onToast) this.onToast(this.flying ? "飛行模式：開啟（Space 上升 / Shift 下降）" : "飛行模式：關閉");
      }
      this.lastSpaceTime = now;
    }
    if (code === "KeyW" && !wasDown) {
      if (now - this.lastWTime < 280) this.sprinting = true;
      this.lastWTime = now;
    }
    if (code.startsWith("Digit")) {
      const n = parseInt(code.slice(5), 10);
      if (n >= 1 && n <= 9) this.selectSlot(n - 1);
    }
  }

  onKeyUp(code) {
    this.keys[code] = false;
    if (code === "KeyW") this.sprinting = false;
  }

  clearInputs() {
    this.keys = {};
    this.mouseLeft = false;
    this.mouseRight = false;
    this.sprinting = false;
    this.miningProgress = 0;
  }

  onMouseMove(dx, dy) {
    const sens = 0.0022;
    this.yaw += dx * sens;
    this.pitch = MC.clamp(this.pitch - dy * sens, -1.55, 1.55);
  }

  // AABB collision check against solid world voxels
  collidesAt(px, py, pz) {
    const hw = this.width * 0.5;
    const minX = Math.floor(px - hw);
    const maxX = Math.floor(px + hw - 0.0001);
    const minY = Math.floor(py);
    const maxY = Math.floor(py + this.height - 0.0001);
    const minZ = Math.floor(pz - hw);
    const maxZ = Math.floor(pz + hw - 0.0001);

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (this.world.isSolid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  // Check if standing over at least one solid block (used for Minecraft Shift sneak edge-guard!)
  hasGroundSupport(px, py, pz) {
    const hw = this.width * 0.5;
    const checkY = Math.floor(py - 0.08);
    const minX = Math.floor(px - hw);
    const maxX = Math.floor(px + hw - 0.0001);
    const minZ = Math.floor(pz - hw);
    const maxZ = Math.floor(pz + hw - 0.0001);
    for (let x = minX; x <= maxX; x++) {
      for (let z = minZ; z <= maxZ; z++) {
        if (this.world.isSolid(x, checkY, z)) return true;
      }
    }
    return false;
  }

  overlapsBlock(bx, by, bz) {
    const hw = this.width * 0.5;
    return (
      this.x + hw > bx && this.x - hw < bx + 1 &&
      this.y + this.height > by && this.y < by + 1 &&
      this.z + hw > bz && this.z - hw < bz + 1
    );
  }

  triggerSwing() {
    this.swingAnim = 1.0;
  }

  pickBlock() {
    if (!this.target) return;
    const id = this.target.id;
    const def = MC.BLOCKS[id];
    if (!def || id === MC.BLOCK.AIR) return;

    // Look in hotbar first
    for (let i = 0; i < 9; i++) {
      if (this.hotbar[i].id === id && (this.creative || this.hotbar[i].count > 0)) {
        this.selectSlot(i);
        MC.Audio.playClick();
        return;
      }
    }
    // In creative mode, replace current slot
    if (this.creative) {
      this.hotbar[this.selectedSlot] = { id, count: 64 };
      if (this.onHotbarChange) this.onHotbarChange(true);
      MC.Audio.playPop();
    }
  }

  tryPlaceOrInteract() {
    if (!this.target) return;
    const t = this.target;
    const hitDef = MC.BLOCKS[t.id];

    // Right-click Chest or Crafting Table when not sneaking
    if (!this.sneaking && hitDef && hitDef.interactable) {
      if (hitDef.interactable === "chest" && this.onOpenChest) {
        this.onOpenChest();
        return;
      }
      if (hitDef.interactable === "craft" && this.onOpenCraft) {
        this.onOpenCraft();
        return;
      }
    }

    const slot = this.getSelectedSlot();
    if (!slot || slot.id === MC.BLOCK.AIR || (!this.creative && slot.count <= 0)) return;

    const placeId = slot.id;
    const placeDef = MC.BLOCKS[placeId];
    if (!placeDef) return;

    // Replace non-solid plants if clicking directly on them, otherwise place adjacent
    let px = t.x + t.nx;
    let py = t.y + t.ny;
    let pz = t.z + t.nz;
    if (t.id === MC.BLOCK.TALL_GRASS) {
      px = t.x; py = t.y; pz = t.z;
    }

    const existing = this.world.getBlock(px, py, pz);
    if (existing !== MC.BLOCK.AIR && existing !== MC.BLOCK.WATER && existing !== MC.BLOCK.LAVA && existing !== MC.BLOCK.TALL_GRASS) {
      return;
    }

    // Prevent placing solid blocks inside player body
    if (placeDef.solid && this.overlapsBlock(px, py, pz)) {
      return;
    }

    // Saplings & flowers need grass/dirt underneath
    if (placeDef.cross && placeId !== MC.BLOCK.TORCH) {
      const under = this.world.getBlock(px, py - 1, pz);
      if (under !== MC.BLOCK.GRASS && under !== MC.BLOCK.DIRT) {
        if (this.onToast) this.onToast("植物只能種在草地或泥土上！");
        return;
      }
    }

    this.world.setBlock(px, py, pz, placeId, { fluidDepth: 0 });
    MC.Audio.playBlock(placeDef.sound || "dirt", "place");
    this.triggerSwing();

    if (!this.creative) {
      slot.count--;
      if (slot.count <= 0) {
        this.hotbar[this.selectedSlot] = { id: MC.BLOCK.AIR, count: 0 };
      }
      if (this.onHotbarChange) this.onHotbarChange(false);
    }
    if (this.onWorldMutate) this.onWorldMutate();
  }

  finishBreakBlock(t) {
    const def = MC.BLOCKS[t.id];
    if (!def) return;
    if (def.unbreakable && !this.creative) return;

    // Ice melts into Water when broken in Survival if supported underneath!
    if (def.turnsToWater && !this.creative && this.world.isSolid(t.x, t.y - 1, t.z)) {
      this.world.setBlock(t.x, t.y, t.z, MC.BLOCK.WATER, { fluidDepth: 0 });
    } else {
      this.world.setBlock(t.x, t.y, t.z, MC.BLOCK.AIR);
    }

    MC.Audio.playBlock(def.sound || "dirt", "break");
    this.triggerSwing();
    if (this.onBreakBlock) this.onBreakBlock(t.x, t.y, t.z, t.id);

    if (!this.creative) {
      if (def.drop && !def.turnsToWater) {
        this.addItem(def.drop, 1);
      }
      if (def.saplingChance && Math.random() < def.saplingChance) {
        this.addItem(MC.BLOCK.OAK_SAPLING, 1);
        MC.Audio.playPop();
        if (this.onToast) this.onToast("獲得 橡木樹苗！種在草地上會長出新橡樹");
      }
    }
    if (this.onWorldMutate) this.onWorldMutate();
  }

  update(dt, isPlaying) {
    // Decay arm swing smoothly
    if (this.swingAnim > 0) {
      this.swingAnim = Math.max(0, this.swingAnim - dt * 4.8);
    }

    // Check fluid state at feet & head
    const footBlock = this.world.getBlock(Math.floor(this.x), Math.floor(this.y + 0.2), Math.floor(this.z));
    const headBlock = this.world.getBlock(Math.floor(this.x), Math.floor(this.y + this.curEyeHeight), Math.floor(this.z));
    this.inWater = (footBlock === MC.BLOCK.WATER || headBlock === MC.BLOCK.WATER);
    this.inLava = (footBlock === MC.BLOCK.LAVA || headBlock === MC.BLOCK.LAVA);
    this.headFluid = headBlock === MC.BLOCK.WATER ? "water" : (headBlock === MC.BLOCK.LAVA ? "lava" : null);

    // Sneaking & Sprinting
    this.sneaking = isPlaying && !!(this.keys["ShiftLeft"] || this.keys["ShiftRight"]);
    const movingForward = isPlaying && !!this.keys["KeyW"];
    if (isPlaying && (this.keys["ControlLeft"] || this.keys["ControlRight"]) && movingForward && !this.sneaking) {
      this.sprinting = true;
    }
    if (!movingForward || this.sneaking) this.sprinting = false;

    // Smooth crouch eye height & sprint FOV kick
    const targetEye = (this.sneaking && !this.flying) ? 1.27 : 1.62;
    this.curEyeHeight += (targetEye - this.curEyeHeight) * Math.min(1, dt * 16);
    const targetFov = this.sprinting ? 80 : (this.flying ? 76 : 72);
    this.fov += (targetFov - this.fov) * Math.min(1, dt * 10);

    // Horizontal wish direction
    let moveF = 0, moveR = 0;
    if (isPlaying) {
      if (this.keys["KeyW"]) moveF += 1;
      if (this.keys["KeyS"]) moveF -= 1;
      if (this.keys["KeyD"]) moveR += 1;
      if (this.keys["KeyA"]) moveR -= 1;
    }
    const len = Math.hypot(moveF, moveR);
    if (len > 0) { moveF /= len; moveR /= len; }

    const fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const rx = Math.cos(this.yaw), rz = Math.sin(this.yaw);
    const wishX = fx * moveF + rx * moveR;
    const wishZ = fz * moveF + rz * moveR;

    const baseSpeed = this.flying ? 9.5 : (this.sneaking ? 1.55 : (this.sprinting ? 5.65 : 4.35));
    const accel = this.onGround || this.flying ? 18 : 6.5;

    this.vx += (wishX * baseSpeed - this.vx) * Math.min(1, dt * accel);
    this.vz += (wishZ * baseSpeed - this.vz) * Math.min(1, dt * accel);

    // Vertical physics
    if (this.flying) {
      let targetVy = 0;
      if (isPlaying && this.keys["Space"]) targetVy += 7.5;
      if (isPlaying && (this.keys["ShiftLeft"] || this.keys["ShiftRight"])) targetVy -= 7.5;
      this.vy += (targetVy - this.vy) * Math.min(1, dt * 12);
    } else if (this.inWater || this.inLava) {
      this.vy -= 9.5 * dt;
      if (isPlaying && this.keys["Space"]) this.vy = Math.min(4.2, this.vy + 18 * dt);
      this.vy = MC.clamp(this.vy, -3.5, 4.5);
    } else {
      this.vy -= 28.0 * dt;
      if (isPlaying && this.keys["Space"] && this.onGround) {
        this.vy = 8.55;
        this.onGround = false;
      }
      if (this.vy < -40) this.vy = -40;
    }

    // Move X with collision & Minecraft Sneak Edge Protection
    const nextX = this.x + this.vx * dt;
    if (this.collidesAt(nextX, this.y, this.z)) {
      this.vx = 0;
    } else if (this.onGround && this.sneaking && !this.flying && !this.hasGroundSupport(nextX, this.y, this.z)) {
      this.vx = 0;
    } else {
      this.x = nextX;
    }

    // Move Z with collision & Minecraft Sneak Edge Protection
    const nextZ = this.z + this.vz * dt;
    if (this.collidesAt(this.x, this.y, nextZ)) {
      this.vz = 0;
    } else if (this.onGround && this.sneaking && !this.flying && !this.hasGroundSupport(this.x, this.y, nextZ)) {
      this.vz = 0;
    } else {
      this.z = nextZ;
    }

    // Move Y with floor/ceiling collision
    const nextY = this.y + this.vy * dt;
    if (this.collidesAt(this.x, nextY, this.z)) {
      if (this.vy < 0) {
        this.y = Math.floor(nextY) + 1.0001;
        this.onGround = true;
        if (this.flying) this.flying = false;
      } else {
        this.y = Math.floor(nextY + this.height) - this.height - 0.0001;
      }
      this.vy = 0;
    } else {
      this.y = nextY;
      this.onGround = false;
    }

    // Walk bob & footstep audio
    const horizSpeed = Math.hypot(this.vx, this.vz);
    if (this.onGround && horizSpeed > 0.35 && !this.flying) {
      this.walkBob += horizSpeed * dt * 2.3;
      this.bobAmount += (1 - this.bobAmount) * Math.min(1, dt * 10);
      this.stepDist += horizSpeed * dt;
      if (this.stepDist > 1.85) {
        this.stepDist = 0;
        const underId = this.world.getBlock(Math.floor(this.x), Math.floor(this.y - 0.1), Math.floor(this.z));
        const udef = MC.BLOCKS[underId];
        if (udef && udef.sound) MC.Audio.playBlock(udef.sound, "step");
      }
    } else {
      this.bobAmount += (0 - this.bobAmount) * Math.min(1, dt * 10);
    }

    // Void safety respawn
    if (this.y < -18) {
      this.resetSpawn();
      if (this.onToast) this.onToast("掉入虛空！已自動傳送回空島重生點");
    }

    // Raycast targeted block (5.0 blocks reach)
    const eye = this.getEyePos();
    const dir = this.getLookDir();
    this.target = MC.raycastVoxel(this.world, eye[0], eye[1], eye[2], dir[0], dir[1], dir[2], 5.2);

    // Mining & Placement handling
    if (this.creativeBreakCooldown > 0) this.creativeBreakCooldown -= dt;
    if (this.placeCooldown > 0) this.placeCooldown -= dt;

    if (isPlaying && this.mouseLeft && this.target) {
      const t = this.target;
      const def = MC.BLOCKS[t.id];
      const tk = `${t.x},${t.y},${t.z}`;

      if (this.creative) {
        this.miningProgress = 0;
        if (this.creativeBreakCooldown <= 0) {
          this.finishBreakBlock(t);
          this.creativeBreakCooldown = 0.22;
        }
      } else if (def && !def.unbreakable) {
        if (this.miningKey !== tk) {
          this.miningKey = tk;
          this.miningProgress = 0;
        }
        const breakTime = Math.max(0.06, def.breakTime || 0.5);
        this.miningProgress += dt / breakTime;
        this.mineHitSoundTimer -= dt;
        if (this.mineHitSoundTimer <= 0) {
          MC.Audio.playBlock(def.sound || "dirt", "hit");
          this.triggerSwing();
          this.mineHitSoundTimer = 0.22;
        }
        if (this.miningProgress >= 1.0) {
          this.finishBreakBlock(t);
          this.miningProgress = 0;
          this.miningKey = null;
        }
      } else {
        this.miningProgress = 0;
      }
    } else {
      this.miningProgress = 0;
      this.miningKey = null;
      this.mineHitSoundTimer = 0;
    }

    if (isPlaying && this.mouseRight && this.placeCooldown <= 0) {
      this.tryPlaceOrInteract();
      this.placeCooldown = 0.23;
    }
  }

  serialize() {
    return {
      x: this.x, y: this.y, z: this.z,
      yaw: this.yaw, pitch: this.pitch,
      creative: this.creative,
      selectedSlot: this.selectedSlot,
      hotbar: this.hotbar
    };
  }

  restore(data) {
    if (!data) return;
    if (typeof data.x === "number") this.x = data.x;
    if (typeof data.y === "number") this.y = data.y;
    if (typeof data.z === "number") this.z = data.z;
    if (typeof data.yaw === "number") this.yaw = data.yaw;
    if (typeof data.pitch === "number") this.pitch = data.pitch;
    if (typeof data.creative === "boolean") this.creative = data.creative;
    if (typeof data.selectedSlot === "number") this.selectedSlot = data.selectedSlot;
    if (Array.isArray(data.hotbar) && data.hotbar.length === 9) {
      this.hotbar = data.hotbar;
    }
  }
};
