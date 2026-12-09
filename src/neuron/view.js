// 單一神經元動畫：簡化的神經元示意圖（不是解剖照片）
// 點選構造可以看用途；動作電位會從軸丘沿著軸突傳到軸突末端（傳導速度為示意）。

import { V_REST } from './hh.js';

const NS = 'http://www.w3.org/2000/svg';

export const PARTS = {
  dendrite: { name: '樹突', en: 'Dendrite', text: '接收其他神經元傳來的訊號，把訊號帶往細胞體。' },
  soma: { name: '細胞體', en: 'Cell body / Soma', text: '整合所有輸入的訊號，含有細胞核。本模擬在這裡施加刺激並觀察膜電位。' },
  hillock: { name: '軸丘', en: 'Axon hillock', text: '細胞體與軸突的交界，電壓門控鈉通道很多，是決定要不要產生動作電位的地方。' },
  myelin: { name: '髓鞘', en: 'Myelin sheath', text: '包在軸突外的絕緣層，讓訊號用「跳躍」的方式傳導，速度更快。' },
  node: { name: '蘭氏結', en: 'Node of Ranvier', text: '髓鞘之間的空隙，動作電位在這裡重新產生，一節一節往前跳。' },
  axon: { name: '軸突', en: 'Axon', text: '把動作電位從細胞體傳到軸突末端，長度從不到 1 mm 到超過 1 m 都有。' },
  terminal: { name: '軸突末端', en: 'Axon terminal', text: '動作電位抵達後釋放神經傳遞物質，把訊號傳給下一個細胞（可到「突觸」模式看細節）。' },
};

const AXON = { x0: 262, x1: 760, y: 130 };
const CONDUCTION_MS = 1.6; // 示意：從軸丘傳到末端需要的時間

function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  parent?.appendChild(e);
  return e;
}

// 膜電位 → 顏色：被抑制偏藍、靜止灰、接近閾值橘、發火亮黃
export function voltageColor(v) {
  if (v >= 0) return '#FDE68A';
  if (v > -50) return mix('#F59E0B', '#FDE68A', (v + 50) / 50);
  if (v > V_REST) return mix('#334155', '#F59E0B', (v - V_REST) / (V_REST * -1 - 50));
  return mix('#334155', '#38BDF8', Math.min(1, (V_REST - v) / 12));
}

function mix(a, b, t) {
  const k = Math.min(1, Math.max(0, t));
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (s) => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}

export class NeuronView {
  constructor(svg, onPick) {
    this.svg = svg;
    this.onPick = onPick;
    svg.setAttribute('viewBox', '0 0 900 270');
    svg.innerHTML = '';
    this.colorables = []; // { el, attr, delay }
    this.build();
    svg.addEventListener('click', (e) => {
      const part = e.target.closest('[data-part]')?.dataset.part;
      if (part) this.select(part);
    });
    svg.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset?.part) {
        e.preventDefault();
        this.select(e.target.dataset.part);
      }
    });
  }

  select(part) {
    this.selected = part;
    for (const g of this.svg.querySelectorAll('[data-part]')) g.classList.toggle('picked', g.dataset.part === part);
    this.onPick?.(part);
  }

  part(name, parent) {
    const g = el('g', { 'data-part': name, class: 'part', tabindex: 0, role: 'button', 'aria-label': PARTS[name].name }, parent);
    return g;
  }

  build() {
    const svg = this.svg;
    const somaX = 190;
    const y = AXON.y;

    // 樹突
    const dend = this.part('dendrite', svg);
    const branches = [
      'M150 112 C120 90 100 70 70 52', 'M110 82 C95 88 80 96 60 100', 'M146 150 C120 175 98 196 66 214',
      'M108 186 C92 178 76 176 56 170', 'M146 124 C110 124 80 128 44 134', 'M86 64 C80 50 76 40 70 28',
      'M90 202 C86 216 84 228 80 242',
    ];
    for (const d of branches) {
      const p = el('path', { d, fill: 'none', stroke: '#475569', 'stroke-width': 7, 'stroke-linecap': 'round' }, dend);
      this.colorables.push({ el: p, attr: 'stroke', delay: -0.4, dim: true });
    }

    // 細胞體
    const soma = this.part('soma', svg);
    this.somaHalo = el('circle', { cx: somaX, cy: y, r: 62, fill: '#FDE68A', opacity: 0 }, soma);
    this.somaEl = el('circle', { cx: somaX, cy: y, r: 46, fill: '#334155', stroke: '#64748B', 'stroke-width': 2 }, soma);
    el('circle', { cx: somaX - 6, cy: y - 4, r: 14, fill: '#0F172A', opacity: 0.55 }, soma);

    // 軸丘
    const hill = this.part('hillock', svg);
    this.hillEl = el('path', { d: `M232 ${y - 20} L${AXON.x0} ${y - 6} L${AXON.x0} ${y + 6} L232 ${y + 20} Z`, fill: '#334155' }, hill);
    this.colorables.push({ el: this.hillEl, attr: 'fill', delay: 0 });

    // 軸突（底線）
    const axon = this.part('axon', svg);
    const axLine = el('rect', { x: AXON.x0, y: y - 5, width: AXON.x1 - AXON.x0, height: 10, rx: 5, fill: '#334155' }, axon);
    this.colorables.push({ el: axLine, attr: 'fill', delay: CONDUCTION_MS / 2, dim: true });

    // 髓鞘與蘭氏結
    const segs = 5;
    const segW = 78;
    const gap = (AXON.x1 - AXON.x0 - segs * segW) / (segs + 1);
    const myelin = this.part('myelin', svg);
    const nodes = this.part('node', svg);
    for (let i = 0; i < segs; i++) {
      const x = AXON.x0 + gap + i * (segW + gap);
      el('rect', { x, y: y - 17, width: segW, height: 34, rx: 16, fill: '#1E293B', stroke: '#475569', 'stroke-width': 1.5 }, myelin);
      const nx = x + segW + gap / 2;
      const delay = ((nx - AXON.x0) / (AXON.x1 - AXON.x0)) * CONDUCTION_MS;
      const node = el('circle', { cx: nx, cy: y, r: 7, fill: '#334155' }, nodes);
      this.colorables.push({ el: node, attr: 'fill', delay });
    }

    // 軸突末端
    const term = this.part('terminal', svg);
    const ends = [[830, 74], [852, 116], [856, 158], [828, 204]];
    for (const [ex, ey] of ends) {
      const p = el('path', { d: `M${AXON.x1} ${y} C790 ${y} 800 ${ey} ${ex - 14} ${ey}`, fill: 'none', stroke: '#475569', 'stroke-width': 5, 'stroke-linecap': 'round' }, term);
      const b = el('circle', { cx: ex, cy: ey, r: 13, fill: '#334155', stroke: '#64748B', 'stroke-width': 1.5 }, term);
      this.colorables.push({ el: p, attr: 'stroke', delay: CONDUCTION_MS + 0.2, dim: true });
      this.colorables.push({ el: b, attr: 'fill', delay: CONDUCTION_MS + 0.3 });
    }

    // 刺激電極與觀察點
    this.electrode = el('path', { d: `M${somaX + 18} 20 L${somaX + 6} ${y - 40}`, stroke: '#94A3B8', 'stroke-width': 3, 'stroke-linecap': 'round' }, svg);
    this.spark = el('circle', { cx: somaX + 6, cy: y - 42, r: 6, fill: '#FDE68A', opacity: 0 }, svg);
    const label = (x, yy, text, anchor = 'middle') => {
      const t = el('text', { x, y: yy, 'text-anchor': anchor, class: 'nv-label' }, svg);
      t.textContent = text;
    };
    label(somaX + 22, 16, '刺激電極', 'start');
    label(70, 262, '樹突');
    label(somaX, y + 70, '細胞體');
    label(AXON.x0 - 10, y + 40, '軸丘');
    label(510, y + 46, '髓鞘／蘭氏結');
    label(840, 250, '軸突末端');
  }

  // 依照播放時間更新顏色。trace = 模擬結果；time = 目前播放的模擬時間
  update(trace, time) {
    const at = (t) => {
      if (!trace || t < 0) return V_REST;
      const i = Math.min(trace.v.length - 1, Math.max(0, Math.round(t / trace.dt)));
      return trace.v[i];
    };
    const vSoma = at(time);
    this.somaEl.setAttribute('fill', voltageColor(vSoma));
    this.somaHalo.setAttribute('opacity', vSoma > -20 ? 0.35 : 0);
    for (const c of this.colorables) {
      const v = at(time - c.delay);
      c.el.setAttribute(c.attr, c.dim ? mix('#475569', voltageColor(v), v > -50 ? 0.9 : 0.4) : voltageColor(v));
    }
    const stim = trace ? trace.I[Math.min(trace.I.length - 1, Math.max(0, Math.round(time / trace.dt)))] : 0;
    this.spark.setAttribute('opacity', stim > 0 ? 1 : 0);
  }
}
