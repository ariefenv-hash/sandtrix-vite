/* Vite 迁移：由经典脚本转为 ESM，逻辑/取值零改动；原版见 legacy/sandtrix/js/audio.js */
/* ============================================================
 * 音效引擎 - 全部音效由 WebAudio 实时合成，无任何外部音频文件
 * ============================================================ */

  var ctx = null;
  var muted = false;
  try { muted = localStorage.getItem('sandtrix.muted') === '1'; } catch (e) { /* file:// 下个别浏览器禁用存储 */ }

  function ensure() {
    var AC = AudioContext || webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') { ctx.resume(); }
    return ctx;
  }

  // 单音：振荡器 + 指数包络
  function tone(freq, dur, opts) {
    var c = ensure();
    if (!c || muted) return;
    opts = opts || {};
    var t0 = c.currentTime + (opts.delay || 0);
    var osc = c.createOscillator();
    var g = c.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(1, freq), t0);
    if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.slideTo), t0 + dur);
    var vol = opts.vol == null ? 0.16 : opts.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(c.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.03);
  }

  // 噪声：白噪 + 低通滤波（沙沙声 / 落地闷响）
  function noise(dur, opts) {
    var c = ensure();
    if (!c || muted) return;
    opts = opts || {};
    var t0 = c.currentTime + (opts.delay || 0);
    var len = Math.max(1, Math.floor(c.sampleRate * dur));
    var buf = c.createBuffer(1, len, c.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    var src = c.createBufferSource();
    src.buffer = buf;
    var f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(opts.freq || 1200, t0);
    if (opts.slideTo) f.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t0 + dur);
    var g = c.createGain();
    var vol = opts.vol == null ? 0.12 : opts.vol;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }

  export const AudioFX = {
    unlock: ensure,
    isMuted: function () { return muted; },
    toggle: function () {
      muted = !muted;
      try { localStorage.setItem('sandtrix.muted', muted ? '1' : '0'); } catch (e) {}
      return muted;
    },

    move:   function () { tone(200, 0.045, { type: 'square', vol: 0.045 }); },
    rotate: function () { tone(320, 0.09, { type: 'triangle', slideTo: 520, vol: 0.11 }); },
    land:   function () { tone(96, 0.12, { type: 'sine', slideTo: 54, vol: 0.2 }); noise(0.09, { vol: 0.09, freq: 800 }); },
    drop:   function () { noise(0.16, { vol: 0.15, freq: 1500, slideTo: 260 }); tone(140, 0.1, { type: 'sine', slideTo: 60, vol: 0.14 }); },
    /* 第 5 轮：分级连消音——来源 mxple/Sandtris-GBA 的 combo1~combo4.raw
       （连消等级对应不同音效资源）；这里仍用同一 WebAudio 合成器做四档音阶。 */
    clear:  function (combo) {
      var tier = Math.min(4, Math.max(1, Math.ceil((combo || 1) / 2)));
      var seqs = [
        [392, 523, 659],
        [440, 587, 784],
        [523, 659, 880],
        [659, 880, 1175]
      ];
      var seq = seqs[tier - 1];
      var type = tier >= 3 ? 'square' : 'triangle';
      for (var i = 0; i < seq.length; i++) {
        tone(seq[i], 0.22, { type: type, delay: i * 0.07, vol: 0.13 + tier * 0.012 });
      }
      if (tier >= 2) tone(seq[0] / 2, 0.3, { type: 'sine', vol: 0.07 });
      noise(0.28, { vol: 0.06 + tier * 0.008, freq: 2800, slideTo: 400 });
    },
    levelup: function () {
      var seq = [440, 554, 659, 880];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.13, { type: 'square', delay: i * 0.06, vol: 0.08 });
    },
    over: function () {
      var seq = [392, 311, 262, 196];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.32, { type: 'sawtooth', delay: i * 0.17, vol: 0.1 });
    },

    /* ---- 第 3 轮：体验反馈音（全部沿用同一 WebAudio 合成器，无外部文件） ---- */
    start: function () {
      var seq = [392, 523, 659];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.11, { type: 'triangle', delay: i * 0.055, vol: 0.09 });
    },
    hold: function () {
      tone(480, 0.07, { type: 'triangle', slideTo: 300, vol: 0.09 });
      tone(240, 0.1, { type: 'sine', delay: 0.05, vol: 0.07 });
    },
    swipe: function () { tone(260, 0.035, { type: 'square', vol: 0.035 }); },
    nearSpan: function () {
      tone(660, 0.07, { type: 'sine', vol: 0.055 });
      tone(880, 0.09, { type: 'sine', delay: 0.09, vol: 0.045 });
    },
    milestone: function () {
      var seq = [523, 659, 784, 1047];
      for (var i = 0; i < seq.length; i++) tone(seq[i], 0.16, { type: 'triangle', delay: i * 0.065, vol: 0.085 });
    },
    danger: function () { tone(110, 0.16, { type: 'sine', slideTo: 72, vol: 0.055 }); }
  };
