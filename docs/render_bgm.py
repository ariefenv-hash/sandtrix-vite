#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""《流沙俄罗斯方块》轻松向 BGM · 多乐器混搭 · 无缝循环
--------------------------------------------------------------------------
音源（全部 GitHub 开源仓库，见报告授权章节）：
  giga-hq-fm-gm.sf2        GM 128 音色（马林巴/拨弦/长笛/贝斯/暖垫/音乐盒…）
  galaxy-electric-pianos   bank2/3 的 Galaxy EP 1~4（电钢）
  yamaha-grand-lite.sf2    Yamaha C5 Grand（高音点缀）
  oramics/sampled CR-78    Public Domain 鼓机采样（轻打击）
引擎：tinysoundfont + soundfile + scipy + numpy + ffmpeg

「不闹心」的工程约束：
  105 BPM（每拍 4/7 秒，16 小节 = 1612800 样本，整除无循环漂移）
  C 大调五声动机，无半音碰撞；无密集 16 分 hi-hat、无重 snare
  亮音色层低通柔化；峰值留足 headroom；响度低于游戏音效
  所有延迟/混响用循环卷积（np.roll），尾巴折回开头 → 严格无缝
"""
import os
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly
from tinysoundfont import Synth

BASE = '/data/workspace/audio-lab'
S = os.path.join(BASE, 'samples')
SR = 44100
BPM = 105
BEAT = 60.0 / BPM            # 4/7 s
BAR = 4 * BEAT
BARS = 16
N = int(round(SR * BARS * BAR))   # 1612800，整除
print(f'  {BARS} 小节 · {BPM} BPM · {N/SR:.4f}s · {N} 样本（循环点整除）')

# ---------------- 1. 逐层渲染：8 种乐器各自可控 ----------------
GM_SF  = os.path.join(S, 'giga-hq-fm-gm.sf2')
EP_SF  = os.path.join(S, 'galaxy-electric-pianos.sf2')
PI_SF  = os.path.join(S, 'yamaha-grand-lite.sf2')
LAYERS = [
    # chan, 音源, bank, preset, 名称, 混音增益, 低通 Hz
    (0, EP_SF, 2, 4,  'Galaxy 电钢',     0.90, 6400),
    (1, GM_SF, 0, 12, '马林巴',           0.72, 5200),
    (2, GM_SF, 0, 32, '原声贝斯',         0.85, 6400),
    (3, GM_SF, 0, 45, '拨弦',             0.60, 6400),
    (4, GM_SF, 0, 74, '竖笛',             0.20, 4200),
    (5, GM_SF, 0, 48, '柔和弦乐铺底',     0.26, 6400),
    (6, PI_SF, 0, 0,  '大钢琴高音点缀',  0.45, 6400),
    (7, GM_SF, 0, 10, '音乐盒',           0.34, 5200),
]
print('  乐器层', len(LAYERS), '种（逐层单独渲染、增益/低通可控）+ CR-78 轻打击')

# ---------------- 2. 编排 ----------------
# C 大调五声（避免半音摩擦）；| C | Am | F | G | × 4 轮，配器逐轮变化
PENT = [60, 62, 64, 67, 69, 72, 74, 76, 79]
PROG = [
    (36, [60, 64, 67]),   # C
    (33, [57, 60, 64]),   # Am
    (29, [53, 57, 60]),   # F
    (31, [55, 59, 62]),   # G
]
ev = []   # (sample, on/off, chan, key, vel)
def note(ch, key, t, dur, vel):
    ev.append((int(round(t * SR)), 1, ch, key, vel))
    ev.append((int(round((t + dur) * SR)), 0, ch, key, 0))

rng = np.random.default_rng(20261212)
for bar in range(BARS):
    t0, cycle = bar * BAR, bar // 4
    root, chord = PROG[bar % 4]
    note(2, root, t0, BEAT * 0.9, 72)
    note(2, root + 7, t0 + 2 * BEAT, BEAT * 0.85, 60)
    for k in [0, 1, 2, 4, 5, 7]:
        p = chord[k % 3] + (12 if k >= 4 else 0)
        note(0, p, t0 + k * BEAT / 2, BEAT * 0.44, 58 + (k % 3) * 4)
    if cycle != 3:
        for k in [1, 3, 5]:
            note(3, chord[k % 3] + 12, t0 + (k + 0.5) * BEAT / 2,
                 BEAT * 0.3, 48)
    for k in range(4 if cycle >= 2 else 3):
        p = PENT[int(rng.integers(2, 7))]
        note(1, p, t0 + k * BEAT + (BEAT / 2 if (k == 2 and cycle >= 1) else 0),
             BEAT * 0.42, 66 + int(rng.integers(0, 12)))
    if bar % 4 == 3:
        note(4, PENT[4 + cycle % 3], t0 + 2 * BEAT, BEAT * 1.4, 44)
    for p in chord[:2]:
        note(5, p - 12, t0, BEAT * 1.8, 34)
    if bar % 4 == 0 and cycle >= 1:
        note(6, PENT[6 + cycle % 2], t0 + 3 * BEAT, BEAT * 0.6, 60)
    if bar % 4 == 2:
        note(7, PENT[7], t0 + 3.5 * BEAT, BEAT * 0.5, 54)
ev.sort(key=lambda e: e[0])
ev = [e for e in ev if e[0] < N]
print(f'  音符事件 {len(ev)}')

def render_layer(ch, path, bank, preset, cutoff):
    syn = Synth(samplerate=SR, gain=0.28)
    fid = syn.sfload(path)
    syn.program_select(0, fid, bank, preset)
    sub = [(q, k, 0, key, vel) for (q, k, c, key, vel) in ev if c == ch]
    buf = np.zeros(N * 2, dtype=np.float32)
    pos = 0
    for (q, k, _, key, vel) in sub:
        if q > pos:
            n = min(q - pos, N - pos)
            if n > 0:
                z = np.frombuffer(syn.generate(n), dtype=np.float32)
                buf[pos * 2:pos * 2 + len(z)] += z
                pos += n
        if pos >= N:
            break
        if k:
            syn.noteon(0, key, vel)
        else:
            syn.noteoff(0, key)
    if pos < N:
        z = np.frombuffer(syn.generate(N - pos), dtype=np.float32)
        buf[pos * 2:pos * 2 + len(z)] += z
    a = buf.reshape(-1, 2)
    sos = butter(2, cutoff, 'lowpass', fs=SR, output='sos')
    return sosfilt(sos, a, axis=0).astype(np.float32)

sfbuf = np.zeros((N, 2), dtype=np.float32)
for ch, path, bank, preset, name, gn, cutoff in LAYERS:
    layer = render_layer(ch, path, bank, preset, cutoff)
    # 逐层峰值上限：任何单件乐器都不许盖过整体
    pk = float(np.abs(layer).max())
    if pk > 0.16:
        layer *= 0.16 / pk
    sfbuf += layer * gn
    seg = [round(float(np.sqrt((layer[i:i + SR * 2] ** 2).mean())), 4)
           for i in range(0, N - SR * 2, SR * 2)]
    print(f'    ch{ch} {name:<12} peak {pk:.3f} · 段比 {max(seg)/max(min(seg),1e-6):.1f}')

# ---------------- 3. CR-78 轻打击（不用重 snare / 密 hi-hat） ----------------
ddir = os.path.join(S, 'cr78')
cache = {}
for name in ['kick', 'hihat', 'rim', 'cowbell', 'tamb-short', 'cymbal']:
    d, rate = sf.read(os.path.join(ddir, name + '.wav'),
                      dtype='float32', always_2d=False)
    if d.ndim > 1:
        d = d.mean(axis=1)
    if rate != SR:
        d = resample_poly(d, 147, 160).astype(np.float32)
    cache[name] = d

dr = np.zeros((N, 2), dtype=np.float32)
hits = []
def hit(name, t, g, pan=0.0):
    s = int(round(t * SR))
    d = cache[name] * g
    n = min(len(d), N - s)
    if n <= 0:
        return
    dr[s:s + n, 0] += d[:n] * (1 - max(0, pan) * 0.3)
    dr[s:s + n, 1] += d[:n] * (1 - max(0, -pan) * 0.3)
    hits.append((name, round(t, 3)))

for bar in range(BARS):
    t0, cycle = bar * BAR, bar // 4
    for b in range(4):
        t = t0 + b * BEAT
        if b in (0, 2):
            hit('kick', t, 0.30)
        hit('hihat', t, 0.13, pan=0.25)
        if b % 2 == 1:
            hit('hihat', t + BEAT / 2, 0.09, pan=-0.25)
    if cycle >= 1 and bar % 2 == 1:
        hit('rim', t0 + 2.5 * BEAT, 0.10)
    if cycle >= 2 and bar % 4 == 3:
        hit('tamb-short', t0 + 3 * BEAT, 0.10)
    if bar % 8 == 7:
        hit('cowbell', t0 + 3.5 * BEAT, 0.09, pan=0.35)
print(f'  打击 {len(hits)} 次（无重 snare / 无 16 分 hihat）')

# ---------------- 4. 混音 + 循环混响 ----------------
def segs(a):
    return [round(float(np.sqrt((a[i:i+SR*2]**2).mean())),4) for i in range(0,N-SR*2,SR*2)]
print('  干声乐器层分段 RMS', segs(sfbuf))
print('  干声打击层分段 RMS', segs(dr))
mix = sfbuf * 0.80 + dr * 0.75
# 循环卷积式多抽头延迟：尾巴自然折回开头，接缝严格无缝
for ms, g in [(61, 0.10), (137, 0.07), (233, 0.045), (401, 0.025)]:
    d = int(round(SR * ms / 1000))
    mix += g * np.roll(mix, d, axis=0)
# 软膝压缩：把配器逐轮变化的动态压平，长时间听不忽大忽小
env = np.sqrt(np.convolve((mix ** 2).mean(axis=1),
                          np.ones(2048) / 2048, mode='same'))[:, None]
gain = 1.0 / (1.0 + env / 0.075) ** 0.55
mix = (mix * gain).astype(np.float32)
# 软限幅 + 留 headroom（峰值约 -6 dBFS，给游戏音效让路）
mix = np.tanh(mix / 0.42) * 0.42
# 循环接缝：尾 10ms 淡出到零 + 头 10ms 由零淡入，接缝两侧同趋近 0
# （每 36.6s 一次 20ms 的极轻呼吸，远低于可察觉阈值，但彻底无 click）
cf = int(round(SR * 0.010))
mix[-cf:] *= np.linspace(1, 0, cf, dtype=np.float32)[:, None]
mix[:cf] *= np.linspace(0, 1, cf, dtype=np.float32)[:, None]
peak = float(np.abs(mix).max())
mix = (mix / max(peak, 1e-6) * 0.50).astype(np.float32)

loop_wav = os.path.join(BASE, 'sandtrix-bgm-loop.wav')
sf.write(loop_wav, mix, SR, subtype='PCM_16')

# 试听版：末尾 1.2s 淡出，避免非循环播放器里的突停
listen = mix.copy()
f = int(SR * 1.2)
listen[-f:] *= np.linspace(1, 0, f, dtype=np.float32)[:, None]
sf.write(os.path.join(BASE, 'sandtrix-bgm-listen.wav'), listen, SR, subtype='PCM_16')

print(f'  输出 peak {np.abs(mix).max():.4f} · rms {np.sqrt((mix**2).mean()):.4f}')
seg = [round(float(np.sqrt((mix[i:i + SR * 2] ** 2).mean())), 4)
       for i in range(0, N - SR * 2, SR * 2)]
print('  分段 RMS', seg)
print('  最大/最小分段比', round(max(seg) / max(min(seg), 1e-6), 2))
# 接缝检查：首尾各 2048 样本差异
edge = float(np.abs(mix[-2048:] - mix[:2048]).mean())
print('  接缝平均差', round(edge, 5), '（内部相邻差',
      round(float(np.abs(np.diff(mix, axis=0)).mean()), 5), '）')
