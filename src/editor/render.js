// 畫面繪製：把網路畫成 SVG（神經元＝圓，突觸＝線，訊號＝移動的光點）
// 結構改變時 rebuild()；每一幀 update() 只更新顏色、粗細與光點位置。

export const VIEW = { w: 1000, h: 620 };
export const NODE_R = 28;

const NS = 'http://www.w3.org/2000/svg';
const COLORS = {
  E: '#F59E0B',
  I: '#38BDF8',
  fire: '#FDE68A',
  body: '#1E293B',
  stroke: '#475569',
  charged: '#5A3A07',
  hyper: '#0C2A44',
  highlight: '#A78BFA',
  label: '#CBD5E1',
  muted: '#94A3B8',
};
const ARC_R = 34;
const ARC_LEN = 2 * Math.PI * ARC_R;

function el(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}

export class NetworkView {
  constructor(svg, { store, net, sim }) {
    this.svg = svg;
    this.store = store;
    this.net = net;
    this.sim = sim;
    this.nodeEls = new Map();
    this.synEls = new Map();
    this.dotPool = [];

    svg.setAttribute('viewBox', `0 0 ${VIEW.w} ${VIEW.h}`);
    svg.innerHTML = '';
    this.buildDefs();
    el('rect', { x: 0, y: 0, width: VIEW.w, height: VIEW.h, fill: 'url(#grid)' }, svg);
    this.gSyn = el('g', { class: 'layer-synapses' }, svg);
    this.gDots = el('g', { class: 'layer-dots', 'pointer-events': 'none' }, svg);
    this.gNeu = el('g', { class: 'layer-neurons' }, svg);
    this.tempLink = el('line', {
      class: 'temp-link', stroke: COLORS.E, 'stroke-width': 3, 'stroke-dasharray': '6 6',
      'pointer-events': 'none', visibility: 'hidden',
    }, svg);

    const rebuild = () => this.rebuild();
    for (const evt of ['network', 'params', 'selection', 'highlight', 'labels']) store.on(evt, rebuild);
    this.rebuild();
  }

  buildDefs() {
    const defs = el('defs', {}, this.svg);
    const grid = el('pattern', { id: 'grid', width: 50, height: 50, patternUnits: 'userSpaceOnUse' }, defs);
    el('path', { d: 'M50 0 H0 V50', fill: 'none', stroke: '#16213A', 'stroke-width': 1 }, grid);

    const arrow = el('marker', {
      id: 'arrow-E', viewBox: '0 0 10 10', refX: 10, refY: 5,
      markerWidth: 12, markerHeight: 12, markerUnits: 'userSpaceOnUse', orient: 'auto',
    }, defs);
    el('path', { d: 'M0 0 L10 5 L0 10 Z', fill: COLORS.E }, arrow);

    const bar = el('marker', {
      id: 'bar-I', viewBox: '0 0 4 16', refX: 2, refY: 8,
      markerWidth: 4, markerHeight: 16, markerUnits: 'userSpaceOnUse', orient: 'auto',
    }, defs);
    el('path', { d: 'M2 0 V16', stroke: COLORS.I, 'stroke-width': 4 }, bar);
  }

  // 突觸的幾何形狀：雙向連線時改用曲線，避免兩條線重疊
  geometry(s) {
    const a = this.net.neurons.get(s.from);
    const b = this.net.neurons.get(s.to);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const curved = !!this.net.findSynapse(s.to, s.from);
    const bend = curved ? 30 : 0;
    const mid = { x: (a.x + b.x) / 2 - (dy / len) * bend, y: (a.y + b.y) / 2 + (dx / len) * bend };
    const start = towards(a, mid, NODE_R + 2);
    const end = towards(b, mid, NODE_R + 3);
    const c = curved
      ? { x: 2 * mid.x - (start.x + end.x) / 2, y: 2 * mid.y - (start.y + end.y) / 2 }
      : { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    return { start, end, c, mid, d: `M${r1(start.x)} ${r1(start.y)} Q${r1(c.x)} ${r1(c.y)} ${r1(end.x)} ${r1(end.y)}` };
  }

  rebuild() {
    const { net, store } = this;
    const sel = store.state.selection;
    const hl = store.state.highlight;
    this.gSyn.replaceChildren();
    this.gNeu.replaceChildren();
    this.synEls.clear();
    this.nodeEls.clear();
    // 連線太多時只標示選取的那條，避免文字重疊
    const dense = net.synapses.size > 16;

    for (const s of net.synapses.values()) {
      const geo = this.geometry(s);
      const g = el('g', { 'data-synapse': s.id, class: 'synapse' }, this.gSyn);
      if (hl?.synapses?.has(s.id)) {
        el('path', { d: geo.d, fill: 'none', stroke: COLORS.highlight, 'stroke-width': 14, 'stroke-opacity': 0.4, 'stroke-linecap': 'round' }, g);
      }
      if (sel?.kind === 'synapse' && sel.id === s.id) {
        el('path', { d: geo.d, fill: 'none', stroke: '#E5E7EB', 'stroke-width': 12, 'stroke-opacity': 0.25, 'stroke-linecap': 'round' }, g);
      }
      const line = el('path', {
        d: geo.d, fill: 'none', stroke: COLORS[s.type],
        'stroke-dasharray': s.type === 'I' ? '8 5' : 'none',
        'marker-end': s.type === 'E' ? 'url(#arrow-E)' : 'url(#bar-I)',
      }, g);
      el('path', { d: geo.d, fill: 'none', stroke: 'transparent', 'stroke-width': 18, class: 'hit' }, g);
      let label = null;
      const isSelected = sel?.kind === 'synapse' && sel.id === s.id;
      if (store.state.showWeights && (!dense || isSelected)) {
        label = el('text', {
          x: r1(geo.mid.x), y: r1(geo.mid.y - 8), 'text-anchor': 'middle',
          class: 'syn-label', fill: COLORS.muted, 'pointer-events': 'none',
        }, g);
      }
      this.synEls.set(s.id, { g, line, label, geo });
    }

    for (const n of net.neurons.values()) {
      const g = el('g', { 'data-neuron': n.id, class: 'neuron', transform: `translate(${r1(n.x)} ${r1(n.y)})` }, this.gNeu);
      el('circle', { r: 46, fill: 'transparent' }, g); // 加大點擊範圍（手機手指比較好點）
      const halo = el('circle', { r: 48, fill: COLORS.fire, opacity: 0 }, g);
      if (hl?.neurons?.has(n.id)) {
        el('circle', { r: 42, fill: 'none', stroke: COLORS.highlight, 'stroke-width': 4 }, g);
      }
      if (sel?.kind === 'neuron' && sel.id === n.id) {
        el('circle', { r: 44, fill: 'none', stroke: '#E5E7EB', 'stroke-width': 2, 'stroke-dasharray': '5 5' }, g);
      }
      const body = el('circle', { r: NODE_R, fill: COLORS.body, stroke: COLORS.stroke, 'stroke-width': 2 }, g);
      const arc = el('circle', {
        r: ARC_R, fill: 'none', stroke: COLORS.E, 'stroke-width': 4, 'stroke-linecap': 'round',
        transform: 'rotate(-90)', 'stroke-dasharray': `0 ${ARC_LEN}`,
      }, g);
      const value = el('text', { y: 5, 'text-anchor': 'middle', class: 'v-text', fill: COLORS.muted }, g);
      const label = el('text', { y: 58, 'text-anchor': 'middle', class: 'n-label', fill: COLORS.label }, g);
      label.textContent = n.label;
      this.nodeEls.set(n.id, { g, halo, body, arc, value });
    }
    this.update();
  }

  // view：回看時由 sim.viewAt(τ) 提供的過去狀態；null = 目前狀態
  update(view = null) {
    const { net, sim } = this;
    const t = view ? view.t : sim.t;
    this.svg.classList.toggle('scrubbing', !!view);

    for (const [id, e] of this.nodeEls) {
      const n = net.neurons.get(id);
      if (!n) continue;
      const V = view ? view.V.get(id) ?? n.rest : n.V;
      const since = t - (view ? view.last.get(id) ?? -Infinity : n.lastSpike);
      const firing = since >= 0 && since < 4;
      const frac = clamp((V - n.rest) / (n.threshold - n.rest), 0, 1);
      e.arc.setAttribute('stroke-dasharray', `${r1(frac * ARC_LEN)} ${ARC_LEN}`);
      e.arc.setAttribute('stroke-opacity', frac > 0.01 ? 1 : 0);
      e.halo.setAttribute('opacity', since >= 0 && since < 8 ? r2(0.45 * (1 - since / 8)) : 0);
      if (firing) {
        e.body.setAttribute('fill', COLORS.fire);
        e.body.setAttribute('stroke', COLORS.fire);
        e.value.setAttribute('fill', '#111827');
      } else if (V < n.rest - 1) {
        e.body.setAttribute('fill', COLORS.hyper);
        e.body.setAttribute('stroke', COLORS.I);
        e.value.setAttribute('fill', '#7DD3FC');
      } else {
        e.body.setAttribute('fill', mix(COLORS.body, COLORS.charged, frac));
        e.body.setAttribute('stroke', frac > 0.05 ? COLORS.E : COLORS.stroke);
        e.value.setAttribute('fill', frac > 0.6 ? COLORS.fire : COLORS.muted);
      }
      e.value.textContent = firing ? '+30' : Math.round(V).toString().replace('-', '−');
    }

    for (const [id, e] of this.synEls) {
      const s = net.synapses.get(id);
      if (!s) continue;
      e.line.setAttribute('stroke-width', r2(1.5 + s.weight / 8));
      const off = s.type === 'I' && !sim.inhibitionEnabled;
      e.g.setAttribute('opacity', off ? 0.2 : 1);
      if (e.label) e.label.textContent = `${fmt(s.weight)} mV · ${fmt(s.delay)} ms`;
    }

    // 光點：沿著突觸移動的訊號
    const flying = view ? view.flying : sim.inFlight();
    let i = 0;
    for (const ev of flying) {
      const e = this.synEls.get(ev.synapse);
      if (!e) continue;
      const span = ev.time - ev.emitted;
      const f = span > 0 ? clamp((t - ev.emitted) / span, 0, 1) : 1;
      const p = bezier(e.geo.start, e.geo.c, e.geo.end, f);
      let dot = this.dotPool[i];
      if (!dot) {
        dot = el('circle', { r: 6 }, this.gDots);
        this.dotPool.push(dot);
      }
      dot.setAttribute('cx', r1(p.x));
      dot.setAttribute('cy', r1(p.y));
      dot.setAttribute('fill', ev.inhibitory ? '#7DD3FC' : COLORS.fire);
      dot.setAttribute('visibility', ev.inhibitory && !sim.inhibitionEnabled ? 'hidden' : 'visible');
      i++;
    }
    for (; i < this.dotPool.length; i++) this.dotPool[i].setAttribute('visibility', 'hidden');
  }

  showTempLink(from, to, type) {
    const p = towards(from, to, NODE_R);
    this.tempLink.setAttribute('x1', p.x);
    this.tempLink.setAttribute('y1', p.y);
    this.tempLink.setAttribute('x2', to.x);
    this.tempLink.setAttribute('y2', to.y);
    this.tempLink.setAttribute('stroke', COLORS[type] ?? COLORS.E);
    this.tempLink.setAttribute('visibility', 'visible');
  }

  hideTempLink() {
    this.tempLink.setAttribute('visibility', 'hidden');
  }
}

function towards(a, b, dist) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: a.x + (dx / len) * dist, y: a.y + (dy / len) * dist };
}

function bezier(p0, c, p1, f) {
  const u = 1 - f;
  return { x: u * u * p0.x + 2 * u * f * c.x + f * f * p1.x, y: u * u * p0.y + 2 * u * f * c.y + f * f * p1.y };
}

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = (shift) => Math.round(((pa >> shift) & 255) * (1 - t) + ((pb >> shift) & 255) * t);
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const fmt = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
