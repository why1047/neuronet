// 共用的 Canvas 折線圖：單一神經元與突觸模式都用它畫曲線
// 不依賴外部套件，離線也能用。

export function prepareCanvas(canvas) {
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

const minus = (v) => String(v).replace('-', '−');

/**
 * opts:
 *  x: [min, max]           橫軸範圍
 *  y: [min, max]           縱軸範圍
 *  yTicks: number[]        縱軸刻度
 *  xLabel, yLabel          軸標題
 *  series: [{ t, v, color, width?, dash?, label?, upTo? }]  upTo = 只畫到這個時間（播放進度）
 *  hLines: [{ y, color, label, dash? }]
 *  cursor: number | null   目前時間游標
 *  marks: [{ x, color, label }]  垂直標記（例如刺激時間）
 */
export function drawLineChart(canvas, opts) {
  const { ctx, w, h } = prepareCanvas(canvas);
  if (!ctx) return;
  const pad = { l: 48, r: 12, t: opts.yLabel ? 26 : 14, b: 30 };
  const pw = w - pad.l - pad.r;
  const ph = h - pad.t - pad.b;
  const [x0, x1] = opts.x;
  const [y0, y1] = opts.y;
  const X = (x) => pad.l + ((x - x0) / (x1 - x0 || 1)) * pw;
  const Y = (y) => pad.t + (1 - (y - y0) / (y1 - y0 || 1)) * ph;
  // 記下繪圖區的位置，讓滑鼠／手指的座標能換算回時間（回看功能用）
  canvas._plot = { left: pad.l, width: pw, x0, x1 };

  ctx.clearRect(0, 0, w, h);
  ctx.font = '11px system-ui, sans-serif';
  ctx.textBaseline = 'middle';

  for (const v of opts.yTicks ?? []) {
    ctx.strokeStyle = '#16213A';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pad.l, Y(v));
    ctx.lineTo(w - pad.r, Y(v));
    ctx.stroke();
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'right';
    ctx.fillText(minus(v), pad.l - 6, Y(v));
  }

  // 橫軸刻度
  const span = x1 - x0;
  const step = niceStep(span / 6);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  for (let x = Math.ceil(x0 / step) * step; x <= x1 + 1e-9; x += step) {
    ctx.fillText(fmt(x), X(x), h - pad.b + 12);
  }
  if (opts.xLabel) {
    ctx.textAlign = 'right';
    ctx.fillText(opts.xLabel, w - pad.r, h - 6);
  }
  if (opts.yLabel) {
    ctx.textAlign = 'left';
    ctx.fillText(opts.yLabel, 4, 9);
  }

  for (const m of opts.marks ?? []) {
    ctx.fillStyle = m.color;
    ctx.globalAlpha = 0.18;
    ctx.fillRect(X(m.x), pad.t, Math.max(2, X(m.x + (m.width ?? 0)) - X(m.x)), ph);
    ctx.globalAlpha = 1;
  }

  for (const l of opts.hLines ?? []) {
    ctx.save();
    ctx.strokeStyle = l.color;
    ctx.setLineDash(l.dash ?? [5, 5]);
    ctx.beginPath();
    ctx.moveTo(pad.l, Y(l.y));
    ctx.lineTo(w - pad.r, Y(l.y));
    ctx.stroke();
    ctx.restore();
    if (l.label) {
      ctx.fillStyle = l.color;
      ctx.textAlign = 'right';
      ctx.fillText(l.label, w - pad.r - 4, Y(l.y) - 8);
    }
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(pad.l, pad.t, pw, ph);
  ctx.clip();
  for (const s of opts.series ?? []) {
    if (!s.t?.length) continue;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width ?? 2;
    ctx.setLineDash(s.dash ?? []);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    let started = false;
    for (let i = 0; i < s.t.length; i++) {
      if (s.upTo != null && s.t[i] > s.upTo) break;
      const px = X(s.t[i]);
      const py = Y(s.v[i]);
      if (!started) {
        ctx.moveTo(px, py);
        started = true;
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.stroke();
  }
  ctx.restore();

  if (opts.cursor != null) {
    ctx.strokeStyle = '#E5E7EB';
    ctx.lineWidth = 1;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(X(opts.cursor), pad.t);
    ctx.lineTo(X(opts.cursor), pad.t + ph);
    ctx.stroke();
  }

  if (opts.hover) drawHoverLine(ctx, { px: X(opts.hover.x), top: pad.t, bottom: pad.t + ph, label: opts.hover.label, right: w - pad.r });

  // 圖例
  const labeled = (opts.series ?? []).filter((s) => s.label);
  if (labeled.length) {
    let lx = pad.l + 8;
    ctx.textAlign = 'left';
    for (const s of labeled) {
      ctx.fillStyle = s.color;
      ctx.fillRect(lx, pad.t + 4, 14, 3);
      ctx.fillStyle = '#CBD5E1';
      ctx.fillText(s.label, lx + 18, pad.t + 6);
      lx += 26 + ctx.measureText(s.label).width;
    }
  }
}

// 回看用的紫色虛線，加上一個標籤（時間、數值）
export function drawHoverLine(ctx, { px, top, bottom, label, right }) {
  ctx.save();
  ctx.strokeStyle = '#A78BFA';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(px, top);
  ctx.lineTo(px, bottom);
  ctx.stroke();
  ctx.setLineDash([]);
  if (label) {
    ctx.font = '11px system-ui, sans-serif';
    const tw = ctx.measureText(label).width + 10;
    const bx = Math.min(right - tw, px + 6);
    ctx.fillStyle = 'rgba(46, 37, 84, 0.95)';
    ctx.fillRect(bx, top + 18, tw, 18);
    ctx.fillStyle = '#EDE9FE';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx + 5, top + 27);
  }
  ctx.restore();
}

/**
 * 在曲線上回看某個時間點。
 *   hasData()    有沒有可以回看的資料
 *   isPlaying()  是否正在播放：播放中滑鼠移過去不會干擾，要點一下（或手指按住）才會暫停並回看
 *   onGrab()     點下去時呼叫（用來暫停播放）
 *   onScrub(x)   回看到時間 x
 *   onRelease()  滑鼠離開曲線時呼叫（回到目前狀態）；手指放開則停在那個時間點
 */
export function attachScrub(canvas, { hasData, isPlaying, onGrab, onScrub, onRelease }) {
  const valueAt = (e) => {
    const p = canvas._plot;
    if (!p) return null;
    const rect = canvas.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - rect.left - p.left) / p.width));
    return p.x0 + f * (p.x1 - p.x0);
  };
  let dragging = false;
  canvas.addEventListener('pointerdown', (e) => {
    if (!hasData()) return;
    dragging = true;
    if (isPlaying()) onGrab?.();
    canvas.setPointerCapture?.(e.pointerId);
    const x = valueAt(e);
    if (x != null) onScrub(x);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!hasData()) return;
    if (!dragging && (e.pointerType !== 'mouse' || isPlaying())) return;
    const x = valueAt(e);
    if (x != null) onScrub(x);
  });
  const up = () => { dragging = false; };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && !dragging) onRelease?.();
  });
}

function niceStep(raw) {
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  const n = raw / p;
  return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p;
}

function fmt(x) {
  return Number.isInteger(x) ? String(x) : x.toFixed(1);
}
