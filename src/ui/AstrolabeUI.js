import {
  bearingToVector,
  DEG_TO_RAD,
  signedAngleDiff,
  vectorToBearing,
} from '../math/AstrolabeMath.js';

/**
 * Interactive canvas-rendered basalt-crust bronze astrolabe interface.
 * Supports direct 360° mouse ring dragging, mouse wheel rotation, keyboard controls,
 * live star-bearing ray visualization, triangulation focus tracking, and validation feedback.
 */
export class AstrolabeUI {
  /**
   * @param {import('../core/AudioSynth.js').AudioSynth} audio
   */
  constructor(audio) {
    this.audio = audio;

    // Dial center and panel layout in 1280x720 logical coordinates
    this.dial = { cx: 425, cy: 372, outerBezelR: 236, chartR: 60 };
    this.panel = { x: 705, y: 88, w: 505, h: 558 };

    this.draggingRing = null;
    this.prevPointerAngle = 0;
    this.hoveredRing = null;
    this.hoveredButton = null;

    this.keyHoldTime = 0;
    this.keyHoldDir = 0;
    this.lastAlignedFlags = [false, false, false];
    this.uiHitboxes = [];
  }

  resetInteractionState() {
    this.draggingRing = null;
    this.hoveredRing = null;
    this.hoveredButton = null;
    this.keyHoldTime = 0;
    this.keyHoldDir = 0;
    this.lastAlignedFlags = [false, false, false];
  }

  /**
   * Process keyboard and pointer input while ASTROLABE_ACTIVE is open.
   * Returns { closed: boolean, engagedSuccess: boolean }.
   *
   * @param {number} dt
   * @param {import('../core/InputManager.js').InputManager} input
   * @param {import('../puzzle/AstrolabeModel.js').AstrolabeModel} model
   * @param {Set<string>} discoveredClueIds
   */
  handleInput(dt, input, model, discoveredClueIds) {
    const result = { closed: false, engagedSuccess: false };
    const mx = input.mouse.x;
    const my = input.mouse.y;

    this.hoveredRing = this._hitTestRing(mx, my, model);
    this.hoveredButton = this._hitTestButton(mx, my);

    // 1. Escape or E exits the astrolabe interface cleanly
    if (input.wasAnyPressed('Escape', 'KeyE')) {
      this.resetInteractionState();
      result.closed = true;
      return result;
    }

    // 2. Ring selection via keys 1/2/3 or W/S / Up/Down
    if (input.wasAnyPressed('Digit1', 'Numpad1')) model.selectRing(0);
    if (input.wasAnyPressed('Digit2', 'Numpad2')) model.selectRing(1);
    if (input.wasAnyPressed('Digit3', 'Numpad3')) model.selectRing(2);
    if (input.wasAnyPressed('ArrowUp', 'KeyW')) model.cycleRing(-1);
    if (input.wasAnyPressed('ArrowDown', 'KeyS')) model.cycleRing(1);

    // 3. Keyboard ring rotation (tap = crisp 1° step; hold = smooth rotation)
    const shiftHeld = input.isAnyDown('ShiftLeft', 'ShiftRight');
    const ccwPressed = input.wasAnyPressed('ArrowLeft', 'KeyA');
    const cwPressed = input.wasAnyPressed('ArrowRight', 'KeyD');
    const ccwDown = input.isAnyDown('ArrowLeft', 'KeyA');
    const cwDown = input.isAnyDown('ArrowRight', 'KeyD');

    const activeRing = model.selectedRingIndex;
    if (ccwPressed) {
      this._rotateWithAudio(model, activeRing, shiftHeld ? -5 : -1);
      this.keyHoldDir = -1;
      this.keyHoldTime = 0;
    } else if (cwPressed) {
      this._rotateWithAudio(model, activeRing, shiftHeld ? 5 : 1);
      this.keyHoldDir = 1;
      this.keyHoldTime = 0;
    } else if (ccwDown !== cwDown) {
      const dir = cwDown ? 1 : -1;
      if (dir !== this.keyHoldDir) {
        this.keyHoldDir = dir;
        this.keyHoldTime = 0;
      } else {
        this.keyHoldTime += dt;
        if (this.keyHoldTime > 0.22) {
          const speed = shiftHeld ? 24 : 78;
          this._rotateWithAudio(model, activeRing, dir * speed * dt);
        }
      }
    } else {
      this.keyHoldDir = 0;
      this.keyHoldTime = 0;
    }

    // 4. Mouse wheel rotation over hovered or selected ring
    if (input.mouse.wheelDelta !== 0) {
      const targetIdx = this.hoveredRing !== null ? this.hoveredRing : model.selectedRingIndex;
      if (this.hoveredRing !== null) {
        model.selectRing(this.hoveredRing);
      }
      const step = shiftHeld ? 1 : 2;
      this._rotateWithAudio(model, targetIdx, input.mouse.wheelDelta * step);
    }

    // 5. Pointer press: check UI buttons first, then ring drag, then click-outside close
    if (input.mouse.justPressed) {
      if (this.hoveredButton) {
        const actionResult = this._triggerButton(this.hoveredButton, model, discoveredClueIds);
        if (actionResult.closed) {
          this.resetInteractionState();
          result.closed = true;
          return result;
        }
        if (actionResult.engagedSuccess) {
          result.engagedSuccess = true;
        }
      } else if (this.hoveredRing !== null) {
        model.selectRing(this.hoveredRing);
        this.draggingRing = this.hoveredRing;
        this.prevPointerAngle = vectorToBearing(mx - this.dial.cx, my - this.dial.cy);
      } else if (!this._isPointInsideInstrument(mx, my)) {
        this.resetInteractionState();
        result.closed = true;
        return result;
      }
    }

    // 6. Active mouse drag rotation around dial center
    if (this.draggingRing !== null && input.mouse.isDown) {
      const curAngle = vectorToBearing(mx - this.dial.cx, my - this.dial.cy);
      const delta = signedAngleDiff(this.prevPointerAngle, curAngle);
      if (Math.abs(delta) > 0.01) {
        this._rotateWithAudio(model, this.draggingRing, delta);
        this.prevPointerAngle = curAngle;
      }
    }

    if (input.mouse.justReleased) {
      this.draggingRing = null;
    }

    // 7. Enter / Space engages complete alignment check
    if (input.wasAnyPressed('Enter', 'Space')) {
      const engaged = this._attemptEngageWithFeedback(model);
      if (engaged) result.engagedSuccess = true;
    }

    this._checkAlignmentChimes(model);
    return result;
  }

  _rotateWithAudio(model, ringIdx, deltaDeg) {
    const degreeChanged = model.rotateRing(ringIdx, deltaDeg);
    if (degreeChanged) {
      this.audio.playGearTick(ringIdx);
    }
  }

  _checkAlignmentChimes(model) {
    const evalResult = model.evaluate();
    for (let i = 0; i < evalResult.ringStates.length; i++) {
      const aligned = evalResult.ringStates[i].aligned;
      if (aligned && !this.lastAlignedFlags[i]) {
        this.audio.playChime(540 + i * 110);
      }
      this.lastAlignedFlags[i] = aligned;
    }
  }

  _attemptEngageWithFeedback(model) {
    const { success, alreadySolved } = model.attemptEngage();
    if (alreadySolved) {
      return false;
    }
    if (success) {
      this.audio.playVictoryChord();
      return true;
    }
    this.audio.playError();
    return false;
  }

  _triggerButton(btn, model) {
    if (btn.id === 'close') {
      return { closed: true, engagedSuccess: false };
    }
    if (btn.id === 'engage') {
      return { closed: false, engagedSuccess: this._attemptEngageWithFeedback(model) };
    }
    if (btn.id.startsWith('select_ring_')) {
      const idx = Number(btn.id.replace('select_ring_', ''));
      model.selectRing(idx);
      return { closed: false, engagedSuccess: false };
    }
    if (btn.id.startsWith('nudge_')) {
      const [, idxStr, deltaStr] = btn.id.split('_');
      const idx = Number(idxStr);
      const delta = Number(deltaStr);
      model.selectRing(idx);
      this._rotateWithAudio(model, idx, delta);
      return { closed: false, engagedSuccess: false };
    }
    return { closed: false, engagedSuccess: false };
  }

  _hitTestRing(mx, my, model) {
    const dist = Math.hypot(mx - this.dial.cx, my - this.dial.cy);
    for (const ring of model.rings) {
      if (dist >= ring.innerR && dist <= ring.outerR) {
        return ring.index;
      }
    }
    return null;
  }

  _hitTestButton(mx, my) {
    for (let i = this.uiHitboxes.length - 1; i >= 0; i--) {
      const b = this.uiHitboxes[i];
      if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
        return b;
      }
    }
    return null;
  }

  _isPointInsideInstrument(mx, my) {
    const inDial = Math.hypot(mx - this.dial.cx, my - this.dial.cy) <= this.dial.outerBezelR + 12;
    const p = this.panel;
    const inPanel = mx >= p.x && mx <= p.x + p.w && my >= p.y && my <= p.y + p.h;
    return inDial || inPanel;
  }

  /**
   * Render the complete astrolabe overlay: dimmed cavern backdrop, basalt-bronze dial,
   * rotating rings, central polar chart with live rays & intersection P, and telemetry panel.
   *
   * @param {CanvasRenderingContext2D} ctx
   * @param {import('../puzzle/AstrolabeModel.js').AstrolabeModel} model
   * @param {object[]} obelisks
   * @param {Set<string>} discoveredClueIds
   * @param {number} elapsedTime
   */
  render(ctx, model, obelisks, discoveredClueIds, elapsedTime) {
    this.uiHitboxes = [];
    const evalResult = model.evaluate();

    ctx.save();

    // Soft atmospheric backdrop dimming the cavern behind the instrument
    ctx.fillStyle = 'rgba(6, 5, 11, 0.78)';
    ctx.fillRect(0, 0, 1280, 720);

    // Subtle shake offset on incorrect alignment attempt
    const shakeAmt = model.feedback.shakeTimer > 0 ? Math.sin(elapsedTime * 55) * 5 * (model.feedback.shakeTimer / 0.35) : 0;

    ctx.save();
    ctx.translate(shakeAmt, 0);
    this._renderAstrolabeDial(ctx, model, evalResult, elapsedTime);
    ctx.restore();

    this._renderTelemetryPanel(ctx, model, evalResult, obelisks, discoveredClueIds, elapsedTime);

    ctx.restore();
  }

  _renderAstrolabeDial(ctx, model, evalResult, elapsedTime) {
    const { cx, cy, outerBezelR, chartR } = this.dial;

    ctx.save();
    ctx.translate(cx, cy);

    // Outer ambient glow (shifts emerald when solved)
    const aura = ctx.createRadialGradient(0, 0, 120, 0, 0, outerBezelR + 48);
    if (model.solved) {
      aura.addColorStop(0, 'rgba(111, 247, 178, 0.25)');
      aura.addColorStop(1, 'rgba(111, 247, 178, 0)');
    } else {
      aura.addColorStop(0, 'rgba(242, 184, 87, 0.2)');
      aura.addColorStop(1, 'rgba(255, 94, 31, 0)');
    }
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, outerBezelR + 48, 0, Math.PI * 2);
    ctx.fill();

    // Basalt-crust outer stone bezel
    const stoneGrad = ctx.createRadialGradient(-40, -40, 80, 0, 0, outerBezelR);
    stoneGrad.addColorStop(0, '#2a222f');
    stoneGrad.addColorStop(0.84, '#1b1620');
    stoneGrad.addColorStop(1, '#100c14');
    ctx.fillStyle = stoneGrad;
    ctx.strokeStyle = '#735434';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, outerBezelR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Bezel degree ticks & cardinal markers (0° N, 90° E, 180° S, 270° W)
    this._drawFixedCompassFrame(ctx, outerBezelR);

    // Draw concentric rotating rings (outer -> middle -> inner)
    for (const ring of model.rings) {
      const state = evalResult.ringStates[ring.index];
      const isSelected = model.selectedRingIndex === ring.index;
      const isHovered = this.hoveredRing === ring.index;
      this._drawRotatingRing(ctx, ring, state, isSelected, isHovered, elapsedTime);
    }

    // Central Celestial Polar Chart Hub
    this._drawCentralCelestialChart(ctx, chartR, model, evalResult, elapsedTime);

    ctx.restore();
  }

  _drawFixedCompassFrame(ctx, outerBezelR) {
    ctx.save();
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg - 90) * DEG_TO_RAD;
      const isMajor = deg % 30 === 0;
      const isMid = deg % 15 === 0;
      const rIn = outerBezelR - (isMajor ? 22 : isMid ? 16 : 11);
      const rOut = outerBezelR - 6;

      ctx.strokeStyle = isMajor ? '#e5b15c' : 'rgba(214, 159, 76, 0.35)';
      ctx.lineWidth = isMajor ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(rad) * rIn, Math.sin(rad) * rIn);
      ctx.lineTo(Math.cos(rad) * rOut, Math.sin(rad) * rOut);
      ctx.stroke();
    }

    const cardinals = [
      { deg: 0, text: '0° N' },
      { deg: 90, text: '90° E' },
      { deg: 180, text: '180° S' },
      { deg: 270, text: '270° W' },
    ];
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f2c87b';
    for (const c of cardinals) {
      const rad = (c.deg - 90) * DEG_TO_RAD;
      const r = outerBezelR - 29;
      ctx.fillText(c.text, Math.cos(rad) * r, Math.sin(rad) * r);
    }

    // Decorative bronze bezel rivets
    ctx.fillStyle = '#c88e46';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (outerBezelR - 14), Math.sin(a) * (outerBezelR - 14), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _drawRotatingRing(ctx, ring, state, isSelected, isHovered, elapsedTime) {
    const midR = (ring.innerR + ring.outerR) * 0.5;
    const bandW = ring.outerR - ring.innerR;

    ctx.save();

    // Base metallic ring body
    const baseGrad = ctx.createRadialGradient(0, 0, ring.innerR, 0, 0, ring.outerR);
    if (state.aligned) {
      baseGrad.addColorStop(0, '#21342c');
      baseGrad.addColorStop(0.5, '#335344');
      baseGrad.addColorStop(1, '#1e2e27');
    } else if (isSelected) {
      baseGrad.addColorStop(0, '#44301f');
      baseGrad.addColorStop(0.5, '#66492d');
      baseGrad.addColorStop(1, '#392718');
    } else {
      baseGrad.addColorStop(0, '#2a201b');
      baseGrad.addColorStop(0.5, '#423125');
      baseGrad.addColorStop(1, '#241b16');
    }

    ctx.strokeStyle = baseGrad;
    ctx.lineWidth = bandW;
    ctx.beginPath();
    ctx.arc(0, 0, midR, 0, Math.PI * 2);
    ctx.stroke();

    // Inner & outer bronze rim strokes
    const borderCol = state.aligned
      ? '#6ff7b2'
      : isSelected
        ? '#ffd37d'
        : isHovered
          ? '#d69f4c'
          : '#7d5a35';

    ctx.strokeStyle = borderCol;
    ctx.lineWidth = isSelected ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, ring.innerR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, ring.outerR, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle bronze specular highlight arc along upper-left rim
    ctx.strokeStyle = 'rgba(255, 236, 195, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, ring.outerR - 3, Math.PI * 1.05, Math.PI * 1.65);
    ctx.stroke();

    // Rotate engraved ticks, rivets & alignment pointer by ring.angle (0° = North)
    ctx.save();
    ctx.rotate(ring.angle * DEG_TO_RAD);

    // Brass gear teeth / rivets along outer edge
    ctx.fillStyle = state.aligned ? 'rgba(111, 247, 178, 0.7)' : 'rgba(243, 198, 119, 0.45)';
    const rivetCount = 12;
    for (let i = 0; i < rivetCount; i++) {
      const a = (i / rivetCount) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (ring.outerR - 2.5), Math.sin(a) * (ring.outerR - 2.5), 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Engraved degree notches rotating with the ring
    const tickCount = ring.index === 0 ? 36 : ring.index === 1 ? 24 : 16;
    for (let i = 0; i < tickCount; i++) {
      const a = (i / tickCount) * Math.PI * 2;
      const isMajor = i % 3 === 0;
      const r1 = ring.innerR + (isMajor ? 5 : 9);
      const r2 = ring.outerR - (isMajor ? 5 : 9);
      ctx.strokeStyle = isMajor ? 'rgba(243, 198, 119, 0.55)' : 'rgba(214, 159, 76, 0.25)';
      ctx.lineWidth = isMajor ? 1.6 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
      ctx.stroke();
    }

    // Primary Pointer / Alidade Marker at North (0° local -> rotated to ring.angle)
    const ptrY = -midR;
    const pulse = state.aligned ? 1 + Math.sin(elapsedTime * 6) * 0.14 : 1;

    ctx.fillStyle = state.aligned ? '#6ff7b2' : ring.color;
    ctx.strokeStyle = '#120d16';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -ring.outerR - 3);
    ctx.lineTo(9 * pulse, ptrY + 6);
    ctx.lineTo(0, -ring.innerR + 3);
    ctx.lineTo(-9 * pulse, ptrY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  }

  _drawCentralCelestialChart(ctx, chartR, model, evalResult, elapsedTime) {
    ctx.save();

    // Obsidian celestial lens
    const lens = ctx.createRadialGradient(0, 0, 4, 0, 0, chartR);
    lens.addColorStop(0, '#101829');
    lens.addColorStop(0.7, '#0b0e18');
    lens.addColorStop(1, '#07070d');
    ctx.fillStyle = lens;
    ctx.strokeStyle = model.solved ? '#6ff7b2' : '#c88e46';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, chartR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, chartR - 2, 0, Math.PI * 2);
    ctx.clip();

    // Subtle background starfield dust on the celestial glass lens
    ctx.fillStyle = 'rgba(210, 238, 255, 0.35)';
    for (let i = 0; i < 14; i++) {
      const a = i * 2.39996;
      const r = chartR * (0.18 + ((i * 19) % 72) / 100);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, i % 3 === 0 ? 1.2 : 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Polar chart grid lines
    ctx.strokeStyle = 'rgba(123, 224, 255, 0.14)';
    ctx.lineWidth = 1;
    for (const frac of [0.38, 0.72]) {
      ctx.beginPath();
      ctx.arc(0, 0, chartR * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-chartR, 0);
    ctx.lineTo(chartR, 0);
    ctx.moveTo(0, -chartR);
    ctx.lineTo(0, chartR);
    ctx.stroke();

    // Project bearing rays from Star Markers α and β
    const mAlpha = model.starMarkers[0];
    const mBeta = model.starMarkers[1];
    const mPolaris = model.starMarkers[2];

    this._drawBearingRay(ctx, mAlpha, model.rings[0].angle, chartR, '#ffbe55', evalResult.ringStates[0].aligned);
    this._drawBearingRay(ctx, mBeta, model.rings[1].angle, chartR, '#7be0ff', evalResult.ringStates[1].aligned);

    // Draw Inner Sight-Vane directional ray from hub center (0, 0)
    const dirVane = bearingToVector(model.rings[2].angle);
    ctx.strokeStyle = evalResult.ringStates[2].aligned ? '#6ff7b2' : 'rgba(111, 247, 178, 0.55)';
    ctx.lineWidth = evalResult.ringStates[2].aligned ? 2.4 : 1.5;
    ctx.setLineDash(evalResult.ringStates[2].aligned ? [] : [4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(dirVane.x * chartR * 1.1, dirVane.y * chartR * 1.1);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw live Triangulation Focus Intersection Point P
    if (evalResult.intersection) {
      const px = evalResult.intersection.x * chartR;
      const py = evalResult.intersection.y * chartR;
      const converged = evalResult.raysConverged;
      const pulse = 5 + Math.sin(elapsedTime * 5) * 1.4;

      ctx.strokeStyle = converged ? '#6ff7b2' : '#ff9c38';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(px, py, pulse, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = converged ? '#d4ffea' : '#ffd27a';
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw Star Reference Anchor Points (α, β always visible; γ Polaris reveals on convergence)
    for (const star of model.starMarkers) {
      if (star.id === 'polaris' && !evalResult.raysConverged) continue;
      this._drawStarMarker(ctx, star.x * chartR, star.y * chartR, star.color, star.symbol);
    }

    // Center pivot jewel
    ctx.fillStyle = '#e5b15c';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  _drawBearingRay(ctx, marker, angleDeg, chartR, color, isAligned) {
    const sx = marker.x * chartR;
    const sy = marker.y * chartR;
    const dir = bearingToVector(angleDeg);
    const len = chartR * 2.2;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = isAligned ? 0.92 : 0.62;
    ctx.lineWidth = isAligned ? 2.1 : 1.4;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + dir.x * len, sy + dir.y * len);
    ctx.stroke();
    ctx.restore();
  }

  _drawStarMarker(ctx, x, y, color, symbol) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#090910';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#f8f2e6';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(symbol, 5, -3);
    ctx.restore();
  }

  _renderTelemetryPanel(ctx, model, evalResult, obelisks, discoveredClueIds, elapsedTime) {
    const p = this.panel;

    // Panel container
    ctx.save();
    ctx.fillStyle = 'rgba(15, 12, 21, 0.94)';
    ctx.strokeStyle = model.solved ? 'rgba(111, 247, 178, 0.65)' : 'rgba(214, 159, 76, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.w, p.h, 12);
    ctx.fill();
    ctx.stroke();

    // Header
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#d69f4c';
    ctx.textAlign = 'left';
    ctx.fillText('ANCIENT BRONZE INSTRUMENT · TRIANGULATION', p.x + 20, p.y + 24);

    ctx.font = '700 19px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#f7dfae';
    ctx.fillText(model.name, p.x + 20, p.y + 47);

    // Close [×] button
    const closeBtn = { id: 'close', x: p.x + p.w - 42, y: p.y + 14, w: 28, h: 28 };
    this.uiHitboxes.push(closeBtn);
    const closeHover = this.hoveredButton?.id === 'close';
    ctx.fillStyle = closeHover ? 'rgba(255, 110, 64, 0.25)' : 'rgba(255, 255, 255, 0.06)';
    ctx.strokeStyle = closeHover ? '#ff9d3b' : 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(closeBtn.x, closeBtn.y, closeBtn.w, closeBtn.h, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f4eee4';
    ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('×', closeBtn.x + 14, closeBtn.y + 14);

    // Ring cards (select + live degree readout + fine -1° / +1° nudge buttons)
    let curY = p.y + 66;
    for (const ring of model.rings) {
      const state = evalResult.ringStates[ring.index];
      const isSelected = model.selectedRingIndex === ring.index;
      const cardH = 58;
      const card = {
        id: `select_ring_${ring.index}`,
        x: p.x + 18,
        y: curY,
        w: p.w - 36,
        h: cardH,
      };
      this.uiHitboxes.push(card);

      ctx.fillStyle = isSelected ? 'rgba(214, 159, 76, 0.14)' : 'rgba(255, 255, 255, 0.03)';
      ctx.strokeStyle = state.aligned
        ? '#6ff7b2'
        : isSelected
          ? '#f3c677'
          : 'rgba(214, 159, 76, 0.22)';
      ctx.lineWidth = isSelected ? 1.6 : 1;
      ctx.beginPath();
      ctx.roundRect(card.x, card.y, card.w, card.h, 8);
      ctx.fill();
      ctx.stroke();

      // Color dot + Ring label
      ctx.fillStyle = ring.color;
      ctx.beginPath();
      ctx.arc(card.x + 15, card.y + 20, 4.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '700 12px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#f4eee4';
      ctx.fillText(`[${ring.index + 1}] ${ring.shortLabel}`, card.x + 27, card.y + 20);

      // Status pill
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
      if (state.aligned) {
        ctx.fillStyle = '#6ff7b2';
        ctx.fillText('ALIGNED', card.x + 27, card.y + 41);
      } else if (state.blockedByConvergence) {
        ctx.fillStyle = '#ff9c38';
        ctx.fillText('CONVERGE RINGS I & II FIRST', card.x + 27, card.y + 41);
      } else if (state.near) {
        ctx.fillStyle = '#ffd27a';
        ctx.fillText('NEAR BEARING', card.x + 27, card.y + 41);
      } else {
        ctx.fillStyle = '#9f9488';
        ctx.fillText('SEEKING BEARING', card.x + 27, card.y + 41);
      }

      // Live angle readout (0° - 359°)
      const degText = `${String(Math.round(ring.angle) % 360).padStart(3, '0')}°`;
      ctx.textAlign = 'right';
      ctx.font = '700 20px "Consolas", "Segoe UI", monospace';
      ctx.fillStyle = state.aligned ? '#6ff7b2' : '#ffe4b0';
      ctx.fillText(degText, card.x + card.w - 88, card.y + 29);

      // -1° and +1° brass nudge buttons
      const minusBtn = { id: `nudge_${ring.index}_-1`, x: card.x + card.w - 76, y: card.y + 15, w: 30, h: 28 };
      const plusBtn = { id: `nudge_${ring.index}_1`, x: card.x + card.w - 40, y: card.y + 15, w: 30, h: 28 };
      this._drawSmallBtn(ctx, minusBtn, '-1°');
      this._drawSmallBtn(ctx, plusBtn, '+1°');

      curY += cardH + 8;
    }

    // Star-Bearing Clues Section
    curY += 4;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#7be0ff';
    ctx.fillText('STAR-BEARING CLUES (OBSERVED FROM MONOLITHS)', p.x + 20, curY + 8);
    curY += 16;

    const clueBoxH = 104;
    ctx.fillStyle = 'rgba(10, 11, 18, 0.72)';
    ctx.strokeStyle = 'rgba(123, 224, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(p.x + 18, curY, p.w - 36, clueBoxH, 8);
    ctx.fill();
    ctx.stroke();

    const scopedObelisks = obelisks.some((o) => o.astrolabeId)
      ? obelisks.filter((o) => o.astrolabeId === model.id)
      : obelisks;
    const lineStep = scopedObelisks.length > 3 ? 22 : 29;
    let clueY = curY + (scopedObelisks.length > 3 ? 19 : 21);
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    for (const ob of scopedObelisks) {
      const unlocked = discoveredClueIds.has(ob.id);
      ctx.fillStyle = unlocked ? '#f4eee4' : '#7a7068';
      const line = unlocked
        ? `★ ${ob.clueSummary}`
        : `○ ${ob.title}: Inspect monolith in chamber to reveal clue`;
      ctx.fillText(line, p.x + 30, clueY, p.w - 60);
      clueY += lineStep;
    }

    curY += clueBoxH + 14;

    // Overall Triangulation Progress Bar
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#d69f4c';
    ctx.fillText(
      `TRIANGULATION PROGRESS: ${evalResult.alignedCount}/3 RINGS · ${evalResult.progressPct}%`,
      p.x + 20,
      curY
    );

    const barY = curY + 8;
    const barW = p.w - 40;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.roundRect(p.x + 20, barY, barW, 10, 5);
    ctx.fill();

    const fillW = Math.max(0, (barW * evalResult.progressPct) / 100);
    if (fillW > 0) {
      const barGrad = ctx.createLinearGradient(p.x + 20, 0, p.x + 20 + barW, 0);
      barGrad.addColorStop(0, '#ff7730');
      barGrad.addColorStop(0.6, '#f3c677');
      barGrad.addColorStop(1, '#6ff7b2');
      ctx.fillStyle = barGrad;
      ctx.beginPath();
      ctx.roundRect(p.x + 20, barY, fillW, 10, 5);
      ctx.fill();
    }

    // Feedback status line
    const fbY = barY + 26;
    ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
    if (model.feedback.status === 'ERROR') {
      ctx.fillStyle = '#ff7d6b';
    } else if (model.feedback.status === 'SUCCESS') {
      ctx.fillStyle = '#6ff7b2';
    } else {
      ctx.fillStyle = '#b3a799';
    }
    ctx.fillText(model.feedback.message, p.x + 20, fbY, p.w - 40);

    // Engage Alignment primary action button
    const engageBtn = { id: 'engage', x: p.x + 20, y: p.y + p.h - 68, w: p.w - 40, h: 40 };
    this.uiHitboxes.push(engageBtn);
    const engageHover = this.hoveredButton?.id === 'engage';

    const btnGrad = ctx.createLinearGradient(engageBtn.x, engageBtn.y, engageBtn.x + engageBtn.w, engageBtn.y);
    if (model.solved) {
      btnGrad.addColorStop(0, '#36b57c');
      btnGrad.addColorStop(1, '#6ff7b2');
    } else if (evalResult.allAligned) {
      const shimmer = 0.9 + Math.sin(elapsedTime * 6) * 0.1;
      btnGrad.addColorStop(0, `rgba(243, 198, 119, ${shimmer})`);
      btnGrad.addColorStop(1, '#6ff7b2');
    } else {
      btnGrad.addColorStop(0, engageHover ? '#f6cf84' : '#d69f4c');
      btnGrad.addColorStop(1, engageHover ? '#ff7d3a' : '#c95a22');
    }

    ctx.fillStyle = btnGrad;
    ctx.beginPath();
    ctx.roundRect(engageBtn.x, engageBtn.y, engageBtn.w, engageBtn.h, 8);
    ctx.fill();

    ctx.fillStyle = '#140d09';
    ctx.font = '700 14px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      model.solved ? 'ALIGNMENT LOCKED' : 'ENGAGE ALIGNMENT [ENTER]',
      engageBtn.x + engageBtn.w * 0.5,
      engageBtn.y + engageBtn.h * 0.5
    );

    // Compact controls legend below button
    ctx.font = '500 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#8e847b';
    ctx.fillText(
      'Drag rings or Scroll · [1/2/3] Select · [A/D or ←/→] Rotate · [Shift] Fine/Fast · [Esc] Exit',
      p.x + p.w * 0.5,
      p.y + p.h - 14
    );

    ctx.restore();
  }

  _drawSmallBtn(ctx, btn, label) {
    this.uiHitboxes.push(btn);
    const hovered = this.hoveredButton?.id === btn.id;
    ctx.fillStyle = hovered ? 'rgba(243, 198, 119, 0.22)' : 'rgba(255, 255, 255, 0.06)';
    ctx.strokeStyle = hovered ? '#f3c677' : 'rgba(214, 159, 76, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(btn.x, btn.y, btn.w, btn.h, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f4eee4';
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, btn.x + btn.w * 0.5, btn.y + btn.h * 0.5);
  }
}
