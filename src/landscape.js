/* ==========================================================================
   Canvas Layer 1 (#land): Midnight Sky, Milky Way, Aurora, Mountains,
   Pine Treeline, Shimmering Snowfield & 4 Glowing White Deer
   ========================================================================== */

(function (global) {
  'use strict';

  const { mulberry32, clamp, lerp } = global.WinterArt;

  class WinterLandscape {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = 1;
      this.height = 1;
      this.dpr = 1;

      this.bgCache = document.createElement('canvas');
      this.bgCtx = this.bgCache.getContext('2d');

      this.stars = [];
      this.snowGrains = [];
      this.meteors = [];
      this.nextMeteorTime = 3.5;

      this.activeRgbList = [[0.92, 0.82, 0.62], [0.45, 0.84, 0.68]];
      this.initStarsAndGrains();
    }

    initStarsAndGrains() {
      const rand = mulberry32(20261225);
      this.stars = [];

      // Background sky stars + diagonal Milky Way cluster (lower-left to upper-center-right)
      for (let i = 0; i < 680; i++) {
        const inMilkyWay = i < 420;
        let x, y;
        if (inMilkyWay) {
          const t = rand();
          const spread = (rand() + rand() - 1) * 0.13;
          x = clamp(t * 0.82 - 0.04 + spread * 0.65, 0.01, 0.98);
          y = clamp(0.56 - t * 0.54 + spread, 0.02, 0.66);
        } else {
          x = rand();
          y = Math.pow(rand(), 1.15) * 0.64;
        }
        const radius = inMilkyWay
          ? (rand() < 0.08 ? 1.5 + rand() * 0.9 : 0.45 + rand() * 0.95)
          : (0.5 + rand() * 1.15);

        const tintPick = rand();
        const color = tintPick < 0.55
          ? '235, 243, 255'
          : tintPick < 0.82
            ? '255, 238, 208'
            : '182, 218, 255';

        this.stars.push({
          x,
          y,
          r: radius,
          color,
          baseAlpha: 0.25 + rand() * 0.68,
          speed: 0.8 + rand() * 2.4,
          phase: rand() * Math.PI * 2,
          glint: rand() < 0.045
        });
      }

      // Foreground snowfield crystal glints
      this.snowGrains = [];
      for (let i = 0; i < 950; i++) {
        const yNorm = Math.pow(rand(), 0.78); // denser toward bottom foreground
        const y = lerp(0.75, 0.995, yNorm);
        const x = rand();
        const centerDist = Math.abs(x - 0.5);
        const isWarm = centerDist < 0.28 + yNorm * 0.18 ? rand() < 0.65 : rand() < 0.28;
        this.snowGrains.push({
          x,
          y,
          r: lerp(0.55, 1.9, yNorm) * (0.65 + rand() * 0.7),
          warm: isWarm,
          alpha: 0.22 + rand() * 0.62,
          speed: 0.7 + rand() * 1.9,
          phase: rand() * Math.PI * 2
        });
      }
    }

    setPaletteColors(hexList) {
      if (!hexList || !hexList.length) {
        this.activeRgbList = [[0.92, 0.82, 0.62]];
        return;
      }
      this.activeRgbList = hexList.map(global.WinterArt.hexToRgbNormalized);
    }

    resize(width, height, dpr) {
      this.width = width;
      this.height = height;
      this.dpr = dpr;

      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);

      this.bgCache.width = this.canvas.width;
      this.bgCache.height = this.canvas.height;

      this.bakeStaticLandscape();
    }

    bakeStaticLandscape() {
      const ctx = this.bgCtx;
      const w = this.width;
      const h = this.height;
      const dpr = this.dpr;
      const rand = mulberry32(90210);

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. Deep Midnight Sky Gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.76);
      skyGrad.addColorStop(0, '#040a14');
      skyGrad.addColorStop(0.38, '#081322');
      skyGrad.addColorStop(0.74, '#0c1c30');
      skyGrad.addColorStop(1, '#12263d');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // 2. Diagonal Milky Way Nebula Dust Band (left-mid sweeping to top-right-center)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < 28; i++) {
        const t = i / 27;
        const cx = w * (-0.02 + t * 0.76 + (rand() - 0.5) * 0.06);
        const cy = h * (0.52 - t * 0.48 + (rand() - 0.5) * 0.05);
        const rx = w * (0.11 + rand() * 0.11);
        const ry = h * (0.045 + rand() * 0.045);

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.46 + (rand() - 0.5) * 0.15);
        ctx.scale(1, ry / rx);
        const neb = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        neb.addColorStop(0, 'rgba(134, 168, 214, 0.058)');
        neb.addColorStop(0.45, 'rgba(96, 134, 184, 0.028)');
        neb.addColorStop(1, 'rgba(12, 24, 42, 0)');
        ctx.fillStyle = neb;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Fine Milky Way dust speckles baked into sky
      for (let i = 0; i < 2400; i++) {
        const t = rand();
        const gauss = (rand() + rand() + rand() - 1.5) * 0.11;
        const x = w * (t * 0.84 - 0.05 + gauss * 0.55);
        const y = h * (0.54 - t * 0.52 + gauss);
        if (x < 0 || x > w || y < 0 || y > h * 0.68) continue;
        const alpha = (0.05 + rand() * 0.22) * (1 - Math.min(1, Math.abs(gauss) * 6.5));
        ctx.fillStyle = `rgba(210, 228, 252, ${alpha.toFixed(3)})`;
        const s = 0.4 + rand() * 0.9;
        ctx.fillRect(x, y, s, s);
      }
      ctx.restore();

      // 3. Distant Alpine Snow-Capped Mountains (Far Ridge)
      const horizonY = h * 0.725;
      this.drawMountainRange(ctx, w, h, horizonY, [
        [0.00, 0.58], [0.07, 0.53], [0.17, 0.48], [0.26, 0.56],
        [0.35, 0.63], [0.45, 0.68], [0.55, 0.68], [0.64, 0.57],
        [0.75, 0.50], [0.85, 0.45], [0.94, 0.52], [1.00, 0.55]
      ], '#112236', '#0a1523', 'rgba(165, 198, 232, 0.13)');

      // Mid Mountain Ridge
      this.drawMountainRange(ctx, w, h, horizonY, [
        [0.00, 0.63], [0.10, 0.60], [0.21, 0.64], [0.33, 0.68],
        [0.44, 0.71], [0.56, 0.70], [0.68, 0.63], [0.80, 0.59],
        [0.91, 0.62], [1.00, 0.64]
      ], '#0c1a2b', '#07111d', 'rgba(130, 168, 204, 0.08)');

      // Soft valley mist above treeline
      const mistGrad = ctx.createLinearGradient(0, h * 0.60, 0, horizonY + h * 0.04);
      mistGrad.addColorStop(0, 'rgba(16, 34, 54, 0)');
      mistGrad.addColorStop(0.65, 'rgba(20, 42, 64, 0.26)');
      mistGrad.addColorStop(1, 'rgba(10, 22, 36, 0)');
      ctx.fillStyle = mistGrad;
      ctx.fillRect(0, h * 0.60, w, h * 0.18);

      // 4. Silhouette Pine Forest Treelines on Left & Right Rolling Hills
      this.drawPineTreeline(ctx, w, h, horizonY, rand);

      // 5. Rolling Winter Snowfield Slopes
      const snowGrad = ctx.createLinearGradient(0, horizonY - h * 0.015, 0, h);
      snowGrad.addColorStop(0, '#0c1b2c');
      snowGrad.addColorStop(0.32, '#0a1726');
      snowGrad.addColorStop(0.75, '#08121f');
      snowGrad.addColorStop(1, '#050c16');

      ctx.fillStyle = snowGrad;
      ctx.beginPath();
      ctx.moveTo(0, horizonY - h * 0.012);
      ctx.bezierCurveTo(
        w * 0.26, horizonY + h * 0.018,
        w * 0.68, horizonY - h * 0.022,
        w, horizonY + h * 0.006
      );
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();

      // Subtle snow slope contour highlight on right & left
      const slopeHighlight = ctx.createRadialGradient(
        w * 0.5, horizonY + h * 0.08, w * 0.04,
        w * 0.5, horizonY + h * 0.14, w * 0.56
      );
      slopeHighlight.addColorStop(0, 'rgba(34, 62, 92, 0.24)');
      slopeHighlight.addColorStop(0.6, 'rgba(18, 36, 56, 0.10)');
      slopeHighlight.addColorStop(1, 'rgba(7, 15, 26, 0)');
      ctx.fillStyle = slopeHighlight;
      ctx.fillRect(0, horizonY - h * 0.02, w, h * 0.3);

      ctx.restore();
    }

    drawMountainRange(ctx, w, h, baseLineY, points, topColor, bottomColor, rimColor) {
      const grad = ctx.createLinearGradient(0, h * 0.44, 0, baseLineY);
      grad.addColorStop(0, topColor);
      grad.addColorStop(1, bottomColor);

      ctx.beginPath();
      ctx.moveTo(0, baseLineY + 10);
      for (let i = 0; i < points.length; i++) {
        const px = points[i][0] * w;
        const py = points[i][1] * h;
        if (i === 0) {
          ctx.lineTo(px, py);
        } else {
          const prevX = points[i - 1][0] * w;
          const prevY = points[i - 1][1] * h;
          const midX = (prevX + px) * 0.5;
          const midY = (prevY + py) * 0.5;
          ctx.quadraticCurveTo(prevX, prevY, midX, midY);
          if (i === points.length - 1) {
            ctx.lineTo(px, py);
          }
        }
      }
      ctx.lineTo(w, baseLineY + 10);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Very subtle atmospheric moonlight sheen along mountain ridge
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }

    drawPineTreeline(ctx, w, h, horizonY, rand) {
      ctx.save();
      const treeCount = Math.max(54, Math.floor(w / 18));
      for (let i = 0; i < treeCount; i++) {
        const u = i / (treeCount - 1);
        // Leave central clearing around x = 0.37..0.63 for the main Christmas tree
        if (u > 0.36 && u < 0.64) continue;

        const edgeFade = u <= 0.36
          ? clamp((0.36 - u) / 0.08, 0.25, 1)
          : clamp((u - 0.64) / 0.08, 0.25, 1);

        const x = u * w + (rand() - 0.5) * 14;
        const slopeOffset = Math.sin(u * Math.PI * 2.1) * h * 0.008;
        const baseY = horizonY + slopeOffset + 3;
        const treeH = (16 + rand() * 26) * edgeFade * (h / 860 + 0.35);
        const treeW = treeH * (0.28 + rand() * 0.12);

        ctx.fillStyle = rand() < 0.5 ? '#06101b' : '#081422';
        ctx.beginPath();
        ctx.moveTo(x, baseY - treeH);
        ctx.lineTo(x - treeW * 0.5, baseY);
        ctx.lineTo(x + treeW * 0.5, baseY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    drawAurora(ctx, w, h, time) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // Seamless silky emerald-cyan aurora arc in upper-right sky
      const plumes = 14;
      for (let i = 0; i < plumes; i++) {
        const t = i / (plumes - 1);
        const x = lerp(w * 0.58, w * 0.99, t) + Math.sin(time * 0.25 + i * 0.6) * w * 0.015;
        const y = lerp(h * 0.33, h * 0.22, t) + Math.sin(t * 3.8 + time * 0.35) * h * 0.022;
        const rx = w * (0.075 + Math.sin(t * Math.PI) * 0.035);
        const ry = h * (0.11 + Math.sin(t * Math.PI + 0.4) * 0.045);
        const env = Math.sin(t * Math.PI) * (0.75 + 0.25 * Math.sin(time * 0.5 + i));
        const alpha = 0.048 * env;

        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-0.22 + Math.sin(t * 2.5 + time * 0.2) * 0.08);
        ctx.scale(1, ry / rx);
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        g.addColorStop(0, `rgba(42, 202, 148, ${alpha.toFixed(4)})`);
        g.addColorStop(0.5, `rgba(56, 178, 172, ${(alpha * 0.55).toFixed(4)})`);
        g.addColorStop(1, 'rgba(24, 110, 140, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    drawSnowReflectionPool(ctx, w, h, time, galaxyMix, skyFlash) {
      const treeVisibility = 1 - galaxyMix * 0.72;
      const cx = w * 0.5;
      const baseY = h * 0.865;

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // Soft warm golden + custom-colored ambient light pool under the tree
      const primary = this.activeRgbList[0] || [0.92, 0.82, 0.62];
      const secondary = this.activeRgbList[1] || primary;
      const r = Math.round(lerp(232, primary[0] * 255, 0.45));
      const g = Math.round(lerp(204, primary[1] * 255, 0.45));
      const b = Math.round(lerp(154, primary[2] * 255, 0.45));

      const rx = w * 0.26;
      const ry = h * 0.085;
      ctx.save();
      ctx.translate(cx, baseY);
      ctx.scale(1, ry / rx);
      const poolGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      poolGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(0.20 * treeVisibility).toFixed(3)})`);
      poolGrad.addColorStop(0.48, `rgba(${Math.round(secondary[0] * 255)}, ${Math.round(secondary[1] * 255)}, ${Math.round(secondary[2] * 255)}, ${(0.09 * treeVisibility).toFixed(3)})`);
      poolGrad.addColorStop(1, 'rgba(10, 22, 36, 0)');
      ctx.fillStyle = poolGrad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Horizontal ice/snow specular reflection streaks directly under the tree
      const streakCount = 24;
      for (let i = 0; i < streakCount; i++) {
        const t = i / (streakCount - 1);
        const sy = lerp(h * 0.845, h * 0.985, Math.pow(t, 1.1));
        const halfW = lerp(w * 0.11, w * 0.19, Math.sin(t * Math.PI)) * (0.85 + 0.15 * Math.sin(i * 2.7));
        const shimmer = 0.55 + 0.45 * Math.sin(time * 1.6 + i * 1.9);
        const alpha = (0.045 + (1 - t) * 0.075) * shimmer * treeVisibility;

        const sg = ctx.createLinearGradient(cx - halfW, sy, cx + halfW, sy);
        sg.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
        sg.addColorStop(0.5, `rgba(252, 236, 198, ${alpha.toFixed(3)})`);
        sg.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = sg;
        ctx.fillRect(cx - halfW, sy, halfW * 2, 1.3 + t * 1.1);
      }

      // Optional subtle firework sky flash illumination
      if (skyFlash > 0.005) {
        ctx.fillStyle = `rgba(225, 220, 245, ${(skyFlash * 0.08).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }

      ctx.restore();
    }

    drawDeer(ctx, x, y, scale, facingRight, pose, time) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(facingRight ? scale : -scale, scale);

      const breathe = Math.sin(time * 1.4 + x * 0.02) * 0.5;
      const headBob = pose === 'grazing'
        ? Math.sin(time * 1.9 + x) * 1.2
        : Math.sin(time * 0.9 + x) * 0.6;

      // Soft moonlight glow around the white deer
      ctx.shadowColor = 'rgba(215, 234, 255, 0.65)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = 'rgba(238, 244, 248, 0.92)';
      ctx.strokeStyle = 'rgba(238, 244, 248, 0.92)';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Body silhouette (graceful arch)
      ctx.beginPath();
      ctx.moveTo(-14, -14 + breathe * 0.3);
      ctx.quadraticCurveTo(-4, -18 + breathe * 0.4, 9, -16 + breathe * 0.3);
      ctx.quadraticCurveTo(14, -15, 13, -10);
      ctx.quadraticCurveTo(4, -8, -11, -9);
      ctx.quadraticCurveTo(-16, -10, -14, -14);
      ctx.closePath();
      ctx.fill();

      // Tail
      ctx.beginPath();
      ctx.moveTo(-14, -14);
      ctx.lineTo(-17.5, -16.2);
      ctx.lineTo(-15.2, -11.8);
      ctx.closePath();
      ctx.fill();

      // 4 Slender Legs
      ctx.lineWidth = 1.8;
      // Hind legs
      ctx.beginPath();
      ctx.moveTo(-11.5, -10);
      ctx.lineTo(-13.2, -4);
      ctx.lineTo(-12.2, 0);
      ctx.moveTo(-8.5, -10);
      ctx.lineTo(-9.2, -4);
      ctx.lineTo(-8.5, 0);
      // Front legs
      ctx.moveTo(8.5, -10);
      ctx.lineTo(9.2, -4.5);
      ctx.lineTo(8.8, 0);
      ctx.moveTo(11, -10);
      ctx.lineTo(12.8, -4.5);
      ctx.lineTo(13.4, 0);
      ctx.stroke();

      // Neck & Head
      if (pose === 'grazing') {
        // Grazing lowered neck
        ctx.beginPath();
        ctx.moveTo(9, -15);
        ctx.quadraticCurveTo(16, -12, 20, -4 + headBob * 0.5);
        ctx.lineTo(17, -3 + headBob * 0.5);
        ctx.quadraticCurveTo(13, -9, 7, -10.5);
        ctx.closePath();
        ctx.fill();

        // Head near snow
        ctx.beginPath();
        ctx.ellipse(21.5, -3 + headBob * 0.5, 4.2, 2.2, 0.42, 0, Math.PI * 2);
        ctx.fill();

        // Ear
        ctx.beginPath();
        ctx.ellipse(18.5, -6 + headBob * 0.5, 2.2, 1.0, -0.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Alert upright neck looking toward the tree
        const hx = 15.5;
        const hy = -25.5 + headBob * 0.4;

        ctx.beginPath();
        ctx.moveTo(7.5, -15.5);
        ctx.quadraticCurveTo(11.5, -20, hx - 2, hy + 1.5);
        ctx.lineTo(hx + 1, hy + 3.2);
        ctx.quadraticCurveTo(14.5, -17, 12, -11);
        ctx.closePath();
        ctx.fill();

        // Head
        ctx.beginPath();
        ctx.ellipse(hx + 1.8, hy + 1.2, 4.4, 2.3, -0.12, 0, Math.PI * 2);
        ctx.fill();

        // Ears
        ctx.beginPath();
        ctx.ellipse(hx - 1.4, hy - 1.2, 2.4, 1.0, -0.85, 0, Math.PI * 2);
        ctx.fill();

        // Delicate Antlers for stag pose
        if (pose === 'stag') {
          ctx.lineWidth = 1.15;
          ctx.beginPath();
          ctx.moveTo(hx - 0.2, hy - 0.8);
          ctx.quadraticCurveTo(hx - 2.5, hy - 7, hx + 1.5, hy - 11);
          ctx.moveTo(hx - 1.1, hy - 5.2);
          ctx.lineTo(hx - 4.5, hy - 7.8);
          ctx.moveTo(hx - 0.3, hy - 8.0);
          ctx.lineTo(hx + 3.6, hy - 9.2);
          ctx.stroke();
        }
      }

      // Subtle snow shadow beneath hooves
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(4, 10, 18, 0.38)';
      ctx.beginPath();
      ctx.ellipse(0, 1.2, 16, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    updateAndDrawMeteors(ctx, w, h, time, dt) {
      if (time > this.nextMeteorTime) {
        this.nextMeteorTime = time + 5.5 + Math.random() * 7.5;
        const startX = w * (0.12 + Math.random() * 0.68);
        const startY = h * (0.05 + Math.random() * 0.24);
        const angle = 0.35 + Math.random() * 0.32;
        const speed = 420 + Math.random() * 240;
        this.meteors.push({
          x: startX,
          y: startY,
          vx: Math.cos(angle) * speed * (Math.random() < 0.5 ? 1 : -1),
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 0.65 + Math.random() * 0.35
        });
      }

      for (let i = this.meteors.length - 1; i >= 0; i--) {
        const m = this.meteors[i];
        m.life += dt;
        if (m.life >= m.maxLife) {
          this.meteors.splice(i, 1);
          continue;
        }
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        const p = m.life / m.maxLife;
        const alpha = Math.sin(p * Math.PI) * 0.78;
        const tailX = m.x - m.vx * 0.14;
        const tailY = m.y - m.vy * 0.14;

        const g = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
        g.addColorStop(0, `rgba(255, 250, 235, ${alpha.toFixed(3)})`);
        g.addColorStop(1, 'rgba(180, 215, 255, 0)');
        ctx.strokeStyle = g;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
      }
    }

    render(time, dt, galaxyMix, skyFlash) {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      const dpr = this.dpr;

      ctx.save();
      // Blit pre-baked landscape at native device pixels
      ctx.drawImage(this.bgCache, 0, 0);
      ctx.scale(dpr, dpr);

      // 1. Live undulating Aurora Borealis
      this.drawAurora(ctx, w, h, time);

      // 2. Twinkling night & Milky Way stars
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const tw = 0.62 + 0.38 * Math.sin(time * s.speed + s.phase);
        const alpha = s.baseAlpha * tw;
        const sx = s.x * w;
        const sy = s.y * h;

        ctx.fillStyle = `rgba(${s.color}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();

        if (s.glint && tw > 0.85) {
          ctx.strokeStyle = `rgba(${s.color}, ${(alpha * 0.55).toFixed(3)})`;
          ctx.lineWidth = 0.7;
          const arm = s.r * 3.8;
          ctx.beginPath();
          ctx.moveTo(sx - arm, sy);
          ctx.lineTo(sx + arm, sy);
          ctx.moveTo(sx, sy - arm);
          ctx.lineTo(sx, sy + arm);
          ctx.stroke();
        }
      }

      // 3. Occasional shooting star across upper winter sky
      this.updateAndDrawMeteors(ctx, w, h, time, dt);

      // 4. Dynamic snowfield reflection pool beneath the tree
      this.drawSnowReflectionPool(ctx, w, h, time, galaxyMix, skyFlash);

      // 5. Foreground sparkling snow-crystal grains across the snowfield
      const p0 = this.activeRgbList[0] || [0.92, 0.82, 0.62];
      const warmStr = `${Math.round(lerp(245, p0[0] * 255, 0.35))}, ${Math.round(lerp(218, p0[1] * 255, 0.35))}, ${Math.round(lerp(168, p0[2] * 255, 0.35))}`;

      for (let i = 0; i < this.snowGrains.length; i++) {
        const g = this.snowGrains[i];
        const tw = 0.5 + 0.5 * Math.sin(time * g.speed + g.phase);
        const a = g.alpha * tw;
        ctx.fillStyle = g.warm
          ? `rgba(${warmStr}, ${a.toFixed(3)})`
          : `rgba(175, 212, 245, ${(a * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(g.x * w, g.y * h, g.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 6. Four Glowing White Deer on the Snowfield (matching reference composition)
      const unitScale = clamp(w / 1380, 0.56, 1.15);
      // Left alert stag facing right toward the Christmas tree
      this.drawDeer(ctx, w * 0.205, h * 0.785, 1.25 * unitScale, true, 'stag', time);
      // Far right-center small grazing deer
      this.drawDeer(ctx, w * 0.758, h * 0.762, 0.52 * unitScale, true, 'grazing', time + 1.3);
      // Mid-right grazing deer
      this.drawDeer(ctx, w * 0.842, h * 0.808, 0.84 * unitScale, false, 'grazing', time + 2.7);
      // Far-right alert doe facing left toward the tree
      this.drawDeer(ctx, w * 0.912, h * 0.786, 0.72 * unitScale, false, 'doe', time + 4.1);

      ctx.restore();
    }
  }

  global.WinterLandscape = WinterLandscape;
})(window);
