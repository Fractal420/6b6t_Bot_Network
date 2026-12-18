(() => {
  const stub = {
    setField() {},
    setBot() {},
    setPlayers() {},
    isFlying() {
      return false;
    },
    ownsKeys() {
      return false;
    },
    radius: 20,
  };
  const canvas = document.getElementById("world3d");
  const root = document.getElementById("survey");
  const metaEl = document.getElementById("survey-meta");
  const hudEl = document.getElementById("survey-hud");
  const compassEl = document.getElementById("survey-compass");
  if (!canvas || !(canvas instanceof HTMLCanvasElement)) {
    window.fractalSurvey = stub;
    return;
  }

  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) {
    if (metaEl) metaEl.textContent = "webgl2 missing";
    window.fractalSurvey = stub;
    return;
  }

  try {

  const DYES = {
    white: [0.92, 0.93, 0.94],
    orange: [0.9, 0.48, 0.12],
    magenta: [0.72, 0.28, 0.72],
    light_blue: [0.42, 0.68, 0.85],
    yellow: [0.94, 0.78, 0.16],
    lime: [0.52, 0.78, 0.12],
    pink: [0.9, 0.55, 0.66],
    gray: [0.38, 0.38, 0.4],
    light_gray: [0.62, 0.62, 0.64],
    cyan: [0.16, 0.58, 0.62],
    purple: [0.48, 0.22, 0.62],
    blue: [0.22, 0.28, 0.68],
    brown: [0.45, 0.28, 0.16],
    green: [0.32, 0.48, 0.14],
    red: [0.72, 0.18, 0.16],
    black: [0.12, 0.12, 0.14],
  };
  const BLOCKS = {
    stone: [0.56, 0.56, 0.56],
    cobblestone: [0.52, 0.52, 0.52],
    deepslate: [0.23, 0.23, 0.25],
    cobbled_deepslate: [0.26, 0.26, 0.28],
    obsidian: [0.06, 0.03, 0.1],
    crying_obsidian: [0.07, 0.02, 0.11],
    bedrock: [0.16, 0.16, 0.18],
    netherrack: [0.7, 0.28, 0.27],
    nether_bricks: [0.31, 0.11, 0.11],
    end_stone: [0.87, 0.84, 0.58],
    grass_block: [0.36, 0.66, 0.19],
    dirt: [0.54, 0.36, 0.2],
    sand: [0.87, 0.81, 0.49],
    sandstone: [0.78, 0.72, 0.5],
    gravel: [0.5, 0.48, 0.46],
    water: [0.18, 0.38, 0.72],
    lava: [0.92, 0.32, 0.08],
    magma_block: [0.72, 0.22, 0.1],
    nether_portal: [0.62, 0.22, 0.92],
    end_portal: [0.04, 0.02, 0.07],
    glowstone: [0.95, 0.78, 0.35],
    glass: [0.7, 0.82, 0.86],
    oak_planks: [0.62, 0.48, 0.26],
    oak_log: [0.4, 0.3, 0.16],
    oak_leaves: [0.28, 0.5, 0.18],
    chest: [0.58, 0.4, 0.16],
    barrel: [0.45, 0.32, 0.18],
    tuff: [0.42, 0.42, 0.38],
    calcite: [0.88, 0.86, 0.82],
    amethyst_block: [0.52, 0.32, 0.72],
    andesite: [0.52, 0.52, 0.52],
    diorite: [0.74, 0.74, 0.74],
    granite: [0.58, 0.4, 0.34],
    basalt: [0.3, 0.3, 0.32],
    blackstone: [0.18, 0.16, 0.18],
    soul_sand: [0.32, 0.25, 0.2],
    ice: [0.62, 0.78, 0.9],
    snow_block: [0.92, 0.94, 0.96],
    bricks: [0.58, 0.32, 0.24],
    moss_block: [0.35, 0.52, 0.22],
    sculk: [0.05, 0.18, 0.2],
    quartz_block: [0.92, 0.9, 0.86],
    gold_block: [0.95, 0.78, 0.22],
    iron_block: [0.82, 0.82, 0.84],
    diamond_block: [0.32, 0.82, 0.78],
    ancient_debris: [0.32, 0.22, 0.18],
    scaffolding: [0.78, 0.64, 0.32],
  };

  function colorOf(name) {
    if (BLOCKS[name]) return BLOCKS[name];
    for (const dye of Object.keys(DYES)) {
      if (name.startsWith(`${dye}_`)) return DYES[dye];
    }
    if (name.includes("log") || name.includes("wood") || name.includes("plank")) return [0.55, 0.4, 0.2];
    if (name.includes("leaves")) return [0.3, 0.52, 0.2];
    if (name.includes("ore")) return [0.42, 0.44, 0.48];
    if (name.includes("water")) return BLOCKS.water;
    if (name.includes("lava")) return BLOCKS.lava;
    if (name.includes("glass")) return BLOCKS.glass;
    if (name.includes("portal")) return BLOCKS.nether_portal;
    let h = 2166136261;
    for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
    const t = (h >>> 0) / 4294967296;
    return [0.3 + t * 0.38, 0.2 + ((t * 7) % 1) * 0.22, 0.14 + ((t * 13) % 1) * 0.18];
  }

  const ATLAS_COLS = 8;
  const TILE_PX = 16;
  const WOOL_TILE = 31;
  const ICE_TILE = 32;

  function hash2(x, y, s) {
    let h = Math.imul((x & 255) * 374761393 + (y & 255) * 668265263 + (s | 0) * 1442695041, 1274126177);
    h ^= h >>> 13;
    h = Math.imul(h, 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function generateAtlas() {
    const size = ATLAS_COLS * TILE_PX;
    const data = new Uint8Array(size * size * 4);
    const clamp = (v) => Math.max(0, Math.min(255, v | 0));
    const put = (id, x, y, c, a = 255) => {
      if (x < 0 || y < 0 || x >= TILE_PX || y >= TILE_PX) return;
      const tx = (id % ATLAS_COLS) * TILE_PX + x;
      const ty = Math.floor(id / ATLAS_COLS) * TILE_PX + y;
      const i = (ty * size + tx) * 4;
      data[i] = clamp(c[0]);
      data[i + 1] = clamp(c[1]);
      data[i + 2] = clamp(c[2]);
      data[i + 3] = a;
    };
    const fill = (id, c, seed = 0, amt = 0) => {
      for (let y = 0; y < TILE_PX; y++) {
        for (let x = 0; x < TILE_PX; x++) {
          const k = amt ? 1 + (hash2(x, y, seed) * 2 - 1) * amt : 1;
          put(id, x, y, [c[0] * k, c[1] * k, c[2] * k]);
        }
      }
    };
    const rect = (id, x, y, w, h, c, a = 255) => {
      for (let j = 0; j < h; j++) {
        for (let i = 0; i < w; i++) put(id, x + i, y + j, c, a);
      }
    };
    const border = (id, c, a = 255) => {
      rect(id, 0, 0, TILE_PX, 1, c, a);
      rect(id, 0, TILE_PX - 1, TILE_PX, 1, c, a);
      rect(id, 0, 0, 1, TILE_PX, c, a);
      rect(id, TILE_PX - 1, 0, 1, TILE_PX, c, a);
    };
    const speck = (id, seed, count, c, maxSize = 2) => {
      for (let i = 0; i < count; i++) {
        const x = Math.floor(hash2(i, 1, seed) * TILE_PX);
        const y = Math.floor(hash2(i, 2, seed) * TILE_PX);
        const w = 1 + Math.floor(hash2(i, 3, seed) * maxSize);
        const h = 1 + Math.floor(hash2(i, 4, seed) * maxSize);
        rect(id, x, y, w, h, c);
      }
    };
    const voronoiTile = (id, base, grout, count, seed, edge, amt) => {
      const pts = [];
      for (let i = 0; i < count; i++) {
        pts.push([
          hash2(i, 1, seed) * TILE_PX,
          hash2(i, 2, seed) * TILE_PX,
          0.84 + hash2(i, 3, seed) * 0.32,
        ]);
      }
      for (let y = 0; y < TILE_PX; y++) {
        for (let x = 0; x < TILE_PX; x++) {
          let d1 = 1e9;
          let d2 = 1e9;
          let best = 0;
          for (let i = 0; i < pts.length; i++) {
            let dx = Math.abs(x + 0.5 - pts[i][0]);
            let dy = Math.abs(y + 0.5 - pts[i][1]);
            if (dx > 8) dx = 16 - dx;
            if (dy > 8) dy = 16 - dy;
            const d = Math.sqrt(dx * dx + dy * dy);
            if (d < d1) {
              d2 = d1;
              d1 = d;
              best = i;
            } else if (d < d2) {
              d2 = d;
            }
          }
          const noise = 1 + (hash2(x, y, seed + 7) * 2 - 1) * amt;
          if (d2 - d1 < edge) {
            put(id, x, y, [grout[0] * noise, grout[1] * noise, grout[2] * noise]);
          } else {
            const k = pts[best][2] * noise;
            put(id, x, y, [base[0] * k, base[1] * k, base[2] * k]);
          }
        }
      }
    };
    const bricks = (id, face, grout, seed) => {
      fill(id, face, seed, 0.07);
      for (let y = 3; y < TILE_PX; y += 4) rect(id, 0, y, TILE_PX, 1, grout);
      for (let row = 0; row < 4; row++) {
        const y0 = row * 4;
        const shift = row % 2 === 0 ? 0 : 4;
        for (let x = shift; x < TILE_PX; x += 8) rect(id, x, y0, 1, 3, grout);
      }
    };
    const metal = (id, base, shine, dark, seed) => {
      fill(id, base, seed, 0.04);
      border(id, dark);
      rect(id, 1, 1, 14, 1, shine);
      rect(id, 1, 1, 1, 14, shine);
      rect(id, 2, 2, 3, 3, shine);
      rect(id, 11, 11, 3, 1, dark);
    };

    // 0 — fallback (tinted by block colour)
    fill(0, [236, 236, 236], 1, 0.05);

    // 1 — stone
    fill(1, [126, 126, 126], 2, 0.09);
    speck(1, 3, 10, [140, 140, 140], 3);

    // 2 — cobblestone
    voronoiTile(2, [130, 130, 130], [70, 70, 70], 14, 5, 1.15, 0.09);

    // 3 — deepslate
    fill(3, [74, 74, 80], 7, 0.11);
    for (let y = 2; y < 16; y += 5) rect(3, 0, y, 16, 1, [58, 58, 64]);

    // 4 — obsidian
    fill(4, [24, 16, 34], 9, 0.22);
    speck(4, 10, 12, [52, 34, 84], 2);

    // 5 — crying obsidian
    fill(5, [26, 18, 38], 10, 0.2);
    rect(5, 4, 2, 1, 9, [124, 58, 220]);
    rect(5, 5, 4, 1, 7, [86, 40, 160]);
    rect(5, 11, 5, 1, 6, [110, 52, 200]);
    put(5, 4, 3, [236, 160, 255]);

    // 6 — netherrack
    fill(6, [112, 48, 46], 11, 0.17);
    speck(6, 12, 14, [82, 32, 32], 2);
    speck(6, 13, 8, [142, 68, 62], 1);

    // 7 — dirt
    fill(7, [134, 96, 67], 13, 0.11);
    speck(7, 14, 12, [112, 78, 52], 2);
    speck(7, 15, 8, [154, 114, 82], 1);

    // 8 — grass top
    fill(8, [116, 176, 66], 15, 0.13);
    speck(8, 16, 8, [98, 156, 54], 2);

    // 9 — grass side (dirt with grass fringe on top)
    fill(9, [134, 96, 67], 13, 0.11);
    for (let x = 0; x < TILE_PX; x++) {
      const depth = 3 + Math.floor(hash2(x, 0, 17) * 3);
      for (let y = 0; y < depth; y++) {
        const k = 0.9 + hash2(x, y, 18) * 0.2;
        put(9, x, y, [116 * k, 176 * k, 66 * k]);
      }
    }

    // 10 — sand
    fill(10, [220, 208, 162], 19, 0.05);
    speck(10, 20, 6, [204, 190, 142], 1);

    // 11 — planks
    fill(11, [166, 134, 82], 21, 0.06);
    for (let y = 3; y < 16; y += 4) rect(11, 0, y, 16, 1, [130, 102, 58]);
    for (let row = 0; row < 4; row++) {
      const x = row % 2 ? 3 : 11;
      rect(11, x, row * 4, 1, 3, [138, 110, 64]);
    }
    speck(11, 22, 8, [148, 118, 70], 1);

    // 12 — log side
    fill(12, [104, 82, 50], 23, 0.08);
    for (let x = 0; x < TILE_PX; x++) {
      if (hash2(x, 0, 24) > 0.55) {
        const y0 = Math.floor(hash2(x, 1, 24) * 10);
        const h = 3 + Math.floor(hash2(x, 2, 24) * 5);
        rect(12, x, y0, 1, h, [78, 58, 34]);
      }
    }

    // 13 — log top (rings + bark)
    fill(13, [176, 144, 86], 25, 0.05);
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const dx = x - 7.5;
        const dy = y - 7.5;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (Math.abs(dx) > 6.5 || Math.abs(dy) > 6.5) put(13, x, y, [92, 72, 42]);
        else if (Math.floor(d / 1.6) % 2 === 1) put(13, x, y, [150, 118, 68]);
      }
    }

    // 14 — leaves (alpha holes)
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const h = hash2(x, y, 27);
        if (h < 0.16) put(14, x, y, [0, 0, 0], 0);
        else {
          const k = 0.8 + h * 0.5;
          put(14, x, y, [54 * k, 118 * k, 38 * k], 255);
        }
      }
    }

    // 15 — water (blended)
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const wave = Math.sin((x + y * 0.5) * 0.9) * 0.08 + (hash2(x, y, 29) - 0.5) * 0.08;
        put(15, x, y, [54 * (1 + wave), 112 * (1 + wave), 208 * (1 + wave)], 185);
      }
    }

    // 16 — lava
    fill(16, [214, 86, 20], 31, 0.1);
    speck(16, 32, 8, [255, 196, 64], 2);
    speck(16, 33, 10, [150, 44, 12], 2);

    // 17 — ancient debris / netherite
    fill(17, [92, 76, 70], 33, 0.13);
    speck(17, 34, 12, [64, 50, 46], 2);

    // 18 — glowstone
    fill(18, [186, 138, 68], 35, 0.12);
    speck(18, 36, 22, [255, 226, 132], 2);
    speck(18, 37, 10, [120, 82, 38], 1);

    // 19-21 — metal blocks
    metal(19, [248, 204, 60], [255, 240, 152], [176, 132, 26], 37);
    metal(20, [216, 216, 222], [244, 244, 248], [166, 166, 176], 39);
    metal(21, [74, 224, 212], [176, 255, 248], [36, 160, 148], 41);

    // 22 — glass (cutout frame, transparent pane)
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) put(22, x, y, [0, 0, 0], 0);
    }
    border(22, [200, 232, 244]);
    rect(22, 1, 1, 1, 1, [236, 250, 255]);
    rect(22, 14, 14, 1, 1, [236, 250, 255]);
    rect(22, 3, 3, 1, 4, [220, 244, 252], 180);
    rect(22, 10, 8, 1, 4, [220, 244, 252], 180);

    // 23 — snow / quartz / calcite
    fill(23, [243, 246, 250], 45, 0.03);

    // 24 — bricks
    bricks(24, [170, 88, 70], [74, 44, 36], 47);

    // 25 — nether bricks
    bricks(25, [64, 24, 24], [26, 10, 10], 49);

    // 26 — end stone
    fill(26, [222, 214, 152], 51, 0.06);
    speck(26, 52, 12, [196, 188, 124], 2);
    speck(26, 53, 6, [236, 230, 176], 1);

    // 27 — chest / barrel / ender chest
    fill(27, [156, 112, 54], 53, 0.05);
    border(27, [92, 60, 24]);
    rect(27, 0, 6, 16, 1, [92, 60, 24]);
    rect(27, 6, 5, 4, 4, [232, 190, 64]);
    put(27, 7, 6, [120, 84, 28]);
    put(27, 8, 6, [120, 84, 28]);

    // 28 — portals (blended)
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const k = 0.85 + hash2(x, y, 55) * 0.35;
        put(28, x, y, [124 * k, 42 * k, 214 * k], 205);
      }
    }
    rect(28, 3, 2, 2, 5, [190, 110, 255], 200);
    rect(28, 10, 9, 2, 4, [190, 110, 255], 200);

    // 29 — bedrock
    voronoiTile(29, [86, 86, 90], [32, 32, 36], 12, 57, 1.5, 0.12);

    // 30 — magma
    voronoiTile(30, [92, 28, 20], [255, 132, 36], 10, 59, 1.05, 0.1);

    // 31 — wool / concrete / terracotta (tinted)
    fill(31, [238, 238, 238], 61, 0.05);
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        if ((x + y) % 4 === 0) put(31, x, y, [222, 222, 222]);
      }
    }

    // 32 — ice (blended)
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const k = 0.9 + hash2(x, y, 63) * 0.18;
        put(32, x, y, [138 * k, 186 * k, 238 * k], 205);
      }
    }
    rect(32, 3, 2, 1, 5, [214, 238, 255], 210);
    rect(32, 9, 8, 1, 4, [214, 238, 255], 210);

    return { data, size };
  }

  function uploadAtlas() {
    const { data, size } = generateAtlas();
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  function tilesFor(name) {
    const same = (id) => [id, id, id];
    if (name === "grass_block" || name === "grass_path" || name === "dirt_path") return [8, 9, 7];
    if (name.endsWith("_log") || name.endsWith("_wood") || name.endsWith("_stem") || name.endsWith("_hyphae")) {
      return [13, 12, 13];
    }
    if (name.includes("leaves")) return same(14);
    if (name === "cobblestone" || name === "mossy_cobblestone" || name === "gravel") return same(2);
    if (name.includes("deepslate")) return same(3);
    if (name === "crying_obsidian") return same(5);
    if (name === "obsidian") return same(4);
    if (name === "netherrack") return same(6);
    if (name === "dirt" || name === "coarse_dirt" || name === "soul_sand" || name === "soul_soil") return same(7);
    if (name === "sand" || name === "red_sand" || name.includes("sandstone")) return same(10);
    if (name.includes("plank")) return same(11);
    if (name === "water" || name === "bubble_column") return same(15);
    if (name === "lava") return same(16);
    if (name.includes("netherite") || name === "ancient_debris") return same(17);
    if (name === "glowstone") return same(18);
    if (name === "gold_block") return same(19);
    if (name === "iron_block") return same(20);
    if (name === "diamond_block") return same(21);
    if (name.includes("glass") || name.includes("pane")) return same(22);
    if (name.includes("ice")) return same(ICE_TILE);
    if (name.includes("snow")) return same(23);
    if (name === "bricks") return same(24);
    if (name.includes("nether_brick")) return same(25);
    if (name.includes("end_stone")) return same(26);
    if (name.includes("chest") || name === "barrel") return same(27);
    if (name.includes("portal")) return same(28);
    if (name === "bedrock") return same(29);
    if (name === "magma_block") return same(30);
    if (
      name.includes("wool") ||
      name.includes("concrete") ||
      name.includes("terracotta") ||
      name.includes("carpet") ||
      name.includes("shulker_box") ||
      name.includes("glazed")
    ) {
      return same(WOOL_TILE);
    }
    if (name === "stone" || name === "andesite" || name === "diorite" || name === "tuff" || name === "granite") {
      return same(1);
    }
    if (name === "basalt" || name === "blackstone" || name.includes("basalt") || name.includes("sculk")) {
      return same(3);
    }
    if (name.includes("moss")) return same(14);
    if (name.includes("quartz") || name === "calcite") return same(23);
    if (name.includes("amethyst")) return same(5);
    if (name.includes("scaffolding")) return same(11);
    return same(0);
  }

  const BLEND_KIND = new Set(["water", "portal", "ice"]);
  function blockKind(name) {
    if (name === "water" || name === "bubble_column") return "water";
    if (name.includes("portal")) return "portal";
    if (name === "ice" || name === "packed_ice" || name === "blue_ice") return "ice";
    return "solid";
  }
  function isOpaqueBlock(name) {
    if (!name || name === "air") return false;
    if (name.includes("glass") || name.includes("leaves") || name.includes("pane")) return false;
    if (name.includes("portal") || name.includes("sign") || name.includes("torch")) return false;
    if (name === "fire" || name === "soul_fire" || name === "barrier" || name === "vine") return false;
    if (name === "water" || name === "bubble_column") return false;
    if (name.includes("ice")) return false;
    if (name.endsWith("_carpet") || name.endsWith("_pressure_plate") || name.endsWith("_button")) return false;
    return true;
  }

  function compile(type, src) {
    const sh = gl.createShader(type);
    if (!sh) throw new Error("could not create shader");
    gl.shaderSource(sh, src.trimStart().replace(/\r/g, ""));
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) || "shader");
    }
    return sh;
  }

  function program(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p) || "program");
    }
    return p;
  }

  function perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2);
    const nf = 1 / (near - far);
    const o = new Float32Array(16);
    o[0] = f / aspect;
    o[5] = f;
    o[10] = (far + near) * nf;
    o[11] = -1;
    o[14] = 2 * far * near * nf;
    return o;
  }

  function lookAt(eye, center, up) {
    let zx = eye[0] - center[0];
    let zy = eye[1] - center[1];
    let zz = eye[2] - center[2];
    const zl = Math.hypot(zx, zy, zz) || 1;
    zx /= zl;
    zy /= zl;
    zz /= zl;
    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    const xl = Math.hypot(xx, xy, xz) || 1;
    xx /= xl;
    xy /= xl;
    xz /= xl;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    const o = new Float32Array(16);
    o[0] = xx;
    o[1] = yx;
    o[2] = zx;
    o[4] = xy;
    o[5] = yy;
    o[6] = zy;
    o[8] = xz;
    o[9] = yz;
    o[10] = zz;
    o[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    o[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    o[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    o[15] = 1;
    return o;
  }

  function mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        o[c * 4 + r] =
          a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return o;
  }

  // Face corners in 0..1 block space, counter-clockwise from outside.
  // shade matches Minecraft's fixed face lighting: top 1.0, sides 0.8/0.62, bottom 0.52.
  const FACES = [
    { n: [1, 0, 0], shade: 0.62, v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
    { n: [-1, 0, 0], shade: 0.62, v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
    { n: [0, 1, 0], shade: 1.0, v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
    { n: [0, -1, 0], shade: 0.52, v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
    { n: [0, 0, 1], shade: 0.8, v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
    { n: [0, 0, -1], shade: 0.8, v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  ];
  const FACE_UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const VERTEX_STRIDE = 13; // pos3 nrm3 uv2 tile1 col3 light1

  const meshVS = `#version 300 es
in vec3 aPos;
in vec3 aNrm;
in vec2 aUv;
in float aTile;
in vec3 aCol;
in float aLight;
uniform mat4 uViewProj;
out vec3 vWorld;
out vec2 vUv;
out float vTile;
out vec3 vCol;
out float vLight;
void main() {
  vWorld = aPos;
  vUv = aUv;
  vTile = aTile;
  vCol = aCol;
  vLight = aLight;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

  const meshFS = `#version 300 es
precision highp float;
in vec3 vWorld;
in vec2 vUv;
in float vTile;
in vec3 vCol;
in float vLight;
uniform vec3 uCam;
uniform vec3 uFog;
uniform float uFogFar;
uniform sampler2D uAtlas;
uniform float uAtlasCols;
out vec4 frag;
void main() {
  vec3 tex;
  float alpha = 1.0;
  if (vTile < 0.0) {
    tex = vCol;
  } else {
    float cols = max(uAtlasCols, 1.0);
    float id = floor(vTile + 0.5);
    float col = mod(id, cols);
    float row = floor(id / cols);
    vec2 local = vec2(vUv.x, 1.0 - vUv.y);
    local = clamp(local, vec2(0.03125), vec2(0.96875));
    vec2 uv = (vec2(col, row) + local) / cols;
    vec4 tx = texture(uAtlas, uv);
    if (tx.a < 0.5) discard;
    tex = tx.rgb;
    alpha = tx.a;
    if (abs(id - 31.0) < 0.5 || id < 0.5) tex *= vCol;
  }
  tex *= vLight;
  float d = length(vWorld - uCam);
  float fog = smoothstep(uFogFar * 0.55, uFogFar, d);
  frag = vec4(mix(tex, uFog, fog), alpha);
}`;

  const skyVS = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.999, 1.0);
}`;

  const skyFS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uTop;
uniform vec3 uBottom;
out vec4 frag;
void main() {
  float t = smoothstep(0.0, 0.9, vUv.y);
  frag = vec4(mix(uBottom, uTop, t), 1.0);
}`;

  const meshProg = program(meshVS, meshFS);
  const skyProg = program(skyVS, skyFS);
  const atlasTex = uploadAtlas();
  const loc = {
    pos: gl.getAttribLocation(meshProg, "aPos"),
    nrm: gl.getAttribLocation(meshProg, "aNrm"),
    uv: gl.getAttribLocation(meshProg, "aUv"),
    tile: gl.getAttribLocation(meshProg, "aTile"),
    col: gl.getAttribLocation(meshProg, "aCol"),
    light: gl.getAttribLocation(meshProg, "aLight"),
    viewProj: gl.getUniformLocation(meshProg, "uViewProj"),
    cam: gl.getUniformLocation(meshProg, "uCam"),
    fog: gl.getUniformLocation(meshProg, "uFog"),
    fogFar: gl.getUniformLocation(meshProg, "uFogFar"),
    atlas: gl.getUniformLocation(meshProg, "uAtlas"),
    atlasCols: gl.getUniformLocation(meshProg, "uAtlasCols"),
  };
  const skyLoc = {
    top: gl.getUniformLocation(skyProg, "uTop"),
    bottom: gl.getUniformLocation(skyProg, "uBottom"),
  };

  function createMesh() {
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    const ebo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    const stride = VERTEX_STRIDE * 4;
    const attrib = (location, size, offset) => {
      if (location < 0) return;
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, stride, offset);
    };
    attrib(loc.pos, 3, 0);
    attrib(loc.nrm, 3, 12);
    attrib(loc.uv, 2, 24);
    attrib(loc.tile, 1, 32);
    attrib(loc.col, 3, 36);
    attrib(loc.light, 1, 48);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ebo);
    return { vao, vbo, ebo, count: 0 };
  }

  function uploadMesh(mesh, verts, indices) {
    gl.bindVertexArray(mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ebo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.DYNAMIC_DRAW);
    mesh.count = indices.length;
  }

  const solidMesh = createMesh();
  const blendMesh = createMesh();
  const entityMesh = createMesh();

  const skyVao = gl.createVertexArray();
  gl.bindVertexArray(skyVao);
  const skyBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const skyPos = gl.getAttribLocation(skyProg, "aPos");
  if (skyPos >= 0) {
    gl.enableVertexAttribArray(skyPos);
    gl.vertexAttribPointer(skyPos, 2, gl.FLOAT, false, 0, 0);
  }
  gl.bindVertexArray(null);

  let occupancy = new Map();
  let field = null;
  let dimension = "overworld";
  let bot = null;
  let others = [];
  // Default follow so gamepad forward always matches what you see on screen
  let mode = "follow";
  /** "third" = over-the-shoulder follow; "first" = from the bot's eyes */
  let person = "third";
  try {
    const saved = localStorage.getItem("fractal-survey-person");
    if (saved === "first" || saved === "third") person = saved;
  } catch {
    /* ignore */
  }
  let orbitAngle = 0.7;
  let radius = 20;
  /** Camera in *local* space (relative to origin). */
  let eye = [0, 80, 0];
  let yaw = 0;
  let pitch = -0.45;
  // Predicted yaw/pitch while the user is holding look buttons (smoother than waiting for status)
  let predYaw = null;
  let predPitch = null;
  let flying = false;
  let dragging = false;
  let seeded = false;
  /**
   * World-space origin for GPU. Absolute coords near 6b6t highways (~1e7)
   * destroy float32 precision; everything is drawn relative to this.
   */
  let origin = [0, 0, 0];
  /** When false, skip GPU draw + keep last frame dark (saves CPU/GPU; fetches gated in app.js). */
  let enabled = true;
  let rafPending = false;
  const flyKeys = new Set();
  const FLY_CODES = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "Space", "KeyC", "KeyQ", "KeyE", "ShiftLeft", "KeyR"]);
  let lastT = performance.now();
  let picked = null;

  // Smoothed render positions (camera + player bodies) so network updates do not jump.
  const renderBot = { x: 0, y: 0, z: 0, yaw: 0, init: false };
  const renderPlayers = new Map();

  function lx(x) {
    return x - origin[0];
  }
  function ly(y) {
    return y - origin[1];
  }
  function lz(z) {
    return z - origin[2];
  }

  /** Snap GPU origin near the bot (or field center). Rebuild voxels when origin moves a lot. */
  function setOriginNear(x, y, z) {
    const nx = Math.floor(x);
    const ny = Math.floor(y);
    const nz = Math.floor(z);
    const jump =
      Math.abs(nx - origin[0]) > 48 || Math.abs(ny - origin[1]) > 48 || Math.abs(nz - origin[2]) > 48;
    if (!jump && seeded) return false;
    origin = [nx, ny, nz];
    return true;
  }

  function rebuildVoxelMeshes() {
    if (!field) {
      uploadMesh(solidMesh, [], []);
      uploadMesh(blendMesh, [], []);
      return;
    }
    const solidV = [];
    const solidI = [];
    const blendV = [];
    const blendI = [];
    const cells = field.cells || [];
    const palette = field.palette || [];
    const opaqueAt = (x, y, z) => {
      const nm = occupancy.get(`${x},${y},${z}`);
      return nm ? isOpaqueBlock(nm) : false;
    };
    for (let i = 0; i + 3 < cells.length; i += 4) {
      const name = palette[cells[i + 3]] || "stone";
      const wx = field.ox + cells[i];
      const wy = field.oy + cells[i + 1];
      const wz = field.oz + cells[i + 2];
      const kind = blockKind(name);
      const blend = BLEND_KIND.has(kind);
      const V = blend ? blendV : solidV;
      const I = blend ? blendI : solidI;
      const tiles = tilesFor(name);
      const tint = tiles[0] === 0 || tiles[0] === WOOL_TILE;
      const col = tint ? colorOf(name) : [1, 1, 1];
      const aboveSame = occupancy.get(`${wx},${wy + 1},${wz}`) === name;
      for (const face of FACES) {
        const [nx, ny, nz] = face.n;
        const neighbor = occupancy.get(`${wx + nx},${wy + ny},${wz + nz}`);
        if (neighbor) {
          if (isOpaqueBlock(neighbor)) continue;
          if (neighbor === name && !isOpaqueBlock(name)) continue;
        }
        const tile = ny > 0 ? tiles[0] : ny < 0 ? tiles[2] : tiles[1];
        const base = V.length / VERTEX_STRIDE;
        for (let k = 0; k < 4; k++) {
          const p = face.v[k];
          const px = p[0];
          let py = p[1];
          const pz = p[2];
          // Water surface sits slightly below a full block, like in Minecraft.
          if (kind === "water" && py === 1 && !aboveSame) py = 0.875;
          // Ambient occlusion from the three neighbours around this face corner.
          let light = face.shade;
          let s1 = false;
          let s2 = false;
          let corner = false;
          if (nx === 0) {
            const sy = py > 0.5 ? 1 : -1;
            const sz = pz > 0.5 ? 1 : -1;
            s1 = opaqueAt(wx + nx, wy + ny + sy, wz + nz);
            s2 = opaqueAt(wx + nx, wy + ny, wz + nz + sz);
            corner = opaqueAt(wx + nx, wy + ny + sy, wz + nz + sz);
          } else if (ny === 0) {
            const sx = px > 0.5 ? 1 : -1;
            const sz = pz > 0.5 ? 1 : -1;
            s1 = opaqueAt(wx + nx + sx, wy + ny, wz + nz);
            s2 = opaqueAt(wx + nx, wy + ny, wz + nz + sz);
            corner = opaqueAt(wx + nx + sx, wy + ny, wz + nz + sz);
          } else {
            const sx = px > 0.5 ? 1 : -1;
            const sy = py > 0.5 ? 1 : -1;
            s1 = opaqueAt(wx + nx + sx, wy + ny, wz + nz);
            s2 = opaqueAt(wx + nx, wy + ny + sy, wz + nz);
            corner = opaqueAt(wx + nx + sx, wy + ny + sy, wz + nz);
          }
          let ao = 3;
          if (s1 && s2) ao = 0;
          else ao = 3 - (s1 ? 1 : 0) - (s2 ? 1 : 0) - (corner ? 1 : 0);
          light *= 0.55 + ao * 0.15;
          V.push(
            lx(wx) + px,
            ly(wy) + py,
            lz(wz) + pz,
            nx,
            ny,
            nz,
            FACE_UV[k][0],
            FACE_UV[k][1],
            tile,
            col[0],
            col[1],
            col[2],
            light,
          );
        }
        I.push(base, base + 2, base + 1, base, base + 3, base + 2);
      }
    }
    uploadMesh(solidMesh, solidV, solidI);
    uploadMesh(blendMesh, blendV, blendI);
  }

  function setField(next) {
    field = next;
    occupancy = new Map();
    const cells = next?.cells || [];
    const palette = next?.palette || [];
    for (let i = 0; i + 3 < cells.length; i += 4) {
      const name = palette[cells[i + 3]] || "stone";
      const wx = next.ox + cells[i];
      const wy = next.oy + cells[i + 1];
      const wz = next.oz + cells[i + 2];
      occupancy.set(`${wx},${wy},${wz}`, name);
    }
    if (next?.dimension) dimension = String(next.dimension);
    if (next?.entities) {
      const self = next.entities.find((e) => e.kind === "bot");
      if (self) bot = self;
      others = next.entities.filter((e) => e.kind === "player");
    }
    // Anchor origin on bot (or field center) so highway coords stay precise
    if (bot) setOriginNear(bot.x, bot.y, bot.z);
    else if (next)
      setOriginNear(next.ox + (next.sx || 0) / 2, next.oy + (next.sy || 0) / 2, next.oz + (next.sz || 0) / 2);
    rebuildVoxelMeshes();
    const n = occupancy.size;
    if (metaEl) {
      metaEl.textContent = n
        ? `${n} cells · ${next.sx}×${next.sy}×${next.sz} @ ${next.ox} ${next.oy} ${next.oz}`
        : "no solid blocks in range";
    }
    if (!seeded && bot) {
      seedCamera();
      seeded = true;
    }
  }

  function setBot(pos, heading, name, botPitch) {
    if (!pos) return;
    const prev = bot;
    const jump =
      prev &&
      Math.hypot(pos.x - prev.x, pos.y - prev.y, pos.z - prev.z) > 32;
    const pitchVal = typeof botPitch === "number" && Number.isFinite(botPitch) ? botPitch : prev?.pitch ?? 0;
    bot = {
      name: name || bot?.name || "unknown",
      kind: "bot",
      x: pos.x,
      y: pos.y,
      z: pos.z,
      yaw: heading,
      pitch: pitchVal,
    };
    // If prediction is close to the real heading, snap prediction to it so we don't drift
    if (predYaw != null && typeof heading === "number") {
      let d = predYaw - heading;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      if (Math.abs(d) < 0.35) predYaw = heading;
    }
    if (predPitch != null && typeof pitchVal === "number") {
      if (Math.abs(predPitch - pitchVal) < 0.25) predPitch = pitchVal;
    }
    if (setOriginNear(pos.x, pos.y, pos.z) && field) rebuildVoxelMeshes();
    if (!seeded || jump) {
      seedCamera();
      seeded = true;
    }
    scheduleDraw();
  }

  /** Instant local camera turn while look buttons are held (prediction). */
  function nudgeLook(dyaw, dpitch) {
    if (mode !== "follow") return;
    if (predYaw == null) predYaw = bot?.yaw ?? 0;
    if (predPitch == null) predPitch = bot?.pitch ?? 0;
    predYaw += dyaw;
    predPitch = Math.max(-1.45, Math.min(1.45, predPitch + dpitch));
    scheduleDraw();
  }

  /** Clear prediction (e.g. when look buttons released). */
  function clearLookPrediction() {
    predYaw = null;
    predPitch = null;
  }

  /** Force follow mode so gamepad movement matches the screen. */
  function ensureFollow() {
    if (mode === "follow") return;
    mode = "follow";
    flying = false;
    flyKeys.clear();
    root?.classList.remove("flying");
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    syncModeButtons();
    notifyKeyOwner();
    scheduleDraw();
  }

  /**
   * Current view facing (radians), matching mineflayer yaw/pitch.
   * Prefer local look prediction while the user is turning so Move
   * forward/left/right/back always match what is on screen.
   */
  function getLook() {
    const yaw = predYaw != null ? predYaw : bot?.yaw ?? 0;
    const pitch = predPitch != null ? predPitch : bot?.pitch ?? 0;
    return { yaw, pitch, mode, person };
  }

  function getPerson() {
    return person;
  }

  function setPlayers(list) {
    others = (list || [])
      .filter((p) => p.position && p.username !== bot?.name)
      .map((p) => ({
        name: p.username,
        kind: "player",
        x: p.position.x,
        y: p.position.y,
        z: p.position.z,
        yaw: p.yaw,
      }));
  }

  function seedCamera() {
    if (!bot) return;
    // Local-space orbit start
    eye = [14, 9, 14];
    lookToward(lx(bot.x), ly(bot.y) + 1, lz(bot.z));
  }

  function lookToward(x, y, z) {
    const dx = x - eye[0];
    const dy = y - eye[1];
    const dz = z - eye[2];
    yaw = Math.atan2(dx, -dz);
    pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }

  function forward() {
    const cp = Math.cos(pitch);
    return [Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
  }

  function rightVec() {
    return [Math.cos(yaw), 0, Math.sin(yaw)];
  }

  function viewportActive() {
    return flying || document.activeElement === canvas || document.pointerLockElement === canvas;
  }

  function ownsKeys() {
    return mode !== "follow" && viewportActive();
  }

  function isFlying() {
    return ownsKeys();
  }

  function syncModeButtons() {
    document.getElementById("survey-follow")?.classList.toggle("on", mode === "follow");
    document.getElementById("survey-orbit")?.classList.toggle("on", mode === "orbit");
    document.getElementById("survey-person-3rd")?.classList.toggle("on", person === "third");
    document.getElementById("survey-person-1st")?.classList.toggle("on", person === "first");
    const hint = document.getElementById("survey-hint");
    if (hint && mode === "follow") {
      hint.textContent =
        person === "first"
          ? "1st person · drag stage to look · gamepad below"
          : "3rd person · drag stage to look · gamepad below";
    }
  }

  function setPerson(next) {
    if (next !== "first" && next !== "third") return;
    person = next;
    try {
      localStorage.setItem("fractal-survey-person", person);
    } catch {
      /* ignore */
    }
    // Person view only applies in follow — jump back so the camera snaps correctly
    if (mode !== "follow") {
      mode = "follow";
      exitFly();
    }
    syncModeButtons();
    scheduleDraw();
  }

  let lastOwns = false;
  function notifyKeyOwner() {
    const owns = ownsKeys();
    if (owns === lastOwns) return;
    lastOwns = owns;
    window.dispatchEvent(new CustomEvent("survey-keys", { detail: { owns } }));
  }

  function captureViewport() {
    if (mode === "follow") {
      notifyKeyOwner();
      return;
    }
    flying = true;
    if (mode === "orbit") mode = "free";
    root?.classList.add("flying");
    syncModeButtons();
    notifyKeyOwner();
  }

  function enterFly() {
    captureViewport();
    canvas.focus();
    canvas.requestPointerLock?.();
  }

  function exitFly() {
    flying = false;
    flyKeys.clear();
    root?.classList.remove("flying");
    if (document.pointerLockElement === canvas) document.exitPointerLock?.();
    if (mode === "free") mode = "orbit";
    syncModeButtons();
    notifyKeyOwner();
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function lerpAngle(a, b, k) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * k;
  }

  function updateSmoothing(dt) {
    if (bot) {
      if (!renderBot.init) {
        renderBot.x = bot.x;
        renderBot.y = bot.y;
        renderBot.z = bot.z;
        renderBot.yaw = bot.yaw ?? 0;
        renderBot.init = true;
      } else {
        const dist = Math.hypot(bot.x - renderBot.x, bot.y - renderBot.y, bot.z - renderBot.z);
        if (dist > 24) {
          renderBot.x = bot.x;
          renderBot.y = bot.y;
          renderBot.z = bot.z;
          renderBot.yaw = bot.yaw ?? renderBot.yaw;
        } else {
          const k = 1 - Math.exp(-dt * 16);
          renderBot.x += (bot.x - renderBot.x) * k;
          renderBot.y += (bot.y - renderBot.y) * k;
          renderBot.z += (bot.z - renderBot.z) * k;
          if (typeof bot.yaw === "number") renderBot.yaw = lerpAngle(renderBot.yaw, bot.yaw, k);
        }
      }
    }
    const seen = new Set();
    for (const p of others) {
      const key = p.name || "player";
      seen.add(key);
      let state = renderPlayers.get(key);
      if (!state) {
        renderPlayers.set(key, { x: p.x, y: p.y, z: p.z, yaw: p.yaw ?? 0 });
        continue;
      }
      const dist = Math.hypot(p.x - state.x, p.y - state.y, p.z - state.z);
      if (dist > 24) {
        state.x = p.x;
        state.y = p.y;
        state.z = p.z;
        if (typeof p.yaw === "number") state.yaw = p.yaw;
      } else {
        const k = 1 - Math.exp(-dt * 16);
        state.x += (p.x - state.x) * k;
        state.y += (p.y - state.y) * k;
        state.z += (p.z - state.z) * k;
        if (typeof p.yaw === "number") state.yaw = lerpAngle(state.yaw, p.yaw, k);
      }
    }
    for (const key of renderPlayers.keys()) {
      if (!seen.has(key)) renderPlayers.delete(key);
    }
  }

  function addBox(V, I, px, py, pz, ox, oy, oz, sx, sy, sz, yawRad, color) {
    const cos = Math.cos(yawRad);
    const sin = Math.sin(yawRad);
    for (const face of FACES) {
      const base = V.length / VERTEX_STRIDE;
      const [nx, ny, nz] = face.n;
      const rnx = nx * cos + nz * sin;
      const rnz = -nx * sin + nz * cos;
      for (let k = 0; k < 4; k++) {
        const p = face.v[k];
        const mx = (p[0] - 0.5) * sx + ox;
        const my = (p[1] - 0.5) * sy + oy;
        const mz = (p[2] - 0.5) * sz + oz;
        const wx = px + mx * cos + mz * sin;
        const wz = pz - mx * sin + mz * cos;
        const wy = py + my;
        V.push(
          wx,
          wy,
          wz,
          rnx,
          ny,
          rnz,
          FACE_UV[k][0],
          FACE_UV[k][1],
          -1,
          color[0],
          color[1],
          color[2],
          face.shade,
        );
      }
      I.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
  }

  function addPlayerModel(V, I, px, py, pz, yawRad, shirt, pants, skin, hair) {
    // legs, body, arms, head, hair, eyes — blocky Minecraft-style player
    addBox(V, I, px, py, pz, -0.125, 0.36, 0, 0.24, 0.68, 0.24, yawRad, pants);
    addBox(V, I, px, py, pz, 0.125, 0.36, 0, 0.24, 0.68, 0.24, yawRad, pants);
    addBox(V, I, px, py, pz, 0, 1.02, 0, 0.5, 0.64, 0.26, yawRad, shirt);
    addBox(V, I, px, py, pz, -0.375, 1.0, 0, 0.23, 0.66, 0.23, yawRad, shirt);
    addBox(V, I, px, py, pz, 0.375, 1.0, 0, 0.23, 0.66, 0.23, yawRad, shirt);
    addBox(V, I, px, py, pz, 0, 1.55, 0, 0.5, 0.48, 0.5, yawRad, skin);
    addBox(V, I, px, py, pz, 0, 1.79, 0, 0.52, 0.08, 0.52, yawRad, hair);
    addBox(V, I, px, py, pz, -0.12, 1.58, -0.252, 0.09, 0.07, 0.01, yawRad, [0.12, 0.11, 0.16]);
    addBox(V, I, px, py, pz, 0.12, 1.58, -0.252, 0.09, 0.07, 0.01, yawRad, [0.12, 0.11, 0.16]);
  }

  function buildEntityMesh() {
    const V = [];
    const I = [];
    // Hide the local bot body in first-person so the camera isn't inside the model
    if (bot && renderBot.init && !(mode === "follow" && person === "first")) {
      addPlayerModel(
        V,
        I,
        lx(renderBot.x),
        ly(renderBot.y),
        lz(renderBot.z),
        renderBot.yaw,
        [0.22, 0.52, 0.86],
        [0.2, 0.26, 0.5],
        [0.82, 0.65, 0.52],
        [0.24, 0.16, 0.1],
      );
    }
    for (const p of others) {
      const st = renderPlayers.get(p.name || "player");
      if (!st) continue;
      addPlayerModel(
        V,
        I,
        lx(st.x),
        ly(st.y),
        lz(st.z),
        st.yaw,
        [0.86, 0.32, 0.22],
        [0.3, 0.28, 0.42],
        [0.82, 0.65, 0.52],
        [0.16, 0.1, 0.06],
      );
    }
    uploadMesh(entityMesh, V, I);
  }

  function skyForDimension() {
    const d = String(dimension || "").toLowerCase();
    if (d.includes("nether")) {
      return { top: [0.16, 0.05, 0.05], bottom: [0.38, 0.13, 0.09], fog: [0.34, 0.11, 0.08] };
    }
    if (d.includes("end")) {
      return { top: [0.03, 0.02, 0.06], bottom: [0.13, 0.09, 0.19], fog: [0.11, 0.08, 0.16] };
    }
    return { top: [0.28, 0.52, 0.92], bottom: [0.72, 0.85, 1.0], fog: [0.72, 0.85, 1.0] };
  }

  function pickBlock() {
    if (!occupancy.size) return null;
    const f = forward();
    // Ray in local space, occupancy keys are world coords
    const pos = [eye[0] + origin[0], eye[1] + origin[1], eye[2] + origin[2]];
    let x = Math.floor(pos[0]);
    let y = Math.floor(pos[1]);
    let z = Math.floor(pos[2]);
    const stepX = f[0] > 0 ? 1 : -1;
    const stepY = f[1] > 0 ? 1 : -1;
    const stepZ = f[2] > 0 ? 1 : -1;
    const tDeltaX = Math.abs(1 / (f[0] || 1e-8));
    const tDeltaY = Math.abs(1 / (f[1] || 1e-8));
    const tDeltaZ = Math.abs(1 / (f[2] || 1e-8));
    let tMaxX = (stepX > 0 ? x + 1 - pos[0] : pos[0] - x) * tDeltaX;
    let tMaxY = (stepY > 0 ? y + 1 - pos[1] : pos[1] - y) * tDeltaY;
    let tMaxZ = (stepZ > 0 ? z + 1 - pos[2] : pos[2] - z) * tDeltaZ;
    for (let i = 0; i < 80; i++) {
      const name = occupancy.get(`${x},${y},${z}`);
      if (name) return { x, y, z, name };
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        tMaxX += tDeltaX;
        x += stepX;
      } else if (tMaxY < tMaxZ) {
        tMaxY += tDeltaY;
        y += stepY;
      } else {
        tMaxZ += tDeltaZ;
        z += stepZ;
      }
    }
    return null;
  }

  function applyLook(dx, dy) {
    yaw += dx * 0.0024;
    pitch = Math.max(-1.45, Math.min(1.45, pitch - dy * 0.0024));
  }

  /** Follow-mode drag look: turn bot + local camera prediction. */
  let followDragging = false;
  let followDragMoved = false;
  let followDragPointerId = null;
  let followDragLastX = 0;
  let followDragLastY = 0;
  const FOLLOW_DRAG_THRESHOLD = 4;
  // Radians per pixel — similar feel to gamepad look steps
  const FOLLOW_LOOK_SENS = 0.0045;

  function emitFollowLook(dxPx, dyPx) {
    if (!dxPx && !dyPx) return;
    let dyaw = dxPx * FOLLOW_LOOK_SENS;
    let dpitch = dyPx * FOLLOW_LOOK_SENS;
    // Match gamepad: invert horizontal yaw in 1st person
    if (person === "first") dyaw = -dyaw;
    nudgeLook(dyaw, dpitch);
    window.dispatchEvent(
      new CustomEvent("survey-turn", {
        detail: { yaw: dyaw, pitch: dpitch },
      }),
    );
    scheduleDraw();
  }

  function endFollowDrag(event) {
    if (!followDragging) return;
    if (followDragPointerId != null && event?.pointerId != null && event.pointerId !== followDragPointerId) {
      return;
    }
    followDragging = false;
    followDragPointerId = null;
    canvas.classList.remove("look-dragging");
    try {
      if (event?.pointerId != null) canvas.releasePointerCapture?.(event.pointerId);
    } catch {
      /* ignore */
    }
    // Clear prediction shortly after drag ends so server pose can settle
    setTimeout(() => {
      if (!followDragging) clearLookPrediction();
    }, 120);
  }

  canvas.addEventListener("click", (event) => {
    // Ignore click after a drag-look gesture
    if (followDragMoved) {
      followDragMoved = false;
      event.preventDefault?.();
      return;
    }
    if (mode === "follow") {
      canvas.focus();
      if (picked) {
        const form = document.getElementById("goto");
        if (form) {
          form.x.value = String(picked.x);
          form.y.value = String(picked.y);
          form.z.value = String(picked.z);
        }
      }
      return;
    }
    if (!flying) enterFly();
    else if (picked) {
      const form = document.getElementById("goto");
      if (form) {
        form.x.value = String(picked.x);
        form.y.value = String(picked.y);
        form.z.value = String(picked.z);
      }
    }
  });
  canvas.addEventListener("dblclick", () => {
    if (!picked) return;
    canvas.dispatchEvent(new CustomEvent("survey-goto", { bubbles: true, detail: picked }));
  });

  // Pointer drag: orbit/free camera OR follow-mode look
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    if (document.pointerLockElement === canvas) return;

    if (mode === "follow") {
      followDragging = true;
      followDragMoved = false;
      followDragPointerId = event.pointerId;
      followDragLastX = event.clientX;
      followDragLastY = event.clientY;
      canvas.classList.add("look-dragging");
      try {
        canvas.setPointerCapture?.(event.pointerId);
      } catch {
        /* ignore */
      }
      canvas.focus?.();
      return;
    }

    dragging = true;
    try {
      canvas.setPointerCapture?.(event.pointerId);
    } catch {
      /* ignore */
    }
  });

  canvas.addEventListener("pointermove", (event) => {
    if (document.pointerLockElement === canvas) {
      applyLook(event.movementX, event.movementY);
      return;
    }

    if (followDragging && mode === "follow") {
      const dx = event.clientX - followDragLastX;
      const dy = event.clientY - followDragLastY;
      followDragLastX = event.clientX;
      followDragLastY = event.clientY;
      if (Math.abs(dx) + Math.abs(dy) >= 1) {
        if (Math.hypot(dx, dy) >= FOLLOW_DRAG_THRESHOLD || followDragMoved) {
          followDragMoved = true;
          emitFollowLook(dx, dy);
        }
      }
      return;
    }

    if (dragging && mode !== "follow") {
      applyLook(event.movementX || 0, event.movementY || 0);
      if (mode === "orbit") {
        mode = "free";
        syncModeButtons();
      }
    }
  });

  canvas.addEventListener("pointerup", endFollowDrag);
  canvas.addEventListener("pointercancel", endFollowDrag);
  canvas.addEventListener("lostpointercapture", () => {
    if (followDragging) {
      followDragging = false;
      followDragPointerId = null;
      canvas.classList.remove("look-dragging");
    }
    dragging = false;
  });

  // Legacy mouse path for free/orbit when pointer events partially unsupported
  canvas.addEventListener("mousedown", (event) => {
    if (event.button === 0 && mode !== "follow" && document.pointerLockElement !== canvas) dragging = true;
  });
  window.addEventListener("mouseup", () => {
    dragging = false;
  });
  window.addEventListener("mousemove", (event) => {
    if (document.pointerLockElement === canvas) applyLook(event.movementX, event.movementY);
    else if (dragging && mode !== "follow" && !followDragging) {
      applyLook(event.movementX, event.movementY);
      if (mode === "orbit") {
        mode = "free";
        syncModeButtons();
      }
    }
  });
  document.addEventListener("pointerlockchange", () => {
    if (document.pointerLockElement === canvas) {
      captureViewport();
    } else if (flying && document.activeElement !== canvas) {
      exitFly();
    } else {
      notifyKeyOwner();
    }
  });
  canvas.addEventListener("focus", () => {
    if (mode === "follow") {
      notifyKeyOwner();
      return;
    }
    captureViewport();
  });
  canvas.addEventListener("keydown", (event) => {
    if (event.code === "Escape") {
      exitFly();
      return;
    }
    if (!ownsKeys()) return;
    if (FLY_CODES.has(event.code)) {
      event.preventDefault();
      flyKeys.add(event.code);
    }
  });
  canvas.addEventListener("keyup", (event) => flyKeys.delete(event.code));
  window.addEventListener("keydown", (event) => {
    if (!ownsKeys()) return;
    if (event.target instanceof HTMLInputElement) return;
    if (FLY_CODES.has(event.code)) {
      event.preventDefault();
      flyKeys.add(event.code);
    }
    if (event.code === "Escape") exitFly();
  });
  window.addEventListener("keyup", (event) => {
    if (FLY_CODES.has(event.code)) flyKeys.delete(event.code);
  });
  canvas.addEventListener("blur", () => {
    flyKeys.clear();
    if (document.pointerLockElement !== canvas) {
      flying = false;
      root?.classList.remove("flying");
      if (mode === "free") mode = "orbit";
      syncModeButtons();
    }
    notifyKeyOwner();
  });

  document.getElementById("survey-follow")?.addEventListener("click", () => {
    mode = "follow";
    exitFly();
    syncModeButtons();
    canvas.focus();
  });
  document.getElementById("survey-orbit")?.addEventListener("click", () => {
    mode = "orbit";
    exitFly();
    syncModeButtons();
    if (document.activeElement === canvas) canvas.blur();
  });
  document.getElementById("survey-person-3rd")?.addEventListener("click", () => {
    setPerson("third");
    canvas.focus();
  });
  document.getElementById("survey-person-1st")?.addEventListener("click", () => {
    setPerson("first");
    canvas.focus();
  });
  document.querySelectorAll(".rad").forEach((btn) => {
    btn.addEventListener("click", () => {
      radius = Number(btn.getAttribute("data-r")) || 20;
      document.querySelectorAll(".rad").forEach((b) => b.classList.toggle("on", b === btn));
      window.dispatchEvent(new CustomEvent("survey-radius", { detail: radius }));
    });
  });

  function stepFly(dt) {
    if (!ownsKeys()) return;
    const f = forward();
    const r = rightVec();
    let speed = flyKeys.has("ShiftLeft") ? 6 : flyKeys.has("KeyR") ? 38 : 16;
    speed *= dt;
    if (flyKeys.has("KeyW")) {
      eye[0] += f[0] * speed;
      eye[1] += f[1] * speed;
      eye[2] += f[2] * speed;
    }
    if (flyKeys.has("KeyS")) {
      eye[0] -= f[0] * speed;
      eye[1] -= f[1] * speed;
      eye[2] -= f[2] * speed;
    }
    if (flyKeys.has("KeyD")) {
      eye[0] += r[0] * speed;
      eye[2] += r[2] * speed;
    }
    if (flyKeys.has("KeyA")) {
      eye[0] -= r[0] * speed;
      eye[2] -= r[2] * speed;
    }
    if (flyKeys.has("Space") || flyKeys.has("KeyE")) eye[1] += speed;
    if (flyKeys.has("KeyC") || flyKeys.has("KeyQ")) eye[1] -= speed;
  }

  function placeCamera(dt) {
    if (!bot) return;
    const src = renderBot.init ? renderBot : bot;
    const bx = lx(src.x);
    const by = ly(src.y);
    const bz = lz(src.z);
    if (mode === "orbit" && !ownsKeys()) {
      // Slow continuous orbit around the bot (camera only)
      orbitAngle += dt * 0.18;
      const dist = Math.max(12, radius * 0.7);
      eye = [bx + Math.cos(orbitAngle) * dist, by + 8, bz + Math.sin(orbitAngle) * dist];
      lookToward(bx, by + 1.2, bz);
    } else if (mode === "follow") {
      // Prefer predicted look while the user is actively turning (instant feel)
      const useYaw = predYaw != null ? predYaw : bot.yaw || 0;
      // Minecraft pitch: negative = look up, positive = look down
      const usePitch = predPitch != null ? predPitch : bot.pitch || 0;
      // Mineflayer / prismarine yaw: 0 = north (-Z), π/2 = west (-X).
      // Forward unit vector must match setControlState("forward"):
      //   fx = -sin(yaw), fz = -cos(yaw)
      const fx = -Math.sin(useYaw);
      const fz = -Math.cos(useYaw);
      const cp = Math.cos(usePitch);
      const sp = Math.sin(usePitch);

      if (person === "first") {
        // First person: eyes of the bot (~1.62 blocks up)
        const eyeH = 1.62;
        const targetEye = [bx, by + eyeH, bz];
        const k = Math.min(1, dt * 22);
        eye[0] += (targetEye[0] - eye[0]) * k;
        eye[1] += (targetEye[1] - eye[1]) * k;
        eye[2] += (targetEye[2] - eye[2]) * k;
        // Look along the bot's facing direction
        const lookAhead = 12;
        const tx = bx + fx * lookAhead * cp;
        const ty = by + eyeH - sp * lookAhead;
        const tz = bz + fz * lookAhead * cp;
        lookToward(tx, ty, tz);
      } else {
        // Third person: over-the-shoulder behind the bot
        const dist = 8;
        const baseHeight = 3.6;
        const pitchLift = usePitch * 2.2;
        const targetEye = [
          bx - fx * dist,
          by + baseHeight + pitchLift,
          bz - fz * dist,
        ];
        const k = Math.min(1, dt * 14);
        eye[0] += (targetEye[0] - eye[0]) * k;
        eye[1] += (targetEye[1] - eye[1]) * k;
        eye[2] += (targetEye[2] - eye[2]) * k;

        const lookAhead = 14;
        const tx = bx + fx * lookAhead * cp;
        const ty = by + 1.4 - sp * lookAhead;
        const tz = bz + fz * lookAhead * cp;
        lookToward(tx, ty, tz);
      }
    }
  }

  function scheduleDraw() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      rafPending = false;
      draw();
    });
  }

  function drawMesh(mesh) {
    if (!mesh.count) return;
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
  }

  function draw() {
    try {
      if (!enabled) {
        // Idle: no continuous rAF while 3D is off (saves battery / GPU)
        gl.clearColor(0.04, 0.03, 0.025, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        if (metaEl) metaEl.textContent = "3D view off";
        return;
      }
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      resize();
      updateSmoothing(dt);
      stepFly(dt);
      placeCamera(dt);
      picked = pickBlock();
      if (hudEl) {
        hudEl.textContent = picked
          ? `${picked.name}  ${picked.x} ${picked.y} ${picked.z}`
          : mode === "follow"
            ? person === "first"
              ? "1st person · WASD steers the bot"
              : "3rd person · WASD steers the bot"
            : flying
              ? "survey flight"
              : "click stage to fly · WASD is camera";
      }
      if (compassEl) {
        let deg = ((yaw * 180) / Math.PI) % 360;
        if (deg < 0) deg += 360;
        const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
        compassEl.textContent = dirs[Math.round(deg / 45) % 8];
      }

      const sky = skyForDimension();
      const fog = sky.fog;
      gl.clearColor(fog[0], fog[1], fog[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // Sky gradient
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.useProgram(skyProg);
      gl.uniform3f(skyLoc.top, sky.top[0], sky.top[1], sky.top[2]);
      gl.uniform3f(skyLoc.bottom, sky.bottom[0], sky.bottom[1], sky.bottom[2]);
      gl.bindVertexArray(skyVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.BACK);

      const aspect = canvas.width / Math.max(1, canvas.height);
      const f = forward();
      const target = [eye[0] + f[0], eye[1] + f[1], eye[2] + f[2]];
      const viewProj = mul(perspective(1.15, aspect, 0.08, 240), lookAt(eye, target, [0, 1, 0]));
      const fogFar = Math.max(48, radius * 2.2);

      gl.useProgram(meshProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, atlasTex);
      gl.uniform1i(loc.atlas, 0);
      gl.uniform1f(loc.atlasCols, ATLAS_COLS);
      gl.uniformMatrix4fv(loc.viewProj, false, viewProj);
      gl.uniform3f(loc.cam, eye[0], eye[1], eye[2]);
      gl.uniform3f(loc.fog, fog[0], fog[1], fog[2]);
      gl.uniform1f(loc.fogFar, fogFar);

      // Opaque terrain (includes cutout glass and leaves)
      drawMesh(solidMesh);

      // Players (blocky models, smoothed)
      buildEntityMesh();
      drawMesh(entityMesh);

      // Translucent terrain (water, ice, portals)
      if (blendMesh.count) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.disable(gl.CULL_FACE);
        drawMesh(blendMesh);
        gl.enable(gl.CULL_FACE);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }

      scheduleDraw();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (metaEl) metaEl.textContent = `draw: ${message}`;
      console.error(err);
      if (enabled) scheduleDraw();
    }
  }

  function setEnabled(on) {
    const next = Boolean(on);
    if (enabled === next) return;
    enabled = next;
    if (!enabled) {
      // Drop terrain so memory is free and next enable starts clean
      field = null;
      occupancy = new Map();
      others = [];
      uploadMesh(solidMesh, [], []);
      uploadMesh(blendMesh, [], []);
      uploadMesh(entityMesh, [], []);
      if (metaEl) metaEl.textContent = "3D view off";
      // one clear frame
      scheduleDraw();
    } else {
      lastT = performance.now();
      scheduleDraw();
    }
  }

  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(() => resize()).observe(canvas.parentElement || canvas);
  }
  window.addEventListener("resize", resize);

  syncModeButtons();

  window.fractalSurvey = {
    setField,
    setBot,
    setPlayers,
    setEnabled,
    isFlying,
    ownsKeys,
    nudgeLook,
    clearLookPrediction,
    ensureFollow,
    getLook,
    getPerson,
    get enabled() {
      return enabled;
    },
    get radius() {
      return radius;
    },
    get mode() {
      return mode;
    },
    get person() {
      return person;
    },
    resize,
  };

  scheduleDraw();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (metaEl) metaEl.textContent = message;
    console.error(err);
    window.fractalSurvey = stub;
  }
})();
