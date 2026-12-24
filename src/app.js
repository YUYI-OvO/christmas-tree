/* ==========================================================================
   Main Application Controller: Phases, Orbs, Drag/Galaxy/Fireworks UX,
   Keepsake Photo & Blessing Card, Shareable Link & Standalone HTML Export
   ========================================================================== */

(function (global) {
  'use strict';

  const {
    clamp,
    STARDUST_PALETTE,
    TOPPER_STARS,
    BLESSING_QUOTES,
    CODE_SHOWCASE_SNIPPET
  } = global.WinterArt;

  function encodeGiftHash(payload) {
    const json = JSON.stringify(payload);
    const bytes = new TextEncoder().encode(json);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodeGiftHash(hashStr) {
    try {
      const match = (hashStr || '').match(/gift=([A-Za-z0-9\-_]+)/);
      if (!match) return null;
      let b64 = match[1].replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const json = new TextDecoder().decode(bytes);
      return JSON.parse(json);
    } catch (e) {
      console.warn('Invalid gift hash:', e);
      return null;
    }
  }

  function compressImageFile(file, maxDim, quality) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('读取图片失败'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('解析图片失败'));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          let dataUrl = c.toDataURL('image/jpeg', quality);
          // Ensure under ~220KB for crisp single-file HTML sharing
          if (dataUrl.length > 290000) {
            dataUrl = c.toDataURL('image/jpeg', 0.62);
          }
          resolve(dataUrl);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function starSvgMarkup(hex) {
    return `<svg viewBox="0 0 40 40" aria-hidden="true">
      <polygon points="20,2 24.9,14.2 38,15.2 27.9,23.8 31.1,36.6 20,29.6 8.9,36.6 12.1,23.8 2,15.2 15.1,14.2"
        fill="${hex}" stroke="#ffffff" stroke-width="1.1" stroke-linejoin="round" />
    </svg>`;
  }

  class WinterTreeApp {
    constructor() {
      this.landCanvas = document.getElementById('land');
      this.photonCanvas = document.getElementById('photons');
      this.airCanvas = document.getElementById('air');
      this.objectsLayer = document.getElementById('objects');
      this.stageEl = document.getElementById('stage');

      this.hintEl = document.getElementById('hint');
      this.titleEl = document.getElementById('main-title');
      this.phaseActionsEl = document.getElementById('phase-actions');
      this.bottomActionsEl = document.getElementById('bottom-actions');
      this.bottomLeftEl = document.getElementById('bottom-left');

      this.musicBtn = document.getElementById('music-toggle');
      this.codeBtn = document.getElementById('code-toggle');
      this.codeDrawer = document.getElementById('code-drawer');
      this.codeCloseBtn = document.getElementById('code-close');
      this.codePre = document.getElementById('code-showcase');

      this.giftModal = document.getElementById('gift-modal');
      this.letterModal = document.getElementById('letter-modal');
      this.unveilOverlay = document.getElementById('gift-unveil');
      this.toastEl = document.getElementById('toast');

      this.landscape = new global.WinterLandscape(this.landCanvas);
      this.photons = new global.PhotonTreeEngine(this.photonCanvas);
      this.skyfire = new global.SkyfireLayer(this.airCanvas);
      this.music = new global.WinterMusic();

      // State
      this.phase = 'gather'; // 'gather' | 'crown' | 'forming' | 'complete'
      this.selectedColors = [];
      this.colorCounts = {};
      this.topperStarId = null;
      this.galaxyExpanded = false;

      // Gift / Keepsake data
      this.giftData = {
        to: '',
        from: '',
        message: BLESSING_QUOTES[0],
        photo: ''
      };
      this.hasActiveLetter = false;
      this.keepsakePinEl = null;

      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.lastFrameTime = performance.now();
      this.elapsedTime = 0;

      this.initCodeDrawer();
      this.bindResize();
      this.bindStageInteractions();
      this.bindTopControls();
      this.bindGiftDialog();
      this.checkIncomingGift();

      this.handleResize();
      requestAnimationFrame((now) => this.loop(now));
    }

    showToast(msg) {
      this.toastEl.textContent = msg;
      this.toastEl.classList.add('is-visible');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        this.toastEl.classList.remove('is-visible');
      }, 2800);
    }

    initCodeDrawer() {
      const escaped = CODE_SHOWCASE_SNIPPET
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/(\/\/.*)/g, '<span class="code-cm">$1</span>')
        .replace(/\b(attribute|uniform|void|float|vec3|vec4|mat2)\b/g, '<span class="code-kw">$1</span>')
        .replace(/\b(mix|sin|cos|smoothstep|main)\b/g, '<span class="code-fn">$1</span>');
      this.codePre.innerHTML = escaped;
    }

    bindResize() {
      window.addEventListener('resize', () => this.handleResize());
    }

    handleResize() {
      this.width = Math.max(300, window.innerWidth);
      this.height = Math.max(360, window.innerHeight);
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.landscape.resize(this.width, this.height, this.dpr);
      this.photons.resize(this.width, this.height, this.dpr);
      this.skyfire.resize(this.width, this.height, this.dpr);
    }

    bindTopControls() {
      this.musicBtn.addEventListener('click', () => {
        const playing = this.music.toggle();
        this.syncMusicButton(playing);
      });

      this.codeBtn.addEventListener('click', () => {
        const isHidden = this.codeDrawer.hasAttribute('hidden');
        if (isHidden) {
          this.codeDrawer.removeAttribute('hidden');
          this.codeBtn.setAttribute('aria-pressed', 'true');
        } else {
          this.codeDrawer.setAttribute('hidden', '');
          this.codeBtn.setAttribute('aria-pressed', 'false');
        }
      });

      this.codeCloseBtn.addEventListener('click', () => {
        this.codeDrawer.setAttribute('hidden', '');
        this.codeBtn.setAttribute('aria-pressed', 'false');
      });
    }

    syncMusicButton(playing) {
      this.musicBtn.classList.toggle('is-playing', playing);
      this.musicBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
      this.musicBtn.setAttribute('title', playing ? '关闭八音盒配乐' : '开启八音盒配乐');
    }

    isPointNearTreeCone(x, y) {
      const topY = this.height * 0.12;
      const botY = this.height * 0.84;
      if (y < topY || y > botY) return false;
      const normY = (y - topY) / (botY - topY); // 0 at apex, 1 at base
      const halfConeW = (0.04 + normY * 0.22) * Math.min(this.width, this.height * 1.25);
      return Math.abs(x - this.width * 0.5) <= halfConeW;
    }

    handleStageTap(x, y) {
      if (this.phase === 'complete') {
        if (this.galaxyExpanded) {
          if (y < this.height * 0.62 && (x < this.width * 0.24 || x > this.width * 0.76)) {
            this.triggerSkyFirework(x, y);
          } else {
            this.toggleGalaxy(false);
          }
        } else {
          if (this.isPointNearTreeCone(x, y)) {
            this.toggleGalaxy(true);
          } else if (y < this.height * 0.75) {
            this.triggerSkyFirework(x, y);
          }
        }
      } else if (y < this.height * 0.72 && !this.isPointNearTreeCone(x, y)) {
        this.triggerSkyFirework(x, y);
      }
    }

    bindStageInteractions() {
      let pointerActive = false;
      let pointerId = null;
      let lastX = 0;
      let lastY = 0;
      let totalMove = 0;
      let lastGestureMove = 0;
      let downTime = 0;
      let lastTapHandledAt = 0;
      let holdTimer = null;
      let holdingGather = false;

      const clearHold = () => {
        if (holdTimer) {
          clearTimeout(holdTimer);
          holdTimer = null;
        }
        if (holdingGather) {
          holdingGather = false;
          this.photons.setGatherHolding(false);
        }
      };

      this.photonCanvas.addEventListener('pointerdown', (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        pointerActive = true;
        pointerId = e.pointerId;
        lastX = e.clientX;
        lastY = e.clientY;
        totalMove = 0;
        lastGestureMove = 0;
        downTime = performance.now();
        try {
          this.photonCanvas.setPointerCapture(pointerId);
        } catch (_) {
          // Synthetic pointer events may not have an active hardware pointerId
        }

        if (this.phase === 'complete' && this.galaxyExpanded) {
          holdTimer = setTimeout(() => {
            if (pointerActive && totalMove < 12) {
              holdingGather = true;
              this.photons.setGatherHolding(true);
              this.music.playOrbChime(783.99);
            }
          }, 240);
        }
      });

      this.photonCanvas.addEventListener('pointermove', (e) => {
        if (!pointerActive || (pointerId !== null && e.pointerId !== pointerId)) return;
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        totalMove += Math.hypot(dx, dy);
        lastGestureMove = totalMove;

        if (totalMove > 12 && holdTimer) {
          clearTimeout(holdTimer);
          holdTimer = null;
        }

        if (!holdingGather) {
          this.photons.addRotationImpulse(dx * 0.0075, dy * 0.0035);
        }
      });

      const onPointerEnd = (e) => {
        if (!pointerActive) return;
        pointerActive = false;
        const elapsed = performance.now() - downTime;
        const wasHolding = holdingGather;
        lastGestureMove = totalMove;
        clearHold();

        if (totalMove < 10 && elapsed < 750 && !wasHolding) {
          lastTapHandledAt = performance.now();
          this.handleStageTap(e.clientX, e.clientY);
        }
      };

      this.photonCanvas.addEventListener('pointerup', onPointerEnd);
      this.photonCanvas.addEventListener('pointercancel', () => {
        pointerActive = false;
        clearHold();
      });

      // Fallback standard click handler (ensures keyboard/accessibility/synthetic clicks always work)
      this.photonCanvas.addEventListener('click', (e) => {
        if (performance.now() - lastTapHandledAt < 220) return;
        if (lastGestureMove >= 10) return;
        lastTapHandledAt = performance.now();
        this.handleStageTap(e.clientX, e.clientY);
      });

      // Mouse wheel subtle zoom
      this.photonCanvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        this.photons.adjustZoom(-e.deltaY * 0.0006);
      }, { passive: false });
    }

    triggerSkyFirework(x, y) {
      this.skyfire.launchFirework(x, y, () => {
        this.music.playFireworkBurst();
      });
    }

    setPhase(nextPhase) {
      this.phase = nextPhase;
      this.stageEl.setAttribute('data-phase', nextPhase);
      this.renderFloatingObjects();
      this.renderControls();
    }

    renderFloatingObjects() {
      // Clear previous stardust/star buttons (keep keepsake pin if present)
      const oldBtns = this.objectsLayer.querySelectorAll('.light-object');
      oldBtns.forEach((b) => b.remove());

      if (this.phase === 'gather') {
        STARDUST_PALETTE.forEach((item, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'light-object';
          btn.id = `orb-${item.id}`;
          btn.style.left = `${item.pos.x * 100}%`;
          btn.style.top = `${item.pos.y * 100}%`;
          btn.style.setProperty('--orb-color', item.hex);
          btn.style.setProperty('--orb-glow', item.glow);

          const count = this.colorCounts[item.id] || 0;
          btn.innerHTML = `
            <span class="orb-core" style="animation-delay:${(idx * -0.35).toFixed(2)}s"></span>
            <span class="object-label">${item.name}${count > 0 ? `<span class="object-count">×${count}</span>` : ''}</span>
          `;

          this.attachDragOrClickObject(btn, (releaseX, releaseY) => {
            this.addStardustColor(item, releaseX, releaseY);
          });
          this.objectsLayer.appendChild(btn);
        });
      } else if (this.phase === 'crown') {
        TOPPER_STARS.forEach((star, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'light-object';
          btn.id = `star-${star.id}`;
          btn.style.left = `${star.pos.x * 100}%`;
          btn.style.top = `${star.pos.y * 100}%`;
          btn.style.setProperty('--orb-glow', star.halo);

          btn.innerHTML = `
            <span class="star-core" style="animation-delay:${(idx * -0.45).toFixed(2)}s">${starSvgMarkup(star.hex)}</span>
            <span class="object-label">${star.name}顶星</span>
          `;

          this.attachDragOrClickObject(btn, (releaseX, releaseY) => {
            this.crownTreeWithStar(star, releaseX, releaseY);
          });
          this.objectsLayer.appendChild(btn);
        });
      }
    }

    attachDragOrClickObject(btn, onActivate) {
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let origLeft = '';
      let origTop = '';

      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        origLeft = btn.style.left;
        origTop = btn.style.top;
        btn.setPointerCapture(e.pointerId);
      });

      btn.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dist = Math.hypot(e.clientX - startX, e.clientY - startY);
        if (dist > 6) {
          btn.classList.add('is-dragging');
          btn.style.left = `${e.clientX}px`;
          btn.style.top = `${e.clientY}px`;
        }
      });

      const finish = (e) => {
        if (!dragging) return;
        dragging = false;
        btn.classList.remove('is-dragging');
        const rx = e.clientX || this.width * 0.5;
        const ry = e.clientY || this.height * 0.4;
        btn.style.left = origLeft;
        btn.style.top = origTop;
        onActivate(rx, ry);
      };

      btn.addEventListener('pointerup', finish);
      btn.addEventListener('pointercancel', () => {
        dragging = false;
        btn.classList.remove('is-dragging');
        btn.style.left = origLeft;
        btn.style.top = origTop;
      });

      // Keyboard accessibility
      btn.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const rect = btn.getBoundingClientRect();
          onActivate(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
        }
      });
    }

    addStardustColor(item, fromX, fromY) {
      this.selectedColors.push(item.id);
      if (this.selectedColors.length > 12) {
        const removed = this.selectedColors.shift();
        this.colorCounts[removed] = Math.max(0, (this.colorCounts[removed] || 1) - 1);
      }
      this.colorCounts[item.id] = (this.colorCounts[item.id] || 0) + 1;

      this.music.playOrbChime(item.note);
      this.skyfire.spawnStardustTransfer(fromX, fromY, this.width * 0.5, this.height * 0.48, item.hex);
      this.syncTreePalette(false);
      this.renderFloatingObjects();
      this.renderControls();
    }

    syncTreePalette(instant) {
      this.photons.setColors(this.selectedColors, instant);
      const hexes = this.selectedColors.map((id) => {
        const found = STARDUST_PALETTE.find((p) => p.id === id);
        return found ? found.hex : '#e3c99b';
      });
      this.landscape.setPaletteColors(hexes);
    }

    applyRandomPaletteAndLight() {
      // Curated harmonious combinations
      const presets = [
        ['emerald', 'emerald', 'moonsilver', 'amber', 'champagne'],
        ['mistblue', 'glacier', 'moonsilver', 'rose', 'champagne'],
        ['emerald', 'berry', 'champagne', 'amber', 'moonsilver'],
        ['rose', 'apricot', 'champagne', 'moonsilver', 'mistblue']
      ];
      const pick = presets[Math.floor(Math.random() * presets.length)];
      this.selectedColors = pick.slice();
      this.colorCounts = {};
      pick.forEach((id) => {
        this.colorCounts[id] = (this.colorCounts[id] || 0) + 1;
      });
      this.syncTreePalette(false);

      const star = TOPPER_STARS[0];
      this.crownTreeWithStar(star, this.width * 0.5, this.height * 0.18);
    }

    crownTreeWithStar(star, fromX, fromY) {
      // Ensure tree has rich festive colors if user skipped color selection
      if (this.selectedColors.length === 0) {
        this.selectedColors = ['emerald', 'emerald', 'moonsilver', 'champagne', 'mistblue'];
        this.colorCounts = { emerald: 2, moonsilver: 1, champagne: 1, mistblue: 1 };
        this.syncTreePalette(false);
      }

      this.topperStarId = star.id;
      const apex = this.photons.getApexScreenPosition();
      this.skyfire.spawnStardustTransfer(fromX, fromY, apex.x, apex.y, star.hex);
      this.skyfire.setTopperStar(star.id, true);
      this.music.playCrownChord();

      this.startFormationCeremony(star.hex);
    }

    startFormationCeremony(starHex) {
      this.galaxyExpanded = false;
      this.photons.setGalaxyExpanded(false);
      this.setPhase('forming');
      this.photons.triggerFormationCeremony();

      clearTimeout(this._formTimer);
      this._formTimer = setTimeout(() => {
        const apex = this.photons.getApexScreenPosition();
        this.skyfire.spawnApexCelebrationSparks(apex.x, apex.y, starHex || '#ffe6a8');
        this.skyfire.setTopperStar(this.topperStarId || TOPPER_STARS[0].id, true);
        if (this.phase === 'forming') {
          this.setPhase('complete');
        }
      }, 3150);
    }

    toggleGalaxy(forceState) {
      const next = typeof forceState === 'boolean' ? forceState : !this.galaxyExpanded;
      this.galaxyExpanded = next;
      this.photons.setGalaxyExpanded(next);
      this.music.playGalaxyShimmer(next);
      this.renderControls();
    }

    renderControls() {
      this.phaseActionsEl.innerHTML = '';
      this.bottomActionsEl.innerHTML = '';
      this.bottomLeftEl.innerHTML = '';

      // Selected color dots summary in gather/crown phase
      if ((this.phase === 'gather' || this.phase === 'crown') && this.selectedColors.length > 0) {
        const chip = document.createElement('div');
        chip.className = 'palette-chips';
        const unique = Array.from(new Set(this.selectedColors)).slice(0, 7);
        unique.forEach((id) => {
          const p = STARDUST_PALETTE.find((x) => x.id === id);
          if (!p) return;
          const dot = document.createElement('span');
          dot.className = 'palette-dot';
          dot.style.backgroundColor = p.hex;
          dot.style.color = p.hex;
          dot.title = p.name;
          chip.appendChild(dot);
        });
        this.phaseActionsEl.appendChild(chip);
      }

      if (this.phase === 'gather') {
        this.hintEl.textContent = this.selectedColors.length === 0
          ? '点选或拖动星尘为光树染上冬夜色彩，选好后安放顶星。'
          : `已融入 ${this.selectedColors.length} 缕星尘，可继续叠色，或前往安放顶星。`;

        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.id = 'btn-go-crown';
        nextBtn.className = 'subtle-pill';
        nextBtn.textContent = this.selectedColors.length > 0 ? '选好颜色，选顶星 →' : '直接选顶星 →';
        nextBtn.addEventListener('click', () => this.setPhase('crown'));
        this.phaseActionsEl.appendChild(nextBtn);

        const quickBtn = document.createElement('button');
        quickBtn.type = 'button';
        quickBtn.id = 'btn-random-light';
        quickBtn.className = 'subtle-pill muted';
        quickBtn.textContent = '一键随机点亮 ✦';
        quickBtn.addEventListener('click', () => this.applyRandomPaletteAndLight());
        this.phaseActionsEl.appendChild(quickBtn);

        if (this.selectedColors.length > 0) {
          const clearBtn = document.createElement('button');
          clearBtn.type = 'button';
          clearBtn.className = 'subtle-pill muted';
          clearBtn.textContent = '清空重选';
          clearBtn.addEventListener('click', () => {
            this.selectedColors = [];
            this.colorCounts = {};
            this.syncTreePalette(false);
            this.renderFloatingObjects();
            this.renderControls();
          });
          this.phaseActionsEl.appendChild(clearBtn);
        }
      } else if (this.phase === 'crown') {
        this.hintEl.textContent = '挑选一颗顶星（或拖至树顶），点亮属于你的冬夜光树。';

        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.id = 'btn-back-gather';
        backBtn.className = 'subtle-pill muted';
        backBtn.textContent = '← 再选颜色';
        backBtn.addEventListener('click', () => this.setPhase('gather'));
        this.phaseActionsEl.appendChild(backBtn);

        const crownGoldBtn = document.createElement('button');
        crownGoldBtn.type = 'button';
        crownGoldBtn.id = 'btn-quick-crown';
        crownGoldBtn.className = 'subtle-pill';
        crownGoldBtn.textContent = '安放香槟金星 ✧';
        crownGoldBtn.addEventListener('click', () => {
          this.crownTreeWithStar(TOPPER_STARS[0], this.width * 0.5, this.height * 0.2);
        });
        this.phaseActionsEl.appendChild(crownGoldBtn);
      } else if (this.phase === 'forming') {
        this.hintEl.textContent = '星尘正沿着十二层松枝盘旋而上……';
      } else if (this.phase === 'complete') {
        this.hintEl.textContent = this.galaxyExpanded
          ? '横拖旋转星河，长按聚星、松手散开，轻点收回光树。'
          : '拖动转树，点树展开星河，点两侧夜空放烟花。';

        // Bottom-right actions matching reference layout
        const recolorBtn = document.createElement('button');
        recolorBtn.type = 'button';
        recolorBtn.id = 'btn-continue-color';
        recolorBtn.className = 'text-link-btn';
        recolorBtn.textContent = '继续选色';
        recolorBtn.addEventListener('click', () => {
          this.galaxyExpanded = false;
          this.photons.setGalaxyExpanded(false);
          this.setPhase('gather');
        });

        const replayBtn = document.createElement('button');
        replayBtn.type = 'button';
        replayBtn.id = 'btn-replay-tree';
        replayBtn.className = 'text-link-btn';
        replayBtn.textContent = '重看成树';
        replayBtn.addEventListener('click', () => {
          const star = TOPPER_STARS.find((s) => s.id === this.topperStarId) || TOPPER_STARS[0];
          this.music.playCrownChord();
          this.startFormationCeremony(star.hex);
        });

        const galaxyBtn = document.createElement('button');
        galaxyBtn.type = 'button';
        galaxyBtn.id = 'btn-toggle-galaxy';
        galaxyBtn.className = 'text-link-btn';
        galaxyBtn.textContent = this.galaxyExpanded ? '收拢光树' : '展开星河';
        galaxyBtn.addEventListener('click', () => this.toggleGalaxy());

        const giftBtn = document.createElement('button');
        giftBtn.type = 'button';
        giftBtn.id = 'btn-send-friend';
        giftBtn.className = 'gold-pill';
        giftBtn.innerHTML = '<span>送给朋友</span><span aria-hidden="true">↗</span>';
        giftBtn.addEventListener('click', () => this.openGiftDialog());

        this.bottomActionsEl.appendChild(recolorBtn);
        this.bottomActionsEl.appendChild(replayBtn);
        this.bottomActionsEl.appendChild(galaxyBtn);
        this.bottomActionsEl.appendChild(giftBtn);
      }

      // Bottom-left keepsake letter chip when a blessing card is active
      if (this.hasActiveLetter) {
        const letterBtn = document.createElement('button');
        letterBtn.type = 'button';
        letterBtn.id = 'btn-open-letter';
        letterBtn.className = 'letter-chip';
        const label = this.giftData.from
          ? `✉ 来自 ${this.giftData.from} 的冬夜祝福`
          : '✉ 查看冬夜祝福卡';
        letterBtn.textContent = label;
        letterBtn.addEventListener('click', () => this.openLetterReader());
        this.bottomLeftEl.appendChild(letterBtn);
      }
    }

    /* ======================================================================
       Blessing Card, Photo Upload, Shareable URL & Standalone HTML Export
       ====================================================================== */
    bindGiftDialog() {
      const toInput = document.getElementById('gift-to');
      const fromInput = document.getElementById('gift-from');
      const msgInput = document.getElementById('gift-message');
      const quotesRow = document.getElementById('quote-presets');
      const photoInput = document.getElementById('gift-photo-input');
      const photoBtn = document.getElementById('btn-pick-photo');
      const photoClearBtn = document.getElementById('btn-clear-photo');
      const photoThumb = document.getElementById('gift-photo-thumb');
      const photoStatus = document.getElementById('gift-photo-status');

      msgInput.value = this.giftData.message;

      BLESSING_QUOTES.forEach((q, idx) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'quote-chip';
        chip.textContent = `灵感 ${idx + 1}`;
        chip.addEventListener('click', () => {
          msgInput.value = q;
        });
        quotesRow.appendChild(chip);
      });

      photoBtn.addEventListener('click', () => photoInput.click());

      photoInput.addEventListener('change', async () => {
        const file = photoInput.files && photoInput.files[0];
        if (!file) return;
        try {
          photoStatus.textContent = '正在压缩照片…';
          const dataUrl = await compressImageFile(file, 720, 0.78);
          this.giftData.photo = dataUrl;
          photoThumb.src = dataUrl;
          photoThumb.removeAttribute('hidden');
          photoClearBtn.removeAttribute('hidden');
          const kb = Math.round((dataUrl.length * 0.75) / 1024);
          photoStatus.textContent = `已附上照片（约 ${kb} KB，将随独立 HTML 一并内嵌分享）`;
        } catch (err) {
          photoStatus.textContent = '图片读取失败，请换一张 JPG/PNG 试试';
        }
      });

      photoClearBtn.addEventListener('click', () => {
        this.giftData.photo = '';
        photoInput.value = '';
        photoThumb.setAttribute('hidden', '');
        photoClearBtn.setAttribute('hidden', '');
        photoStatus.textContent = '可选：附上一张合照或冬日照片（内嵌于独立 HTML 贺卡中）';
      });

      const syncFormToState = () => {
        this.giftData.to = toInput.value.trim() || '特别的你';
        this.giftData.from = fromInput.value.trim() || '冬夜寄信人';
        this.giftData.message = msgInput.value.trim() || BLESSING_QUOTES[0];
      };

      document.getElementById('gift-close').addEventListener('click', () => {
        this.giftModal.setAttribute('hidden', '');
      });

      this.giftModal.addEventListener('click', (e) => {
        if (e.target === this.giftModal) this.giftModal.setAttribute('hidden', '');
      });

      // 1. Preview Recipient Ceremony
      document.getElementById('btn-preview-gift').addEventListener('click', () => {
        syncFormToState();
        this.giftModal.setAttribute('hidden', '');
        this.activateGiftPresentation(true);
      });

      // 2. Copy Shareable URL (#gift=...)
      document.getElementById('btn-copy-link').addEventListener('click', async () => {
        syncFormToState();
        const colors = this.selectedColors.length
          ? this.selectedColors
          : ['emerald', 'emerald', 'moonsilver', 'champagne', 'mistblue'];
        const star = this.topperStarId || TOPPER_STARS[0].id;

        const hash = encodeGiftHash({
          c: colors,
          s: star,
          t: this.giftData.to,
          f: this.giftData.from,
          m: this.giftData.message
        });

        let baseUrl = window.__PUBLIC_PAGES_URL__ || '';
        if (location.protocol === 'http:' || location.protocol === 'https:') {
          baseUrl = location.origin + location.pathname;
        }
        const shareUrl = `${baseUrl}#gift=${hash}`;

        try {
          await navigator.clipboard.writeText(shareUrl);
          this.showToast(this.giftData.photo
            ? '祝福链接已复制！（注：本地照片请用「保存独立 HTML」发送）'
            : '专属圣诞树分享链接已复制到剪贴板！');
        } catch (err) {
          window.prompt('复制下方专属链接发给朋友：', shareUrl);
        }
        this.hasActiveLetter = true;
        this.ensureKeepsakePin();
        this.renderControls();
      });

      // 3. Download 100% Self-Contained Standalone HTML Gift File
      document.getElementById('btn-download-html').addEventListener('click', () => {
        syncFormToState();
        this.exportStandaloneGiftHtml();
        this.hasActiveLetter = true;
        this.ensureKeepsakePin();
        this.renderControls();
      });

      // Letter reader modal close
      document.getElementById('letter-close').addEventListener('click', () => {
        this.letterModal.setAttribute('hidden', '');
      });
      this.letterModal.addEventListener('click', (e) => {
        if (e.target === this.letterModal) this.letterModal.setAttribute('hidden', '');
      });
    }

    openGiftDialog() {
      this.giftModal.removeAttribute('hidden');
    }

    openLetterReader() {
      document.getElementById('letter-view-to').textContent = `致 ${this.giftData.to || '特别的你'}：`;
      document.getElementById('letter-view-body').textContent = this.giftData.message || BLESSING_QUOTES[0];
      document.getElementById('letter-view-from').textContent = `—— ${this.giftData.from || '冬夜寄信人'}`;

      const frame = document.getElementById('letter-view-photo-wrap');
      const img = document.getElementById('letter-view-photo');
      if (this.giftData.photo) {
        img.src = this.giftData.photo;
        frame.removeAttribute('hidden');
      } else {
        frame.setAttribute('hidden', '');
      }
      this.letterModal.removeAttribute('hidden');
    }

    ensureKeepsakePin() {
      if (!this.keepsakePinEl) {
        const pin = document.createElement('button');
        pin.type = 'button';
        pin.className = 'keepsake-pin';
        pin.id = 'tree-keepsake-pin';
        pin.addEventListener('click', (e) => {
          e.stopPropagation();
          this.openLetterReader();
        });
        this.objectsLayer.appendChild(pin);
        this.keepsakePinEl = pin;
      }
      this.keepsakePinEl.innerHTML = this.giftData.photo
        ? '<span>✦</span><span>点开照片与祝福</span>'
        : '<span>✉</span><span>点开冬夜祝福</span>';
    }

    checkIncomingGift() {
      // Check embedded window.__TREE_GIFT__ (standalone HTML export) OR URL #gift=...
      const embedded = global.__TREE_GIFT__;
      const fromUrl = decodeGiftHash(location.hash);
      const incoming = embedded || fromUrl;

      if (!incoming) {
        // Regular interactive creation mode: start in 'gather' ritual
        this.setPhase('gather');
        return;
      }

      this.selectedColors = Array.isArray(incoming.c) && incoming.c.length
        ? incoming.c
        : ['emerald', 'emerald', 'moonsilver', 'champagne', 'mistblue'];
      this.colorCounts = {};
      this.selectedColors.forEach((id) => {
        this.colorCounts[id] = (this.colorCounts[id] || 0) + 1;
      });
      this.topperStarId = incoming.s || TOPPER_STARS[0].id;
      this.giftData = {
        to: incoming.t || '特别的你',
        from: incoming.f || '冬夜寄信人',
        message: incoming.m || BLESSING_QUOTES[0],
        photo: incoming.p || ''
      };

      this.syncTreePalette(true);
      this.skyfire.setTopperStar(this.topperStarId, false);
      this.hasActiveLetter = true;
      this.ensureKeepsakePin();

      // Show ceremonial gift-unveil curtain
      this.activateGiftPresentation(false);
    }

    activateGiftPresentation(isPreview) {
      this.hasActiveLetter = true;
      this.ensureKeepsakePin();

      if (this.giftData.to) {
        this.titleEl.textContent = `送给 ${this.giftData.to} 的圣诞树`;
      }

      const heading = document.getElementById('unveil-heading');
      const sub = document.getElementById('unveil-sub');
      const openBtn = document.getElementById('btn-unveil-open');

      heading.textContent = `致 ${this.giftData.to || '特别的你'}`;
      sub.textContent = `${this.giftData.from || '朋友'} 为你亲手点亮了一棵冬夜星尘圣诞树`;

      this.unveilOverlay.removeAttribute('hidden');
      this.unveilOverlay.style.opacity = '1';

      const onOpen = () => {
        openBtn.removeEventListener('click', onOpen);
        this.unveilOverlay.style.opacity = '0';
        setTimeout(() => {
          this.unveilOverlay.setAttribute('hidden', '');
        }, 620);

        // Start music box automatically on gift open click!
        if (!this.music.isPlaying) {
          this.music.start();
          this.syncMusicButton(true);
        }

        const star = TOPPER_STARS.find((s) => s.id === this.topperStarId) || TOPPER_STARS[0];
        this.skyfire.setTopperStar(star.id, true);
        this.music.playCrownChord();
        this.startFormationCeremony(star.hex);

        // Launch celebratory dual fireworks & open blessing card once tree crowns
        setTimeout(() => {
          this.triggerSkyFirework(this.width * 0.22, this.height * 0.25);
          setTimeout(() => {
            this.triggerSkyFirework(this.width * 0.78, this.height * 0.22);
          }, 420);
        }, 1800);

        setTimeout(() => {
          this.openLetterReader();
        }, 3600);
      };

      openBtn.onclick = onOpen;
      if (isPreview) {
        this.showToast('已进入收件人拆礼物视角');
      }
    }

    exportStandaloneGiftHtml() {
      const cssEl = document.getElementById('winter-tree-css');
      const jsEl = document.getElementById('winter-tree-js');
      const shellEl = document.getElementById('html-body-template');

      if (!cssEl || !jsEl || !shellEl) {
        this.showToast('导出模板未就绪');
        return;
      }

      const colors = this.selectedColors.length
        ? this.selectedColors
        : ['emerald', 'emerald', 'moonsilver', 'champagne', 'mistblue'];
      const star = this.topperStarId || TOPPER_STARS[0].id;

      const payload = {
        c: colors,
        s: star,
        t: this.giftData.to || '特别的你',
        f: this.giftData.from || '冬夜寄信人',
        m: this.giftData.message || BLESSING_QUOTES[0],
        p: this.giftData.photo || ''
      };

      const safeJson = JSON.stringify(payload).replace(/<\//g, '<\\/');
      const safeTitle = `送给 ${payload.t} 的圣诞树 🎄`
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

      const closeStyle = '<' + '/style>';
      const closeTemplate = '<' + '/template>';
      const closeScript = '<' + '/script>';
      const closeHead = '<' + '/head>';
      const closeBody = '<' + '/body>';
      const closeHtml = '<' + '/html>';
      const faviconHref = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Cpolygon points='16,2 20,12 30,13 22,20 24,30 16,24 8,30 10,20 2,13 12,12' fill='%23e3c99b'/%3E%3C/svg%3E";

      const htmlDoc = [
        '<!DOCTYPE html>',
        '<html lang="zh-CN">',
        '<head>',
        '  <meta charset="UTF-8" />',
        '  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />',
        '  <meta name="theme-color" content="#091321" />',
        `  <link rel="icon" href="${faviconHref}" />`,
        `  <title>${safeTitle}</title>`,
        `  <style id="winter-tree-css">${cssEl.textContent}${closeStyle}`,
        closeHead,
        '<body>',
        shellEl.innerHTML,
        `  <template id="html-body-template">${shellEl.innerHTML}${closeTemplate}`,
        `  <script id="winter-gift-data">window.__TREE_GIFT__ = ${safeJson};${closeScript}`,
        `  <script id="winter-tree-js">${jsEl.textContent}${closeScript}`,
        closeBody,
        closeHtml
      ].join('\n');

      const blob = new Blob([htmlDoc], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const cleanRecipient = (payload.t || '朋友').replace(/[\\/:*?"<>|]/g, '');
      a.href = url;
      a.download = `送给${cleanRecipient}的圣诞树.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);

      this.showToast(`已生成独立网页「送给${cleanRecipient}的圣诞树.html」，可直接发给朋友！`);
    }

    loop(now) {
      const dt = clamp((now - this.lastFrameTime) / 1000, 0.001, 0.065);
      this.lastFrameTime = now;
      this.elapsedTime += dt;

      this.landscape.render(this.elapsedTime, dt, this.photons.galaxyMix, this.skyfire.skyFlash);
      this.photons.render(this.elapsedTime, dt);

      const apex = this.photons.getApexScreenPosition();
      this.skyfire.render(this.elapsedTime, dt, apex, this.photons.galaxyMix, this.photons.ignite);

      // Update 3D-projected floating keepsake pin on the tree
      if (this.keepsakePinEl) {
        const showPin = this.hasActiveLetter && this.phase === 'complete' && this.photons.galaxyMix < 0.35;
        if (showPin) {
          const kp = this.photons.getKeepsakeScreenPosition();
          this.keepsakePinEl.style.display = kp.visible ? 'inline-flex' : 'none';
          this.keepsakePinEl.style.left = `${kp.x}px`;
          this.keepsakePinEl.style.top = `${kp.y}px`;
        } else {
          this.keepsakePinEl.style.display = 'none';
        }
      }

      requestAnimationFrame((t) => this.loop(t));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    global.winterTreeApp = new WinterTreeApp();
  });
})(window);
