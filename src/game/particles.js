/* Vite 迁移：由经典脚本转为 ESM，逻辑/取值零改动；原版见 legacy/sandtrix/js/particles.js */
/* ============================================================
 * 粒子 & 飘字特效 - 消除时沙粒爆散、分数飘字
 * 坐标均为画布逻辑像素
 * ============================================================ */

  var parts = [];   // 沙粒碎片
  var texts = [];   // 飘字
  var MAX_PARTS = 460;

  function rand(a, b) { return a + Math.random() * (b - a); }

  // 在 (x, y) 处爆散 count 颗某颜色的沙粒
  function burstGrains(x, y, rgb, count, power) {
    power = power || 1;
    for (var i = 0; i < count; i++) {
      if (parts.length >= MAX_PARTS) parts.shift();
      var ang = rand(-Math.PI * 0.95, -Math.PI * 0.05);   // 大体向上喷
      var spd = rand(40, 150) * power;
      parts.push({
        x: x, y: y,
        vx: Math.cos(ang) * spd * rand(0.6, 1.4),
        vy: Math.sin(ang) * spd,
        life: rand(0.5, 1.0),
        ttl: 0,
        rgb: rgb,
        size: rand(1.6, 3.4)
      });
    }
  }

  function addText(x, y, str, rgb, size) {
    texts.push({ x: x, y: y, str: str, rgb: rgb || [255, 255, 255], size: size || 14, life: 1.0, ttl: 0 });
    if (texts.length > 24) texts.shift();
  }

  function update(dtSec) {
    var i, p;
    for (i = parts.length - 1; i >= 0; i--) {
      p = parts[i];
      p.ttl += dtSec;
      if (p.ttl >= p.life) { parts.splice(i, 1); continue; }
      p.vy += 340 * dtSec;          // 重力
      p.vx *= 0.985;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
    }
    for (i = texts.length - 1; i >= 0; i--) {
      p = texts[i];
      p.ttl += dtSec;
      if (p.ttl >= 0.95) { texts.splice(i, 1); }
    }
  }

  function draw(ctx) {
    var i, p, a;
    for (i = 0; i < parts.length; i++) {
      p = parts[i];
      a = 1 - p.ttl / p.life;
      ctx.globalAlpha = a;
      ctx.fillStyle = 'rgb(' + p.rgb[0] + ',' + p.rgb[1] + ',' + p.rgb[2] + ')';
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (i = 0; i < texts.length; i++) {
      p = texts[i];
      a = 1 - p.ttl / 0.95;
      ctx.globalAlpha = a;
      ctx.font = 'bold ' + p.size + 'px system-ui, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = 'rgb(' + p.rgb[0] + ',' + p.rgb[1] + ',' + p.rgb[2] + ')';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 4;
      ctx.fillText(p.str, p.x, p.y - p.ttl * 34);
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
  }

  function clearAll() {
    parts.length = 0;
    texts.length = 0;
  }

  export const FX = {
    burstGrains: burstGrains,
    addText: addText,
    update: update,
    draw: draw,
    clearAll: clearAll
  };
