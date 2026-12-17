import { GameState } from '../core/StateMachine.js';
import { LEVEL_CATALOG } from '../world/LevelCatalog.js';

/**
 * Formats seconds cleanly as MM:SS.
 * @param {number} seconds
 * @returns {string}
 */
export function formatCountdown(seconds) {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Coordinates all DOM overlays: Main Menu, 2x5 Level Selection, HUD (Timer, Integrity, Clues),
 * Controls Compendium, Pause, Level Complete, Defeat, and Final Victory screens.
 */
export class HudRenderer {
  /**
   * @param {import('../core/StateMachine.js').StateMachine} stateMachine
   * @param {import('../core/ProgressionManager.js').ProgressionManager} progression
   * @param {{
   *   onStartContinue: () => void,
   *   onSelectLevel: (levelId: number) => void,
   *   onNextLevel: () => void,
   *   onOpenLevelSelect: () => void,
   *   onBackFromLevelSelect: () => void,
   *   onResetProgress: () => void,
   *   onResume: () => void,
   *   onPause: () => void,
   *   onRestart: () => void,
   *   onQuitToMenu: () => void,
   *   onToggleAudio: () => boolean,
   * }} actions
   */
  constructor(stateMachine, progression, actions) {
    this.stateMachine = stateMachine;
    this.progression = progression;
    this.actions = actions;
    this.controlsOpen = false;
    this._resetArmed = false;
    this._resetArmTimer = null;

    this.els = {
      hudOverlay: document.getElementById('hud-overlay'),
      menuOverlay: document.getElementById('menu-overlay'),
      levelSelectOverlay: document.getElementById('level-select-overlay'),
      pauseOverlay: document.getElementById('pause-overlay'),
      completeOverlay: document.getElementById('complete-overlay'),
      defeatOverlay: document.getElementById('defeat-overlay'),
      victoryOverlay: document.getElementById('victory-overlay'),
      controlsOverlay: document.getElementById('controls-overlay'),

      btnStartGame: document.getElementById('btn-start-game'),
      levelGrid: document.getElementById('level-grid'),
      campaignPill: document.getElementById('campaign-progress-pill'),
      levelSelectNotice: document.getElementById('level-select-notice'),

      hudChamberLabel: document.getElementById('hud-chamber-label'),
      hudChamberTitle: document.getElementById('hud-chamber-title'),
      hudObjectiveBar: document.getElementById('hud-objective-bar'),
      hudObjectiveText: document.getElementById('hud-objective-text'),
      hudClueCount: document.getElementById('hud-clue-count'),
      hudTimerBadge: document.getElementById('hud-timer-badge'),
      hudTimerValue: document.getElementById('hud-timer-value'),
      hudIntegrityPips: document.getElementById('hud-integrity-pips'),
      btnAudio: document.getElementById('btn-hud-audio'),

      inspectBanner: document.getElementById('inspect-banner'),
      inspectTag: document.getElementById('inspect-tag'),
      inspectTitle: document.getElementById('inspect-title'),
      inspectBody: document.getElementById('inspect-body'),

      completeTitle: document.getElementById('complete-title'),
      completeSummary: document.getElementById('complete-summary'),
      completeNotice: document.getElementById('complete-notice'),
      defeatTitle: document.getElementById('defeat-title'),
      defeatSummary: document.getElementById('defeat-summary'),
      victorySummary: document.getElementById('victory-summary'),
    };

    this._bindButtons();
    this.refreshProgressionUI();
    this.syncWithState(stateMachine.current);
  }

  _bindButtons() {
    this.els.btnStartGame.addEventListener('click', () => this.actions.onStartContinue());
    document.getElementById('btn-level-select').addEventListener('click', () => this.actions.onOpenLevelSelect());
    document.getElementById('btn-open-controls').addEventListener('click', () => this.setControlsModal(true));

    document.getElementById('btn-level-select-back').addEventListener('click', () => {
      this._disarmReset();
      this.actions.onBackFromLevelSelect();
    });
    document.getElementById('btn-reset-progress').addEventListener('click', () => {
      if (!this._resetArmed) {
        this._resetArmed = true;
        document.getElementById('btn-reset-progress').textContent = 'Confirm Reset?';
        this.showLevelSelectNotice('Click "Confirm Reset?" again to erase campaign progress.');
        clearTimeout(this._resetArmTimer);
        this._resetArmTimer = setTimeout(() => this._disarmReset(), 3500);
        return;
      }
      this._disarmReset();
      this.actions.onResetProgress();
    });

    document.getElementById('btn-hud-audio').addEventListener('click', () => {
      const muted = this.actions.onToggleAudio();
      this.updateAudioLabel(muted);
    });
    document.getElementById('btn-hud-controls').addEventListener('click', () => this.setControlsModal(true));
    document.getElementById('btn-hud-restart').addEventListener('click', () => this.actions.onRestart());
    document.getElementById('btn-hud-pause').addEventListener('click', () => this.actions.onPause());

    document.getElementById('btn-resume').addEventListener('click', () => this.actions.onResume());
    document.getElementById('btn-pause-restart').addEventListener('click', () => this.actions.onRestart());
    document.getElementById('btn-pause-levels').addEventListener('click', () => this.actions.onOpenLevelSelect());
    document.getElementById('btn-pause-controls').addEventListener('click', () => this.setControlsModal(true));
    document.getElementById('btn-quit-menu').addEventListener('click', () => this.actions.onQuitToMenu());

    document.getElementById('btn-complete-next').addEventListener('click', () => this.actions.onNextLevel());
    document.getElementById('btn-complete-replay').addEventListener('click', () => this.actions.onRestart());
    document.getElementById('btn-complete-levels').addEventListener('click', () => this.actions.onOpenLevelSelect());
    document.getElementById('btn-complete-menu').addEventListener('click', () => this.actions.onQuitToMenu());

    document.getElementById('btn-defeat-retry').addEventListener('click', () => this.actions.onRestart());
    document.getElementById('btn-defeat-levels').addEventListener('click', () => this.actions.onOpenLevelSelect());
    document.getElementById('btn-defeat-menu').addEventListener('click', () => this.actions.onQuitToMenu());

    document.getElementById('btn-victory-replay').addEventListener('click', () => this.actions.onRestart());
    document.getElementById('btn-victory-levels').addEventListener('click', () => this.actions.onOpenLevelSelect());
    document.getElementById('btn-victory-menu').addEventListener('click', () => this.actions.onQuitToMenu());

    document.getElementById('btn-close-controls').addEventListener('click', () => this.setControlsModal(false));
    document.getElementById('btn-inspect-close').addEventListener('click', () => this.hideInspection());
  }

  _disarmReset() {
    this._resetArmed = false;
    clearTimeout(this._resetArmTimer);
    const btn = document.getElementById('btn-reset-progress');
    if (btn) btn.textContent = 'Reset Progress';
  }

  /**
   * Re-render the 2x5 Level Selection grid and Main Menu Play button label.
   */
  refreshProgressionUI() {
    const highest = this.progression.getHighestUnlockedLevel();
    const completedCount = this.progression.getCompletedCount();
    this.els.btnStartGame.textContent =
      completedCount > 0 ? `Play Chamber ${highest}` : 'Enter Chamber 1: Sleeping Observatory';
    this.els.campaignPill.textContent = `${completedCount} / 10 Cleared`;

    this.els.levelGrid.innerHTML = '';
    for (const entry of LEVEL_CATALOG) {
      const unlocked = this.progression.isUnlocked(entry.id);
      const completed = this.progression.isCompleted(entry.id);
      const record = this.progression.getRecord(entry.id);

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `level-card ${completed ? 'completed' : unlocked ? 'unlocked' : 'locked'}`;
      card.disabled = !unlocked;
      card.dataset.levelId = String(entry.id);
      card.setAttribute('role', 'listitem');

      const statusText = completed ? '★ CLEARED' : unlocked ? 'UNLOCKED' : 'LOCKED';
      const metaText = record
        ? `Best: ${formatCountdown(record.bestTimeRemaining)} · ${record.bestAccuracy}%`
        : entry.mechanicTag;

      card.innerHTML = `
        <div class="level-card-top">
          <span class="level-num">CHAMBER ${String(entry.id).padStart(2, '0')}</span>
          <span class="level-status-badge">${statusText}</span>
        </div>
        <div class="level-name">${entry.name}</div>
        <div class="level-meta">${metaText}</div>
      `;

      if (unlocked) {
        card.addEventListener('click', () => this.actions.onSelectLevel(entry.id));
      }
      this.els.levelGrid.appendChild(card);
    }
  }

  setLevelMetadata(level) {
    this.els.hudChamberLabel.textContent = `CHAMBER ${level.id}`;
    this.els.hudChamberTitle.textContent = level.name;
    this.els.hudObjectiveText.textContent = level.subtitle || '';
  }

  updateAudioLabel(muted) {
    this.els.btnAudio.textContent = muted ? 'Sound: Off' : 'Sound: On';
  }

  updateClueCount(found, total) {
    this.els.hudClueCount.textContent = `${found} / ${total} Clues Read`;
  }

  updateDawnTimer(remainingSeconds) {
    this.els.hudTimerValue.textContent = formatCountdown(remainingSeconds);
    const isWarning = remainingSeconds <= 45 && remainingSeconds > 15;
    const isCritical = remainingSeconds <= 15;
    this.els.hudTimerBadge.classList.toggle('warning', isWarning);
    this.els.hudTimerBadge.classList.toggle('critical', isCritical);
  }

  updateIntegrity(current, max = 3) {
    this.els.hudIntegrityPips.innerHTML = '';
    for (let i = 0; i < max; i++) {
      const pip = document.createElement('span');
      pip.className = `integrity-pip${i < current ? ' active' : ''}`;
      this.els.hudIntegrityPips.appendChild(pip);
    }
  }

  showLevelSelectNotice(msg) {
    if (!msg) {
      this.els.levelSelectNotice.classList.add('hidden');
      return;
    }
    this.els.levelSelectNotice.textContent = msg;
    this.els.levelSelectNotice.classList.remove('hidden');
  }

  showCompletion(levelId, summaryText) {
    this.els.completeTitle.textContent = `Chamber ${levelId} Complete`;
    this.els.completeSummary.textContent = summaryText;
    this.els.completeNotice.classList.add('hidden');
  }

  showCompletionNotice(msg) {
    if (!msg) {
      this.els.completeNotice.classList.add('hidden');
      return;
    }
    this.els.completeNotice.textContent = msg;
    this.els.completeNotice.classList.remove('hidden');
  }

  showDefeat(title, summary) {
    this.els.defeatTitle.textContent = title;
    this.els.defeatSummary.textContent = summary;
  }

  showVictory(summary) {
    this.els.victorySummary.textContent = summary;
  }

  setControlsModal(open) {
    this.controlsOpen = open;
    this.els.controlsOverlay.classList.toggle('hidden', !open);
    this.els.controlsOverlay.setAttribute('aria-hidden', String(!open));
  }

  syncWithState(state) {
    const showHud =
      state === GameState.PLAYING ||
      state === GameState.ASTROLABE_ACTIVE ||
      state === GameState.PAUSED;

    this._setVisible(this.els.hudOverlay, showHud);
    this._setVisible(this.els.menuOverlay, state === GameState.MENU);
    this._setVisible(this.els.levelSelectOverlay, state === GameState.LEVEL_SELECT);
    this._setVisible(this.els.pauseOverlay, state === GameState.PAUSED);
    this._setVisible(this.els.completeOverlay, state === GameState.LEVEL_COMPLETE);
    this._setVisible(this.els.defeatOverlay, state === GameState.DEFEAT);
    this._setVisible(this.els.victoryOverlay, state === GameState.VICTORY);
    this._setVisible(this.els.hudObjectiveBar, state === GameState.PLAYING);

    if (state !== GameState.LEVEL_SELECT) {
      this.showLevelSelectNotice('');
    }
    if (state !== GameState.PLAYING) {
      this.hideInspection();
    }
  }

  _setVisible(el, visible) {
    el.classList.toggle('hidden', !visible);
    el.setAttribute('aria-hidden', String(!visible));
  }

  showInspection(item) {
    this.els.inspectTag.textContent = item.tag;
    this.els.inspectTitle.textContent = item.title;
    this.els.inspectBody.textContent = item.description;
    this.els.inspectBanner.classList.remove('hidden');
  }

  hideInspection() {
    this.els.inspectBanner.classList.add('hidden');
  }

  isInspectionVisible() {
    return !this.els.inspectBanner.classList.contains('hidden');
  }
}
