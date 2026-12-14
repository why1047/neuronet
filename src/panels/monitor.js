// 即時監控：膜電位曲線、發火時間圖（Raster）、統計數字
// 用 Canvas 自己畫，不依賴外部圖表套件，離線也能用。

import { drawHoverLine } from '../ui/chart.js';

export const WINDOW_MS = 150;
const V_LO = -95;
const V_HI = 40;

export class Monitor {
  constructor({ vCanvas, vTitle, rasterCanvas, stats }, { store, net, sim }) {
    this.vCanvas = vCanvas;
    this.vTitle = vTitle;
    this.rasterCanvas = rasterCanvas;
    this.stats = stats;
    this.store = store;
    this.net = net;
    this.sim = sim;
  }

  target() {
    const sel = this.store.state.selection;
    if (sel?.kind === 'neuron' && this.net.neurons.has(sel.id)) return this.net.neurons.get(sel.id);
    if (sel?.kind === 'synapse') {
      const s = this.net.synapses.get(sel.id);
      if (s) return this.net.neurons.get(s.to);
    }
    return this.net.neurons.values().next().value ?? null;
  }

  // view：回看時的過去狀態（sim.viewAt）；null = 目前狀態
  draw(view = null) {
    this.view = view;
    this.drawMembrane();
    this.drawRaster();
    this.drawStats();
  }

  drawMembrane() {
    const { ctx, w, h } = prepare(this.vCanvas);
    if (!ctx) return;
    const n = this.target();
    const title = n ? `膜電位：${n.label}` : '膜電位';
    if (this.vTitle.textContent !== title) this.vTitle.textContent = title;

    const pad = { l: 44, r: 10, t: 10, b: 22 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const t1 = Math.max(this.sim.t, WINDOW_MS);
    const t0 = t1 - WINDOW_MS;
    const X = (t) => pad.l + ((t - t0) / WINDOW_MS) * pw;
    const Y = (v) => pad.t + (1 - (v - V_LO) / (V_HI - V_LO)) * ph;
    this.vCanvas._plot = { left: pad.l, width: pw, x0: t0, x1: t1 };

    ctx.clearRect(0, 0, w, h);
    ctx.font = '11px system-ui, sans-serif';
    ctx.textBaseline = 'middle';

    // 刻度
    for (const v of [-90, -70, -50, -30, -10, 10, 30]) {
      ctx.strokeStyle = '#16213A';
      ctx.beginPath();
      ctx.moveTo(pad.l, Y(v));
      ctx.lineTo(w - pad.r, Y(v));
      ctx.stroke();
      ctx.fillStyle = '#64748B';
      ctx.textAlign = 'right';
      ctx.fillText(String(v).replace('-', '−'), pad.l - 6, Y(v));
    }
    ctx.textAlign = 'left';
    ctx.fillText('時間 (ms) →', pad.l, h - 8);
    ctx.textAlign = 'right';
    ctx.fillText(`${this.sim.t.toFixed(0)} ms`, w - pad.r, h - 8);

    if (!n) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94A3B8';
      ctx.fillText('先新增神經元', pad.l + pw / 2, pad.t + ph / 2);
      return;
    }

    // 靜止膜電位與閾值
    dashed(ctx, pad.l, w - pad.r, Y(n.rest), '#475569');
    dashed(ctx, pad.l, w - pad.r, Y(n.threshold), '#F59E0B');
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F59E0B';
    ctx.fillText(`閾值 ${String(n.threshold).replace('-', '−')}`, pad.l + 4, Y(n.threshold) - 8);
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(`靜止 ${String(n.rest).replace('-', '−')}`, pad.l + 4, Y(n.rest) + 9);

    const hist = this.sim.history.get(n.id);
    if (!hist || hist.t.length < 2) return;
    let i = lowerBound(hist.t, t0);
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.l, pad.t, pw, ph);
    ctx.clip();
    ctx.strokeStyle = '#FDE68A';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(X(hist.t[i]), Y(hist.v[i]));
    for (i++; i < hist.t.length; i++) ctx.lineTo(X(hist.t[i]), Y(hist.v[i]));
    ctx.stroke();
    ctx.restore();

    if (this.view) {
      const vv = this.view.V.get(n.id) ?? n.rest;
      const firing = this.view.t - (this.view.last.get(n.id) ?? -Infinity) < 4;
      const vText = firing ? '發火' : `${Math.round(vv)} mV`.replace('-', '−');
      drawHoverLine(ctx, { px: X(this.view.t), top: pad.t, bottom: pad.t + ph, right: w - pad.r, label: `${this.view.t.toFixed(1)} ms・${vText}` });
    }
  }

  drawRaster() {
    const { ctx, w, h } = prepare(this.rasterCanvas);
    if (!ctx) return;
    const neurons = [...this.net.neurons.values()];
    const pad = { l: 96, r: 10, t: 8, b: 22 };
    const pw = w - pad.l - pad.r;
    const ph = h - pad.t - pad.b;
    const t1 = Math.max(this.sim.t, WINDOW_MS);
    const t0 = t1 - WINDOW_MS;
    const X = (t) => pad.l + ((t - t0) / WINDOW_MS) * pw;
    this.rasterCanvas._plot = { left: pad.l, width: pw, x0: t0, x1: t1 };

    ctx.clearRect(0, 0, w, h);
    ctx.font = '11px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'left';
    ctx.fillText('時間 (ms) →', pad.l, h - 8);

    if (!neurons.length) return;
    const rowH = Math.min(24, ph / neurons.length);
    const row = new Map();
    neurons.forEach((n, k) => {
      row.set(n.id, k);
      const y = pad.t + k * rowH + rowH / 2;
      ctx.fillStyle = '#94A3B8';
      ctx.textAlign = 'right';
      if (rowH >= 9) ctx.fillText(truncate(ctx, n.label, pad.l - 10), pad.l - 6, y);
      ctx.strokeStyle = '#16213A';
      ctx.beginPath();
      ctx.moveTo(pad.l, y);
      ctx.lineTo(w - pad.r, y);
      ctx.stroke();
    });

    const sel = this.store.state.selection;
    ctx.lineWidth = 2;
    for (const s of this.sim.spikes) {
      if (s.t < t0 || !row.has(s.id)) continue;
      const k = row.get(s.id);
      const y = pad.t + k * rowH;
      ctx.strokeStyle = sel?.kind === 'neuron' && sel.id === s.id ? '#F59E0B' : '#FDE68A';
      ctx.beginPath();
      ctx.moveTo(X(s.t), y + rowH * 0.15);
      ctx.lineTo(X(s.t), y + rowH * 0.85);
      ctx.stroke();
    }
    if (this.view) drawHoverLine(ctx, { px: X(this.view.t), top: pad.t, bottom: h - pad.b, right: w - pad.r });
  }

  drawStats() {
    const s = this.stats;
    const v = this.view;
    const t = v ? v.t : this.sim.t;
    const time = t < 1000 ? `${t.toFixed(1)} ms` : `${(t / 1000).toFixed(2)} s`;
    set(s.time, time);
    if (s.time) s.time.title = v ? '回看中的時間點' : '';
    s.time?.classList.toggle('scrubbing', !!v);
    set(s.total, String(v ? v.total : this.sim.totalSpikes));
    set(s.rate, `${(v ? v.rate : this.sim.meanRate(200)).toFixed(0)} Hz`);
    set(s.active, `${v ? v.active : this.sim.activeCount(200)} / ${this.net.neurons.size}`);
  }
}

function set(el, text) {
  if (el && el.textContent !== text) el.textContent = text;
}

// 依顯示大小與螢幕像素密度調整 canvas 解析度
function prepare(canvas) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return {};
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

function dashed(ctx, x0, x1, y, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x1, y);
  ctx.stroke();
  ctx.restore();
}

function lowerBound(arr, x) {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

function truncate(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t}…`;
}
