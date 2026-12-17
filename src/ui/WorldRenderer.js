import { LOGICAL_HEIGHT, LOGICAL_WIDTH } from '../world/LevelData.js';

/**
 * Multi-layered 2D renderer for the volcanic lava-tube chamber,
 * ancient bronze architecture, star obelisks, and the central astrolabe pedestal.
 */
export class WorldRenderer {
  constructor() {
    this._staticLayer = null;
    this._cachedLevelId = null;
  }

  /**
   * Pre-render static basalt floor tiles, cavern walls, and stone bridges
   * onto an offscreen canvas for smooth 60fps performance.
   * @param {object} level
   */
  _ensureStaticLayer(level) {
    if (this._staticLayer && this._cachedLevelId === level.id) {
      return;
    }

    const offscreen = document.createElement('canvas');
    offscreen.width = LOGICAL_WIDTH;
    offscreen.height = LOGICAL_HEIGHT;
    const ctx = offscreen.getContext('2d');

    // 1. Atmospheric abyssal cavern backdrop (themeable per chamber)
    const theme = level.theme || {};
    const bg = ctx.createRadialGradient(
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.48,
      60,
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.5,
      780
    );
    bg.addColorStop(0, theme.bgInner || '#1f1926');
    bg.addColorStop(0.55, theme.bgMid || '#131019');
    bg.addColorStop(1, theme.bgOuter || '#08060c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    // Subtle volcanic floor stone tiling & observatory meridian etchings
    this._drawBasaltFloorGrid(ctx, level.bounds, theme);
    this._drawObservatoryFloorSigils(ctx, level);

    // Ancient obsidian daises beneath astrolabe assemblies
    const daises = level.daises || (level.dais ? [level.dais] : []);
    for (const d of daises) {
      this._drawCentralDais(ctx, d);
    }

    // Ancient stepped stone bridges spanning the lava channels
    for (const bridge of level.bridges) {
      this._drawStoneBridge(ctx, bridge);
    }

    // Dark basalt walls and corner buttresses
    for (const wall of level.walls) {
      this._drawBasaltWall(ctx, wall);
    }

    // Sealed or Unsealed North Zenith Gate
    if (level.zenithGate) {
      this._drawZenithGate(ctx, level.zenithGate, false);
    }

    this._staticLayer = offscreen;
    this._cachedLevelId = level.id;
  }

  _drawBasaltFloorGrid(ctx, bounds, theme = {}) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(bounds.x, bounds.y, bounds.w, bounds.h);
    ctx.clip();

    const rBias = theme.tileR ?? 4;
    const gBias = theme.tileG ?? 0;
    const bBias = theme.tileB ?? 9;
    const tile = 48;
    for (let y = bounds.y; y < bounds.y + bounds.h; y += tile) {
      for (let x = bounds.x; x < bounds.x + bounds.w; x += tile) {
        const hash = Math.abs(Math.sin(x * 12.9898 + y * 78.233)) % 1;
        const shade = Math.floor(20 + hash * 11);
        ctx.fillStyle = `rgb(${shade + rBias}, ${shade + gBias}, ${shade + bBias})`;
        ctx.fillRect(x + 1, y + 1, tile - 2, tile - 2);

        // Subtle stone bevel highlight
        ctx.strokeStyle = 'rgba(255, 215, 175, 0.035)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 1.5, y + 1.5, tile - 3, tile - 3);
      }
    }
    ctx.restore();
  }

  _drawObservatoryFloorSigils(ctx, level) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(level.bounds.x, level.bounds.y, level.bounds.w, level.bounds.h);
    ctx.clip();

    // Subtle carved observatory meridian arcs radiating from chamber center
    ctx.strokeStyle = 'rgba(214, 159, 76, 0.08)';
    ctx.lineWidth = 1.4;
    for (const r of [165, 280, 410]) {
      ctx.beginPath();
      ctx.arc(640, 360, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(640 + Math.cos(a) * 145, 360 + Math.sin(a) * 145);
      ctx.lineTo(640 + Math.cos(a) * 435, 360 + Math.sin(a) * 435);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawCentralDais(ctx, dais) {
    ctx.save();
    ctx.translate(dais.x, dais.y);

    // Outer stepped basalt ring
    ctx.fillStyle = '#1b1622';
    ctx.strokeStyle = '#5a4636';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, dais.outerRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Bronze compass inlays radiating outward
    ctx.strokeStyle = 'rgba(214, 159, 76, 0.36)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (dais.innerRadius - 4), Math.sin(a) * (dais.innerRadius - 4));
      ctx.lineTo(Math.cos(a) * (dais.outerRadius - 6), Math.sin(a) * (dais.outerRadius - 6));
      ctx.stroke();
    }

    // Inner obsidian platform
    ctx.fillStyle = '#130f1a';
    ctx.strokeStyle = '#b47f3a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, dais.innerRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  _drawStoneBridge(ctx, bridge) {
    ctx.save();
    ctx.fillStyle = '#231d29';
    ctx.strokeStyle = '#6c533c';
    ctx.lineWidth = 2;
    ctx.fillRect(bridge.x, bridge.y, bridge.w, bridge.h);
    ctx.strokeRect(bridge.x, bridge.y, bridge.w, bridge.h);

    // Bridge plank slabs
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.lineWidth = 1.5;
    const step = 28;
    for (let sx = bridge.x + step; sx < bridge.x + bridge.w; sx += step) {
      ctx.beginPath();
      ctx.moveTo(sx, bridge.y + 3);
      ctx.lineTo(sx, bridge.y + bridge.h - 3);
      ctx.stroke();
    }

    // Bronze corner rivets
    ctx.fillStyle = '#c88e46';
    const pad = 7;
    const corners = [
      [bridge.x + pad, bridge.y + pad],
      [bridge.x + bridge.w - pad, bridge.y + pad],
      [bridge.x + pad, bridge.y + bridge.h - pad],
      [bridge.x + bridge.w - pad, bridge.y + bridge.h - pad],
    ];
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawBasaltWall(ctx, wall) {
    ctx.save();
    const grad = ctx.createLinearGradient(wall.x, wall.y, wall.x, wall.y + wall.h);
    grad.addColorStop(0, '#0d0b12');
    grad.addColorStop(1, '#1a1521');
    ctx.fillStyle = grad;
    ctx.fillRect(wall.x, wall.y, wall.w, wall.h);

    ctx.strokeStyle = '#332939';
    ctx.lineWidth = 2;
    ctx.strokeRect(wall.x + 1, wall.y + 1, wall.w - 2, wall.h - 2);
    ctx.restore();
  }

  _drawZenithGate(ctx, gate, unlocked = false) {
    ctx.save();
    const left = gate.x - gate.width * 0.5;
    const top = gate.y - gate.height * 0.5;
    ctx.fillStyle = unlocked ? '#132a24' : '#1b1420';
    ctx.strokeStyle = unlocked ? '#6ff7b2' : '#c99044';
    ctx.lineWidth = 2;
    ctx.fillRect(left, top, gate.width, gate.height);
    ctx.strokeRect(left, top, gate.width, gate.height);

    // Seal glyph or unsealed celestial beacon
    ctx.fillStyle = unlocked ? 'rgba(111, 247, 178, 0.9)' : 'rgba(255, 118, 48, 0.35)';
    ctx.beginPath();
    ctx.arc(gate.x, gate.y, unlocked ? 9 : 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Render the full chamber scene for the current frame.
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} level
   * @param {import('../world/Player.js').Player} player
   * @param {import('../world/ParticleSystem.js').ParticleSystem} particles
   * @param {number} elapsedTime
   * @param {string|null} hoveredId
   * @param {{
   *   discoveredClues?: Set<string>,
   *   astrolabeSolved?: boolean,
   *   hidePrompt?: boolean,
   *   vents?: import('../world/BasaltVent.js').BasaltVent[],
   *   spotlight?: import('../world/Spotlight.js').Spotlight | null,
   * }} [viewOptions]
   */
  render(ctx, level, player, particles, elapsedTime, hoveredId, viewOptions = {}) {
    this._ensureStaticLayer(level);

    // Static basalt cave foundation
    ctx.drawImage(this._staticLayer, 0, 0);

    // Dynamic Zenith Gate state when all astrolabes are solved
    const allSolved = Boolean(viewOptions.allAstrolabesSolved ?? viewOptions.astrolabeSolved);
    if (allSolved && level.zenithGate) {
      this._drawZenithGate(ctx, level.zenithGate, true);
    }

    // Dynamic glowing magma cracks
    this._drawLavaCracks(ctx, level.lavaCracks, elapsedTime);

    // Animated molten lava pools
    for (const pool of level.lavaPools) {
      this._drawLavaPool(ctx, pool, elapsedTime);
    }

    // Basalt vent hazards (if present in active level)
    if (viewOptions.vents) {
      for (const vent of viewOptions.vents) {
        vent.render(ctx, elapsedTime);
      }
    }

    // Jagged basalt rock formations
    for (const rock of level.rockFormations) {
      this._drawRockFormation(ctx, rock);
    }

    const discovered = viewOptions.discoveredClues || new Set();
    const solvedIds = viewOptions.solvedAstrolabeIds || new Set();

    // Energy tether connecting solved Stage 1 Relay to Stage 2 Master Astrolabe
    for (const item of level.interactables) {
      if (item.kind === 'astrolabe' && item.requiresId && solvedIds.has(item.requiresId)) {
        const relay = level.interactables.find((r) => r.id === item.requiresId);
        if (relay) {
          this._drawRelayTether(ctx, relay, item, elapsedTime);
        }
      }
    }

    // Interactables (Star Obelisks & Astrolabe Assemblies)
    for (const item of level.interactables) {
      const isNear = player.nearbyInteractable?.id === item.id;
      const isHovered = hoveredId === item.id;
      if (item.kind === 'obelisk') {
        const coneLit = Boolean(
          level.requireSpotlightForClues &&
          viewOptions.spotlight &&
          viewOptions.spotlight.isConeIlluminated(item.x, item.y)
        );
        this._drawStarObelisk(
          ctx,
          item,
          elapsedTime,
          isNear || isHovered || coneLit,
          discovered.has(item.id)
        );
      } else if (item.kind === 'astrolabe') {
        const itemSolved = solvedIds.has(item.id) || Boolean(viewOptions.astrolabeSolved);
        const lockedByRelay = Boolean(item.requiresId && !solvedIds.has(item.requiresId));
        this._drawAstrolabePedestal(
          ctx,
          item,
          elapsedTime,
          isNear || isHovered,
          itemSolved,
          lockedByRelay
        );
      }
    }

    // Explorer character
    player.render(ctx, elapsedTime);

    // Floating embers & spark particles
    particles.render(ctx);

    // Rotating spotlight cone visibility mask (drawn before UI prompts & Astrolabe overlay)
    if (viewOptions.spotlight) {
      viewOptions.spotlight.render(ctx, player);
    }

    // Subtle atmospheric vignette + damage/dawn urgency edge pulse
    this._drawAtmosphereVignette(ctx, viewOptions.damageFlash || 0, viewOptions.dawnUrgency || 0, elapsedTime);

    // Interaction prompt over nearest interactable (kept legible above darkness mask)
    if (player.nearbyInteractable && !viewOptions.hidePrompt) {
      const item = player.nearbyInteractable;
      const itemSolved = solvedIds.has(item.id) || Boolean(viewOptions.astrolabeSolved);
      const lockedByRelay = Boolean(item.requiresId && !solvedIds.has(item.requiresId));
      const needsSpotlight =
        Boolean(level.requireSpotlightForClues) &&
        item.kind === 'obelisk' &&
        !discovered.has(item.id) &&
        viewOptions.spotlight &&
        !viewOptions.spotlight.isConeIlluminated(item.x, item.y);

      this._drawInteractPrompt(ctx, item, elapsedTime, {
        solved: itemSolved,
        lockedByRelay,
        needsSpotlight,
      });
    }
  }

  _drawLavaCracks(ctx, cracks, elapsedTime) {
    const pulse = 0.65 + Math.sin(elapsedTime * 2.4) * 0.25;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const path of cracks) {
      if (path.length < 2) continue;

      // Outer molten heat glow
      ctx.strokeStyle = `rgba(255, 88, 24, ${0.26 * pulse})`;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(path[0].x, path[0].y);
      for (let i = 1; i < path.length; i++) ctx.lineTo(path[i].x, path[i].y);
      ctx.stroke();

      // Inner bright fissure
      ctx.strokeStyle = `rgba(255, 184, 76, ${0.78 * pulse})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawLavaPool(ctx, pool, elapsedTime) {
    ctx.save();

    // Ambient magma light spill onto surrounding floor
    const cx = pool.x + pool.w * 0.5;
    const cy = pool.y + pool.h * 0.5;
    const spillRadius = Math.max(pool.w, pool.h) * 0.72;
    const spill = ctx.createRadialGradient(cx, cy, 10, cx, cy, spillRadius);
    spill.addColorStop(0, 'rgba(255, 96, 26, 0.24)');
    spill.addColorStop(1, 'rgba(255, 70, 15, 0)');
    ctx.fillStyle = spill;
    ctx.beginPath();
    ctx.arc(cx, cy, spillRadius, 0, Math.PI * 2);
    ctx.fill();

    // Molten gradient fill
    const shift = Math.sin(elapsedTime * 1.4 + pool.x * 0.01) * 14;
    const lavaGrad = ctx.createLinearGradient(pool.x, pool.y, pool.x + pool.w, pool.y + pool.h + shift);
    lavaGrad.addColorStop(0, '#c9330c');
    lavaGrad.addColorStop(0.5, '#ff681f');
    lavaGrad.addColorStop(1, '#ffa834');

    ctx.fillStyle = lavaGrad;
    ctx.beginPath();
    ctx.roundRect(pool.x, pool.y, pool.w, pool.h, 12);
    ctx.fill();

    // Drifting cooled crust ripples
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(42, 16, 12, 0.46)';
    const waveCount = Math.max(2, Math.floor(pool.w / 75));
    for (let i = 0; i < waveCount; i++) {
      const wx = pool.x + ((i * 78 + elapsedTime * 16) % (pool.w + 40)) - 20;
      const wy = pool.y + pool.h * (0.32 + 0.36 * Math.sin(i * 1.9 + elapsedTime * 0.9));
      ctx.beginPath();
      ctx.ellipse(wx, wy, 24, 9, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Incandescent basalt curb border
    ctx.strokeStyle = '#ff9d3b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(pool.x, pool.y, pool.w, pool.h, 12);
    ctx.stroke();

    ctx.restore();
  }

  _drawRockFormation(ctx, rock) {
    ctx.save();
    ctx.translate(rock.x, rock.y);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(4, 7, rock.radius * 1.04, rock.radius * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    // Faceted volcanic basalt polygon
    const sides = 7;
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * Math.PI * 2 + rock.seed;
      const wobble = 0.84 + 0.22 * Math.sin(rock.seed * 3.1 + i * 2.3);
      const r = rock.radius * wobble;
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();

    const grad = ctx.createLinearGradient(-rock.radius, -rock.radius, rock.radius, rock.radius);
    grad.addColorStop(0, '#3a3040');
    grad.addColorStop(0.6, '#231d29');
    grad.addColorStop(1, '#120f17');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = '#58475c';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Subtle ridge line
    ctx.strokeStyle = 'rgba(255, 174, 110, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-rock.radius * 0.45, -rock.radius * 0.25);
    ctx.lineTo(rock.radius * 0.25, rock.radius * 0.15);
    ctx.stroke();

    ctx.restore();
  }

  _drawStarObelisk(ctx, item, elapsedTime, highlighted, discovered = false) {
    ctx.save();
    ctx.translate(item.x, item.y);

    const pulse = 0.78 + Math.sin(elapsedTime * 3.1 + item.x) * 0.22;

    // Celestial ground aura
    const glowRadius = highlighted ? 58 : 44;
    const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, glowRadius);
    const rgb = discovered ? '111, 247, 178' : '123, 224, 255';
    aura.addColorStop(0, `rgba(${rgb}, ${highlighted ? 0.4 : 0.22})`);
    aura.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, glowRadius, 0, Math.PI * 2);
    ctx.fill();

    // Octagonal stone base
    ctx.fillStyle = '#1f1a29';
    ctx.strokeStyle = discovered ? '#6ff7b2' : highlighted ? '#7be0ff' : '#8c6940';
    ctx.lineWidth = highlighted ? 2.4 : 1.6;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const px = Math.cos(a) * item.collisionRadius;
      const py = Math.sin(a) * item.collisionRadius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing star rune core
    ctx.fillStyle = `rgba(${rgb}, ${0.88 * pulse})`;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + elapsedTime * 0.4;
      const rOuter = 11;
      const rInner = 3.5;
      ctx.lineTo(Math.cos(a) * rOuter, Math.sin(a) * rOuter);
      ctx.lineTo(Math.cos(a + Math.PI / 4) * rInner, Math.sin(a + Math.PI / 4) * rInner);
    }
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  _drawAstrolabePedestal(ctx, item, elapsedTime, highlighted, solved = false, lockedByRelay = false) {
    ctx.save();
    ctx.translate(item.x, item.y);

    // Warm bronze + celestial beacon glow
    const glowR = solved ? 104 : highlighted ? 88 : 72;
    const glow = ctx.createRadialGradient(0, 0, 8, 0, 0, glowR);
    if (solved) {
      glow.addColorStop(0, 'rgba(111, 247, 178, 0.42)');
      glow.addColorStop(0.55, 'rgba(243, 198, 119, 0.16)');
    } else if (lockedByRelay) {
      glow.addColorStop(0, 'rgba(140, 120, 110, 0.18)');
      glow.addColorStop(0.55, 'rgba(255, 94, 31, 0.08)');
    } else {
      glow.addColorStop(0, highlighted ? 'rgba(243, 198, 119, 0.36)' : 'rgba(214, 159, 76, 0.22)');
      glow.addColorStop(0.55, 'rgba(123, 224, 255, 0.12)');
    }
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, glowR, 0, Math.PI * 2);
    ctx.fill();

    const speedMul = solved ? 2.2 : lockedByRelay ? 0.25 : 1;
    // Outer bronze ring (slow idle rotation)
    this._drawBronzeRing(
      ctx,
      34,
      4.5,
      elapsedTime * 0.22 * speedMul,
      solved ? '#6ff7b2' : lockedByRelay ? '#6e5c4e' : highlighted ? '#f5cf84' : '#c88e46',
      12
    );
    // Middle bronze ring (counter-rotating)
    this._drawBronzeRing(
      ctx,
      24,
      3.2,
      -elapsedTime * 0.34 * speedMul,
      solved ? '#a5ffd2' : lockedByRelay ? '#5d4e44' : '#d69f4c',
      8
    );
    // Inner celestial core ring
    this._drawBronzeRing(
      ctx,
      14,
      2.2,
      elapsedTime * 0.5 * speedMul,
      lockedByRelay ? '#6b7584' : '#7be0ff',
      4
    );

    // Glowing magma-star center jewel
    ctx.fillStyle = solved ? '#d8ffec' : lockedByRelay ? '#887a70' : '#ffe5a3';
    ctx.beginPath();
    ctx.arc(0, 0, 4.5 + Math.sin(elapsedTime * 3.5) * 0.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawBronzeRing(ctx, radius, lineWidth, rotation, color, tickCount) {
    ctx.save();
    ctx.rotate(rotation);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 1.5;
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (radius - 3.5), Math.sin(a) * (radius - 3.5));
      ctx.lineTo(Math.cos(a) * (radius + 3.5), Math.sin(a) * (radius + 3.5));
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawRelayTether(ctx, relay, master, elapsedTime) {
    ctx.save();
    const pulse = 0.55 + Math.sin(elapsedTime * 4) * 0.25;
    ctx.strokeStyle = `rgba(111, 247, 178, ${0.32 * pulse})`;
    ctx.lineWidth = 5;
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -elapsedTime * 36;
    ctx.beginPath();
    ctx.moveTo(relay.x, relay.y);
    ctx.lineTo(master.x, master.y);
    ctx.stroke();

    ctx.strokeStyle = `rgba(123, 224, 255, ${0.65 * pulse})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  _drawAtmosphereVignette(ctx, damageFlash = 0, dawnUrgency = 0, elapsedTime = 0) {
    const vig = ctx.createRadialGradient(
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.5,
      LOGICAL_WIDTH * 0.28,
      LOGICAL_WIDTH * 0.5,
      LOGICAL_HEIGHT * 0.5,
      LOGICAL_WIDTH * 0.68
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(1, 'rgba(5, 4, 9, 0.56)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const flashAlpha = Math.max(
      damageFlash * 0.42,
      dawnUrgency * (0.14 + 0.1 * Math.sin(elapsedTime * 6.5))
    );
    if (flashAlpha > 0.01) {
      const alertVig = ctx.createRadialGradient(
        LOGICAL_WIDTH * 0.5,
        LOGICAL_HEIGHT * 0.5,
        LOGICAL_WIDTH * 0.34,
        LOGICAL_WIDTH * 0.5,
        LOGICAL_HEIGHT * 0.5,
        LOGICAL_WIDTH * 0.66
      );
      alertVig.addColorStop(0, 'rgba(255, 60, 24, 0)');
      alertVig.addColorStop(1, `rgba(255, 72, 32, ${flashAlpha})`);
      ctx.fillStyle = alertVig;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }
  }

  _drawInteractPrompt(ctx, item, elapsedTime, opts = {}) {
    const bob = Math.sin(elapsedTime * 4.2) * 3;
    const py = item.y - item.collisionRadius - 24 + bob;
    let label = '[E] Read Star Monolith';
    if (item.kind === 'astrolabe') {
      if (opts.lockedByRelay) label = '[E] Relay Calibration Required';
      else if (opts.solved) label = '[E] Inspect Aligned Astrolabe';
      else label = '[E] Operate Astrolabe';
    } else if (opts.needsSpotlight) {
      label = 'Await Rotating Spotlight';
    }

    ctx.save();
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    const textWidth = ctx.measureText(label).width;
    const boxW = textWidth + 22;
    const boxH = 26;

    ctx.fillStyle = 'rgba(13, 10, 18, 0.9)';
    ctx.strokeStyle = '#f3c677';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(item.x - boxW * 0.5, py - boxH * 0.5, boxW, boxH, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe9be';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, item.x, py + 0.5);
    ctx.restore();
  }
}
