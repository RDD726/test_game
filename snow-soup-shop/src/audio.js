/**
 * 外部音声ファイル不要で軽く鳴る Web Audio API 効果音マネージャ
 */
export class SoundManager {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.cashCombo = 0;
    this.lastCashTime = 0;
    this.pickupCombo = 0;
    this.lastPickupTime = 0;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  _canPlay() {
    if (this.muted) return false;
    this.unlock();
    return Boolean(this.ctx);
  }

  _tone({ freq = 440, freqEnd = null, type = 'sine', duration = 0.12, gain = 0.16, delay = 0 }) {
    if (!this._canPlay()) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  /** 丸太・スープを拾うときの軽快なポコッ音（連続で少し音階UP） */
  playPickup() {
    const now = performance.now();
    if (now - this.lastPickupTime < 420) {
      this.pickupCombo = Math.min(this.pickupCombo + 1, 10);
    } else {
      this.pickupCombo = 0;
    }
    this.lastPickupTime = now;

    const base = 320 * Math.pow(1.06, this.pickupCombo);
    this._tone({ freq: base, freqEnd: base * 1.45, type: 'triangle', duration: 0.09, gain: 0.15 });
  }

  /** 鍋へ丸太を投入・カウンターへ置くときのポトン音 */
  playDrop() {
    this._tone({ freq: 290, freqEnd: 170, type: 'sine', duration: 0.085, gain: 0.14 });
  }

  /** スープ完成時の小さなチリン音 */
  playSoupReady() {
    this._tone({ freq: 880, freqEnd: 1320, type: 'sine', duration: 0.11, gain: 0.08 });
  }

  /**
   * お金回収時の気持ちいいキラキラ連続コンボ音
   * @param {number} tier - 0:通常, 1:$60+, 2:$1,000+(超派手), 3:$10,000+(極上ファンファーレ)
   */
  playCashCollect(tier = 0) {
    const now = performance.now();
    // まとめて拾ったときに音が重なって割れないよう 75ms 以内の重複発音はスキップ
    if (now - this.lastCashTime < 75) {
      return this.cashCombo;
    }

    if (now - this.lastCashTime < 650) {
      this.cashCombo = Math.min(this.cashCombo + 1, 14);
    } else {
      this.cashCombo = 0;
    }
    this.lastCashTime = now;

    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
    const idx = Math.min(this.cashCombo, pentatonic.length - 1);
    const f1 = pentatonic[idx];

    if (tier >= 3) {
      // $10,000以上：超豪華コインシャワー＆重低音インパクト＋高速きらめき和音！
      this._tone({ freq: 130.81, freqEnd: 82.4, type: 'triangle', duration: 0.16, gain: 0.2 });
      this._tone({ freq: f1, freqEnd: f1 * 1.25, type: 'sawtooth', duration: 0.14, gain: 0.08 });
      this._tone({ freq: f1 * 1.25, freqEnd: f1 * 1.5, type: 'triangle', duration: 0.16, gain: 0.11, delay: 0.02 });
      this._tone({ freq: f1 * 1.5, freqEnd: f1 * 2.0, type: 'sine', duration: 0.18, gain: 0.11, delay: 0.04 });
      this._tone({ freq: f1 * 2.0, freqEnd: f1 * 2.5, type: 'sine', duration: 0.2, gain: 0.09, delay: 0.06 });
      this._tone({ freq: f1 * 3.0, freqEnd: f1 * 3.2, type: 'sine', duration: 0.16, gain: 0.06, delay: 0.08 });
    } else if (tier === 2) {
      // $1,000以上：重低音パンチ＋派手なアルペジオ和音！
      this._tone({ freq: 164.81, freqEnd: 110.0, type: 'triangle', duration: 0.13, gain: 0.17 });
      this._tone({ freq: f1, freqEnd: f1 * 1.15, type: 'sawtooth', duration: 0.12, gain: 0.075 });
      this._tone({ freq: f1 * 1.25, freqEnd: f1 * 1.32, type: 'triangle', duration: 0.14, gain: 0.1, delay: 0.02 });
      this._tone({ freq: f1 * 1.5, freqEnd: f1 * 1.65, type: 'sine', duration: 0.16, gain: 0.1, delay: 0.04 });
      this._tone({ freq: f1 * 2.0, freqEnd: f1 * 2.2, type: 'sine', duration: 0.17, gain: 0.08, delay: 0.06 });
    } else if (tier === 1) {
      // $60以上：パンチ＋高音キラキラ刺激音
      this._tone({ freq: f1 * 0.5, freqEnd: f1 * 0.45, type: 'triangle', duration: 0.09, gain: 0.14 });
      this._tone({ freq: f1, freqEnd: f1 * 1.12, type: 'sawtooth', duration: 0.11, gain: 0.07 });
      this._tone({ freq: f1 * 1.5, freqEnd: f1 * 1.58, type: 'sine', duration: 0.14, gain: 0.1, delay: 0.02 });
      this._tone({ freq: f1 * 2.0, freqEnd: f1 * 2.15, type: 'sine', duration: 0.16, gain: 0.07, delay: 0.04 });
    } else {
      this._tone({ freq: f1, freqEnd: f1 * 1.03, type: 'sine', duration: 0.11, gain: 0.12 });
      this._tone({ freq: f1 * 2, freqEnd: f1 * 2.02, type: 'sine', duration: 0.09, gain: 0.05, delay: 0.025 });
    }

    return this.cashCombo;
  }

  /** レベルアップ時の爽快ジングル */
  playLevelUp() {
    const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98];
    notes.forEach((n, i) => {
      this._tone({ freq: n, type: 'triangle', duration: 0.18, gain: 0.15, delay: i * 0.055 });
    });
  }

  /** トラック出発時のクラクション音（プップー♪） */
  playTruckHorn() {
    this._tone({ freq: 240, type: 'sawtooth', duration: 0.13, gain: 0.08, delay: 0 });
    this._tone({ freq: 300, type: 'sawtooth', duration: 0.13, gain: 0.07, delay: 0 });
    this._tone({ freq: 240, type: 'sawtooth', duration: 0.22, gain: 0.08, delay: 0.17 });
    this._tone({ freq: 300, type: 'sawtooth', duration: 0.22, gain: 0.07, delay: 0.17 });
  }

  /** 拡張枠にお金が吸い込まれるときの小気味よいティック音 */
  playPayTick() {
    this._tone({ freq: 620, freqEnd: 780, type: 'square', duration: 0.045, gain: 0.06 });
  }

  /** 設備解放時の派手なファンファーレ */
  playUnlockFanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this._tone({ freq: n, type: 'triangle', duration: 0.24, gain: 0.18, delay: i * 0.08 });
      this._tone({ freq: n * 1.5, type: 'sine', duration: 0.28, gain: 0.09, delay: i * 0.08 + 0.02 });
    });
  }
}
