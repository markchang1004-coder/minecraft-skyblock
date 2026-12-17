// Pure WebGL2 Minecraft-style voxel renderer with corner AO, clouds, sun, particles & held block viewmodel
window.MC = window.MC || {};

MC.Renderer = class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) {
      throw new Error("您的瀏覽器不支援 WebGL2，請使用最新版的 Chrome / Edge / Firefox。");
    }
    this.gl = gl;

    this.timeMode = "day"; // "day" | "sunset" | "night"
    this.timeOfDay = 0;
    this.particles = [];

    this.initShaders();
    this.initAtlasTexture();
    this.initDynamicBuffers();
    this.initClouds();
    this.resize();
  }

  compileShader(type, src) {
    const gl = this.gl;
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const err = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error("Shader compile error: " + err);
    }
    return s;
  }

  createProgram(vsSrc, fsSrc) {
    const gl = this.gl;
    const vs = this.compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = this.compileShader(gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error("Program link error: " + gl.getProgramInfoLog(prog));
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return prog;
  }

  initShaders() {
    const gl = this.gl;

    // 1. Main Textured Voxel Shader (position, uv, light/ao, alphaCutout)
    const voxelVS = `#version 300 es
      precision highp float;
      layout(location = 0) in vec3 aPos;
      layout(location = 1) in vec2 aUv;
      layout(location = 2) in float aShade;

      uniform mat4 uViewProj;
      uniform mat4 uModel;
      uniform vec3 uCamPos;

      out vec2 vUv;
      out float vShade;
      out float vDist;

      void main() {
        vec4 worldPos = uModel * vec4(aPos, 1.0);
        vUv = aUv;
        vShade = aShade;
        vDist = length(worldPos.xyz - uCamPos);
        gl_Position = uViewProj * worldPos;
      }
    `;

    const voxelFS = `#version 300 es
      precision highp float;
      in vec2 vUv;
      in float vShade;
      in float vDist;

      uniform sampler2D uAtlas;
      uniform vec3 uFogColor;
      uniform float uFogStart;
      uniform float uFogEnd;
      uniform float uAmbient;
      uniform float uAlphaCutoff;
      uniform float uOpacityScale;
      uniform vec3 uTint;

      out vec4 fragColor;

      void main() {
        vec4 tex = texture(uAtlas, vUv);
        if (tex.a < uAlphaCutoff) discard;
        // Emissive vertices pass shade > 1.05 to stay bright at night
        float light = vShade > 1.05 ? min(vShade, 1.15) : vShade * uAmbient;
        vec3 col = tex.rgb * light * uTint;
        float fog = clamp((vDist - uFogStart) / max(1.0, (uFogEnd - uFogStart)), 0.0, 1.0);
        col = mix(col, uFogColor, fog);
        fragColor = vec4(col, tex.a * uOpacityScale);
      }
    `;

    this.voxelProg = this.createProgram(voxelVS, voxelFS);
    this.voxelLoc = {
      uViewProj: gl.getUniformLocation(this.voxelProg, "uViewProj"),
      uModel: gl.getUniformLocation(this.voxelProg, "uModel"),
      uCamPos: gl.getUniformLocation(this.voxelProg, "uCamPos"),
      uAtlas: gl.getUniformLocation(this.voxelProg, "uAtlas"),
      uFogColor: gl.getUniformLocation(this.voxelProg, "uFogColor"),
      uFogStart: gl.getUniformLocation(this.voxelProg, "uFogStart"),
      uFogEnd: gl.getUniformLocation(this.voxelProg, "uFogEnd"),
      uAmbient: gl.getUniformLocation(this.voxelProg, "uAmbient"),
      uAlphaCutoff: gl.getUniformLocation(this.voxelProg, "uAlphaCutoff"),
      uOpacityScale: gl.getUniformLocation(this.voxelProg, "uOpacityScale"),
      uTint: gl.getUniformLocation(this.voxelProg, "uTint")
    };

    // 2. Simple Flat Color Shader (wireframe selection box, sun, moon, clouds, hand)
    const colorVS = `#version 300 es
      precision highp float;
      layout(location = 0) in vec3 aPos;
      layout(location = 1) in vec4 aColor;

      uniform mat4 uViewProj;
      uniform mat4 uModel;

      out vec4 vColor;

      void main() {
        vColor = aColor;
        gl_Position = uViewProj * uModel * vec4(aPos, 1.0);
      }
    `;

    const colorFS = `#version 300 es
      precision highp float;
      in vec4 vColor;
      uniform vec3 uColorTint;
      out vec4 fragColor;
      void main() {
        fragColor = vec4(vColor.rgb * uColorTint, vColor.a);
      }
    `;

    this.colorProg = this.createProgram(colorVS, colorFS);
    this.colorLoc = {
      uViewProj: gl.getUniformLocation(this.colorProg, "uViewProj"),
      uModel: gl.getUniformLocation(this.colorProg, "uModel"),
      uColorTint: gl.getUniformLocation(this.colorProg, "uColorTint")
    };
  }

  initAtlasTexture() {
    const gl = this.gl;
    const atlas = MC.Textures.getAtlas();
    this.atlasTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  createVoxelMeshBuffer() {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    const stride = 6 * 4; // x, y, z, u, v, shade
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 3 * 4);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 5 * 4);
    gl.bindVertexArray(null);
    return { vao, vbo, count: 0 };
  }

  createColorMeshBuffer() {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    const stride = 7 * 4; // x, y, z, r, g, b, a
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 3 * 4);
    gl.bindVertexArray(null);
    return { vao, vbo, count: 0 };
  }

  initDynamicBuffers() {
    const gl = this.gl;
    this.opaqueMesh = this.createVoxelMeshBuffer();
    this.cutoutMesh = this.createVoxelMeshBuffer();
    this.transMesh = this.createVoxelMeshBuffer();
    this.crackMesh = this.createVoxelMeshBuffer();
    this.particleMesh = this.createVoxelMeshBuffer();
    this.heldBlockMesh = this.createVoxelMeshBuffer();
    this.heldBlockId = -1;

    this.colorBoxMesh = this.createColorMeshBuffer();
    this.skyQuadMesh = this.createColorMeshBuffer();
    this.cloudMesh = this.createColorMeshBuffer();
    this.handMesh = this.createColorMeshBuffer();

    // Build wireframe cube lines (0..1 slightly expanded)
    const e = 0.004;
    const a = -e, b = 1 + e;
    const edges = [
      [a,a,a, b,a,a], [b,a,a, b,a,b], [b,a,b, a,a,b], [a,a,b, a,a,a],
      [a,b,a, b,b,a], [b,b,a, b,b,b], [b,b,b, a,b,b], [a,b,b, a,b,a],
      [a,a,a, a,b,a], [b,a,a, b,b,a], [b,a,b, b,b,b], [a,a,b, a,b,b]
    ];
    const wireData = [];
    for (const [x0,y0,z0,x1,y1,z1] of edges) {
      wireData.push(x0,y0,z0, 0.05,0.05,0.05,0.85, x1,y1,z1, 0.05,0.05,0.05,0.85);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.colorBoxMesh.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(wireData), gl.STATIC_DRAW);
    this.colorBoxMesh.count = wireData.length / 7;

    // Build Steve's blocky first-person arm
    const handVerts = [];
    this.pushColorBox(handVerts, -0.14, -0.45, -0.14, 0.28, 0.72, 0.28, [0.83, 0.65, 0.50, 1.0]);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.handMesh.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(handVerts), gl.STATIC_DRAW);
    this.handMesh.count = handVerts.length / 7;
  }

  pushColorBox(out, x, y, z, w, h, d, col) {
    const [r, g, b, a] = col;
    const faces = [
      // +Y
      { s: 1.0, p: [[x,y+h,z],[x,y+h,z+d],[x+w,y+h,z+d],[x+w,y+h,z]] },
      // -Y
      { s: 0.6, p: [[x,y,z+d],[x,y,z],[x+w,y,z],[x+w,y,z+d]] },
      // -Z
      { s: 0.85, p: [[x+w,y+h,z],[x+w,y,z],[x,y,z],[x,y+h,z]] },
      // +Z
      { s: 0.85, p: [[x,y+h,z+d],[x,y,z+d],[x+w,y,z+d],[x+w,y+h,z+d]] },
      // +X
      { s: 0.75, p: [[x+w,y+h,z+d],[x+w,y,z+d],[x+w,y,z],[x+w,y+h,z]] },
      // -X
      { s: 0.75, p: [[x,y+h,z],[x,y,z],[x,y,z+d],[x,y+h,z+d]] }
    ];
    for (const f of faces) {
      const cr = r * f.s, cg = g * f.s, cb = b * f.s;
      const idx = [0, 1, 2, 0, 2, 3];
      for (const i of idx) {
        const v = f.p[i];
        out.push(v[0], v[1], v[2], cr, cg, cb, a);
      }
    }
  }

  initClouds() {
    const gl = this.gl;
    const verts = [];
    // Iconic blocky Minecraft clouds scattered around the sky
    const cloudDefs = [
      [-42, 26, -30, 14, 1.8, 10], [-18, 26, -45, 20, 1.8, 12], [18, 26, -34, 16, 1.8, 10],
      [-55, 26, 6, 18, 1.8, 12], [-10, 26, 18, 12, 1.8, 8], [26, 26, 14, 22, 1.8, 12],
      [-30, 26, 44, 18, 1.8, 10], [10, 26, 48, 16, 1.8, 10], [50, 26, -12, 14, 1.8, 14],
      [-6, 26, -12, 12, 1.8, 8]
    ];
    for (const [x, y, z, w, h, d] of cloudDefs) {
      this.pushColorBox(verts, x, y, z, w, h, d, [0.98, 0.99, 1.0, 0.86]);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cloudMesh.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    this.cloudMesh.count = verts.length / 7;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
  }

  tileUV(tileIdx) {
    const n = MC.Textures.ATLAS_TILES;
    const step = 1 / n;
    const pad = 0.0006; // prevent sub-pixel texture bleed
    const u0 = (tileIdx % n) * step + pad;
    const v0 = Math.floor(tileIdx / n) * step + pad;
    return [u0, v0, u0 + step - pad * 2, v0 + step - pad * 2];
  }

  // Compute Minecraft corner Ambient Occlusion for one vertex
  vertexAO(world, x, y, z, s1, s2, c) {
    const o1 = world.isOpaque(x + s1[0], y + s1[1], z + s1[2]) ? 1 : 0;
    const o2 = world.isOpaque(x + s2[0], y + s2[1], z + s2[2]) ? 1 : 0;
    const oc = (o1 && o2) ? 1 : (world.isOpaque(x + c[0], y + c[1], z + c[2]) ? 1 : 0);
    const level = (o1 && o2) ? 0 : (3 - (o1 + o2 + oc));
    const table = [0.54, 0.72, 0.86, 1.0];
    return table[level];
  }

  pushFace(out, x, y, z, faceIdx, tileIdx, baseShade, aos, yTopOffset = 0) {
    const [u0, v0, u1, v1] = this.tileUV(tileIdx);
    const yt = y + 1 - yTopOffset;

    let verts;
    switch (faceIdx) {
      case 0: // +Y (top)
        verts = [
          [x,     yt, z,     u0, v0],
          [x,     yt, z + 1, u0, v1],
          [x + 1, yt, z + 1, u1, v1],
          [x + 1, yt, z,     u1, v0]
        ];
        break;
      case 1: // -Y (bottom)
        verts = [
          [x,     y, z + 1, u0, v0],
          [x,     y, z,     u0, v1],
          [x + 1, y, z,     u1, v1],
          [x + 1, y, z + 1, u1, v0]
        ];
        break;
      case 2: // -Z (north)
        verts = [
          [x + 1, yt, z, u0, v0],
          [x + 1, y,  z, u0, v1],
          [x,     y,  z, u1, v1],
          [x,     yt, z, u1, v0]
        ];
        break;
      case 3: // +Z (south)
        verts = [
          [x,     yt, z + 1, u0, v0],
          [x,     y,  z + 1, u0, v1],
          [x + 1, y,  z + 1, u1, v1],
          [x + 1, yt, z + 1, u1, v0]
        ];
        break;
      case 4: // +X (east)
        verts = [
          [x + 1, yt, z + 1, u0, v0],
          [x + 1, y,  z + 1, u0, v1],
          [x + 1, y,  z,     u1, v1],
          [x + 1, yt, z,     u1, v0]
        ];
        break;
      case 5: // -X (west)
        verts = [
          [x, yt, z,     u0, v0],
          [x, y,  z,     u0, v1],
          [x, y,  z + 1, u1, v1],
          [x, yt, z + 1, u1, v0]
        ];
        break;
    }

    const s0 = baseShade * aos[0];
    const s1 = baseShade * aos[1];
    const s2 = baseShade * aos[2];
    const s3 = baseShade * aos[3];
    const shades = [s0, s1, s2, s3];

    // Flip quad diagonal when needed to fix AO interpolation anisotropy
    const order = (aos[0] + aos[2] > aos[1] + aos[3])
      ? [0, 1, 2, 0, 2, 3]
      : [1, 2, 3, 1, 3, 0];

    for (const i of order) {
      const v = verts[i];
      out.push(v[0], v[1], v[2], v[3], v[4], shades[i]);
    }
  }

  pushCrossBlock(out, x, y, z, tileIdx, shade) {
    const [u0, v0, u1, v1] = this.tileUV(tileIdx);
    const pad = 0.14;
    const x0 = x + pad, x1 = x + 1 - pad;
    const z0 = z + pad, z1 = z + 1 - pad;
    const y0 = y, y1 = y + 0.92;

    const quads = [
      // Diag 1 front & back
      [[x0,y1,z0,u0,v0],[x0,y0,z0,u0,v1],[x1,y0,z1,u1,v1],[x1,y1,z1,u1,v0]],
      [[x1,y1,z1,u0,v0],[x1,y0,z1,u0,v1],[x0,y0,z0,u1,v1],[x0,y1,z0,u1,v0]],
      // Diag 2 front & back
      [[x1,y1,z0,u0,v0],[x1,y0,z0,u0,v1],[x0,y0,z1,u1,v1],[x0,y1,z1,u1,v0]],
      [[x0,y1,z1,u0,v0],[x0,y0,z1,u0,v1],[x1,y0,z0,u1,v1],[x1,y1,z0,u1,v0]]
    ];
    for (const q of quads) {
      for (const i of [0, 1, 2, 0, 2, 3]) {
        const v = q[i];
        out.push(v[0], v[1], v[2], v[3], v[4], shade);
      }
    }
  }

  rebuildWorldMesh(world) {
    const gl = this.gl;
    const opaque = [];
    const cutout = [];
    const trans = [];

    // Face neighbor offsets & AO corner sample directions matching pushFace vertex order
    const faceInfo = [
      { // 0: +Y
        n: [0, 1, 0], shade: 1.0,
        ao: [
          [[-1,1,0], [0,1,-1], [-1,1,-1]],
          [[-1,1,0], [0,1,1],  [-1,1,1]],
          [[1,1,0],  [0,1,1],  [1,1,1]],
          [[1,1,0],  [0,1,-1], [1,1,-1]]
        ]
      },
      { // 1: -Y
        n: [0, -1, 0], shade: 0.56,
        ao: [
          [[-1,-1,0], [0,-1,1],  [-1,-1,1]],
          [[-1,-1,0], [0,-1,-1], [-1,-1,-1]],
          [[1,-1,0],  [0,-1,-1], [1,-1,-1]],
          [[1,-1,0],  [0,-1,1],  [1,-1,1]]
        ]
      },
      { // 2: -Z
        n: [0, 0, -1], shade: 0.86,
        ao: [
          [[1,0,-1],  [0,1,-1],  [1,1,-1]],
          [[1,0,-1],  [0,-1,-1], [1,-1,-1]],
          [[-1,0,-1], [0,-1,-1], [-1,-1,-1]],
          [[-1,0,-1], [0,1,-1],  [-1,1,-1]]
        ]
      },
      { // 3: +Z
        n: [0, 0, 1], shade: 0.86,
        ao: [
          [[-1,0,1], [0,1,1],  [-1,1,1]],
          [[-1,0,1], [0,-1,1], [-1,-1,1]],
          [[1,0,1],  [0,-1,1], [1,-1,1]],
          [[1,0,1],  [0,1,1],  [1,1,1]]
        ]
      },
      { // 4: +X
        n: [1, 0, 0], shade: 0.76,
        ao: [
          [[1,0,1],  [1,1,0],  [1,1,1]],
          [[1,0,1],  [1,-1,0], [1,-1,1]],
          [[1,0,-1], [1,-1,0], [1,-1,-1]],
          [[1,0,-1], [1,1,0],  [1,1,-1]]
        ]
      },
      { // 5: -X
        n: [-1, 0, 0], shade: 0.76,
        ao: [
          [[-1,0,-1], [-1,1,0],  [-1,1,-1]],
          [[-1,0,-1], [-1,-1,0], [-1,-1,-1]],
          [[-1,0,1],  [-1,-1,0], [-1,-1,1]],
          [[-1,0,1],  [-1,1,0],  [-1,1,1]]
        ]
      }
    ];

    for (const [k, id] of world.blocks.entries()) {
      const def = MC.BLOCKS[id];
      if (!def || id === MC.BLOCK.AIR) continue;
      const [x, y, z] = world.parseKey(k);

      if (def.cross) {
        const shade = def.emissive ? 1.15 : 0.94;
        this.pushCrossBlock(cutout, x, y, z, def.tiles[0], shade);
        continue;
      }

      const target = def.translucent ? trans : (def.cutout ? cutout : opaque);
      const isFluid = !!def.fluid;
      const aboveSameFluid = isFluid && world.getBlock(x, y + 1, z) === id;
      const yTopOffset = (isFluid && !aboveSameFluid) ? 0.14 : 0;

      for (let f = 0; f < 6; f++) {
        const fi = faceInfo[f];
        const nx = x + fi.n[0], ny = y + fi.n[1], nz = z + fi.n[2];
        const nid = world.getBlock(nx, ny, nz);
        const ndef = MC.BLOCKS[nid];

        // Face culling rules
        if (ndef && ndef.opaque) continue;
        if (def.translucent && nid === id) continue;

        let aos;
        if (def.emissive || isFluid) {
          aos = [1, 1, 1, 1];
        } else {
          aos = [
            this.vertexAO(world, x, y, z, fi.ao[0][0], fi.ao[0][1], fi.ao[0][2]),
            this.vertexAO(world, x, y, z, fi.ao[1][0], fi.ao[1][1], fi.ao[1][2]),
            this.vertexAO(world, x, y, z, fi.ao[2][0], fi.ao[2][1], fi.ao[2][2]),
            this.vertexAO(world, x, y, z, fi.ao[3][0], fi.ao[3][1], fi.ao[3][2])
          ];
        }

        const baseShade = def.emissive ? 1.14 : fi.shade;
        this.pushFace(target, x, y, z, f, def.tiles[f], baseShade, aos, yTopOffset);
      }
    }

    const upload = (mesh, arr) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      mesh.count = arr.length / 6;
    };

    upload(this.opaqueMesh, opaque);
    upload(this.cutoutMesh, cutout);
    upload(this.transMesh, trans);
    world.dirty = false;
  }

  spawnBlockParticles(x, y, z, blockId, count = 14) {
    const def = MC.BLOCKS[blockId];
    if (!def || !def.tiles) return;
    const tileIdx = def.tiles[0];
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + 0.15 + Math.random() * 0.7,
        y: y + 0.15 + Math.random() * 0.7,
        z: z + 0.15 + Math.random() * 0.7,
        vx: (Math.random() - 0.5) * 4.2,
        vy: 1.5 + Math.random() * 3.2,
        vz: (Math.random() - 0.5) * 4.2,
        size: 0.08 + Math.random() * 0.09,
        tile: tileIdx,
        life: 0.45 + Math.random() * 0.35
      });
    }
  }

  updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 14.0 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
  }

  buildHeldBlockMesh(blockId) {
    if (this.heldBlockId === blockId) return;
    this.heldBlockId = blockId;
    const def = MC.BLOCKS[blockId];
    const verts = [];
    if (def && blockId !== MC.BLOCK.AIR) {
      const shades = [1.0, 0.58, 0.86, 0.86, 0.76, 0.76];
      if (def.cross) {
        this.pushCrossBlock(verts, -0.5, -0.5, -0.5, def.tiles[0], 1.0);
      } else {
        for (let f = 0; f < 6; f++) {
          this.pushFace(verts, -0.5, -0.5, -0.5, f, def.tiles[f], def.emissive ? 1.12 : shades[f], [1,1,1,1], 0);
        }
      }
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.heldBlockMesh.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.DYNAMIC_DRAW);
    this.heldBlockMesh.count = verts.length / 6;
  }

  getSkyPalette() {
    if (this.timeMode === "sunset") {
      return {
        sky: [0.85, 0.49, 0.34],
        fog: [0.88, 0.54, 0.38],
        ambient: 0.82,
        sunPos: [70, 14, -40],
        sunColor: [1.0, 0.84, 0.46, 1.0],
        cloudTint: [1.0, 0.86, 0.76]
      };
    }
    if (this.timeMode === "night") {
      return {
        sky: [0.05, 0.08, 0.17],
        fog: [0.06, 0.09, 0.19],
        ambient: 0.42,
        sunPos: [45, 58, -55],
        sunColor: [0.88, 0.93, 1.0, 1.0], // Minecraft square Moon!
        cloudTint: [0.22, 0.26, 0.38]
      };
    }
    // Crisp iconic Minecraft daytime blue sky
    return {
      sky: [0.47, 0.66, 1.0],
      fog: [0.56, 0.74, 1.0],
      ambient: 1.0,
      sunPos: [42, 62, -48],
      sunColor: [1.0, 0.98, 0.82, 1.0],
      cloudTint: [1.0, 1.0, 1.0]
    };
  }

  render(world, player, dt, cameraOverride = null) {
    const gl = this.gl;
    this.resize();
    this.timeOfDay += dt;
    this.updateParticles(dt);

    if (world.dirty) {
      this.rebuildWorldMesh(world);
    }

    const pal = this.getSkyPalette();
    gl.clearColor(pal.sky[0], pal.sky[1], pal.sky[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    const fovRad = ((cameraOverride ? 68 : player.fov) * Math.PI) / 180;
    const proj = MC.Mat4.perspective(MC.Mat4.create(), fovRad, aspect, 0.08, 220);

    const eye = cameraOverride ? cameraOverride.eye : player.getEyePos();
    const targetPt = cameraOverride
      ? cameraOverride.target
      : (() => {
          const look = player.getLookDir();
          return [eye[0] + look[0], eye[1] + look[1], eye[2] + look[2]];
        })();
    const view = MC.Mat4.lookAt(MC.Mat4.create(), eye, targetPt, [0, 1, 0]);
    const viewProj = MC.Mat4.multiply(MC.Mat4.create(), proj, view);
    const ident = MC.Mat4.create();

    // 1. Draw Minecraft square Sun / Moon (follows camera position, no depth write)
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(this.colorProg);
    const sunVerts = [];
    const sPos = pal.sunPos;
    this.pushColorBox(sunVerts, eye[0] + sPos[0] - 5, eye[1] + sPos[1] - 5, eye[2] + sPos[2] - 5, 10, 10, 10, pal.sunColor);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.skyQuadMesh.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(sunVerts), gl.DYNAMIC_DRAW);
    gl.uniformMatrix4fv(this.colorLoc.uViewProj, false, viewProj);
    gl.uniformMatrix4fv(this.colorLoc.uModel, false, ident);
    gl.uniform3f(this.colorLoc.uColorTint, 1, 1, 1);
    gl.bindVertexArray(this.skyQuadMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, sunVerts.length / 7);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);

    // 2. Draw Opaque & Cutout World Blocks
    gl.useProgram(this.voxelProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.uniform1i(this.voxelLoc.uAtlas, 0);
    gl.uniformMatrix4fv(this.voxelLoc.uViewProj, false, viewProj);
    gl.uniformMatrix4fv(this.voxelLoc.uModel, false, ident);
    gl.uniform3fv(this.voxelLoc.uCamPos, eye);
    gl.uniform3fv(this.voxelLoc.uFogColor, pal.fog);
    gl.uniform1f(this.voxelLoc.uFogStart, 52.0);
    gl.uniform1f(this.voxelLoc.uFogEnd, 145.0);
    gl.uniform1f(this.voxelLoc.uAmbient, pal.ambient);
    gl.uniform1f(this.voxelLoc.uOpacityScale, 1.0);
    gl.uniform3f(this.voxelLoc.uTint, 1, 1, 1);

    // Opaque pass
    gl.disable(gl.BLEND);
    gl.uniform1f(this.voxelLoc.uAlphaCutoff, 0.05);
    gl.bindVertexArray(this.opaqueMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.opaqueMesh.count);

    // Cutout pass (leaves, grass, flowers, sapling, torch)
    gl.disable(gl.CULL_FACE);
    gl.uniform1f(this.voxelLoc.uAlphaCutoff, 0.5);
    gl.bindVertexArray(this.cutoutMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.cutoutMesh.count);
    gl.enable(gl.CULL_FACE);

    // 3. Draw Drifting Blocky Clouds
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.colorProg);
    const cloudDrift = ((this.timeOfDay * 0.65) % 140) - 70;
    const cloudModel = MC.Mat4.translate(MC.Mat4.create(), ident, cloudDrift, 0, 0);
    gl.uniformMatrix4fv(this.colorLoc.uViewProj, false, viewProj);
    gl.uniformMatrix4fv(this.colorLoc.uModel, false, cloudModel);
    gl.uniform3fv(this.colorLoc.uColorTint, pal.cloudTint);
    gl.bindVertexArray(this.cloudMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.cloudMesh.count);

    // 4. Draw Translucent Blocks (water, lava, glass, ice)
    gl.useProgram(this.voxelProg);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.uniformMatrix4fv(this.voxelLoc.uViewProj, false, viewProj);
    gl.uniformMatrix4fv(this.voxelLoc.uModel, false, ident);
    gl.uniform1f(this.voxelLoc.uAlphaCutoff, 0.02);
    gl.bindVertexArray(this.transMesh.vao);
    gl.drawArrays(gl.TRIANGLES, 0, this.transMesh.count);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);

    // 5. Draw 3D Break Particles
    if (this.particles.length > 0) {
      const pVerts = [];
      for (const p of this.particles) {
        const s = p.size * 0.5;
        const [u0, v0, u1, v1] = this.tileUV(p.tile);
        const du = (u1 - u0) * 0.35;
        const dv = (v1 - v0) * 0.35;
        // Small camera-facing or cube particle
        const x0 = p.x - s, x1 = p.x + s, y0 = p.y - s, y1 = p.y + s, z0 = p.z - s, z1 = p.z + s;
        const faces = [
          [[x0,y1,z1,u0,v0],[x0,y0,z1,u0,v0+dv],[x1,y0,z1,u0+du,v0+dv],[x1,y1,z1,u0+du,v0], 0.9],
          [[x1,y1,z0,u0,v0],[x1,y0,z0,u0,v0+dv],[x0,y0,z0,u0+du,v0+dv],[x0,y1,z0,u0+du,v0], 0.85],
          [[x0,y1,z0,u0,v0],[x0,y1,z1,u0,v0+dv],[x1,y1,z1,u0+du,v0+dv],[x1,y1,z0,u0+du,v0], 1.0],
          [[x1,y1,z1,u0,v0],[x1,y0,z1,u0,v0+dv],[x1,y0,z0,u0+du,v0+dv],[x1,y1,z0,u0+du,v0], 0.78],
          [[x0,y1,z0,u0,v0],[x0,y0,z0,u0,v0+dv],[x0,y0,z1,u0+du,v0+dv],[x0,y1,z1,u0+du,v0], 0.78]
        ];
        for (const f of faces) {
          for (const idx of [0, 1, 2, 0, 2, 3]) {
            const v = f[idx];
            pVerts.push(v[0], v[1], v[2], v[3], v[4], f[4]);
          }
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.particleMesh.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pVerts), gl.DYNAMIC_DRAW);
      gl.uniform1f(this.voxelLoc.uAlphaCutoff, 0.1);
      gl.bindVertexArray(this.particleMesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, pVerts.length / 6);
    }

    // 6. Draw Target Block Selection Wireframe & Mining Crack Overlay
    if (!cameraOverride && player.target) {
      const t = player.target;

      // Mining crack overlay
      if (player.miningProgress > 0.02) {
        const stage = Math.min(9, Math.floor(player.miningProgress * 10));
        const crackVerts = [];
        for (let f = 0; f < 6; f++) {
          this.pushFace(crackVerts, 0, 0, 0, f, MC.TILE.CRACK_BASE + stage, 1.0, [1,1,1,1], 0);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER, this.crackMesh.vbo);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(crackVerts), gl.DYNAMIC_DRAW);

        const cm = MC.Mat4.create();
        MC.Mat4.translate(cm, cm, t.x - 0.003, t.y - 0.003, t.z - 0.003);
        MC.Mat4.scale(cm, cm, 1.006, 1.006, 1.006);

        gl.useProgram(this.voxelProg);
        gl.uniformMatrix4fv(this.voxelLoc.uModel, false, cm);
        gl.uniform1f(this.voxelLoc.uAlphaCutoff, 0.1);
        gl.bindVertexArray(this.crackMesh.vao);
        gl.drawArrays(gl.TRIANGLES, 0, crackVerts.length / 6);
      }

      // Black 1px wireframe selection box
      gl.useProgram(this.colorProg);
      const bm = MC.Mat4.translate(MC.Mat4.create(), ident, t.x, t.y, t.z);
      gl.uniformMatrix4fv(this.colorLoc.uViewProj, false, viewProj);
      gl.uniformMatrix4fv(this.colorLoc.uModel, false, bm);
      gl.uniform3f(this.colorLoc.uColorTint, 1, 1, 1);
      gl.bindVertexArray(this.colorBoxMesh.vao);
      gl.drawArrays(gl.LINES, 0, this.colorBoxMesh.count);
    }

    // 7. First-person Held Block / Hand Viewmodel
    if (!cameraOverride) {
      this.renderViewmodel(player, aspect, pal);
    }
  }

  renderViewmodel(player, aspect, pal) {
    const gl = this.gl;
    gl.clear(gl.DEPTH_BUFFER_BIT);

    const vmProj = MC.Mat4.perspective(MC.Mat4.create(), (62 * Math.PI) / 180, aspect, 0.05, 10);
    const slot = player.getSelectedSlot();
    const hasBlock = slot && slot.id !== MC.BLOCK.AIR && (player.creative || slot.count > 0);

    const bobX = Math.cos(player.walkBob) * 0.045 * player.bobAmount;
    const bobY = -Math.abs(Math.sin(player.walkBob)) * 0.045 * player.bobAmount;
    const swing = Math.sin(player.swingAnim * Math.PI);

    const model = MC.Mat4.create();
    if (hasBlock) {
      MC.Mat4.translate(model, model, 0.56 + bobX - swing * 0.18, -0.44 + bobY + swing * 0.08, -0.92 - swing * 0.12);
      MC.Mat4.rotateY(model, model, 0.65 - swing * 0.55);
      MC.Mat4.rotateX(model, model, -0.18 - swing * 0.72);
      MC.Mat4.rotateZ(model, model, swing * 0.25);
      MC.Mat4.scale(model, model, 0.36, 0.36, 0.36);

      this.buildHeldBlockMesh(slot.id);
      gl.useProgram(this.voxelProg);
      gl.disable(gl.CULL_FACE);
      gl.uniformMatrix4fv(this.voxelLoc.uViewProj, false, vmProj);
      gl.uniformMatrix4fv(this.voxelLoc.uModel, false, model);
      gl.uniform3f(this.voxelLoc.uCamPos, 0, 0, 0);
      gl.uniform1f(this.voxelLoc.uFogStart, 50.0);
      gl.uniform1f(this.voxelLoc.uFogEnd, 100.0);
      gl.uniform1f(this.voxelLoc.uAmbient, Math.max(0.68, pal.ambient));
      gl.uniform1f(this.voxelLoc.uAlphaCutoff, 0.1);
      gl.bindVertexArray(this.heldBlockMesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, this.heldBlockMesh.count);
      gl.enable(gl.CULL_FACE);
    } else {
      // Steve's blocky hand
      MC.Mat4.translate(model, model, 0.58 + bobX - swing * 0.22, -0.52 + bobY + swing * 0.12, -0.82 - swing * 0.15);
      MC.Mat4.rotateX(model, model, -0.78 - swing * 0.85);
      MC.Mat4.rotateY(model, model, 0.32 - swing * 0.35);
      MC.Mat4.rotateZ(model, model, -0.25);

      gl.useProgram(this.colorProg);
      gl.uniformMatrix4fv(this.colorLoc.uViewProj, false, vmProj);
      gl.uniformMatrix4fv(this.colorLoc.uModel, false, model);
      gl.uniform3f(this.colorLoc.uColorTint, pal.ambient, pal.ambient, pal.ambient);
      gl.bindVertexArray(this.handMesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, this.handMesh.count);
    }
  }
};
