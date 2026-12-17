// Procedural 16x16 Minecraft-style pixel art texture atlas & isometric icons
window.MC = window.MC || {};

MC.Textures = (function() {
  const TILE_SIZE = 16;
  const ATLAS_TILES = 16; // 16x16 grid = 256x256
  const ATLAS_SIZE = TILE_SIZE * ATLAS_TILES;

  let atlasCanvas = null;
  let atlasCtx = null;
  const iconCache = new Map();

  // Deterministic PRNG for crisp repeatable pixel art
  function rng(seed) {
    let s = seed >>> 0;
    return function() {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function drawTile(tileIdx, fn) {
    const tx = (tileIdx % ATLAS_TILES) * TILE_SIZE;
    const ty = Math.floor(tileIdx / ATLAS_TILES) * TILE_SIZE;
    const img = atlasCtx.createImageData(TILE_SIZE, TILE_SIZE);
    const data = img.data;

    function px(x, y, r, g, b, a = 255) {
      if (x < 0 || x >= 16 || y < 0 || y >= 16) return;
      const i = (y * 16 + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = a;
    }

    function pxHex(x, y, hex, a = 255) {
      const [r, g, b] = hexToRgb(hex);
      px(x, y, r, g, b, a);
    }

    fn(px, pxHex);
    atlasCtx.putImageData(img, tx, ty);
  }

  function fillNoise(pxHex, palette, rand) {
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const c = palette[Math.floor(rand() * palette.length)];
        pxHex(x, y, c);
      }
    }
  }

  function buildAtlas() {
    atlasCanvas = document.createElement("canvas");
    atlasCanvas.width = ATLAS_SIZE;
    atlasCanvas.height = ATLAS_SIZE;
    atlasCtx = atlasCanvas.getContext("2d");
    atlasCtx.clearRect(0, 0, ATLAS_SIZE, ATLAS_SIZE);

    const T = MC.TILE;

    // 0: Grass Top (Minecraft plains green)
    drawTile(T.GRASS_TOP, (px, pxHex) => {
      const r = rng(101);
      const pal = ["#6cb043", "#64a53d", "#74b84b", "#5c9b37", "#7cc252", "#69ac41"];
      fillNoise(pxHex, pal, r);
    });

    // 2: Dirt (classic speckled warm brown)
    const dirtPal = ["#866043", "#7c563a", "#91694a", "#724e34", "#9b7251", "#68472e", "#815c40"];
    drawTile(T.DIRT, (px, pxHex) => {
      const r = rng(202);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const v = r();
          if (v < 0.04) pxHex(x, y, "#9e9891"); // tiny stone pebble
          else pxHex(x, y, dirtPal[Math.floor(r() * dirtPal.length)]);
        }
      }
    });

    // 1: Grass Side (dirt with overhanging jagged green grass lip)
    drawTile(T.GRASS_SIDE, (px, pxHex) => {
      const r = rng(202);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const v = r();
          if (v < 0.04) pxHex(x, y, "#9e9891");
          else pxHex(x, y, dirtPal[Math.floor(r() * dirtPal.length)]);
        }
      }
      const gPal = ["#6cb043", "#77bc4e", "#5d9c38", "#65a73e"];
      const edge = [3, 4, 3, 2, 4, 5, 3, 4, 2, 3, 5, 4, 3, 4, 3, 2];
      const rg = rng(303);
      for (let x = 0; x < 16; x++) {
        const h = edge[x];
        for (let y = 0; y < h; y++) {
          pxHex(x, y, gPal[Math.floor(rg() * gPal.length)]);
        }
        // Dark shadow pixel directly under grass fringe
        if (h < 16) pxHex(x, h, "#5a3d27");
      }
    });

    // 3: Stone (horizontal mottled gray)
    drawTile(T.STONE, (px, pxHex) => {
      const r = rng(404);
      const pal = ["#7d7d7d", "#848484", "#747474", "#8e8e8e", "#6e6e6e", "#797979"];
      for (let y = 0; y < 16; y++) {
        let cur = pal[Math.floor(r() * pal.length)];
        for (let x = 0; x < 16; x++) {
          if (r() < 0.65) cur = pal[Math.floor(r() * pal.length)];
          pxHex(x, y, cur);
        }
      }
    });

    // 4: Cobblestone (iconic jagged interlocking stones)
    drawTile(T.COBBLESTONE, (px, pxHex) => {
      const r = rng(505);
      const stones = [
        [0,0,7,4], [8,0,15,5], [0,5,5,9], [6,5,12,9], [13,6,15,10],
        [0,10,8,15], [9,10,15,15]
      ];
      fillNoise(pxHex, ["#525252", "#4b4b4b", "#5c5c5c"], r);
      const light = ["#969696", "#8c8c8c", "#a0a0a0"];
      const mid = ["#7a7a7a", "#717171", "#828282"];
      const dark = ["#5f5f5f", "#565656"];
      for (const [x0, y0, x1, y1] of stones) {
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const onBorder = (x === x0 || y === y0 || x === x1 || y === y1);
            if (x === x1 || y === y1) {
              pxHex(x, y, "#4a4a4a");
            } else if (x === x0 || y === y0) {
              pxHex(x, y, light[Math.floor(r() * light.length)]);
            } else if (!onBorder) {
              const p = r() < 0.25 ? dark : mid;
              pxHex(x, y, p[Math.floor(r() * p.length)]);
            }
          }
        }
      }
    });

    // 5: Bedrock (high contrast chaotic gray/black)
    drawTile(T.BEDROCK, (px, pxHex) => {
      const r = rng(606);
      const pal = ["#222222", "#3a3a3a", "#585858", "#747474", "#1b1b1b", "#494949", "#8c8c8c"];
      fillNoise(pxHex, pal, r);
      for (let i = 0; i < 24; i++) {
        const x = Math.floor(r() * 15);
        const y = Math.floor(r() * 15);
        const c = r() < 0.5 ? "#181818" : "#808080";
        pxHex(x, y, c); pxHex(x + 1, y, c);
      }
    });

    // 6: Oak Log Side (vertical bark streaks)
    drawTile(T.OAK_LOG_SIDE, (px, pxHex) => {
      const r = rng(707);
      const cols = ["#5a462c", "#6c5535", "#4c3b24", "#765e3b", "#644e30"];
      for (let x = 0; x < 16; x++) {
        const base = cols[x % cols.length];
        for (let y = 0; y < 16; y++) {
          const v = r();
          if (v < 0.22) pxHex(x, y, "#44341e");
          else if (v < 0.4) pxHex(x, y, "#7c643f");
          else pxHex(x, y, base);
        }
      }
    });

    // 7: Oak Log Top (concentric rings + outer bark)
    drawTile(T.OAK_LOG_TOP, (px, pxHex) => {
      const r = rng(708);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
          if (d >= 6.5) {
            pxHex(x, y, r() < 0.5 ? "#57432a" : "#4a3822");
          } else if (Math.floor(d) % 2 === 0) {
            pxHex(x, y, r() < 0.5 ? "#b69560" : "#aa8954");
          } else {
            pxHex(x, y, r() < 0.5 ? "#957546" : "#886a3d");
          }
        }
      }
    });

    // 8: Oak Planks (4 horizontal boards with staggered joints)
    drawTile(T.OAK_PLANKS, (px, pxHex) => {
      const r = rng(808);
      const pal = ["#b8945f", "#af8b56", "#c19d67", "#a5814e"];
      const joints = [7, 13, 4, 11];
      for (let y = 0; y < 16; y++) {
        const board = Math.floor(y / 4);
        const rowInBoard = y % 4;
        for (let x = 0; x < 16; x++) {
          if (rowInBoard === 3) {
            pxHex(x, y, "#785d37");
          } else if (rowInBoard === 0) {
            pxHex(x, y, r() < 0.5 ? "#c8a56f" : "#be9a64");
          } else if (x === joints[board]) {
            pxHex(x, y, "#745934");
          } else {
            pxHex(x, y, pal[Math.floor(r() * pal.length)]);
          }
        }
      }
    });

    // 9: Oak Leaves (pixelated dense leaf canopy with cutout holes)
    drawTile(T.OAK_LEAVES, (px, pxHex) => {
      const r = rng(909);
      const pal = ["#3d7a26", "#4b8e30", "#2f641c", "#589e38", "#356e20"];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const hole = ((x + y * 3) % 5 === 0 && r() < 0.48) || r() < 0.14;
          if (hole) {
            px(x, y, 0, 0, 0, 0);
          } else {
            pxHex(x, y, pal[Math.floor(r() * pal.length)], 255);
          }
        }
      }
    });

    // 10: Sand
    drawTile(T.SAND, (px, pxHex) => {
      const r = rng(1010);
      const pal = ["#dfd4a0", "#d8cb94", "#e6dca9", "#cfc188", "#e2d7a4"];
      fillNoise(pxHex, pal, r);
    });

    // 11: Glass (transparent with crisp frosty border + diagonal gleam)
    drawTile(T.GLASS, (px, pxHex) => {
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const border = x === 0 || x === 15 || y === 0 || y === 15;
          const inner = x === 1 || x === 14 || y === 1 || y === 14;
          if (border) {
            pxHex(x, y, "#b4d5dc", 230);
          } else if (inner) {
            pxHex(x, y, "#d9eff4", 150);
          } else if ((x === 3 && y === 4) || (x === 4 && y === 3) || (x === 5 && y === 2) ||
                     (x === 11 && y === 12) || (x === 12 && y === 11)) {
            pxHex(x, y, "#ffffff", 210);
          } else {
            px(x, y, 210, 240, 248, 36);
          }
        }
      }
    });

    // 12: Chest Front (classic Minecraft oak chest with latch)
    drawTile(T.CHEST_FRONT, (px, pxHex) => {
      const r = rng(1212);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (x === 0 || x === 15 || y === 0 || y === 15) {
            pxHex(x, y, "#3a2710");
          } else if (x === 1 || x === 14 || y === 1 || y === 14) {
            pxHex(x, y, "#754f1d");
          } else if (y === 5) {
            pxHex(x, y, "#2e1f0d");
          } else {
            pxHex(x, y, r() < 0.5 ? "#ad782c" : "#9e6b24");
          }
        }
      }
      // Silver/gold latch
      for (let y = 4; y <= 7; y++) {
        for (let x = 7; x <= 8; x++) {
          pxHex(x, y, y === 4 ? "#e6e0c8" : (y === 7 ? "#7c7564" : "#c5bda4"));
        }
      }
    });

    // 13: Chest Side
    drawTile(T.CHEST_SIDE, (px, pxHex) => {
      const r = rng(1313);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (x === 0 || x === 15 || y === 0 || y === 15) pxHex(x, y, "#3a2710");
          else if (x === 1 || x === 14 || y === 1 || y === 14) pxHex(x, y, "#754f1d");
          else if (y === 5) pxHex(x, y, "#2e1f0d");
          else pxHex(x, y, r() < 0.5 ? "#ad782c" : "#9e6b24");
        }
      }
    });

    // 14: Chest Top
    drawTile(T.CHEST_TOP, (px, pxHex) => {
      const r = rng(1414);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (x === 0 || x === 15 || y === 0 || y === 15) pxHex(x, y, "#3a2710");
          else if (x === 1 || x === 14 || y === 1 || y === 14) pxHex(x, y, "#754f1d");
          else pxHex(x, y, r() < 0.5 ? "#b57f31" : "#a37027");
        }
      }
    });

    // 15: Crafting Table Top (3x3 crafting grid)
    drawTile(T.CRAFT_TOP, (px, pxHex) => {
      const r = rng(1515);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (x === 0 || x === 15 || y === 0 || y === 15) pxHex(x, y, "#6b4723");
          else if (x === 5 || x === 10 || y === 5 || y === 10) pxHex(x, y, "#4f3318");
          else pxHex(x, y, r() < 0.5 ? "#c5985b" : "#b88a4e");
        }
      }
    });

    // 16: Crafting Table Side
    drawTile(T.CRAFT_SIDE, (px, pxHex) => {
      const r = rng(1616);
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if (y < 3) pxHex(x, y, "#6d4924");
          else if (x === 0 || x === 15 || y === 15) pxHex(x, y, "#664522");
          else pxHex(x, y, r() < 0.5 ? "#b68c53" : "#a97e48");
        }
      }
      // Simple saw & tool icons
      for (let y = 5; y <= 12; y++) {
        pxHex(4, y, "#5a5a5a");
        pxHex(5, y, "#8a8a8a");
        pxHex(11, y, "#6e4e2a");
      }
      for (let x = 9; x <= 13; x++) { pxHex(x, 5, "#484848"); pxHex(x, 6, "#787878"); }
    });

    // 17: Bricks
    drawTile(T.BRICKS, (px, pxHex) => {
      const r = rng(1717);
      const bPal = ["#9e4c3b", "#8d4031", "#aa5442", "#964636"];
      for (let y = 0; y < 16; y++) {
        const row = Math.floor(y / 4);
        const offset = (row % 2) * 4;
        for (let x = 0; x < 16; x++) {
          if (y % 4 === 3 || (x + offset) % 8 === 7) {
            pxHex(x, y, "#c9c4ba");
          } else {
            pxHex(x, y, bPal[Math.floor(r() * bPal.length)]);
          }
        }
      }
    });

    // 18: Glowstone
    drawTile(T.GLOWSTONE, (px, pxHex) => {
      const r = rng(1818);
      const pal = ["#f7e38c", "#fffaad", "#d4a448", "#b37c2d", "#fae996", "#8c5b1e"];
      fillNoise(pxHex, pal, r);
      for (let i = 0; i < 18; i++) {
        const x = Math.floor(r() * 14) + 1;
        const y = Math.floor(r() * 14) + 1;
        pxHex(x, y, "#fffbe0");
      }
    });

    // 19: Ice (translucent frosty blue)
    drawTile(T.ICE, (px, pxHex) => {
      const r = rng(1919);
      const pal = ["#84b9f7", "#97c6fb", "#79aef0", "#a6d2ff"];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          if ((x + y === 6 || x + y === 18) && x > 1 && x < 14) {
            pxHex(x, y, "#d9efff", 220);
          } else {
            pxHex(x, y, pal[Math.floor(r() * pal.length)], 195);
          }
        }
      }
    });

    // 20: Water (vibrant translucent blue)
    drawTile(T.WATER, (px, pxHex) => {
      const r = rng(2020);
      const pal = ["#2d6cdf", "#3578eb", "#2761cf", "#4286f5", "#2c6ad8"];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const wave = ((x + y * 2) % 6 === 0) ? "#5a9cff" : pal[Math.floor(r() * pal.length)];
          pxHex(x, y, wave, 190);
        }
      }
    });

    // 21: Lava (molten magma)
    drawTile(T.LAVA, (px, pxHex) => {
      const r = rng(2121);
      const pal = ["#e85d12", "#f57d16", "#ffbe26", "#c4390c", "#ff9d1c", "#fff066"];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const bright = ((x * 3 + y * 5) % 11 === 0);
          pxHex(x, y, bright ? "#fff26b" : pal[Math.floor(r() * pal.length)], 242);
        }
      }
    });

    // 22: Tall Grass (cross sprite)
    drawTile(T.TALL_GRASS, (px, pxHex) => {
      const blades = [
        [2, 15, 2, 8], [3, 15, 4, 5], [5, 15, 6, 7], [7, 15, 7, 4],
        [9, 15, 8, 6], [11, 15, 12, 5], [13, 15, 14, 9], [6, 15, 5, 9]
      ];
      const pal = ["#4d8f2d", "#63ab3b", "#72bc47", "#3f7a23"];
      for (let i = 0; i < blades.length; i++) {
        const [x0, y0, x1, y1] = blades[i];
        const steps = y0 - y1;
        for (let s = 0; s <= steps; s++) {
          const t = s / Math.max(1, steps);
          const x = Math.round(x0 + (x1 - x0) * t);
          const y = Math.round(y0 - s);
          pxHex(x, y, pal[(i + (s > steps * 0.5 ? 2 : 0)) % pal.length], 255);
        }
      }
    });

    // 23: Poppy (red flower)
    drawTile(T.POPPY, (px, pxHex) => {
      for (let y = 8; y <= 15; y++) pxHex(7, y, "#3b7d26");
      pxHex(6, 11, "#4e9632"); pxHex(8, 12, "#4e9632");
      const petals = [[6,5],[7,5],[8,5],[5,6],[6,6],[7,6],[8,6],[9,6],[6,7],[7,7],[8,7],[7,4]];
      for (const [x, y] of petals) pxHex(x, y, (x === 7 && y === 6) ? "#401010" : "#e32424");
      pxHex(6, 5, "#ff4d4d"); pxHex(8, 5, "#ff4d4d");
    });

    // 24: Dandelion (yellow flower)
    drawTile(T.DANDELION, (px, pxHex) => {
      for (let y = 9; y <= 15; y++) pxHex(7, y, "#3e8228");
      pxHex(6, 12, "#55a039"); pxHex(8, 13, "#55a039");
      for (let y = 6; y <= 8; y++) {
        for (let x = 6; x <= 8; x++) {
          pxHex(x, y, (x === 7 && y === 7) ? "#ffcf1c" : "#fff042");
        }
      }
      pxHex(7, 5, "#fff469");
    });

    // 25: Oak Sapling
    drawTile(T.OAK_SAPLING, (px, pxHex) => {
      for (let y = 9; y <= 15; y++) { pxHex(7, y, "#6c4c29"); pxHex(8, y, "#583d20"); }
      const r = rng(2525);
      const greens = ["#3d7f26", "#4f9a33", "#60ad3f", "#2f671c"];
      for (let y = 3; y <= 10; y++) {
        for (let x = 4; x <= 11; x++) {
          const d = Math.hypot(x - 7.5, y - 6.5);
          if (d < 3.6 && r() > 0.16) {
            pxHex(x, y, greens[Math.floor(r() * greens.length)]);
          }
        }
      }
    });

    // 26: Torch
    drawTile(T.TORCH, (px, pxHex) => {
      for (let y = 6; y <= 15; y++) {
        pxHex(7, y, y === 6 ? "#553b1e" : "#805c34");
        pxHex(8, y, y === 6 ? "#422d16" : "#694a28");
      }
      pxHex(7, 5, "#ff9914"); pxHex(8, 5, "#ff7b00");
      pxHex(7, 4, "#fff066"); pxHex(8, 4, "#ffcf24");
      pxHex(7, 3, "#ffffff"); pxHex(8, 3, "#fff48c");
    });

    // 27: Stone Bricks
    drawTile(T.STONE_BRICKS, (px, pxHex) => {
      const r = rng(2727);
      const pal = ["#7f7f7f", "#878787", "#757575", "#8e8e8e"];
      for (let y = 0; y < 16; y++) {
        const half = y >= 8;
        for (let x = 0; x < 16; x++) {
          const seamH = (y === 0 || y === 8);
          const seamV = (!half && x === 0) || (half && x === 8);
          if (seamH || seamV) pxHex(x, y, "#555555");
          else if (y === 1 || y === 9) pxHex(x, y, "#9a9a9a");
          else pxHex(x, y, pal[Math.floor(r() * pal.length)]);
        }
      }
    });

    // 28: Mossy Cobblestone
    drawTile(T.MOSSY_COBBLE, (px, pxHex) => {
      const r = rng(2828);
      const pal = ["#7a7a7a", "#6e6e6e", "#898989", "#525252"];
      const moss = ["#4c7e32", "#5d963e", "#3d6926"];
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const isCrack = (x % 5 === 0 || y % 5 === 0);
          if (isCrack && r() < 0.72) {
            pxHex(x, y, moss[Math.floor(r() * moss.length)]);
          } else if (r() < 0.16) {
            pxHex(x, y, moss[Math.floor(r() * moss.length)]);
          } else {
            pxHex(x, y, pal[Math.floor(r() * pal.length)]);
          }
        }
      }
    });

    // 29: Obsidian
    drawTile(T.OBSIDIAN, (px, pxHex) => {
      const r = rng(2929);
      const pal = ["#14101d", "#1c1529", "#281e3b", "#0f0b17", "#3a2954", "#181224"];
      fillNoise(pxHex, pal, r);
    });

    // 32..41: 10 Mining Crack Stages
    const crackPaths = [
      [[8,8],[7,8],[8,7]],
      [[8,8],[9,7],[10,6],[7,9],[6,10]],
      [[8,8],[6,7],[5,6],[4,6],[9,9],[11,10]],
      [[8,8],[8,5],[8,3],[7,2],[10,8],[12,7],[13,7]],
      [[8,8],[5,9],[3,11],[2,12],[9,11],[10,13]],
      [[8,8],[6,4],[4,2],[3,1],[11,5],[13,3]],
      [[8,8],[3,7],[1,7],[12,10],[14,12],[7,13],[6,14]],
      [[5,5],[3,4],[1,3],[11,12],[13,14],[14,14]],
      [[10,4],[12,2],[14,1],[4,12],[2,14],[1,15]],
      [[2,8],[1,9],[14,6],[15,5],[8,14],[9,15],[8,1]]
    ];
    for (let stage = 0; stage < 10; stage++) {
      drawTile(T.CRACK_BASE + stage, (px) => {
        for (let s = 0; s <= stage; s++) {
          for (const [cx, cy] of crackPaths[s]) {
            px(cx, cy, 10, 10, 10, 215);
            if (stage >= 4 && cx + 1 < 16) px(cx + 1, cy, 20, 20, 20, 140);
          }
        }
      });
    }

    return atlasCanvas;
  }

  function getAtlas() {
    if (!atlasCanvas) buildAtlas();
    return atlasCanvas;
  }

  function extractTile(tileIdx) {
    const c = document.createElement("canvas");
    c.width = TILE_SIZE;
    c.height = TILE_SIZE;
    const ctx = c.getContext("2d");
    const tx = (tileIdx % ATLAS_TILES) * TILE_SIZE;
    const ty = Math.floor(tileIdx / ATLAS_TILES) * TILE_SIZE;
    ctx.drawImage(getAtlas(), tx, ty, TILE_SIZE, TILE_SIZE, 0, 0, TILE_SIZE, TILE_SIZE);
    return c;
  }

  // Generate crisp 3D isometric Minecraft block icon for Hotbar/Inventory UI
  function getBlockIcon(blockId) {
    if (iconCache.has(blockId)) return iconCache.get(blockId);
    const def = MC.BLOCKS[blockId];
    const c = document.createElement("canvas");
    c.width = 36;
    c.height = 36;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;

    if (!def || blockId === MC.BLOCK.AIR) {
      iconCache.set(blockId, c);
      return c;
    }

    if (def.cross) {
      const tile = extractTile(def.tiles[0]);
      ctx.drawImage(tile, 3, 2, 30, 30);
      iconCache.set(blockId, c);
      return c;
    }

    const topTile = extractTile(def.tiles[0]);
    const leftTile = extractTile(def.tiles[2]);  // front/north
    const rightTile = extractTile(def.tiles[4]); // side/east

    const cx = 18;
    const cy = 18;
    const s = 14; // half width
    const h = 7;  // iso vertical offset

    // Top diamond
    ctx.save();
    ctx.transform(s / 16, h / 16, -s / 16, h / 16, cx, cy - h * 2 + 1);
    ctx.drawImage(topTile, 0, 0);
    ctx.restore();

    // Left face (medium shaded)
    ctx.save();
    ctx.transform(s / 16, h / 16, 0, 15 / 16, cx - s, cy - h + 1);
    ctx.drawImage(leftTile, 0, 0);
    ctx.fillStyle = "rgba(0,0,0,0.16)";
    ctx.fillRect(0, 0, 16, 16);
    ctx.restore();

    // Right face (darker shaded)
    ctx.save();
    ctx.transform(s / 16, -h / 16, 0, 15 / 16, cx, cy + 1);
    ctx.drawImage(rightTile, 0, 0);
    ctx.fillStyle = "rgba(0,0,0,0.34)";
    ctx.fillRect(0, 0, 16, 16);
    ctx.restore();

    iconCache.set(blockId, c);
    return c;
  }

  return {
    TILE_SIZE,
    ATLAS_TILES,
    ATLAS_SIZE,
    getAtlas,
    getBlockIcon
  };
})();
