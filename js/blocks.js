// Block registry & properties matching Minecraft feel
window.MC = window.MC || {};

MC.BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  COBBLESTONE: 4,
  BEDROCK: 5,
  OAK_LOG: 6,
  OAK_PLANKS: 7,
  OAK_LEAVES: 8,
  SAND: 9,
  GLASS: 10,
  CHEST: 11,
  CRAFTING_TABLE: 12,
  BRICKS: 13,
  GLOWSTONE: 14,
  ICE: 15,
  WATER: 16,
  LAVA: 17,
  TALL_GRASS: 18,
  POPPY: 19,
  DANDELION: 20,
  OAK_SAPLING: 21,
  TORCH: 22,
  STONE_BRICKS: 23,
  MOSSY_COBBLE: 24,
  OBSIDIAN: 25
};

// Texture tile indices in 16x16 atlas (see textures.js)
MC.TILE = {
  GRASS_TOP: 0,
  GRASS_SIDE: 1,
  DIRT: 2,
  STONE: 3,
  COBBLESTONE: 4,
  BEDROCK: 5,
  OAK_LOG_SIDE: 6,
  OAK_LOG_TOP: 7,
  OAK_PLANKS: 8,
  OAK_LEAVES: 9,
  SAND: 10,
  GLASS: 11,
  CHEST_FRONT: 12,
  CHEST_SIDE: 13,
  CHEST_TOP: 14,
  CRAFT_TOP: 15,
  CRAFT_SIDE: 16,
  BRICKS: 17,
  GLOWSTONE: 18,
  ICE: 19,
  WATER: 20,
  LAVA: 21,
  TALL_GRASS: 22,
  POPPY: 23,
  DANDELION: 24,
  OAK_SAPLING: 25,
  TORCH: 26,
  STONE_BRICKS: 27,
  MOSSY_COBBLE: 28,
  OBSIDIAN: 29,
  CRACK_BASE: 32 // 32..41 (10 break stages)
};

(function() {
const T = MC.TILE;
const B = MC.BLOCK;

// Face order: [top(+Y), bottom(-Y), north(-Z), south(+Z), east(+X), west(-X)]
MC.BLOCKS = {
  [B.AIR]: {
    id: B.AIR, name: "空氣", solid: false, opaque: false, selectable: false
  },
  [B.GRASS]: {
    id: B.GRASS, name: "草地", solid: true, opaque: true, breakTime: 0.45,
    sound: "grass", drop: B.DIRT,
    tiles: [T.GRASS_TOP, T.DIRT, T.GRASS_SIDE, T.GRASS_SIDE, T.GRASS_SIDE, T.GRASS_SIDE]
  },
  [B.DIRT]: {
    id: B.DIRT, name: "泥土", solid: true, opaque: true, breakTime: 0.4,
    sound: "dirt", drop: B.DIRT,
    tiles: [T.DIRT, T.DIRT, T.DIRT, T.DIRT, T.DIRT, T.DIRT]
  },
  [B.STONE]: {
    id: B.STONE, name: "石頭", solid: true, opaque: true, breakTime: 0.9,
    sound: "stone", drop: B.COBBLESTONE,
    tiles: [T.STONE, T.STONE, T.STONE, T.STONE, T.STONE, T.STONE]
  },
  [B.COBBLESTONE]: {
    id: B.COBBLESTONE, name: "鵝卵石", solid: true, opaque: true, breakTime: 0.85,
    sound: "stone", drop: B.COBBLESTONE,
    tiles: [T.COBBLESTONE, T.COBBLESTONE, T.COBBLESTONE, T.COBBLESTONE, T.COBBLESTONE, T.COBBLESTONE]
  },
  [B.BEDROCK]: {
    id: B.BEDROCK, name: "基岩", solid: true, opaque: true, breakTime: Infinity, unbreakable: true,
    sound: "stone", drop: B.BEDROCK,
    tiles: [T.BEDROCK, T.BEDROCK, T.BEDROCK, T.BEDROCK, T.BEDROCK, T.BEDROCK]
  },
  [B.OAK_LOG]: {
    id: B.OAK_LOG, name: "橡木原木", solid: true, opaque: true, breakTime: 0.75,
    sound: "wood", drop: B.OAK_LOG,
    tiles: [T.OAK_LOG_TOP, T.OAK_LOG_TOP, T.OAK_LOG_SIDE, T.OAK_LOG_SIDE, T.OAK_LOG_SIDE, T.OAK_LOG_SIDE]
  },
  [B.OAK_PLANKS]: {
    id: B.OAK_PLANKS, name: "橡木材", solid: true, opaque: true, breakTime: 0.65,
    sound: "wood", drop: B.OAK_PLANKS,
    tiles: [T.OAK_PLANKS, T.OAK_PLANKS, T.OAK_PLANKS, T.OAK_PLANKS, T.OAK_PLANKS, T.OAK_PLANKS]
  },
  [B.OAK_LEAVES]: {
    id: B.OAK_LEAVES, name: "橡木樹葉", solid: true, opaque: false, cutout: true, breakTime: 0.25,
    sound: "leaves", drop: B.OAK_LEAVES, saplingChance: 0.28,
    tiles: [T.OAK_LEAVES, T.OAK_LEAVES, T.OAK_LEAVES, T.OAK_LEAVES, T.OAK_LEAVES, T.OAK_LEAVES]
  },
  [B.SAND]: {
    id: B.SAND, name: "沙子", solid: true, opaque: true, breakTime: 0.38,
    sound: "dirt", drop: B.SAND,
    tiles: [T.SAND, T.SAND, T.SAND, T.SAND, T.SAND, T.SAND]
  },
  [B.GLASS]: {
    id: B.GLASS, name: "玻璃", solid: true, opaque: false, translucent: true, breakTime: 0.28,
    sound: "glass", drop: B.GLASS,
    tiles: [T.GLASS, T.GLASS, T.GLASS, T.GLASS, T.GLASS, T.GLASS]
  },
  [B.CHEST]: {
    id: B.CHEST, name: "儲物箱", solid: true, opaque: true, breakTime: 0.85,
    sound: "wood", drop: B.CHEST, interactable: "chest",
    tiles: [T.CHEST_TOP, T.CHEST_TOP, T.CHEST_FRONT, T.CHEST_SIDE, T.CHEST_SIDE, T.CHEST_SIDE]
  },
  [B.CRAFTING_TABLE]: {
    id: B.CRAFTING_TABLE, name: "工作台", solid: true, opaque: true, breakTime: 0.75,
    sound: "wood", drop: B.CRAFTING_TABLE, interactable: "craft",
    tiles: [T.CRAFT_TOP, T.OAK_PLANKS, T.CRAFT_SIDE, T.CRAFT_SIDE, T.CRAFT_SIDE, T.CRAFT_SIDE]
  },
  [B.BRICKS]: {
    id: B.BRICKS, name: "紅磚", solid: true, opaque: true, breakTime: 0.9,
    sound: "stone", drop: B.BRICKS,
    tiles: [T.BRICKS, T.BRICKS, T.BRICKS, T.BRICKS, T.BRICKS, T.BRICKS]
  },
  [B.GLOWSTONE]: {
    id: B.GLOWSTONE, name: "螢光石", solid: true, opaque: true, emissive: true, breakTime: 0.35,
    sound: "glass", drop: B.GLOWSTONE,
    tiles: [T.GLOWSTONE, T.GLOWSTONE, T.GLOWSTONE, T.GLOWSTONE, T.GLOWSTONE, T.GLOWSTONE]
  },
  [B.ICE]: {
    id: B.ICE, name: "冰塊", solid: true, opaque: false, translucent: true, slippery: true, breakTime: 0.35,
    sound: "glass", drop: B.WATER, turnsToWater: true,
    tiles: [T.ICE, T.ICE, T.ICE, T.ICE, T.ICE, T.ICE]
  },
  [B.WATER]: {
    id: B.WATER, name: "水", solid: false, opaque: false, translucent: true, fluid: true, selectable: false,
    sound: "water", drop: B.WATER,
    tiles: [T.WATER, T.WATER, T.WATER, T.WATER, T.WATER, T.WATER]
  },
  [B.LAVA]: {
    id: B.LAVA, name: "岩漿", solid: false, opaque: false, translucent: true, fluid: true, emissive: true, selectable: false,
    sound: "water", drop: B.LAVA,
    tiles: [T.LAVA, T.LAVA, T.LAVA, T.LAVA, T.LAVA, T.LAVA]
  },
  [B.TALL_GRASS]: {
    id: B.TALL_GRASS, name: "芒草", solid: false, opaque: false, cross: true, cutout: true, breakTime: 0.08,
    sound: "grass", drop: null,
    tiles: [T.TALL_GRASS, T.TALL_GRASS, T.TALL_GRASS, T.TALL_GRASS, T.TALL_GRASS, T.TALL_GRASS]
  },
  [B.POPPY]: {
    id: B.POPPY, name: "罌粟花", solid: false, opaque: false, cross: true, cutout: true, breakTime: 0.08,
    sound: "grass", drop: B.POPPY,
    tiles: [T.POPPY, T.POPPY, T.POPPY, T.POPPY, T.POPPY, T.POPPY]
  },
  [B.DANDELION]: {
    id: B.DANDELION, name: "蒲公英", solid: false, opaque: false, cross: true, cutout: true, breakTime: 0.08,
    sound: "grass", drop: B.DANDELION,
    tiles: [T.DANDELION, T.DANDELION, T.DANDELION, T.DANDELION, T.DANDELION, T.DANDELION]
  },
  [B.OAK_SAPLING]: {
    id: B.OAK_SAPLING, name: "橡木樹苗", solid: false, opaque: false, cross: true, cutout: true, breakTime: 0.1,
    sound: "grass", drop: B.OAK_SAPLING,
    tiles: [T.OAK_SAPLING, T.OAK_SAPLING, T.OAK_SAPLING, T.OAK_SAPLING, T.OAK_SAPLING, T.OAK_SAPLING]
  },
  [B.TORCH]: {
    id: B.TORCH, name: "火把", solid: false, opaque: false, cross: true, cutout: true, emissive: true, breakTime: 0.08,
    sound: "wood", drop: B.TORCH,
    tiles: [T.TORCH, T.TORCH, T.TORCH, T.TORCH, T.TORCH, T.TORCH]
  },
  [B.STONE_BRICKS]: {
    id: B.STONE_BRICKS, name: "石磚", solid: true, opaque: true, breakTime: 0.9,
    sound: "stone", drop: B.STONE_BRICKS,
    tiles: [T.STONE_BRICKS, T.STONE_BRICKS, T.STONE_BRICKS, T.STONE_BRICKS, T.STONE_BRICKS, T.STONE_BRICKS]
  },
  [B.MOSSY_COBBLE]: {
    id: B.MOSSY_COBBLE, name: "青苔鵝卵石", solid: true, opaque: true, breakTime: 0.85,
    sound: "stone", drop: B.MOSSY_COBBLE,
    tiles: [T.MOSSY_COBBLE, T.MOSSY_COBBLE, T.MOSSY_COBBLE, T.MOSSY_COBBLE, T.MOSSY_COBBLE, T.MOSSY_COBBLE]
  },
  [B.OBSIDIAN]: {
    id: B.OBSIDIAN, name: "黑曜石", solid: true, opaque: true, breakTime: 2.2,
    sound: "stone", drop: B.OBSIDIAN,
    tiles: [T.OBSIDIAN, T.OBSIDIAN, T.OBSIDIAN, T.OBSIDIAN, T.OBSIDIAN, T.OBSIDIAN]
  }
};

// Palette order for Creative / Inventory picker
MC.PALETTE_BLOCKS = [
  B.GRASS, B.DIRT, B.COBBLESTONE, B.STONE, B.STONE_BRICKS, B.MOSSY_COBBLE,
  B.OAK_LOG, B.OAK_PLANKS, B.OAK_LEAVES, B.OAK_SAPLING, B.SAND, B.GLASS,
  B.BRICKS, B.CRAFTING_TABLE, B.CHEST, B.TORCH, B.GLOWSTONE, B.ICE,
  B.WATER, B.LAVA, B.OBSIDIAN, B.POPPY, B.DANDELION, B.TALL_GRASS, B.BEDROCK
];

// Simple Skyblock crafting recipes
MC.RECIPES = [
  { out: B.OAK_PLANKS, outCount: 4, req: [{ id: B.OAK_LOG, count: 1 }], desc: "1 橡木原木 → 4 橡木材" },
  { out: B.CRAFTING_TABLE, outCount: 1, req: [{ id: B.OAK_PLANKS, count: 4 }], desc: "4 橡木材 → 1 工作台" },
  { out: B.CHEST, outCount: 1, req: [{ id: B.OAK_PLANKS, count: 8 }], desc: "8 橡木材 → 1 儲物箱" },
  { out: B.TORCH, outCount: 4, req: [{ id: B.OAK_PLANKS, count: 1 }], desc: "1 橡木材 → 4 火把" },
  { out: B.STONE_BRICKS, outCount: 4, req: [{ id: B.COBBLESTONE, count: 4 }], desc: "4 鵝卵石 → 4 石磚" },
  { out: B.GLASS, outCount: 2, req: [{ id: B.SAND, count: 2 }], desc: "2 沙子 → 2 玻璃" },
  { out: B.MOSSY_COBBLE, outCount: 2, req: [{ id: B.COBBLESTONE, count: 2 }, { id: B.OAK_LEAVES, count: 1 }], desc: "2 鵝卵石 + 1 樹葉" },
  { out: B.BRICKS, outCount: 4, req: [{ id: B.DIRT, count: 2 }, { id: B.COBBLESTONE, count: 2 }], desc: "2 泥土 + 2 鵝卵石" }
];
})();
