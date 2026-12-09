// 突觸動畫：黃色粒子＝傳遞物質，紫色 U 形＝受體，綠色＝再回收轉運體，粉紅＝藥物分子
// 粒子數量完全跟著模型的濃度與受體佔有率走：動畫只是把數字「畫出來」。

import { prepareCanvas } from '../ui/chart.js';

const W = 600;
const H = 360;
const CLEFT = { x0: 104, x1: 496, y0: 128, y1: 250 };
const TRANSPORTERS = [{ x: 132, y: 116 }, { x: 468, y: 116 }];
const RECEPTOR_N = 8;
const RECEPTOR_X = Array.from({ length: RECEPTOR_N }, (_, i) => 160 + i * 40);
const RECEPTOR_Y = 258;
const BLOCK_ORDER = [1, 6, 3, 4, 0, 7, 2, 5]; // 被藥物佔住的受體分散開來
const COLORS = {
  nt: '#FDE68A', drug: '#F472B6', receptor: '#A78BFA', transporter: '#34D399',
  pre: '#123247', preStroke: '#5EC4D6', post: '#27234D', postStroke: '#A78BFA', text: '#94A3B8',
};

export class SynapseCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.free = [];      // 傳遞物質粒子
    this.drugs = [];     // 致效劑分子（例如尼古丁）
    this.flash = 0;
  }

  clear() {
    this.free = [];
  }

  // s = { C, O, Oag, block, efflux, agonist, reuptakeBlocked, kU, kD, spiked }
  update(s, realDt) {
    const dt = Math.min(0.05, realDt);
    if (s.spiked) this.flash = 1;
    this.flash = Math.max(0, this.flash - dt * 4);

    const target = Math.round(Math.min(140, s.C * 0.55));
    const alive = this.free.filter((p) => !p.leaving);
    // 補粒子：釋放（或轉運體反向釋放）
    for (let k = alive.length; k < target; k++) {
      const fromTransporter = s.efflux > 0 && !s.spiked && Math.random() < 0.6;
      if (fromTransporter) {
        const tp = TRANSPORTERS[Math.random() < 0.5 ? 0 : 1];
        this.free.push(particle(tp.x + (tp.x < W / 2 ? 14 : -14), tp.y + 14, (tp.x < W / 2 ? 1 : -1) * 60, 40));
      } else {
        this.free.push(particle(190 + Math.random() * 220, 126, (Math.random() - 0.5) * 60, 90 + Math.random() * 80));
      }
    }
    // 移除粒子：大多被轉運體回收，少數被分解
    const extra = alive.length - target;
    if (extra > 0) {
      const reuptakeShare = s.kU / (s.kU + s.kD || 1);
      const sorted = alive.sort((a, b) => a.y - b.y); // 靠近突觸前的先被回收
      for (let k = 0; k < extra; k++) {
        const p = sorted[k];
        if (Math.random() < reuptakeShare) {
          const tp = p.x < W / 2 ? TRANSPORTERS[0] : TRANSPORTERS[1];
          p.leaving = { kind: 'reuptake', x: tp.x, y: tp.y + 6 };
        } else {
          p.leaving = { kind: 'fade', life: 0.4 };
        }
      }
    }

    // 藥物分子（致效劑）
    const drugTarget = Math.round(s.agonist * 0.3);
    while (this.drugs.length < drugTarget) this.drugs.push(particle(CLEFT.x0 + Math.random() * (CLEFT.x1 - CLEFT.x0), CLEFT.y0 + Math.random() * 110, 0, 0));
    this.drugs.length = Math.min(this.drugs.length, drugTarget);

    for (const p of this.free) move(p, dt);
    for (const p of this.drugs) move(p, dt);
    this.free = this.free.filter((p) => !p.gone);

    this.draw(s);
  }

  draw(s) {
    const { ctx, w, h } = prepareCanvas(this.canvas);
    if (!ctx) return;
    const k = Math.min(w / W, h / H);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate((w - W * k) / 2, (h - H * k) / 2);
    ctx.scale(k, k);

    // 突觸前神經元
    ctx.fillStyle = COLORS.pre;
    ctx.strokeStyle = this.flash > 0 ? mixAlpha('#FDE68A', this.flash) : COLORS.preStroke;
    ctx.lineWidth = 3;
    roundRect(ctx, 110, -60, 380, 182, 70);
    ctx.fill();
    ctx.stroke();
    // 囊泡
    for (const [vx, vy] of [[210, 64], [300, 58], [390, 64]]) {
      ctx.beginPath();
      ctx.arc(vx, vy + this.flash * 18, 22, 0, Math.PI * 2);
      ctx.strokeStyle = COLORS.preStroke;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = COLORS.nt;
      for (const [dx, dy] of [[-8, -6], [0, -8], [8, -5], [-5, 5], [6, 6]]) dot(ctx, vx + dx, vy + dy + this.flash * 18, 3.2);
    }
    // 轉運體
    for (const tp of TRANSPORTERS) {
      ctx.fillStyle = COLORS.transporter;
      roundRect(ctx, tp.x - 11, tp.y - 6, 22, 14, 4);
      ctx.fill();
      if (s.reuptakeBlocked) {
        ctx.fillStyle = COLORS.drug;
        ctx.beginPath();
        ctx.moveTo(tp.x, tp.y + 9);
        ctx.lineTo(tp.x + 7, tp.y + 16);
        ctx.lineTo(tp.x, tp.y + 23);
        ctx.lineTo(tp.x - 7, tp.y + 16);
        ctx.fill();
      }
      if (s.efflux > 0) arrow(ctx, tp.x, tp.y + 10, tp.x + (tp.x < W / 2 ? 18 : -18), tp.y + 30, COLORS.transporter);
    }

    // 突觸後神經元與受體
    ctx.fillStyle = COLORS.post;
    ctx.strokeStyle = COLORS.postStroke;
    ctx.lineWidth = 3;
    roundRect(ctx, 96, RECEPTOR_Y + 6, 408, 160, 70);
    ctx.fill();
    ctx.stroke();

    const nBlocked = Math.round(s.block * RECEPTOR_N);
    const nAg = Math.round(s.Oag * RECEPTOR_N);
    const nNt = Math.round(Math.max(0, s.O - s.Oag) * RECEPTOR_N);
    const state = new Array(RECEPTOR_N).fill('empty');
    let idx = 0;
    for (let i = 0; i < nBlocked; i++) state[BLOCK_ORDER[idx++]] = 'blocked';
    for (let i = 0; i < nAg && idx < RECEPTOR_N; i++) state[BLOCK_ORDER[idx++]] = 'agonist';
    for (let i = 0; i < nNt && idx < RECEPTOR_N; i++) state[BLOCK_ORDER[idx++]] = 'nt';
    RECEPTOR_X.forEach((x, i) => {
      const st = state[i];
      ctx.strokeStyle = st === 'blocked' ? '#64748B' : COLORS.receptor;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x - 10, RECEPTOR_Y - 16);
      ctx.lineTo(x - 10, RECEPTOR_Y + 2);
      ctx.lineTo(x + 10, RECEPTOR_Y + 2);
      ctx.lineTo(x + 10, RECEPTOR_Y - 16);
      ctx.stroke();
      if (st === 'nt') { ctx.fillStyle = COLORS.nt; dot(ctx, x, RECEPTOR_Y - 6, 5); }
      if (st === 'agonist') { ctx.fillStyle = COLORS.drug; diamond(ctx, x, RECEPTOR_Y - 6, 7); }
      if (st === 'blocked') { ctx.fillStyle = '#94A3B8'; roundRect(ctx, x - 7, RECEPTOR_Y - 14, 14, 12, 3); ctx.fill(); }
      if (st !== 'empty' && st !== 'blocked') {
        ctx.fillStyle = mixAlpha('#A78BFA', 0.35);
        ctx.beginPath();
        ctx.arc(x, RECEPTOR_Y + 22, 8, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // 粒子
    for (const p of this.free) {
      ctx.globalAlpha = p.leaving?.kind === 'fade' ? Math.max(0, p.leaving.life / 0.4) : 1;
      ctx.fillStyle = COLORS.nt;
      dot(ctx, p.x, p.y, 4);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = COLORS.drug;
    for (const p of this.drugs) diamond(ctx, p.x, p.y, 5);

    // 文字標示
    ctx.font = '14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#CBD5E1';
    ctx.fillText('突觸前神經元（軸突末端）', W / 2, 20);
    ctx.fillText('突觸後神經元', W / 2, 340);
    ctx.textAlign = 'left';
    ctx.fillStyle = COLORS.text;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('突觸間隙', 20, 194);
    ctx.textAlign = 'right';
    ctx.fillText(s.reuptakeBlocked ? '轉運體被阻斷' : s.efflux > 0 ? '轉運體反向釋放' : '再回收', 590, 124);
    ctx.restore();
  }
}

function particle(x, y, vx, vy) {
  return { x, y, vx, vy };
}

function move(p, dt) {
  if (p.leaving?.kind === 'reuptake') {
    const dx = p.leaving.x - p.x;
    const dy = p.leaving.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 6) {
      p.gone = true;
      return;
    }
    p.x += (dx / d) * 220 * dt;
    p.y += (dy / d) * 220 * dt;
    return;
  }
  if (p.leaving?.kind === 'fade') {
    p.leaving.life -= dt;
    if (p.leaving.life <= 0) p.gone = true;
  }
  p.vx += (Math.random() - 0.5) * 400 * dt;
  p.vy += (Math.random() - 0.5) * 400 * dt;
  p.vx *= 0.96;
  p.vy *= 0.96;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  if (p.x < CLEFT.x0) { p.x = CLEFT.x0; p.vx = Math.abs(p.vx); }
  if (p.x > CLEFT.x1) { p.x = CLEFT.x1; p.vx = -Math.abs(p.vx); }
  if (p.y < CLEFT.y0) { p.y = CLEFT.y0; p.vy = Math.abs(p.vy); }
  if (p.y > CLEFT.y1) { p.y = CLEFT.y1; p.vy = -Math.abs(p.vy); }
}

function dot(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function diamond(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
  ctx.fill();
}

function arrow(ctx, x0, y0, x1, y1, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  const a = Math.atan2(y1 - y0, x1 - x0);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - 7 * Math.cos(a - 0.5), y1 - 7 * Math.sin(a - 0.5));
  ctx.lineTo(x1 - 7 * Math.cos(a + 0.5), y1 - 7 * Math.sin(a + 0.5));
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function mixAlpha(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
