/* ==========================================================================
   Palette, Deterministic Math Utilities & Winter Presets
   ========================================================================== */

(function (global) {
  'use strict';

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function hexToRgbNormalized(hex) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    return [
      ((num >> 16) & 255) / 255,
      ((num >> 8) & 255) / 255,
      (num & 255) / 255
    ];
  }

  // 9 Curated Winter Stardust Colors (positioned in a balanced halo clear of header/footer)
  const STARDUST_PALETTE = [
    {
      id: 'emerald',
      name: '翡翠绿',
      hex: '#3ad493',
      secondary: '#8bf0c2',
      glow: 'rgba(58, 212, 147, 0.75)',
      pos: { x: 0.25, y: 0.38 },
      note: 523.25
    },
    {
      id: 'amber',
      name: '浅琥珀',
      hex: '#f5be62',
      secondary: '#ffe2a8',
      glow: 'rgba(245, 190, 98, 0.75)',
      pos: { x: 0.75, y: 0.36 },
      note: 587.33
    },
    {
      id: 'mistblue',
      name: '雾蓝',
      hex: '#5faef7',
      secondary: '#b4dcff',
      glow: 'rgba(95, 174, 247, 0.75)',
      pos: { x: 0.17, y: 0.52 },
      note: 659.25
    },
    {
      id: 'rose',
      name: '烟粉',
      hex: '#f288ab',
      secondary: '#ffc9db',
      glow: 'rgba(242, 136, 171, 0.75)',
      pos: { x: 0.83, y: 0.50 },
      note: 698.46
    },
    {
      id: 'moonsilver',
      name: '月银',
      hex: '#cfdFF2',
      secondary: '#ffffff',
      glow: 'rgba(215, 230, 248, 0.78)',
      pos: { x: 0.24, y: 0.67 },
      note: 783.99
    },
    {
      id: 'apricot',
      name: '杏桃',
      hex: '#f79e72',
      secondary: '#ffd6bf',
      glow: 'rgba(247, 158, 114, 0.75)',
      pos: { x: 0.76, y: 0.66 },
      note: 880.00
    },
    {
      id: 'glacier',
      name: '冰川青',
      hex: '#4ad8e4',
      secondary: '#b8f7fc',
      glow: 'rgba(74, 216, 228, 0.75)',
      pos: { x: 0.33, y: 0.53 },
      note: 987.77
    },
    {
      id: 'champagne',
      name: '香槟金',
      hex: '#ebd094',
      secondary: '#fff0cc',
      glow: 'rgba(235, 208, 148, 0.76)',
      pos: { x: 0.67, y: 0.25 },
      note: 1046.50
    },
    {
      id: 'berry',
      name: '珊瑚红',
      hex: '#f0627d',
      secondary: '#ffadbc',
      glow: 'rgba(240, 98, 125, 0.76)',
      pos: { x: 0.67, y: 0.53 },
      note: 1174.66
    }
  ];

  // 4 Topper Star Options (graceful upper sky arc clear of top-left header)
  const TOPPER_STARS = [
    {
      id: 'champagne-gold',
      name: '香槟金',
      hex: '#ffe6a8',
      core: '#ffffff',
      halo: 'rgba(255, 224, 150, 0.82)',
      pos: { x: 0.28, y: 0.34 },
      note: 1046.50
    },
    {
      id: 'moon-silver',
      name: '月光银',
      hex: '#e6f0ff',
      core: '#ffffff',
      halo: 'rgba(216, 234, 255, 0.82)',
      pos: { x: 0.41, y: 0.20 },
      note: 1174.66
    },
    {
      id: 'rose-quartz',
      name: '玫瑰粉',
      hex: '#ffc4d2',
      core: '#fff7f9',
      halo: 'rgba(255, 186, 204, 0.82)',
      pos: { x: 0.59, y: 0.20 },
      note: 1318.51
    },
    {
      id: 'glacier-cyan',
      name: '冰川青',
      hex: '#aeefff',
      core: '#f5feff',
      halo: 'rgba(156, 236, 255, 0.82)',
      pos: { x: 0.72, y: 0.34 },
      note: 1567.98
    }
  ];

  const BLESSING_QUOTES = [
    '愿这个冬夜，有一束光专为你亮起。圣诞快乐，岁岁常欢愉。',
    '把漫天星河折成一棵发光的树，送给今年最想念的你。',
    '愿凛冬散尽，星河长明；新的一年，万事顺遂，平安喜乐。',
    '初雪和热咖啡都准备好了，只差一句亲口对你说：圣诞快乐！'
  ];

  const CODE_SHOWCASE_SNIPPET = `// 40,200 Photons · 12-Tier Scalloped Spiral Tree Shader
attribute vec3 aTreePos;    // 12层松针螺旋枝叶坐标
attribute vec3 aGalaxyPos;  // 旋臂星河展开坐标
attribute vec3 aColor;      // 冬夜星尘粒子色彩
uniform float uGalaxyMix;   // 光树 <-> 星河形态插值
uniform float uIgnite;      // 盘旋点亮仪式进度

void main() {
  // 树态与星河态平滑流体变换
  vec3 pos = mix(aTreePos, aGalaxyPos, uGalaxyMix);
  float swirl = sin(uGalaxyMix * 3.14159) * 1.15;
  pos.xz *= mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl));

  // 12层枝叶自下而上逐层点亮
  float tierGate = smoothstep(normH * 0.86, normH * 0.86 + 0.14, uIgnite);
  gl_Position = uProj * uView * vec4(pos, 1.0);
  gl_PointSize = aSize * tierGate * (uViewportH / 920.0) * (5.0 / dist);
}`;

  global.WinterArt = {
    mulberry32,
    clamp,
    lerp,
    smoothstep,
    hexToRgbNormalized,
    STARDUST_PALETTE,
    TOPPER_STARS,
    BLESSING_QUOTES,
    CODE_SHOWCASE_SNIPPET
  };
})(window);
