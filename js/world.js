// Skyblock voxel world storage, island generator, fluid/cobblestone generator, sapling growth & persistence
window.MC = window.MC || {};

MC.World = class World {
  constructor() {
    this.blocks = new Map();       // "x,y,z" -> blockId
    this.fluidDepth = new Map();   // "x,y,z" -> 0 (source) .. 4 (flowing)
    this.saplingTimers = new Map();// "x,y,z" -> elapsed seconds
    this.chestItems = [];          // [{id, count}, ...]
    this.dirty = true;
    this.onCobbleGen = null;       // callback(x, y, z)
    this.onTreeGrow = null;        // callback(x, y, z)
    this.tickAccum = 0;
    this.saveKey = "mc_skyblock_save_v1";
  }

  key(x, y, z) {
    return `${x},${y},${z}`;
  }

  parseKey(k) {
    const p = k.split(",");
    return [p[0] | 0, p[1] | 0, p[2] | 0];
  }

  getBlock(x, y, z) {
    const v = this.blocks.get(this.key(x | 0, y | 0, z | 0));
    return v === undefined ? MC.BLOCK.AIR : v;
  }

  setBlock(x, y, z, id, opts = {}) {
    x |= 0; y |= 0; z |= 0;
    const k = this.key(x, y, z);
    const prev = this.blocks.get(k) || MC.BLOCK.AIR;
    if (prev === id && opts.fluidDepth === undefined) return false;

    if (id === MC.BLOCK.AIR) {
      this.blocks.delete(k);
      this.fluidDepth.delete(k);
      this.saplingTimers.delete(k);
    } else {
      this.blocks.set(k, id);
      if (id === MC.BLOCK.WATER || id === MC.BLOCK.LAVA) {
        this.fluidDepth.set(k, opts.fluidDepth !== undefined ? opts.fluidDepth : 0);
      } else {
        this.fluidDepth.delete(k);
      }
      if (id === MC.BLOCK.OAK_SAPLING) {
        this.saplingTimers.set(k, 0);
      } else {
        this.saplingTimers.delete(k);
      }
    }

    if (!opts.silent) this.dirty = true;
    return true;
  }

  isSolid(x, y, z) {
    const id = this.getBlock(x, y, z);
    const def = MC.BLOCKS[id];
    return !!(def && def.solid);
  }

  isOpaque(x, y, z) {
    const id = this.getBlock(x, y, z);
    const def = MC.BLOCKS[id];
    return !!(def && def.opaque);
  }

  generateClassicSkyblock() {
    this.blocks.clear();
    this.fluidDepth.clear();
    this.saplingTimers.clear();
    const B = MC.BLOCK;

    // Classic L-shaped Skyblock island (6x6 minus 3x3 corner, 3 layers deep: y = 0..2)
    for (let x = 0; x < 6; x++) {
      for (let z = 0; z < 6; z++) {
        if (x >= 3 && z >= 3) continue; // Classic Skyblock L cutout
        this.setBlock(x, 2, z, B.GRASS, { silent: true });
        this.setBlock(x, 1, z, B.DIRT, { silent: true });
        this.setBlock(x, 0, z, B.DIRT, { silent: true });
      }
    }

    // Iconic bedrock block at bottom center of main 3x3 + a couple of hidden sand/stone accents
    this.setBlock(1, 0, 1, B.BEDROCK, { silent: true });
    this.setBlock(1, 1, 1, B.SAND, { silent: true });
    this.setBlock(2, 0, 1, B.STONE, { silent: true });
    this.setBlock(1, 0, 2, B.STONE, { silent: true });

    // Classic Oak Tree on the right wing (4, 3, 1)
    this.growOakTree(4, 3, 1, true);

    // Classic Starter Chest facing player spawn
    this.setBlock(1, 3, 4, B.CHEST, { silent: true });

    // Subtle natural Minecraft grass & flowers on top
    this.setBlock(0, 3, 2, B.TALL_GRASS, { silent: true });
    this.setBlock(2, 3, 3, B.TALL_GRASS, { silent: true });
    this.setBlock(0, 3, 4, B.POPPY, { silent: true });
    this.setBlock(2, 3, 0, B.DANDELION, { silent: true });

    // Classic Skyblock starter chest loot (ready for cobblestone generator & building)
    this.chestItems = [
      { id: B.ICE, count: 2 },
      { id: B.LAVA, count: 1 },
      { id: B.WATER, count: 2 },
      { id: B.OAK_SAPLING, count: 2 },
      { id: B.COBBLESTONE, count: 16 },
      { id: B.OAK_PLANKS, count: 16 },
      { id: B.DIRT, count: 16 },
      { id: B.SAND, count: 8 },
      { id: B.GLASS, count: 8 },
      { id: B.TORCH, count: 8 },
      { id: B.CRAFTING_TABLE, count: 1 },
      { id: B.GLOWSTONE, count: 4 }
    ];

    this.dirty = true;
  }

  growOakTree(tx, ty, tz, silent = false) {
    const B = MC.BLOCK;
    const height = 5;
    // Trunk
    for (let dy = 0; dy < height; dy++) {
      this.setBlock(tx, ty + dy, tz, B.OAK_LOG, { silent: true });
    }
    // Lower canopy (5x5 at y+2, y+3)
    for (let dy = 2; dy <= 3; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          if (dx === 0 && dz === 0 && dy < height) continue;
          const isCorner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
          if (isCorner && (dy === 3 || (dx === 2 && dz === 2))) continue;
          if (this.getBlock(tx + dx, ty + dy, tz + dz) === B.AIR) {
            this.setBlock(tx + dx, ty + dy, tz + dz, B.OAK_LEAVES, { silent: true });
          }
        }
      }
    }
    // Upper canopy (3x3 at y+4)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (dx === 0 && dz === 0) continue;
        if (Math.abs(dx) === 1 && Math.abs(dz) === 1 && dx === dz) continue;
        if (this.getBlock(tx + dx, ty + 4, tz + dz) === B.AIR) {
          this.setBlock(tx + dx, ty + 4, tz + dz, B.OAK_LEAVES, { silent: true });
        }
      }
    }
    // Crown cross at y+5
    const crown = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dz] of crown) {
      if (this.getBlock(tx + dx, ty + 5, tz + dz) === B.AIR) {
        this.setBlock(tx + dx, ty + 5, tz + dz, B.OAK_LEAVES, { silent: true });
      }
    }
    if (!silent) {
      this.dirty = true;
      if (this.onTreeGrow) this.onTreeGrow(tx, ty, tz);
    }
  }

  // Periodic world simulation: water/lava flow, cobblestone generator, sapling growth
  tick(dt) {
    this.tickAccum += dt;
    if (this.tickAccum < 0.35) return;
    const stepDt = this.tickAccum;
    this.tickAccum = 0;

    const B = MC.BLOCK;
    const dirs4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const changes = [];

    // 1. Fluid flow & Cobblestone Generator
    for (const [k, depth] of this.fluidDepth.entries()) {
      const id = this.blocks.get(k);
      if (id !== B.WATER && id !== B.LAVA) continue;
      const [x, y, z] = this.parseKey(k);
      const maxSpread = id === B.WATER ? 4 : 2;
      const otherFluid = id === B.WATER ? B.LAVA : B.WATER;

      // Check cobblestone reaction with horizontal neighbors
      let reacted = false;
      for (const [dx, dz] of dirs4) {
        const nid = this.getBlock(x + dx, y, z + dz);
        if (nid === otherFluid) {
          const nDepth = this.fluidDepth.get(this.key(x + dx, y, z + dz)) || 0;
          // Preserve lava source (depth 0) so classic Skyblock cobble gen never breaks!
          if (id === B.LAVA && depth > 0) {
            changes.push({ x, y, z, id: B.COBBLESTONE, cobble: true });
            reacted = true;
            break;
          } else if (id === B.WATER && depth > 0) {
            changes.push({ x, y, z, id: B.COBBLESTONE, cobble: true });
            reacted = true;
            break;
          } else if (id === B.WATER && depth === 0 && nDepth > 0) {
            changes.push({ x: x + dx, y, z: z + dz, id: B.COBBLESTONE, cobble: true });
            reacted = true;
            break;
          }
        }
      }
      if (reacted) continue;

      // Remove orphaned flowing fluid if no feeding neighbor/above exists
      if (depth > 0) {
        const above = this.getBlock(x, y + 1, z);
        let supported = (above === id);
        if (!supported) {
          for (const [dx, dz] of dirs4) {
            const nk = this.key(x + dx, y, z + dz);
            if (this.blocks.get(nk) === id && (this.fluidDepth.get(nk) || 0) < depth) {
              supported = true;
              break;
            }
          }
        }
        if (!supported) {
          changes.push({ x, y, z, id: B.AIR });
          continue;
        }
      }

      // Flow downward (capped at y = -10 so void doesn't lag)
      if (y > -10) {
        const below = this.getBlock(x, y - 1, z);
        if (below === B.AIR) {
          changes.push({ x, y: y - 1, z, id, fluidDepth: 1 });
          continue;
        } else if (below === otherFluid) {
          const bDepth = this.fluidDepth.get(this.key(x, y - 1, z)) || 0;
          if (bDepth > 0) {
            changes.push({ x, y: y - 1, z, id: B.COBBLESTONE, cobble: true });
          }
          continue;
        }
      }

      // Flow horizontally if supported underneath and within spread distance
      if (depth < maxSpread && this.isSolid(x, y - 1, z)) {
        for (const [dx, dz] of dirs4) {
          const nx = x + dx, nz = z + dz;
          const nid = this.getBlock(nx, y, nz);
          if (nid === B.AIR) {
            changes.push({ x: nx, y, z: nz, id, fluidDepth: depth + 1 });
          }
        }
      }
    }

    for (const c of changes) {
      this.setBlock(c.x, c.y, c.z, c.id, { fluidDepth: c.fluidDepth });
      if (c.cobble && this.onCobbleGen) {
        this.onCobbleGen(c.x, c.y, c.z);
      }
    }

    // 2. Oak Sapling growth (~14s on grass/dirt)
    for (const [k, elapsed] of this.saplingTimers.entries()) {
      if (this.blocks.get(k) !== B.OAK_SAPLING) {
        this.saplingTimers.delete(k);
        continue;
      }
      const nextT = elapsed + stepDt;
      if (nextT >= 14) {
        const [x, y, z] = this.parseKey(k);
        const under = this.getBlock(x, y - 1, z);
        if (under === B.GRASS || under === B.DIRT) {
          this.saplingTimers.delete(k);
          this.growOakTree(x, y, z, false);
        }
      } else {
        this.saplingTimers.set(k, nextT);
      }
    }
  }

  serialize(playerState) {
    const blocksArr = [];
    for (const [k, id] of this.blocks.entries()) {
      const [x, y, z] = this.parseKey(k);
      const fd = this.fluidDepth.has(k) ? this.fluidDepth.get(k) : undefined;
      blocksArr.push(fd !== undefined ? [x, y, z, id, fd] : [x, y, z, id]);
    }
    return JSON.stringify({
      v: 1,
      blocks: blocksArr,
      chest: this.chestItems,
      player: playerState || null
    });
  }

  save(playerState) {
    try {
      localStorage.setItem(this.saveKey, this.serialize(playerState));
      return true;
    } catch (e) {
      return false;
    }
  }

  load() {
    try {
      const raw = localStorage.getItem(this.saveKey);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.blocks) || data.blocks.length === 0) return null;

      this.blocks.clear();
      this.fluidDepth.clear();
      this.saplingTimers.clear();

      for (const entry of data.blocks) {
        const [x, y, z, id, fd] = entry;
        this.setBlock(x, y, z, id, { silent: true, fluidDepth: fd });
      }
      if (Array.isArray(data.chest)) {
        this.chestItems = data.chest;
      }
      this.dirty = true;
      return data.player || null;
    } catch (e) {
      return null;
    }
  }

  clearSave() {
    try { localStorage.removeItem(this.saveKey); } catch (e) {}
  }
};
