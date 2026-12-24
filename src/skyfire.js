/* ==========================================================================
   Canvas Layer 3 (#air): Radiant 5-Point Topper Star, Stardust Orb Streams,
   & Parabolic Night-Sky Fireworks
   ========================================================================== */

(function (global) {
  'use strict';

  const { clamp, lerp, TOPPER_STARS, STARDUST_PALETTE } = global.WinterArt;

  class SkyfireLayer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = 1;
      this.height = 1;
      this.dpr = 1;

      this.topperStar = null; // null until crowned, or one of TOPPER_STARS
      this.starCrownBurst = 0; // 0..1 celebratory flash when star is placed

      this.orbStreams = [];
      this.rockets = [];
      this.sparks = [];
      this.skyFlash = 0;
    }

    resize(width, height, dpr) {
      this.width = width;
      this.height = height;
      this.dpr = dpr;
      this.canvas.width = Math.round(width * dpr);
      this.canvas.height = Math.round(height * dpr);
    }

    setTopperStar(starId, celebrate) {
      if (!starId) {
        this.topperStar = null;
        return;
      }
      const found = TOPPER_STARS.find((s) => s.id === starId) || TOPPER_STARS[0];
      this.topperStar = found;
      if (celebrate) {
        this.starCrownBurst = 1.0;
      }
    }

    spawnStardustTransfer(fromX, fromY, toX, toY, hexColor) {
      const count = 26;
      for (let i = 0; i < count; i++) {
        const delay = i * 0.016;
        const ctrlX = (fromX + toX) * 0.5 + (Math.random() - 0.5) * 160;
        const ctrlY = Math.min(fromY, toY) - 60 - Math.random() * 90;
        this.orbStreams.push({
          fromX,
          fromY,
          ctrlX,
          ctrlY,
          toX: toX + (Math.random() - 0.5) * 90,
          toY: toY + (Math.random() - 0.5) * 180,
          color: hexColor,
          t: -delay,
          speed: 1.35 + Math.random() * 0.45,
          size: 1.8 + Math.random() * 2.6
        });
      }
    }

    launchFirework(targetX, targetY, onBurstCallback) {
      const startX = targetX + (Math.random() - 0.5) * 60;
      const startY = this.height * 0.76;
      const flightTime = 0.42 + Math.random() * 0.14;

      const paletteChoices = [
        ['#ffe5a3', '#fff6dc', '#f5ab56'],
        ['#ff8fb3', '#ffdbe7', '#ffe29e'],
        ['#70c4ff', '#dcf1ff', '#ffe6a8'],
        ['#5ce6ad', '#d4fff0', '#ffe5a3'],
        ['#ff9d7a', '#ffe3d6', '#f78fb3']
      ];
      const colors = paletteChoices[Math.floor(Math.random() * paletteChoices.length)];

      this.rockets.push({
        startX,
        startY,
        x: startX,
        y: startY,
        targetX,
        targetY: clamp(targetY, this.height * 0.08, this.height * 0.56),
        elapsed: 0,
        duration: flightTime,
        colors,
        trail: [],
        onBurst: onBurstCallback
      });
    }

    explodeFirework(x, y, colors) {
      this.skyFlash = Math.min(1.0, this.skyFlash + 0.65);
      if (!this.burstFlashes) this.burstFlashes = [];
      this.burstFlashes.push({
        x,
        y,
        color: colors[0],
        life: 0,
        maxLife: 0.45
      });

      const petalCount = 104;
      for (let i = 0; i < petalCount; i++) {
        const angle = (i / petalCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
        const ring = i % 3 === 0 ? 0.54 : (i % 5 === 0 ? 1.22 : 0.95);
        const speed = (95 + Math.random() * 155) * ring;
        const col = colors[i % colors.length];

        this.sparks.push({
          x,
          y,
          trail: [{ x, y }],
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          gravity: 82 + Math.random() * 32,
          drag: 0.964,
          color: col,
          size: 1.8 + Math.random() * 1.9,
          life: 0,
          maxLife: 1.25 + Math.random() * 0.75,
          twinkle: Math.random() * 10
        });
      }
    }

    spawnApexCelebrationSparks(x, y, hexColor) {
      for (let i = 0; i < 48; i++) {
        const angle = (i / 48) * Math.PI * 2 + Math.random() * 0.1;
        const speed = 45 + Math.random() * 125;
        this.sparks.push({
          x,
          y,
          trail: [{ x, y }],
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 18,
          gravity: 54,
          drag: 0.955,
          color: i % 2 === 0 ? hexColor : '#ffffff',
          size: 1.6 + Math.random() * 1.8,
          life: 0,
          maxLife: 0.9 + Math.random() * 0.55,
          twinkle: Math.random() * 8
        });
      }
    }

    drawFivePointStarPath(ctx, cx, cy, outerR, innerR, rotation) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const a = rotation + (i * Math.PI) / 5 - Math.PI / 2;
        const px = cx + Math.cos(a) * r;
        const py = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }

    drawTopperStar(ctx, apex, time, galaxyMix, ignite) {
      if (!this.topperStar || !apex.visible) return;
      const starVis = clamp((1 - galaxyMix * 1.25) * clamp((ignite - 0.72) / 0.26, 0, 1), 0, 1);
      if (starVis <= 0.01) return;

      const { x, y } = apex;
      const star = this.topperStar;
      const pulse = 0.92 + 0.08 * Math.sin(time * 2.6);
      const scale = clamp(this.height / 860, 0.72, 1.22) * starVis * (1 + this.starCrownBurst * 0.45);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // 1. Wide atmospheric radial bloom
      const outerBloomR = 78 * scale * pulse;
      const bloom = ctx.createRadialGradient(x, y, 0, x, y, outerBloomR);
      bloom.addColorStop(0, star.halo);
      bloom.addColorStop(0.32, star.halo.replace('0.82', '0.32'));
      bloom.addColorStop(1, 'rgba(255, 240, 200, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(x, y, outerBloomR, 0, Math.PI * 2);
      ctx.fill();

      // 2. Anamorphic 4-point glint rays (wide horizontal flare + delicate vertical flare)
      const hRay = (95 + this.starCrownBurst * 90) * scale;
      const hGrad = ctx.createLinearGradient(x - hRay, y, x + hRay, y);
      hGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      hGrad.addColorStop(0.5, `rgba(255, 248, 228, ${(0.62 * starVis).toFixed(3)})`);
      hGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.strokeStyle = hGrad;
      ctx.lineWidth = 1.6 * scale;
      ctx.beginPath();
      ctx.moveTo(x - hRay, y);
      ctx.lineTo(x + hRay, y);
      ctx.stroke();

      const vRay = 46 * scale;
      const vGrad = ctx.createLinearGradient(x, y - vRay, x, y + vRay);
      vGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      vGrad.addColorStop(0.5, `rgba(255, 248, 228, ${(0.48 * starVis).toFixed(3)})`);
      vGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.strokeStyle = vGrad;
      ctx.lineWidth = 1.3 * scale;
      ctx.beginPath();
      ctx.moveTo(x, y - vRay);
      ctx.lineTo(x, y + vRay);
      ctx.stroke();

      // 3. Crisp 5-Pointed Glowing Star Body
      ctx.shadowColor = star.hex;
      ctx.shadowBlur = 22 * scale;
      ctx.fillStyle = star.hex;
      this.drawFivePointStarPath(ctx, x, y, 22 * scale * pulse, 9.2 * scale * pulse, Math.sin(time * 0.7) * 0.04);
      ctx.fill();

      // Inner white-hot core star
      ctx.shadowBlur = 8 * scale;
      ctx.fillStyle = star.core;
      this.drawFivePointStarPath(ctx, x, y, 11.5 * scale, 5.0 * scale, Math.sin(time * 0.7) * 0.04);
      ctx.fill();

      ctx.restore();
    }

    render(time, dt, apexPos, galaxyMix, ignite) {
      const ctx = this.ctx;
      ctx.save();
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.scale(this.dpr, this.dpr);

      this.skyFlash = Math.max(0, this.skyFlash - dt * 1.8);
      if (this.starCrownBurst > 0) {
        this.starCrownBurst = Math.max(0, this.starCrownBurst - dt * 1.35);
      }

      // 1. Topper Star at Tree Apex
      this.drawTopperStar(ctx, apexPos, time, galaxyMix, ignite);

      ctx.globalCompositeOperation = 'lighter';

      // 2. Stardust Orb Transfer Streams flying into the tree
      for (let i = this.orbStreams.length - 1; i >= 0; i--) {
        const s = this.orbStreams[i];
        s.t += dt * s.speed;
        if (s.t < 0) continue;
        if (s.t >= 1) {
          this.orbStreams.splice(i, 1);
          continue;
        }
        const u = 1 - s.t;
        const px = u * u * s.fromX + 2 * u * s.t * s.ctrlX + s.t * s.t * s.toX;
        const py = u * u * s.fromY + 2 * u * s.t * s.ctrlY + s.t * s.t * s.toY;

        ctx.shadowColor = s.color;
        ctx.shadowBlur = 10;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(px, py, s.size * (1 - s.t * 0.35), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;

      // 3. Rising Firework Rockets
      for (let i = this.rockets.length - 1; i >= 0; i--) {
        const r = this.rockets[i];
        r.elapsed += dt;
        const t = clamp(r.elapsed / r.duration, 0, 1);
        const ease = 1 - Math.pow(1 - t, 2.1);

        r.x = lerp(r.startX, r.targetX, t);
        r.y = lerp(r.startY, r.targetY, ease);
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 12) r.trail.shift();

        // Draw glowing comet tail
        if (r.trail.length > 1) {
          for (let j = 1; j < r.trail.length; j++) {
            const segAlpha = (j / r.trail.length) * 0.72;
            ctx.strokeStyle = `rgba(255, 232, 184, ${segAlpha.toFixed(3)})`;
            ctx.lineWidth = (j / r.trail.length) * 2.2;
            ctx.beginPath();
            ctx.moveTo(r.trail[j - 1].x, r.trail[j - 1].y);
            ctx.lineTo(r.trail[j].x, r.trail[j].y);
            ctx.stroke();
          }
        }

        ctx.fillStyle = '#fff8e6';
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.4, 0, Math.PI * 2);
        ctx.fill();

        if (t >= 1) {
          this.explodeFirework(r.x, r.y, r.colors);
          if (typeof r.onBurst === 'function') r.onBurst();
          this.rockets.splice(i, 1);
        }
      }

      // 3.5 Firework Core Burst Flashes
      if (this.burstFlashes) {
        for (let i = this.burstFlashes.length - 1; i >= 0; i--) {
          const bf = this.burstFlashes[i];
          bf.life += dt;
          if (bf.life >= bf.maxLife) {
            this.burstFlashes.splice(i, 1);
            continue;
          }
          const p = bf.life / bf.maxLife;
          const r = 18 + p * 85;
          const a = (1 - p) * 0.65;
          const g = ctx.createRadialGradient(bf.x, bf.y, 0, bf.x, bf.y, r);
          g.addColorStop(0, `rgba(255, 252, 240, ${a.toFixed(3)})`);
          g.addColorStop(0.4, `rgba(255, 224, 172, ${(a * 0.45).toFixed(3)})`);
          g.addColorStop(1, 'rgba(255, 200, 150, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(bf.x, bf.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 4. Firework & Celebration Burst Sparks
      for (let i = this.sparks.length - 1; i >= 0; i--) {
        const sp = this.sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          this.sparks.splice(i, 1);
          continue;
        }

        const dragStep = Math.pow(sp.drag, dt * 60);
        sp.vx *= dragStep;
        sp.vy = sp.vy * dragStep + sp.gravity * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;

        if (sp.trail) {
          sp.trail.push({ x: sp.x, y: sp.y });
          if (sp.trail.length > 7) sp.trail.shift();
        }

        const progress = sp.life / sp.maxLife;
        const fade = Math.pow(1 - progress, 1.35);
        const flicker = progress > 0.5 ? (0.62 + 0.38 * Math.sin(time * 28 + sp.twinkle)) : 1.0;
        const alpha = clamp(fade * flicker, 0, 1);

        ctx.globalAlpha = alpha;
        if (sp.trail && sp.trail.length > 1) {
          ctx.strokeStyle = sp.color;
          ctx.lineWidth = sp.size;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(sp.trail[0].x, sp.trail[0].y);
          for (let k = 1; k < sp.trail.length; k++) {
            ctx.lineTo(sp.trail[k].x, sp.trail[k].y);
          }
          ctx.stroke();
        }

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.restore();
    }
  }

  global.SkyfireLayer = SkyfireLayer;
})(window);
