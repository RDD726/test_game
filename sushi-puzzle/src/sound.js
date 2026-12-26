/**
 * 8bitレトロ風 効果音エンジン（Web Audio API）
 * 外部音声ファイル不要で、ドット絵に合う気持ちいいチップチューン効果音を鳴らします。
 */
(function (global) {
  const SushiGame = (global.SushiGame = global.SushiGame || {});

  let audioCtx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!audioCtx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTone(freq, duration, type, volume, delay, endFreq) {
    const ctx = ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type || "square";
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    }

    const vol = volume || 0.08;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  const Sound = {
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (!muted) {
        this.tap(0);
      }
      return muted;
    },
    // ストックをタップして寿司を飛ばす音（連続数で音程アップ）
    tap(comboIndex) {
      const base = 360 + Math.min(comboIndex || 0, 6) * 55;
      playTone(base, 0.09, "square", 0.06, 0, base * 1.45);
    },
    // レーンにポンッと着地する音
    land() {
      playTone(260, 0.05, "triangle", 0.07, 0, 190);
    },
    // お客さんが寿司を食べた音
    eat() {
      playTone(523.25, 0.07, "square", 0.06, 0);
      playTone(659.25, 0.09, "square", 0.06, 0.055);
    },
    // お客さんが満足して退店する音
    customerHappy() {
      playTone(523.25, 0.08, "square", 0.06, 0);
      playTone(659.25, 0.08, "square", 0.06, 0.07);
      playTone(783.99, 0.08, "square", 0.06, 0.14);
      playTone(1046.5, 0.16, "square", 0.07, 0.21);
    },
    // お助けアイテム発動音
    item() {
      playTone(440, 0.07, "triangle", 0.08, 0);
      playTone(587.33, 0.07, "triangle", 0.08, 0.06);
      playTone(880, 0.14, "square", 0.07, 0.12, 1174.66);
    },
    // レーン満タン・エラー音
    error() {
      playTone(180, 0.11, "sawtooth", 0.06, 0, 130);
      playTone(140, 0.13, "sawtooth", 0.06, 0.1, 100);
    },
    // ステージクリアファンファーレ
    stageClear() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      const times = [0, 0.09, 0.18, 0.28, 0.42, 0.52];
      const durs = [0.08, 0.08, 0.08, 0.12, 0.08, 0.28];
      notes.forEach((n, i) => {
        playTone(n, durs[i], "square", 0.07, times[i]);
      });
    },
    // ゲームオーバー音
    gameOver() {
      const notes = [392.0, 349.23, 329.63, 261.63];
      notes.forEach((n, i) => {
        playTone(n, 0.18, "sawtooth", 0.06, i * 0.15, n * 0.92);
      });
    },
  };

  SushiGame.Sound = Sound;
})(window);
