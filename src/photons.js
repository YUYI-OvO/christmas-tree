/* ==========================================================================
   Canvas Layer 2 (#photons): 40,200-Photon WebGL1 3D Particle Tree & Galaxy
   - Crisp micro-stardust needles + glowing bokeh pearls + golden spiral ribbon
   - Tuned additive dynamic range so individual colors & spiral garland sparkle
   ========================================================================== */

(function (global) {
  'use strict';

  const { mulberry32, clamp, lerp, smoothstep, hexToRgbNormalized, STARDUST_PALETTE } = global.WinterArt;

  const TREE_APEX_Y = 1.66;
  const TREE_BASE_Y = -1.12;

  const FOLIAGE_COUNT = 30500;
  const RIBBON_COUNT = 3700;
  const REFLECT_COUNT = 3800;
  const SNOW_COUNT = 2200;
  const TOTAL_PHOTONS = FOLIAGE_COUNT + RIBBON_COUNT + REFLECT_COUNT;

  const PHOTON_VS = `
    precision highp float;
    attribute vec3 aTreePos;
    attribute vec3 aGalaxyPos;
    attribute vec3 aColor;
    attribute vec4 aMeta; // x: pixelSize, y: phase, z: kind (0=foliage, 1=ribbon, 2=reflect), w: normH (0..1)

    uniform mat4 uProj;
    uniform mat4 uView;
    uniform float uTime;
    uniform float uGalaxyMix;
    uniform float uGatherPull;
    uniform float uIgnite;
    uniform float uDensityGate;
    uniform float uPixelRatio;
    uniform float uViewportH;

    varying vec3 vColor;
    varying float vAlpha;
    varying float vIsBokeh;

    void main() {
      float kind = aMeta.z;
      float phase = aMeta.y;
      float normH = aMeta.w;

      // Sparse shimmer in initial gather phase before adding colors
      float seedFrac = fract(phase * 13.731);
      float densityMask = (kind < 0.5)
        ? smoothstep(seedFrac - 0.05, seedFrac + 0.03, uDensityGate)
        : (kind > 1.5 ? smoothstep(0.25, 0.75, uDensityGate) : 0.85 + 0.15 * uDensityGate);

      // Smooth morph between 3D Christmas Tree and Diagonal Spiral Galaxy
      float m = uGalaxyMix;
      vec3 pos = mix(aTreePos, aGalaxyPos, m);

      // Swirl vortex arc during tree <-> galaxy transition
      float vortex = sin(m * 3.14159265) * (0.95 + fract(phase) * 0.55);
      float cv = cos(vortex);
      float sv = sin(vortex);
      pos.xz = mat2(cv, -sv, sv, cv) * pos.xz;
      pos.y += sin(m * 3.14159265) * (0.16 * sin(phase * 3.0));

      // Long-press gravitational star-gathering in Galaxy mode
      if (uGatherPull > 0.001 && m > 0.35) {
        vec3 core = vec3(0.0, 0.15, 0.0);
        pos = mix(pos, core + normalize(pos - core + 0.0001) * 0.22, uGatherPull * 0.75);
      }

      // Gentle winter breeze sway in tree mode
      float treeWeight = 1.0 - m;
      float breeze = sin(uTime * 0.85 + normH * 3.2 + phase * 0.3) * 0.014 * treeWeight * normH;
      pos.x += breeze;
      pos.z += cos(uTime * 0.72 + normH * 2.7) * 0.012 * treeWeight * normH;

      // Ground reflection horizontal ripple
      if (kind > 1.5 && m < 0.99) {
        pos.x += sin(uTime * 1.8 + phase * 4.0) * 0.028 * treeWeight;
      }

      // Ceremonial bottom-to-top spiral ignition gate
      float igniteThreshold = normH * 0.86;
      float igniteMask = smoothstep(igniteThreshold - 0.02, igniteThreshold + 0.14, uIgnite);

      vec4 viewPos = uView * vec4(pos, 1.0);
      gl_Position = uProj * viewPos;

      float dist = max(1.2, -viewPos.z);
      float twinkle = 0.55 + 0.45 * sin(uTime * (1.9 + fract(phase * 3.7) * 3.1) + phase * 6.2831);

      // Travelling wave along the golden spiral ribbon
      if (kind > 0.5 && kind < 1.5) {
        float wave = 0.78 + 0.36 * sin(normH * 24.0 - uTime * 3.2 + phase);
        twinkle *= wave;
      }

      // Calibrated screen-space point diameter (2.0px fine stardust up to ~11.5px bokeh pearls)
      float screenScale = clamp(uViewportH / 860.0, 0.68, 1.38);
      float perspectiveSize = aMeta.x * screenScale * (4.95 / dist) * uPixelRatio;
      float popBoost = 1.0 + 0.35 * sin(clamp((uIgnite - igniteThreshold) * 7.0, 0.0, 3.14159));

      float galaxySizeScale = mix(1.0, 0.85, m);
      gl_PointSize = clamp(perspectiveSize * popBoost * galaxySizeScale, 1.8 * uPixelRatio, 13.5 * uPixelRatio);

      vIsBokeh = step(4.8, aMeta.x);
      vColor = aColor;

      // Calibrated for premultipliedAlpha: true + blendFuncSeparate(SRC_ALPHA, ONE, ONE, ONE_MINUS_SRC_ALPHA)
      float baseAlpha = (kind > 1.5)
        ? 0.20
        : (kind > 0.5 ? 0.50 : (vIsBokeh > 0.5 ? 0.56 : 0.24));
      float sparseDim = mix(0.62, 1.0, smoothstep(0.24, 0.70, uDensityGate));
      float galaxyDim = mix(1.0, 0.76, m);
      vAlpha = baseAlpha * twinkle * densityMask * igniteMask * sparseDim * galaxyDim;
    }
  `;

  const PHOTON_FS = `
    precision mediump float;
    varying vec3 vColor;
    varying float vAlpha;
    varying float vIsBokeh;

    void main() {
      vec2 uv = gl_PointCoord * 2.0 - 1.0;
      float r2 = dot(uv, uv);
      if (r2 > 1.0 || vAlpha < 0.004) discard;

      // Smooth radial glow that preserves brightness on 2.5px-4px point quads while softening bokeh edges
      float body = pow(1.0 - r2, mix(1.55, 2.15, vIsBokeh));
      float hotCore = exp(-r2 * 5.0) * 0.42;
      float shape = clamp(body * 0.82 + hotCore, 0.0, 1.0);

      // Center glistens softly warm-white while body preserves vivid stardust hue
      vec3 col = mix(vColor, vec3(1.0, 0.99, 0.95), hotCore * 0.55);
      gl_FragColor = vec4(col, vAlpha * shape);
    }
  `;

  const SNOW_VS = `
    precision highp float;
    attribute vec3 aSnowSeed;
    attribute vec2 aSnowMeta;

    uniform mat4 uProj;
    uniform mat4 uView;
    uniform float uTime;
    uniform float uPixelRatio;
    uniform float uViewportH;

    varying float vAlpha;

    void main() {
      float fall = fract(aSnowSeed.y - uTime * aSnowMeta.y * 0.042);
      float y = mix(-2.1, 2.7, fall);
      float angle = aSnowSeed.x * 6.2831853 + sin(uTime * 0.32 + aSnowSeed.z * 6.28) * 0.24;
      float radius = 0.3 + aSnowSeed.z * 4.5;

      vec3 pos = vec3(
        cos(angle) * radius + sin(uTime * 0.55 + y * 1.4) * 0.11,
        y,
        sin(angle) * radius
      );

      vec4 viewPos = uView * vec4(pos, 1.0);
      gl_Position = uProj * viewPos;
      float dist = max(1.2, -viewPos.z);

      float screenScale = clamp(uViewportH / 900.0, 0.6, 1.3);
      gl_PointSize = clamp(aSnowMeta.x * screenScale * (4.8 / dist) * uPixelRatio, 1.0, 6.5 * uPixelRatio);
      float edgeFade = smoothstep(0.0, 0.12, fall) * smoothstep(1.0, 0.85, fall);
      vAlpha = (0.18 + 0.26 * sin(uTime * 1.5 + aSnowSeed.x * 20.0)) * edgeFade;
    }
  `;

  const SNOW_FS = `
    precision mediump float;
    varying float vAlpha;

    void main() {
      vec2 uv = gl_PointCoord * 2.0 - 1.0;
      float r2 = dot(uv, uv);
      if (r2 > 1.0) discard;
      float soft = pow(1.0 - r2, 2.0);
      gl_FragColor = vec4(vec3(0.88, 0.94, 1.0), vAlpha * soft);
    }
  `;

  function createPerspective(fovRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovRad * 0.5);
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, (2 * far * near) * nf, 0
    ]);
  }

  function createLookAtAndRotate(camDist, camElev, pitch, yaw, yOffset) {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);

    const r00 = cy;
    const r01 = 0;
    const r02 = -sy;

    const r10 = sp * sy;
    const r11 = cp;
    const r12 = sp * cy;

    const r20 = cp * sy;
    const r21 = -sp;
    const r22 = cp * cy;

    return new Float32Array([
      r00, r10, r20, 0,
      r01, r11, r21, 0,
      r02, r12, r22, 0,
      0, -yOffset - camElev, -camDist, 1
    ]);
  }

  class PhotonTreeEngine {
    constructor(canvas) {
      this.canvas = canvas;
      this.width = 1;
      this.height = 1;
      this.dpr = 1;

      this.yaw = 0;
      this.yawVelocity = 0.13;
      this.autoSpinSpeed = 0.12;
      this.pitch = 0.06;
      this.zoom = 1.0;

      this.galaxyMix = 0;
      this.targetGalaxyMix = 0;
      this.gatherPull = 0;
      this.targetGatherPull = 0;

      this.ignite = 1.0;
      this.isForming = false;
      this.formingElapsed = 0;
      this.formingDuration = 3.2;

      this.densityGate = 0.26;
      this.targetDensityGate = 0.26;

      this.selectedColorIds = [];
      this.colorSlots = new Uint8Array(TOTAL_PHOTONS);
      this.baseTintJitter = new Float32Array(TOTAL_PHOTONS);
      this.currentColors = new Float32Array(TOTAL_PHOTONS * 3);
      this.targetColors = new Float32Array(TOTAL_PHOTONS * 3);
      this.colorDirty = false;

      this.projMatrix = createPerspective(0.74, 1, 0.15, 35);
      this.viewMatrix = createLookAtAndRotate(5.05, 0.04, 0.06, 0, 0.20);

      this.gl = null;
      this.ctx2d = null;
      this.initGeometry();
      this.initRenderer();
      this.applyPaletteToTargets([]);
      this.currentColors.set(this.targetColors);
      this.uploadColors();
    }

    initGeometry() {
      const rand = mulberry32(20261224);

      this.treePos = new Float32Array(TOTAL_PHOTONS * 3);
      this.galaxyPos = new Float32Array(TOTAL_PHOTONS * 3);
      this.meta = new Float32Array(TOTAL_PHOTONS * 4);

      const TIERS = 12;

      const assignGalaxyCoord = (idx, armHint) => {
        const armCount = 5;
        const arm = (armHint !== undefined ? armHint : Math.floor(rand() * armCount)) % armCount;
        const rNorm = Math.pow(rand(), 0.72);
        const radius = 0.08 + rNorm * 2.75;
        const twist = radius * 1.75 + (arm / armCount) * Math.PI * 2;
        const scatter = (rand() + rand() + rand() - 1.5) * (0.12 + rNorm * 0.28);
        const angle = twist + scatter;

        const gxRaw = Math.cos(angle) * radius;
        const gzRaw = Math.sin(angle) * radius * 0.72;
        const gyRaw = (rand() + rand() - 1.0) * (0.22 * Math.exp(-rNorm * 1.9) + 0.04);

        const tiltZ = 0.42;
        const cz = Math.cos(tiltZ);
        const sz = Math.sin(tiltZ);
        const x1 = gxRaw * cz - gyRaw * sz;
        const y1 = gxRaw * sz + gyRaw * cz + 0.34;

        this.galaxyPos[idx * 3] = x1;
        this.galaxyPos[idx * 3 + 1] = y1;
        this.galaxyPos[idx * 3 + 2] = gzRaw;
      };

      // 1. 12-Tier Scalloped Conical Pine Foliage Photons
      for (let i = 0; i < FOLIAGE_COUNT; i++) {
        const tierFloat = (1 - Math.pow(rand(), 0.62)) * TIERS;
        const tierIdx = clamp(Math.floor(tierFloat), 0, TIERS - 1);
        const tierNorm = tierIdx / (TIERS - 1);

        const tierTopH = lerp(0.08, 1.0, (tierIdx + 1) / TIERS);
        const tierBotH = lerp(0.0, 0.91, tierIdx / TIERS);
        const alongBranch = Math.pow(rand(), 0.54);

        const lobes = Math.max(6, Math.round(11 - tierNorm * 5));
        const theta = rand() * Math.PI * 2;
        const lobeWave = 0.78 + 0.22 * Math.cos(theta * lobes + tierIdx * 1.25);

        const maxConeR = 1.08 * Math.pow(1.0 - tierBotH * 0.93, 0.88) + 0.025;
        // Shell weighting so interior stays airy and outer pine boughs stay crisp
        const shellFactor = lerp(0.42, 1.02, Math.pow(rand(), 0.48));
        const r = alongBranch * maxConeR * lobeWave * shellFactor;

        const hNorm = clamp(
          lerp(tierTopH, tierBotH, Math.pow(alongBranch, 0.85)) + (rand() - 0.5) * 0.042,
          0,
          1
        );
        const y = lerp(TREE_BASE_Y, TREE_APEX_Y, hNorm) - Math.pow(alongBranch, 1.8) * 0.07 * (1 - tierNorm * 0.7);
        const x = Math.cos(theta) * r;
        const z = Math.sin(theta) * r;

        this.treePos[i * 3] = x;
        this.treePos[i * 3 + 1] = y;
        this.treePos[i * 3 + 2] = z;

        assignGalaxyCoord(i, tierIdx);

        // Calibrated pixel diameters: 90% fine stardust (1.1-2.5px), 8% bright needles (2.6-4.0px), 2% bokeh pearls (5.2-8.8px)
        const sizeRoll = rand();
        const pSize = sizeRoll < 0.020
          ? (5.2 + rand() * 3.6)
          : sizeRoll < 0.11
            ? (2.6 + rand() * 1.5)
            : (1.15 + rand() * 1.35);

        this.meta[i * 4] = pSize;
        this.meta[i * 4 + 1] = rand() * 10.0;
        this.meta[i * 4 + 2] = 0.0;
        this.meta[i * 4 + 3] = hNorm;

        this.colorSlots[i] = (tierIdx * 3 + Math.floor(rand() * 17)) % 24;
        this.baseTintJitter[i] = rand();
      }

      // 2. Winding Champagne-Gold Spiral Light Garland Ribbon
      const turns = 4.35;
      for (let j = 0; j < RIBBON_COUNT; j++) {
        const i = FOLIAGE_COUNT + j;
        const t = Math.pow(rand(), 0.90);
        const hNorm = clamp(0.03 + t * 0.94, 0, 0.985);
        const angle = hNorm * turns * Math.PI * 2 + 0.7;

        const coneR = (1.08 * Math.pow(1.0 - hNorm * 0.93, 0.88) + 0.03) * 0.98;
        const ribbonSpread = (rand() + rand() - 1.0) * 0.042 * (1.0 - hNorm * 0.55);
        const ySpread = (rand() + rand() - 1.0) * 0.032;

        const r = coneR + ribbonSpread;
        const x = Math.cos(angle + ribbonSpread * 0.6) * r;
        const z = Math.sin(angle + ribbonSpread * 0.6) * r;
        const y = lerp(TREE_BASE_Y, TREE_APEX_Y, hNorm) + ySpread;

        this.treePos[i * 3] = x;
        this.treePos[i * 3 + 1] = y;
        this.treePos[i * 3 + 2] = z;

        assignGalaxyCoord(i, j % 5);

        const isSpark = rand() < 0.08;
        this.meta[i * 4] = isSpark ? (4.4 + rand() * 2.2) : (1.5 + rand() * 1.4);
        this.meta[i * 4 + 1] = rand() * 10.0;
        this.meta[i * 4 + 2] = 1.0;
        this.meta[i * 4 + 3] = hNorm;

        this.colorSlots[i] = 250;
        this.baseTintJitter[i] = rand();
      }

      // 3. Shimmering Snow-Ground Reflection Photons (tightly hugging the snow plane beneath tree)
      for (let k = 0; k < REFLECT_COUNT; k++) {
        const i = FOLIAGE_COUNT + RIBBON_COUNT + k;
        const theta = rand() * Math.PI * 2;
        const distNorm = Math.pow(rand(), 0.72);
        const radius = 0.05 + distNorm * 1.48;

        const x = Math.cos(theta) * radius * 1.15;
        const z = Math.sin(theta) * radius * 0.85;
        const y = TREE_BASE_Y - 0.02 - Math.pow(distNorm, 1.4) * 0.14 + (rand() - 0.5) * 0.015;

        this.treePos[i * 3] = x;
        this.treePos[i * 3 + 1] = y;
        this.treePos[i * 3 + 2] = z;

        assignGalaxyCoord(i, k % 5);

        this.meta[i * 4] = 1.15 + rand() * 1.65 * (1 - distNorm * 0.4);
        this.meta[i * 4 + 1] = rand() * 10.0;
        this.meta[i * 4 + 2] = 2.0;
        this.meta[i * 4 + 3] = 0.04 + distNorm * 0.22;

        this.colorSlots[i] = k % 24;
        this.baseTintJitter[i] = rand();
      }

      // 4. 3D Falling Snow & Star-Rain Seeds
      this.snowSeed = new Float32Array(SNOW_COUNT * 3);
      this.snowMeta = new Float32Array(SNOW_COUNT * 2);
      for (let s = 0; s < SNOW_COUNT; s++) {
        this.snowSeed[s * 3] = rand();
        this.snowSeed[s * 3 + 1] = rand();
        this.snowSeed[s * 3 + 2] = rand();
        this.snowMeta[s * 2] = 1.1 + Math.pow(rand(), 2.2) * 2.4;
        this.snowMeta[s * 2 + 1] = 0.55 + rand() * 0.95;
      }
    }

    initRenderer() {
      const gl = this.canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true
      }) || this.canvas.getContext('experimental-webgl', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true
      });

      if (!gl) {
        this.ctx2d = this.canvas.getContext('2d');
        return;
      }
      this.gl = gl;

      this.photonProg = this.createProgram(gl, PHOTON_VS, PHOTON_FS);
      this.snowProg = this.createProgram(gl, SNOW_VS, SNOW_FS);

      if (!this.photonProg || !this.snowProg) {
        this.gl = null;
        this.ctx2d = this.canvas.getContext('2d');
        return;
      }

      this.bufTreePos = this.createStaticBuffer(gl, this.treePos);
      this.bufGalaxyPos = this.createStaticBuffer(gl, this.galaxyPos);
      this.bufMeta = this.createStaticBuffer(gl, this.meta);
      this.bufColor = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufColor);
      gl.bufferData(gl.ARRAY_BUFFER, this.currentColors, gl.DYNAMIC_DRAW);

      this.bufSnowSeed = this.createStaticBuffer(gl, this.snowSeed);
      this.bufSnowMeta = this.createStaticBuffer(gl, this.snowMeta);

      this.pLoc = {
        aTreePos: gl.getAttribLocation(this.photonProg, 'aTreePos'),
        aGalaxyPos: gl.getAttribLocation(this.photonProg, 'aGalaxyPos'),
        aColor: gl.getAttribLocation(this.photonProg, 'aColor'),
        aMeta: gl.getAttribLocation(this.photonProg, 'aMeta'),
        uProj: gl.getUniformLocation(this.photonProg, 'uProj'),
        uView: gl.getUniformLocation(this.photonProg, 'uView'),
        uTime: gl.getUniformLocation(this.photonProg, 'uTime'),
        uGalaxyMix: gl.getUniformLocation(this.photonProg, 'uGalaxyMix'),
        uGatherPull: gl.getUniformLocation(this.photonProg, 'uGatherPull'),
        uIgnite: gl.getUniformLocation(this.photonProg, 'uIgnite'),
        uDensityGate: gl.getUniformLocation(this.photonProg, 'uDensityGate'),
        uPixelRatio: gl.getUniformLocation(this.photonProg, 'uPixelRatio'),
        uViewportH: gl.getUniformLocation(this.photonProg, 'uViewportH')
      };

      this.sLoc = {
        aSnowSeed: gl.getAttribLocation(this.snowProg, 'aSnowSeed'),
        aSnowMeta: gl.getAttribLocation(this.snowProg, 'aSnowMeta'),
        uProj: gl.getUniformLocation(this.snowProg, 'uProj'),
        uView: gl.getUniformLocation(this.snowProg, 'uView'),
        uTime: gl.getUniformLocation(this.snowProg, 'uTime'),
        uPixelRatio: gl.getUniformLocation(this.snowProg, 'uPixelRatio'),
        uViewportH: gl.getUniformLocation(this.snowProg, 'uViewportH')
      };
    }

    createStaticBuffer(gl, data) {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      return buf;
    }

    createProgram(gl, vsSource, fsSource) {
      const compile = (type, src) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          console.error('Shader compile error:', gl.getShaderInfoLog(shader));
          gl.deleteShader(shader);
          return null;
        }
        return shader;
      };
      const vs = compile(gl.VERTEX_SHADER, vsSource);
      const fs = compile(gl.FRAGMENT_SHADER, fsSource);
      if (!vs || !fs) return null;

      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error('Program link error:', gl.getProgramInfoLog(prog));
        return null;
      }
      return prog;
    }

    setColors(colorIds, instant) {
      this.selectedColorIds = colorIds.slice();
      if (colorIds.length === 0) {
        this.targetDensityGate = 0.26;
      } else {
        this.targetDensityGate = clamp(0.55 + colorIds.length * 0.13, 0.55, 1.0);
      }
      if (instant) {
        this.densityGate = this.targetDensityGate;
      }

      this.applyPaletteToTargets(colorIds);
      if (instant) {
        this.currentColors.set(this.targetColors);
        this.uploadColors();
        this.colorDirty = false;
      } else {
        this.colorDirty = true;
      }
    }

    applyPaletteToTargets(colorIds) {
      const paletteMap = {};
      STARDUST_PALETTE.forEach((item) => {
        paletteMap[item.id] = {
          primary: hexToRgbNormalized(item.hex),
          secondary: hexToRgbNormalized(item.secondary)
        };
      });

      const activeEntries = colorIds
        .map((id) => paletteMap[id])
        .filter(Boolean);

      const skeletonA = [0.92, 0.78, 0.52];
      const skeletonB = [0.68, 0.80, 0.96];

      for (let i = 0; i < TOTAL_PHOTONS; i++) {
        const slot = this.colorSlots[i];
        const jit = this.baseTintJitter[i];
        let r, g, b;

        if (slot === 250) {
          // Warm champagne-gold spiral ribbon
          r = lerp(0.96, 1.0, jit);
          g = lerp(0.80, 0.90, jit);
          b = lerp(0.46, 0.66, jit);
        } else if (activeEntries.length === 0) {
          const mixT = (slot % 2 === 0) ? jit * 0.5 : 0.5 + jit * 0.5;
          r = lerp(skeletonA[0], skeletonB[0], mixT);
          g = lerp(skeletonA[1], skeletonB[1], mixT);
          b = lerp(skeletonA[2], skeletonB[2], mixT);
        } else {
          // ~14% diamond white/silver glints, ~86% rich stardust color strata
          if (jit > 0.86) {
            r = 0.92;
            g = 0.96;
            b = 1.0;
          } else {
            const pick = activeEntries[slot % activeEntries.length];
            const subMix = jit / 0.86;
            r = lerp(pick.primary[0], pick.secondary[0], subMix * 0.36);
            g = lerp(pick.primary[1], pick.secondary[1], subMix * 0.36);
            b = lerp(pick.primary[2], pick.secondary[2], subMix * 0.36);
          }
        }

        if (i >= FOLIAGE_COUNT + RIBBON_COUNT && jit < 0.35) {
          r = lerp(r, 0.95, 0.5);
          g = lerp(g, 0.80, 0.5);
          b = lerp(b, 0.50, 0.5);
        }

        this.targetColors[i * 3] = r;
        this.targetColors[i * 3 + 1] = g;
        this.targetColors[i * 3 + 2] = b;
      }
    }

    uploadColors() {
      if (!this.gl) return;
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufColor);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.currentColors);
    }

    triggerFormationCeremony() {
      this.isForming = true;
      this.formingElapsed = 0;
      this.ignite = 0.02;
      this.targetGalaxyMix = 0;
      this.targetDensityGate = 1.0;
    }

    setGalaxyExpanded(expanded) {
      this.targetGalaxyMix = expanded ? 1.0 : 0.0;
      if (!expanded) {
        this.targetGatherPull = 0;
      }
    }

    setGatherHolding(holding) {
      this.targetGatherPull = holding ? 1.0 : 0.0;
    }

    addRotationImpulse(deltaX, deltaY) {
      this.yaw += deltaX;
      this.yawVelocity = clamp(deltaX * 22, -2.6, 2.6);
      this.pitch = clamp(this.pitch + deltaY * 0.5, -0.20, 0.34);
    }

    adjustZoom(delta) {
      this.zoom = clamp(this.zoom + delta, 0.76, 1.34);
    }

    resize(width, height, dpr) {
      this.width = width;
      this.height = height;
      this.dpr = dpr;

      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);

      if (this.gl) {
        this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      }
    }

    project3DToScreen(x, y, z) {
      const m = this.viewMatrix;
      const p = this.projMatrix;

      const vx = m[0] * x + m[4] * y + m[8] * z + m[12];
      const vy = m[1] * x + m[5] * y + m[9] * z + m[13];
      const vz = m[2] * x + m[6] * y + m[10] * z + m[14];
      const vw = m[3] * x + m[7] * y + m[11] * z + m[15];

      const cx = p[0] * vx + p[4] * vy + p[8] * vz + p[12] * vw;
      const cy = p[1] * vx + p[5] * vy + p[9] * vz + p[13] * vw;
      const cw = p[3] * vx + p[7] * vy + p[11] * vz + p[15] * vw;

      if (cw <= 0.05) {
        return { x: this.width * 0.5, y: this.height * 0.2, visible: false, depth: cw };
      }
      const ndcX = cx / cw;
      const ndcY = cy / cw;
      return {
        x: (ndcX * 0.5 + 0.5) * this.width,
        y: (0.5 - ndcY * 0.5) * this.height,
        visible: true,
        depth: cw
      };
    }

    getApexScreenPosition() {
      return this.project3DToScreen(0, TREE_APEX_Y + 0.05, 0);
    }

    getKeepsakeScreenPosition() {
      const angle = 0.45;
      const hNorm = 0.46;
      const r = (1.08 * Math.pow(1.0 - hNorm * 0.93, 0.88)) * 0.76;
      const y = lerp(TREE_BASE_Y, TREE_APEX_Y, hNorm);
      return this.project3DToScreen(Math.cos(angle) * r, y, Math.sin(angle) * r);
    }

    update(dt) {
      if (this.colorDirty) {
        const rate = clamp(dt * 4.5, 0.04, 0.35);
        let maxDiff = 0;
        const cur = this.currentColors;
        const tgt = this.targetColors;
        for (let i = 0; i < cur.length; i++) {
          const diff = tgt[i] - cur[i];
          if (Math.abs(diff) > maxDiff) maxDiff = Math.abs(diff);
          cur[i] += diff * rate;
        }
        this.uploadColors();
        if (maxDiff < 0.006) {
          cur.set(tgt);
          this.uploadColors();
          this.colorDirty = false;
        }
      }

      this.galaxyMix += (this.targetGalaxyMix - this.galaxyMix) * clamp(dt * 2.5, 0, 1);
      this.gatherPull += (this.targetGatherPull - this.gatherPull) * clamp(dt * 4.2, 0, 1);
      this.densityGate += (this.targetDensityGate - this.densityGate) * clamp(dt * 3.2, 0, 1);

      let ceremonyCamOffset = 0;
      let ceremonyPitchBoost = 0;
      if (this.isForming) {
        this.formingElapsed += dt;
        const t = clamp(this.formingElapsed / this.formingDuration, 0, 1);
        this.ignite = smoothstep(0.0, 0.92, t);
        ceremonyCamOffset = (1 - smoothstep(0, 1, t)) * -0.85;
        ceremonyPitchBoost = Math.sin(t * Math.PI) * 0.13;
        this.yaw += dt * lerp(1.35, this.autoSpinSpeed, smoothstep(0.3, 1.0, t));
        if (t >= 1) {
          this.isForming = false;
          this.ignite = 1.0;
        }
      } else {
        this.yaw += this.yawVelocity * dt;
        this.yawVelocity += (this.autoSpinSpeed - this.yawVelocity) * clamp(dt * 2.4, 0, 1);
      }

      const aspect = Math.max(0.4, this.width / Math.max(1, this.height));
      const portraitFactor = aspect < 0.85 ? lerp(1.32, 1.0, clamp((aspect - 0.45) / 0.4, 0, 1)) : 1.0;
      const baseDist = (4.88 * portraitFactor) / this.zoom + ceremonyCamOffset + this.galaxyMix * 0.65;

      this.projMatrix = createPerspective(0.74, aspect, 0.15, 35.0);
      this.viewMatrix = createLookAtAndRotate(
        baseDist,
        0.05,
        this.pitch + ceremonyPitchBoost,
        this.yaw,
        0.22 - this.galaxyMix * 0.08
      );
    }

    render(time, dt) {
      this.update(dt);

      if (this.gl) {
        this.renderWebGL(time);
      } else if (this.ctx2d) {
        this.renderFallback2D(time);
      }
    }

    renderWebGL(time) {
      const gl = this.gl;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      // 1. Falling Snow
      gl.useProgram(this.snowProg);
      gl.uniformMatrix4fv(this.sLoc.uProj, false, this.projMatrix);
      gl.uniformMatrix4fv(this.sLoc.uView, false, this.viewMatrix);
      gl.uniform1f(this.sLoc.uTime, time);
      gl.uniform1f(this.sLoc.uPixelRatio, this.dpr);
      gl.uniform1f(this.sLoc.uViewportH, this.height);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufSnowSeed);
      gl.enableVertexAttribArray(this.sLoc.aSnowSeed);
      gl.vertexAttribPointer(this.sLoc.aSnowSeed, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufSnowMeta);
      gl.enableVertexAttribArray(this.sLoc.aSnowMeta);
      gl.vertexAttribPointer(this.sLoc.aSnowMeta, 2, gl.FLOAT, false, 0, 0);

      gl.drawArrays(gl.POINTS, 0, SNOW_COUNT);

      gl.disableVertexAttribArray(this.sLoc.aSnowSeed);
      gl.disableVertexAttribArray(this.sLoc.aSnowMeta);

      // 2. Tree / Ribbon / Ground Reflection / Spiral Galaxy Photons
      gl.useProgram(this.photonProg);
      gl.uniformMatrix4fv(this.pLoc.uProj, false, this.projMatrix);
      gl.uniformMatrix4fv(this.pLoc.uView, false, this.viewMatrix);
      gl.uniform1f(this.pLoc.uTime, time);
      gl.uniform1f(this.pLoc.uGalaxyMix, this.galaxyMix);
      gl.uniform1f(this.pLoc.uGatherPull, this.gatherPull);
      gl.uniform1f(this.pLoc.uIgnite, this.ignite);
      gl.uniform1f(this.pLoc.uDensityGate, this.densityGate);
      gl.uniform1f(this.pLoc.uPixelRatio, this.dpr);
      gl.uniform1f(this.pLoc.uViewportH, this.height);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufTreePos);
      gl.enableVertexAttribArray(this.pLoc.aTreePos);
      gl.vertexAttribPointer(this.pLoc.aTreePos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufGalaxyPos);
      gl.enableVertexAttribArray(this.pLoc.aGalaxyPos);
      gl.vertexAttribPointer(this.pLoc.aGalaxyPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufColor);
      gl.enableVertexAttribArray(this.pLoc.aColor);
      gl.vertexAttribPointer(this.pLoc.aColor, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.bufMeta);
      gl.enableVertexAttribArray(this.pLoc.aMeta);
      gl.vertexAttribPointer(this.pLoc.aMeta, 4, gl.FLOAT, false, 0, 0);

      gl.drawArrays(gl.POINTS, 0, TOTAL_PHOTONS);

      gl.disableVertexAttribArray(this.pLoc.aTreePos);
      gl.disableVertexAttribArray(this.pLoc.aGalaxyPos);
      gl.disableVertexAttribArray(this.pLoc.aColor);
      gl.disableVertexAttribArray(this.pLoc.aMeta);
    }

    renderFallback2D(time) {
      const ctx = this.ctx2d;
      ctx.save();
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.scale(this.dpr, this.dpr);
      ctx.globalCompositeOperation = 'lighter';

      const step = 6;
      const m = this.galaxyMix;
      for (let i = 0; i < TOTAL_PHOTONS; i += step) {
        const normH = this.meta[i * 4 + 3];
        if (normH * 0.86 > this.ignite) continue;

        const x = lerp(this.treePos[i * 3], this.galaxyPos[i * 3], m);
        const y = lerp(this.treePos[i * 3 + 1], this.galaxyPos[i * 3 + 1], m);
        const z = lerp(this.treePos[i * 3 + 2], this.galaxyPos[i * 3 + 2], m);

        const pt = this.project3DToScreen(x, y, z);
        if (!pt.visible) continue;

        const r = Math.round(this.currentColors[i * 3] * 255);
        const g = Math.round(this.currentColors[i * 3 + 1] * 255);
        const b = Math.round(this.currentColors[i * 3 + 2] * 255);
        const tw = 0.55 + 0.45 * Math.sin(time * 2.2 + this.meta[i * 4 + 1]);
        const rad = clamp(this.meta[i * 4] * 0.7, 0.7, 3.8);

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(0.45 * tw).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  global.PhotonTreeEngine = PhotonTreeEngine;
})(window);
