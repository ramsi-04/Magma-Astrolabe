import { AudioSynth } from './core/AudioSynth.js';
import { distanceBetween } from './core/Collision.js';
import { InputManager } from './core/InputManager.js';
import { ProgressionManager, TOTAL_LEVELS } from './core/ProgressionManager.js';
import { GameState, StateMachine } from './core/StateMachine.js';
import { AstrolabeModel } from './puzzle/AstrolabeModel.js';
import { AstrolabeUI } from './ui/AstrolabeUI.js';
import { formatCountdown, HudRenderer } from './ui/HudRenderer.js';
import { WorldRenderer } from './ui/WorldRenderer.js';
import { BasaltVent } from './world/BasaltVent.js';
import {
  createInitialLevelData,
  getLevelData,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
} from './world/LevelData.js';
import { ParticleSystem } from './world/ParticleSystem.js';
import { Player } from './world/Player.js';
import { Spotlight } from './world/Spotlight.js';

/**
 * Main entry point and clamped requestAnimationFrame game loop for Magma Astrolabe.
 */
class MagmaAstrolabeGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');

    this.stateMachine = new StateMachine(GameState.MENU);
    this.progression = new ProgressionManager();
    this.input = new InputManager(this.canvas, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    this.audio = new AudioSynth();
    this.particles = new ParticleSystem(LOGICAL_WIDTH, LOGICAL_HEIGHT);
    this.worldRenderer = new WorldRenderer();
    this.astrolabeUI = new AstrolabeUI(this.audio);
    this.spotlight = new Spotlight({}, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    this.currentLevelId = 1;
    this.level = createInitialLevelData();
    this.obelisks = [];
    this.astrolabeItems = [];
    this.astrolabeModels = new Map();
    this.activeAstrolabeId = null;
    this.solvedAstrolabeIds = new Set();
    this.discoveredClueIds = new Set();
    this.vents = [];
    this.player = new Player(this.level.playerSpawn.x, this.level.playerSpawn.y, this.level.thermalIntegrity);

    this.dawnRemaining = this.level.dawnDuration;
    this.elapsedTime = 0;
    this.lastFrameMs = 0;
    this.hoveredInteractableId = null;
    this.activeInspectedId = null;
    this.completionDelayTimer = 0;
    this.relayUnlockBannerTimer = 0;
    this.damageFlashTimer = 0;
    this.pausedFromState = GameState.PLAYING;
    this.levelSelectReturnState = GameState.MENU;

    this.hud = new HudRenderer(this.stateMachine, this.progression, {
      onStartContinue: () => this.startTargetLevel(this.progression.getHighestUnlockedLevel()),
      onSelectLevel: (id) => this.startTargetLevel(id),
      onNextLevel: () => this.advanceToNextLevel(),
      onOpenLevelSelect: () => this.openLevelSelect(),
      onBackFromLevelSelect: () => this.closeLevelSelect(),
      onResetProgress: () => this.resetCampaignProgress(),
      onResume: () => this.resumeGame(),
      onPause: () => this.pauseGame(),
      onRestart: () => this.restartLevel(),
      onQuitToMenu: () => this.quitToMenu(),
      onToggleAudio: () => this.audio.toggleMute(),
    });

    this._applyLevelData(this.level);

    this.stateMachine.onChange((nextState) => {
      this.hud.syncWithState(nextState);
    });

    this._configureResponsiveCanvas();
    window.addEventListener('resize', () => this._configureResponsiveCanvas());

    this._loop = (timestampMs) => this.tick(timestampMs);
    requestAnimationFrame(this._loop);
  }

  _configureResponsiveCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(LOGICAL_WIDTH * dpr);
    this.canvas.height = Math.round(LOGICAL_HEIGHT * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _applyLevelData(levelData) {
    this.level = levelData;
    this.currentLevelId = levelData.id;
    this.obelisks = levelData.interactables.filter((i) => i.kind === 'obelisk');
    this.astrolabeItems = levelData.interactables.filter((i) => i.kind === 'astrolabe');

    this.astrolabeModels.clear();
    for (const item of this.astrolabeItems) {
      this.astrolabeModels.set(item.id, new AstrolabeModel(item.astrolabeConfig));
    }
    this.activeAstrolabeId = this.astrolabeItems[0]?.id || null;
    this.solvedAstrolabeIds.clear();
    this.discoveredClueIds.clear();

    this.player.reset(
      levelData.playerSpawn.x,
      levelData.playerSpawn.y,
      levelData.thermalIntegrity ?? 3
    );
    this.astrolabeUI.resetInteractionState();
    this.spotlight.configure(levelData.spotlight);
    this.vents = (levelData.vents || []).map((v) => new BasaltVent(v));

    this.dawnRemaining = levelData.dawnDuration;
    this.activeInspectedId = null;
    this.completionDelayTimer = 0;
    this.relayUnlockBannerTimer = 0;
    this.damageFlashTimer = 0;

    this.hud.setLevelMetadata(levelData);
    this.hud.updateClueCount(0, this.obelisks.length);
    this.hud.updateDawnTimer(this.dawnRemaining);
    this.hud.updateIntegrity(this.player.integrity, this.player.maxIntegrity);
    this.hud.hideInspection();
  }

  _getActiveAstrolabeModel() {
    return this.astrolabeModels.get(this.activeAstrolabeId) || null;
  }

  _areAllAstrolabesSolved() {
    return (
      this.astrolabeItems.length > 0 &&
      this.solvedAstrolabeIds.size >= this.astrolabeItems.length
    );
  }

  startTargetLevel(levelId) {
    if (!this.progression.isUnlocked(levelId)) return;
    const data = getLevelData(levelId);
    if (!data) return;

    this.hud.setControlsModal(false);
    this.audio.playMenuClick();
    this.audio.setPausedDuck(false);
    this._applyLevelData(data);
    this.stateMachine.setState(GameState.PLAYING);
  }

  advanceToNextLevel() {
    const nextId = this.currentLevelId + 1;
    if (nextId > TOTAL_LEVELS) {
      this.stateMachine.setState(GameState.VICTORY);
      return;
    }
    this.startTargetLevel(nextId);
  }

  openLevelSelect() {
    this.audio.playMenuClick();
    this.hud.setControlsModal(false);
    if (!this.stateMachine.is(GameState.LEVEL_SELECT)) {
      this.levelSelectReturnState = this.stateMachine.current;
    }
    this.hud.refreshProgressionUI();
    this.stateMachine.setState(GameState.LEVEL_SELECT);
  }

  closeLevelSelect() {
    this.audio.playMenuClick();
    this.stateMachine.setState(this.levelSelectReturnState || GameState.MENU);
  }

  resetCampaignProgress() {
    this.audio.playError();
    this.progression.resetProgress();
    this.hud.refreshProgressionUI();
    this.hud.showLevelSelectNotice('Campaign progress reset. Chamber 1 is unlocked.');
  }

  pauseGame() {
    if (this.stateMachine.is(GameState.PLAYING) || this.stateMachine.is(GameState.ASTROLABE_ACTIVE)) {
      this.pausedFromState = this.stateMachine.current;
      this.hud.setControlsModal(false);
      this.audio.playMenuClick();
      this.audio.setPausedDuck(true);
      this.stateMachine.setState(GameState.PAUSED);
    }
  }

  resumeGame() {
    if (this.stateMachine.is(GameState.PAUSED)) {
      this.hud.setControlsModal(false);
      this.audio.playMenuClick();
      this.audio.setPausedDuck(false);
      this.stateMachine.setState(this.pausedFromState || GameState.PLAYING);
    }
  }

  /**
   * Restart ONLY the active level; never alters campaign progression.
   */
  restartLevel() {
    this.hud.setControlsModal(false);
    this.audio.playMenuClick();
    this.audio.setPausedDuck(false);
    this._applyLevelData(getLevelData(this.currentLevelId) || createInitialLevelData());
    this.stateMachine.setState(GameState.PLAYING);
  }

  quitToMenu() {
    this.hud.setControlsModal(false);
    this.audio.playMenuClick();
    this.audio.setPausedDuck(false);
    this._applyLevelData(getLevelData(1));
    this.hud.refreshProgressionUI();
    this.stateMachine.setState(GameState.MENU);
  }

  tick(timestampMs) {
    if (this.lastFrameMs === 0) {
      this.lastFrameMs = timestampMs;
    }
    const rawDt = (timestampMs - this.lastFrameMs) / 1000;
    this.lastFrameMs = timestampMs;
    const dt = Math.min(0.05, Math.max(0, rawDt));

    this.update(dt);
    this.render();

    this.input.endFrame();
    requestAnimationFrame(this._loop);
  }

  update(dt) {
    this._handleGlobalKeys();

    const state = this.stateMachine.current;
    if (
      state === GameState.MENU ||
      state === GameState.LEVEL_SELECT ||
      state === GameState.LEVEL_COMPLETE ||
      state === GameState.DEFEAT ||
      state === GameState.VICTORY
    ) {
      this.elapsedTime += dt;
      this.particles.update(dt, this.level.lavaPools);
      return;
    }

    if (state === GameState.PAUSED || this.hud.controlsOpen) {
      return;
    }

    // Active gameplay update (PLAYING or ASTROLABE_ACTIVE)
    this.elapsedTime += dt;
    this.particles.update(dt, this.level.lavaPools);
    this.spotlight.update(dt);

    for (const model of this.astrolabeModels.values()) {
      model.update(dt);
    }
    for (const vent of this.vents) {
      vent.update(dt, this.particles);
      if (vent.justEnteredState === 'WARNING') this.audio.playVentWarning();
      else if (vent.justEnteredState === 'ACTIVE') this.audio.playVentErupt();
    }
    if (this.damageFlashTimer > 0) {
      this.damageFlashTimer = Math.max(0, this.damageFlashTimer - dt);
    }

    // Dawn countdown ticks until all astrolabes in the chamber are solved
    if (!this._areAllAstrolabesSolved()) {
      this.dawnRemaining = Math.max(0, this.dawnRemaining - dt);
      this.hud.updateDawnTimer(this.dawnRemaining);
      if (this.dawnRemaining <= 0) {
        this._triggerDefeat(
          'Dawn Has Broken',
          'Sunlight spilled across the caldera before the astrolabe bearings could lock.'
        );
        return;
      }
    }

    if (this._checkVentHazards()) {
      return;
    }

    if (state === GameState.ASTROLABE_ACTIVE) {
      this.player.update(dt, { x: 0, y: 0 }, this.level, this.particles);

      const activeModel = this._getActiveAstrolabeModel();
      if (!activeModel) {
        this.stateMachine.setState(GameState.PLAYING);
        return;
      }

      const outcome = this.astrolabeUI.handleInput(
        dt,
        this.input,
        activeModel,
        this.discoveredClueIds
      );
      if (outcome.engagedSuccess) {
        this.solvedAstrolabeIds.add(activeModel.id);
        const item = this.astrolabeItems.find((a) => a.id === activeModel.id);
        if (item) {
          this.particles.spawnInspectBurst(item.x, item.y, '#6ff7b2');
        }
        if (this._areAllAstrolabesSolved() && this.level.zenithGate) {
          this.particles.spawnInspectBurst(this.level.zenithGate.x, this.level.zenithGate.y, '#f3c677');
        }
        this.completionDelayTimer = this._areAllAstrolabesSolved() ? 1.05 : 0.85;
      }

      if (activeModel.solved && this.completionDelayTimer > 0) {
        this.completionDelayTimer = Math.max(0, this.completionDelayTimer - dt);
        if (this.completionDelayTimer === 0) {
          if (this._areAllAstrolabesSolved()) {
            this._completeCurrentLevel();
          } else {
            this.astrolabeUI.resetInteractionState();
            this.stateMachine.setState(GameState.PLAYING);
            this.hud.showInspection({
              tag: 'STAGE 1 COMPLETE',
              title: 'Relay Calibrated',
              description:
                'Energy now flows to the Master Astrolabe! Proceed to the Stage 2 pedestal to complete triangulation.',
            });
            this.relayUnlockBannerTimer = 4.0;
          }
          return;
        }
      }

      if (outcome.closed && !(activeModel.solved && this.completionDelayTimer > 0)) {
        this.completionDelayTimer = 0;
        this.stateMachine.setState(GameState.PLAYING);
      }
      return;
    }

    // Active PLAYING exploration update
    const moveVec = this.input.getMovementVector();
    this.player.update(dt, moveVec, this.level, this.particles);

    if (this.relayUnlockBannerTimer > 0) {
      this.relayUnlockBannerTimer = Math.max(0, this.relayUnlockBannerTimer - dt);
      if (this.relayUnlockBannerTimer === 0 && !this.activeInspectedId) {
        this.hud.hideInspection();
      }
    }

    this._updateMouseHover();
    this._handleWorldInteractions();

    if (this.activeInspectedId && this.hud.isInspectionVisible()) {
      const target = this.level.interactables.find((i) => i.id === this.activeInspectedId);
      if (target && distanceBetween(this.player.x, this.player.y, target.x, target.y) > target.interactRadius + 24) {
        this.activeInspectedId = null;
        this.hud.hideInspection();
      }
    }
  }

  _checkVentHazards() {
    for (const vent of this.vents) {
      const hit = vent.checkPlayerCollision(this.player);
      if (!hit.hit) continue;

      if (this.player.takeDamage(1, hit.nx, hit.ny)) {
        this.audio.playDamage();
        this.damageFlashTimer = 0.45;
        this.particles.spawnDamageBurst(this.player.x, this.player.y);
        this.hud.updateIntegrity(this.player.integrity, this.player.maxIntegrity);

        if (this.player.integrity <= 0) {
          this._triggerDefeat(
            'Thermal Integrity Depleted',
            'Overwhelmed by erupting basalt vents before completing the alignment.'
          );
          return true;
        }
      }
    }
    return false;
  }

  _triggerDefeat(title, summary) {
    this.audio.playDefeat();
    this.astrolabeUI.resetInteractionState();
    this.hud.showDefeat(title, summary);
    this.stateMachine.setState(GameState.DEFEAT);
  }

  _completeCurrentLevel() {
    let totalAcc = 0;
    for (const model of this.astrolabeModels.values()) {
      totalAcc += model.lastLockAccuracy || 100;
    }
    const accuracyPct = Math.round(totalAcc / Math.max(1, this.astrolabeModels.size));

    this.progression.recordCompletion(this.currentLevelId, this.dawnRemaining, accuracyPct);
    this.hud.refreshProgressionUI();

    const summary = `Cleared with ${formatCountdown(this.dawnRemaining)} before dawn · Accuracy ${accuracyPct}%`;
    if (this.currentLevelId >= TOTAL_LEVELS) {
      this.audio.playVictoryFanfare();
      this.hud.showVictory(
        `All 10 Volcanic Observatory Chambers aligned! Final Chamber cleared with ${formatCountdown(this.dawnRemaining)} remaining (${accuracyPct}% accuracy).`
      );
      this.stateMachine.setState(GameState.VICTORY);
    } else {
      this.audio.playLevelComplete();
      this.hud.showCompletion(this.currentLevelId, summary);
      this.stateMachine.setState(GameState.LEVEL_COMPLETE);
    }
  }

  _handleGlobalKeys() {
    if (this.input.wasAnyPressed('KeyM')) {
      const muted = this.audio.toggleMute();
      this.hud.updateAudioLabel(muted);
    }

    if (this.input.wasAnyPressed('KeyC')) {
      const s = this.stateMachine.current;
      if (s === GameState.PLAYING || s === GameState.PAUSED) {
        this.hud.setControlsModal(!this.hud.controlsOpen);
      }
      return;
    }

    if (this.input.wasAnyPressed('KeyR')) {
      const s = this.stateMachine.current;
      if (s === GameState.PLAYING || s === GameState.PAUSED || s === GameState.DEFEAT) {
        this.restartLevel();
        return;
      }
    }

    if (this.stateMachine.is(GameState.ASTROLABE_ACTIVE)) {
      if (this.input.wasAnyPressed('KeyP')) {
        this.pauseGame();
      }
      return;
    }

    if (this.input.wasAnyPressed('Escape', 'KeyP')) {
      if (this.hud.controlsOpen) {
        this.hud.setControlsModal(false);
        return;
      }
      if (this.stateMachine.is(GameState.LEVEL_SELECT)) {
        this.closeLevelSelect();
        return;
      }
      if (this.stateMachine.is(GameState.PLAYING)) {
        if (this.hud.isInspectionVisible()) {
          this.activeInspectedId = null;
          this.hud.hideInspection();
        } else {
          this.pauseGame();
        }
      } else if (this.stateMachine.is(GameState.PAUSED)) {
        this.resumeGame();
      }
    }
  }

  _updateMouseHover() {
    this.hoveredInteractableId = null;
    if (!this.input.mouse.inside) return;

    for (const item of this.level.interactables) {
      const dist = distanceBetween(this.input.mouse.x, this.input.mouse.y, item.x, item.y);
      if (dist <= item.collisionRadius + 16) {
        this.hoveredInteractableId = item.id;
        break;
      }
    }
  }

  _handleWorldInteractions() {
    const keyInteract = this.input.wasAnyPressed('KeyE', 'Space');
    const clickOnNearby =
      this.input.mouse.justPressed &&
      this.player.nearbyInteractable &&
      this.hoveredInteractableId === this.player.nearbyInteractable.id;

    if ((keyInteract || clickOnNearby) && this.player.nearbyInteractable) {
      const target = this.player.nearbyInteractable;

      if (target.kind === 'astrolabe') {
        if (target.requiresId && !this.solvedAstrolabeIds.has(target.requiresId)) {
          this.activeInspectedId = target.id;
          this.audio.playError();
          this.hud.showInspection({
            tag: 'SEALED ASSEMBLY',
            title: 'Stage 1 Relay Required',
            description:
              'This Master Astrolabe lacks celestial power. Locate and calibrate the Stage 1 Relay Astrolabe first.',
          });
          return;
        }

        this.activeAstrolabeId = target.id;
        this.activeInspectedId = null;
        this.relayUnlockBannerTimer = 0;
        this.hud.hideInspection();
        this.astrolabeUI.resetInteractionState();
        this.audio.playChime(440);
        this.stateMachine.setState(GameState.ASTROLABE_ACTIVE);
        return;
      }

      // Obelisk clue discovery (spotlight-gated in Levels 4-10 until beam sweeps over monolith)
      if (
        this.level.requireSpotlightForClues &&
        this.spotlight.enabled &&
        !this.discoveredClueIds.has(target.id) &&
        !this.spotlight.isConeIlluminated(target.x, target.y)
      ) {
        this.activeInspectedId = target.id;
        this.audio.playError();
        this.hud.showInspection({
          tag: 'OBSCURED IN SHADOW',
          title: target.title,
          description:
            'The runes lie hidden in volcanic shadow. Wait for the rotating spotlight cone to sweep across this monolith, then press [E].',
        });
        return;
      }

      this.activeInspectedId = target.id;
      this.relayUnlockBannerTimer = 0;
      if (!this.discoveredClueIds.has(target.id)) {
        this.discoveredClueIds.add(target.id);
        this.hud.updateClueCount(this.discoveredClueIds.size, this.obelisks.length);
        this.audio.playChime(620);
      }
      this.hud.showInspection(target);
      this.particles.spawnInspectBurst(target.x, target.y, '#7be0ff');
    }
  }

  render() {
    this.ctx.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    const isAstrolabeOpen = this.stateMachine.is(GameState.ASTROLABE_ACTIVE);

    const dawnUrgency =
      this.stateMachine.is(GameState.PLAYING) || this.stateMachine.is(GameState.ASTROLABE_ACTIVE)
        ? Math.max(0, Math.min(1, (20 - this.dawnRemaining) / 20))
        : 0;

    this.worldRenderer.render(
      this.ctx,
      this.level,
      this.player,
      this.particles,
      this.elapsedTime,
      this.hoveredInteractableId,
      {
        discoveredClues: this.discoveredClueIds,
        solvedAstrolabeIds: this.solvedAstrolabeIds,
        allAstrolabesSolved: this._areAllAstrolabesSolved(),
        hidePrompt: isAstrolabeOpen,
        vents: this.vents,
        spotlight: this.spotlight,
        damageFlash: this.damageFlashTimer / 0.45,
        dawnUrgency,
      }
    );

    if (isAstrolabeOpen) {
      const activeModel = this._getActiveAstrolabeModel();
      if (activeModel) {
        this.astrolabeUI.render(
          this.ctx,
          activeModel,
          this.obelisks,
          this.discoveredClueIds,
          this.elapsedTime
        );
      }
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new MagmaAstrolabeGame();
});
