/* 第 8 轮 · 增强物理质感的交互动画
 * --------------------------------------------------------------------------
 * 纯附加层：不改 grid.js / game.js 判定，不改 renderer.js / particles.js / drop-in。
 * 每帧只读引擎状态做「事件差分」，在既有画布上叠加四类物理感动画：
 *   1. 落地 / 消除冲击波：横向拉长的椭圆环，沿沙面扩散并衰减（重量与冲击）
 *   2. 惯性细沙：左右移动反向抛沙、旋转离心甩沙、直落扬尘（带重力与阻尼）
 *   3. 滑塌拖尾：grid.color 差分出正在移动的沙粒，画短促向下亮迹（流沙在流）
 *   4. 板面压缩光：落地后板底一层短促反光 + 弹簧回弹（挤压 / squash & stretch）
 * 交互侧再配合 CSS 的按压缩放回弹与 HUD 数值弹跳。
 *
 * 弹簧数值积分复用 drop-in 的 stepSpring（只读 true source，drop-in 零改动）。
 * reduced motion 下只保留极淡的静态提示，不产生粒子与环。
 */
import { stepSpring, M3_SPRING_EXPRESSIVE_FAST } from '../drop-in/aosp/spring';
import { CFG } from '../game/config.js';

type RGB = [number, number, number];
type Ring = { x: number; y: number; t: number; life: number; rgb: RGB; power: number; wide: number };
type Spark = { x: number; y: number; vx: number; vy: number; t: number; life: number; rgb: RGB; size: number };
type Trail = { x: number; y: number; t: number; life: number; rgb: RGB };

export type NudgeKind = 'left' | 'right' | 'rotate' | 'slam' | 'hold';

export interface PhysicsMotion {
  /** 每帧差分引擎状态，自动发现落地 / 消除 / 滑塌事件 */
  observe(G: any, dtMs: number, R: any): void;
  /** 交互惯性：键盘 / 触屏 / 手势动作时注入 */
  nudge(kind: NudgeKind, G: any, R: any): void;
  /** 在 Renderer.render 之后、FX.draw 之前叠加绘制 */
  draw(ctx: CanvasRenderingContext2D, R: any): void;
  setReduced(v: boolean): void;
  reset(): void;
  /** 供浏览器实证读取的只读计数 */
  readonly stats: { rings: number; sparks: number; trails: number; impacts: number; nudges: number; compression: number };
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export function createPhysicsMotion(): PhysicsMotion {
  const rings: Ring[] = [];
  const sparks: Spark[] = [];
  const trails: Trail[] = [];
  const MAX_RINGS = 14, MAX_SPARKS = 220, MAX_TRAILS = 90;
  const spring = { value: 0, velocity: 0, target: 0 };
  const tilt = { value: 0, velocity: 0, target: 0 };
  let reduced = false;
  let prevPiece: any = null;
  let prevShake = 0;
  let prevClears = 0;
  let diffAcc = 0;
  let first = true;
  let prevColor: Uint8Array | null = null;
  const counters = { impacts: 0, nudges: 0 };

  function colorOf(ci: number): RGB {
    const c = CFG.COLORS[ci - 1];
    return c ? (c.rgb as RGB) : [180, 200, 255];
  }
  function pushRing(x: number, y: number, rgb: RGB, power: number, wide: number) {
    if (reduced) return;
    rings.push({ x, y, t: 0, life: 0.36 + 0.18 * power, rgb, power, wide });
    if (rings.length > MAX_RINGS) rings.shift();
  }
  function pushSparks(x: number, y: number, rgb: RGB, count: number, spread: number, upward: number, speed: number) {
    if (reduced) return;
    for (let i = 0; i < count; i++) {
      const ang = upward > 0 ? rand(-Math.PI * 0.92, -Math.PI * 0.08) : rand(0, Math.PI * 2);
      const sp = rand(0.45, 1) * speed;
      sparks.push({
        x: x + rand(-spread, spread), y: y + rand(-spread * 0.4, spread * 0.4),
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - (upward > 0 ? upward : 0),
        t: 0, life: rand(0.28, 0.68), rgb, size: rand(1.2, 2.9),
      });
      if (sparks.length > MAX_SPARKS) sparks.shift();
    }
  }
  function impact(x: number, y: number, rgb: RGB, power: number, wide: number) {
    counters.impacts++;
    if (reduced) return;
    pushRing(x, y, rgb, power, wide);
    pushSparks(x, y, rgb, Math.round(5 + 7 * power), 7 * power, 22 * power, 115 * power);
    spring.value = Math.max(spring.value, 0.85 * power);   // 压缩量注入，靠弹簧自己回弹
    spring.velocity = -0.35 * power;                    // 小初速，保留 squash→stretch 两个阶段
  }

  /** 落地：以上一块沙块最底一行的中心为撞击点 */
  function onLand(piece: any, R: any) {
    if (!piece || !piece.cells || !piece.cells.length) return;
    let maxR = -Infinity, sumC = 0, cnt = 0;
    for (const [dc, dr] of piece.cells) {
      if (dr > maxR) { maxR = dr; sumC = 0; cnt = 0; }
      if (dr === maxR) { sumC += piece.col + dc; cnt++; }
    }
    const c = sumC / Math.max(1, cnt);
    const r = piece.row + maxR;
    const x = R.PAD + (c + 0.5) * R.CELL;
    const y = R.PAD + (r + 0.6) * R.CELL;
    impact(x, y, colorOf(piece.colorIdx + 1), 0.62, 1.9);
  }

  /** 沙粒差分：正在移动的格子画一段向下亮迹，把 45° 休止角滑塌可视化 */
  function diffFlow(G: any, R: any) {
    const g = G.grid;
    const cur: Uint8Array = g.color;
    if (!prevColor || prevColor.length !== cur.length) {
      prevColor = cur.slice();
      return;
    }
    let added = 0;
    const step = 3;                       // 采样步长，避免密集堆时画满整屏
    for (let r = 0; r < R.ROWS; r += 1) {
      for (let c = (r % step); c < R.COLS; c += step) {
        const i = r * R.COLS + c;
        const now = cur[i], was = prevColor[i];
        if (now !== 0 && now !== was) {
          trails.push({
            x: R.PAD + (c + 0.5) * R.CELL,
            y: R.PAD + (r + 0.5) * R.CELL,
            t: 0, life: 0.3, rgb: colorOf(now),
          });
          if (trails.length > MAX_TRAILS) trails.shift();
          if (++added >= 16) break;
        }
      }
      if (added >= 16) break;
    }
    for (let i = 0; i < cur.length; i++) prevColor[i] = cur[i];
  }

  return {
    setReduced(v: boolean) {
      reduced = v;
      if (v) { rings.length = 0; sparks.length = 0; trails.length = 0; spring.value = 0; spring.velocity = 0; }
    },
    reset() {
      rings.length = 0; sparks.length = 0; trails.length = 0;
      prevPiece = null; prevShake = 0; prevClears = 0; prevColor = null;
      spring.value = 0; spring.velocity = 0; tilt.value = 0; tilt.velocity = 0;
      counters.impacts = 0; counters.nudges = 0;
    },
    observe(G, dtMs, R) {
      const dt = Math.min(dtMs, 50) / 1000;
      /* 弹簧积分（M3 Expressive fast spatial，与 drop-in 同源） */
      stepSpring(spring, dt, M3_SPRING_EXPRESSIVE_FAST, 0.004);
      stepSpring(tilt, dt, M3_SPRING_EXPRESSIVE_FAST, 0.004);
      for (let i = rings.length - 1; i >= 0; i--) { rings[i].t += dt; if (rings[i].t >= rings[i].life) rings.splice(i, 1); }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]; s.t += dt;
        if (s.t >= s.life) { sparks.splice(i, 1); continue; }
        s.vy += 460 * dt;             // 重力：细沙落回沙面
        s.vx *= 0.978;                // 空气阻尼
        s.x += s.vx * dt; s.y += s.vy * dt;
      }
      for (let i = trails.length - 1; i >= 0; i--) { trails[i].t += dt; if (trails[i].t >= trails[i].life) trails.splice(i, 1); }

      if (first) {
        first = false; prevPiece = G.piece; prevShake = G.shake; prevClears = G.grid.clearTimers.length;
        prevColor = G.grid.color.slice();
        return;
      }
      /* 1) 锁定落地：piece 从有到无 */
      if (prevPiece && !G.piece && G.state === 'playing') onLand(prevPiece, R);
      prevPiece = G.piece;
      /* 2) 消除冲击：shake 上升沿（game.js 在 clear 时加 shake） */
      if (G.shake > prevShake + 3) {
        const n = G.grid.clearTimers.length;
        const cells = n ? G.grid.clearTimers[n - 1].cells : null;
        if (cells && cells.length) {
          const mid = cells[Math.floor(cells.length / 2)];
          const c = mid % R.COLS, r = Math.floor(mid / R.COLS);
          impact(R.PAD + (c + 0.5) * R.CELL, R.PAD + (r + 0.5) * R.CELL,
            [255, 240, 214], 1.25, 3.4);
        } else {
          impact(R.PAD + R.COLS * R.CELL / 2, R.PAD + R.ROWS * R.CELL * 0.72,
            [255, 240, 214], 1.1, 3.2);
        }
      }
      prevShake = G.shake;
      prevClears = G.grid.clearTimers.length;
      /* 3) 滑塌拖尾（节流 55ms） */
      diffAcc += dtMs;
      if (diffAcc >= 55) { diffAcc = 0; if (!reduced) diffFlow(G, R); }
    },
    nudge(kind, G, R) {
      counters.nudges++;
      if (reduced || !R) return;
      const p = G && G.piece;
      const px = p ? R.PAD + (p.col + 1) * R.CELL : R.PAD + R.COLS * R.CELL / 2;
      const py = p ? R.PAD + (p.row + 1) * R.CELL : R.PAD + R.ROWS * R.CELL * 0.3;
      const rgb = p ? colorOf(p.colorIdx + 1) : ([180, 200, 255] as RGB);
      if (kind === 'left' || kind === 'right') {
        const dir = kind === 'left' ? 1 : -1;       // 惯性：沙块往左，细沙往右甩
        tilt.value = Math.max(-0.9, Math.min(0.9, tilt.value + (kind === 'left' ? -0.55 : 0.55)));
        pushSparks(px, py, rgb, 5, 3, 6, 46);
        /* pushSparks 用角度随机，这里额外给一个定向偏置，形成明显反向拖尾 */
        for (let i = sparks.length - 1; i >= Math.max(0, sparks.length - 5); i--) {
          sparks[i].vx += 62 * dir;
          sparks[i].vy -= rand(10, 42);
        }
      } else if (kind === 'rotate') {
        pushSparks(px, py, rgb, 8, 9, 4, 96);      // 离心甩沙
        tilt.velocity += (Math.random() - 0.5) * 0.6;
      } else if (kind === 'slam') {
        spring.value = Math.max(spring.value, 0.5);
        spring.velocity = -0.25;
        pushSparks(px, py, rgb, 10, 6, 28, 100);
      } else if (kind === 'hold') {
        pushSparks(px, py, rgb, 5, 5, 10, 62);
      }
    },
    draw(ctx, R) {
      if (reduced && rings.length === 0 && sparks.length === 0 && trails.length === 0) return;
      ctx.save();
      ctx.translate(tilt.value * 1.6, 0);            // 惯性视差：整层轻微横移，不改布局几何
      /* 板面 squash & stretch：压缩阶段板底反光，回弹过冲阶段顶部淡冷光 */
      const comp = clamp(spring.value, 0, 1);
      if (comp > 0.012) {
        const gy = R.PAD + R.ROWS * R.CELL;
        const vg = ctx.createLinearGradient(0, gy - 30 * comp, 0, gy + 2);
        vg.addColorStop(0, 'rgba(255,238,205,0)');
        vg.addColorStop(1, 'rgba(255,238,205,' + (0.42 * comp).toFixed(3) + ')');
        ctx.fillStyle = vg;
        ctx.fillRect(R.PAD, gy - 30 * comp, R.COLS * R.CELL, 30 * comp + 2);
      }
      const stretch = clamp(-spring.value, 0, 1);
      if (stretch > 0.012) {
        const tg = ctx.createLinearGradient(0, R.PAD, 0, R.PAD + 26 * stretch);
        tg.addColorStop(0, 'rgba(190,220,255,' + (0.18 * stretch).toFixed(3) + ')');
        tg.addColorStop(1, 'rgba(190,220,255,0)');
        ctx.fillStyle = tg;
        ctx.fillRect(R.PAD, R.PAD, R.COLS * R.CELL, 26 * stretch);
      }
      /* 滑塌拖尾：短促向下亮迹 */
      for (const t of trails) {
        const a = 1 - t.t / t.life;
        ctx.globalAlpha = 0.42 * a;
        ctx.fillStyle = 'rgb(' + t.rgb[0] + ',' + t.rgb[1] + ',' + t.rgb[2] + ')';
        ctx.fillRect(t.x - 1, t.y - 1, 2.4, 3.6 + 4 * a);
      }
      /* 冲击波：横向拉长的椭圆环，沿沙面扩散 */
      for (const g of rings) {
        const k = g.t / g.life;
        const a = (1 - k) * (1 - k) * 0.72 * g.power;
        const rx = (8 + 78 * k * g.power) * g.wide;
        const ry = (5 + 26 * k * g.power);
        ctx.globalAlpha = a;
        ctx.strokeStyle = 'rgb(' + g.rgb[0] + ',' + g.rgb[1] + ',' + g.rgb[2] + ')';
        ctx.lineWidth = Math.max(0.6, 3.2 * (1 - k));
        ctx.beginPath();
        ctx.ellipse(g.x, g.y, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      /* 惯性细沙：带重力落回 */
      for (const s of sparks) {
        const a = 1 - s.t / s.life;
        ctx.globalAlpha = 0.8 * a;
        ctx.fillStyle = 'rgb(' + s.rgb[0] + ',' + s.rgb[1] + ',' + s.rgb[2] + ')';
        ctx.fillRect(s.x, s.y, s.size, s.size);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    },
    get stats() {
      return { rings: rings.length, sparks: sparks.length, trails: trails.length,
        impacts: counters.impacts, nudges: counters.nudges, compression: Number(spring.value.toFixed(3)) };
    },
  };
}
