// 突觸模式：選情境 → 播放 → 看粒子動畫、即時數字、基準 vs 目前情境的並排比較

import { simulateSynapse, effective, baseFor, TRANSMITTERS, DURATION } from './model.js';
import { SCENARIOS, getSynScenario } from './scenarios.js';
import { SynapseCanvas } from './particles.js';
import { drawLineChart, attachScrub } from '../ui/chart.js';

const MS_PER_SECOND = 100; // 1× 時，真實 1 秒 = 模擬 100 ms

const SLIDERS = [
  { key: 'release', label: '傳遞物質釋放量', min: 0, max: 150, step: 1, unit: '' },
  { key: 'reuptake', label: '再回收速率', min: 0, max: 100, step: 1, unit: '' },
  { key: 'receptor', label: '受體反應能力', min: 0, max: 160, step: 1, unit: '' },
  { key: 'rate', label: '突觸前放電頻率', min: 1, max: 30, step: 1, unit: 'Hz' },
];

const CHARTS = {
  conc: { label: '突觸間隙濃度', key: 'conc', y: null, unit: '相對單位' },
  resp: { label: '受體反應', key: 'resp', y: [0, 100], unit: '%' },
  fire: { label: '突觸後放電頻率', key: 'fire', y: null, unit: 'Hz' },
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class SynapseLab {
  constructor({ goToNetwork }) {
    this.goToNetwork = goToNetwork;
    this.$ = (id) => document.getElementById(id);
    this.time = 0;
    this.playing = false;
    this.speed = 1;
    this.chartKind = 'conc';
    this.hover = null; // 回看的時間點；null = 顯示目前播放位置
    this.anim = new SynapseCanvas(this.$('sy-canvas'));
    this.buildControls();
    this.setScenario('baseline');
  }

  buildControls() {
    const groups = [...new Set(SCENARIOS.map((s) => s.group))];
    this.$('sy-scenario').innerHTML = groups.map((g) => `<optgroup label="${g}">${SCENARIOS.filter((s) => s.group === g)
      .map((s) => `<option value="${s.id}">${s.name}</option>`).join('')}</optgroup>`).join('');
    this.$('sy-scenario').addEventListener('change', (e) => this.setScenario(e.target.value));

    this.$('sy-sliders').innerHTML = SLIDERS.map((f) => `<label class="field">
        <span class="field-label">${f.label}</span>
        <span class="field-row"><input type="range" data-key="${f.key}" min="${f.min}" max="${f.max}" step="${f.step}"><output data-out="${f.key}"></output></span>
        <span class="small muted" data-note="${f.key}"></span>
      </label>`).join('') + `<label class="field" id="sy-dose-field">
        <span class="field-label">藥物作用強度</span>
        <span class="field-row"><input type="range" id="sy-dose" min="0" max="100" step="1"><output id="sy-dose-out"></output></span>
      </label>`;
    this.$('sy-sliders').addEventListener('input', (e) => {
      if (e.target.id === 'sy-dose') this.dose = Number(e.target.value) / 100;
      else if (e.target.dataset.key) this.sliders[e.target.dataset.key] = Number(e.target.value);
      else return;
      this.recompute();
    });

    this.$('sy-play').addEventListener('click', () => {
      if (!this.playing && this.time >= DURATION) this.time = 0;
      this.playing = !this.playing;
      this.hover = null;
    });
    this.$('sy-replay').addEventListener('click', () => {
      this.hover = null;
      this.time = 0;
      this.anim.clear();
      this.playing = true;
    });
    this.$('sy-defaults').addEventListener('click', () => this.setScenario(this.scenario.id));
    this.$('sy-speed').addEventListener('change', (e) => { this.speed = Number(e.target.value); });
    this.$('sy-chart-kind').addEventListener('click', (e) => {
      const k = e.target.closest('[data-chart]')?.dataset.chart;
      if (k) this.setChart(k);
    });
    // 回看：暫停時把滑鼠移到曲線上（或點一下曲線），動畫與即時數據換成那個時間點
    attachScrub(this.$('sy-chart'), {
      hasData: () => !!this.cur,
      isPlaying: () => this.playing,
      onGrab: () => { this.playing = false; },
      onScrub: (x) => { this.hover = Math.min(DURATION, Math.max(0, x)); },
      onRelease: () => { this.hover = null; },
    });

    this.$('sy-action').addEventListener('click', () => {
      const a = this.scenario.action;
      if (!a) return;
      this.sliders.receptor = Math.min(a.receptorMax, this.sliders.receptor + a.receptorStep);
      this.recompute();
    });
    this.$('sy-link').addEventListener('click', () => {
      const l = this.scenario.link;
      if (l) this.goToNetwork(l.scenario);
    });
  }

  setChart(k) {
    this.chartKind = k;
    for (const b of this.$('sy-chart-kind').querySelectorAll('[data-chart]')) {
      b.classList.toggle('active', b.dataset.chart === k);
      b.setAttribute('aria-pressed', b.dataset.chart === k);
    }
  }

  setScenario(id) {
    const sc = getSynScenario(id);
    this.scenario = sc;
    this.$('sy-scenario').value = sc.id;
    this.sliders = { ...baseFor(sc.transmitter), ...(sc.sliders ?? {}) };
    this.dose = sc.dose ? 0.8 : 0;
    this.time = 0;
    this.anim.clear();
    this.playing = true;
    this.setChart(sc.chart ?? 'conc');

    const tr = TRANSMITTERS[sc.transmitter];
    this.$('sy-title').textContent = sc.name;
    this.$('sy-transmitter').textContent = `傳遞物質：${tr.name}（${tr.en}）— ${tr.role}。突觸後：${tr.post}（${tr.sign > 0 ? '興奮性' : '抑制性'}作用）`;
    this.$('sy-mech').textContent = sc.explain.mechanism;
    this.$('sy-see').textContent = sc.explain.see;
    this.$('sy-note').textContent = sc.explain.note;
    this.$('sy-dose-field').hidden = !sc.dose;
    this.$('sy-action').hidden = !sc.action;
    if (sc.action) this.$('sy-action').textContent = sc.action.label;
    this.$('sy-link').hidden = !sc.link;
    if (sc.link) this.$('sy-link').textContent = sc.link.label;
    this.recompute();
  }

  recompute() {
    const sc = this.scenario;
    this.eff = effective(this.sliders, sc, sc.dose ? this.dose : 0);
    this.cur = simulateSynapse(this.eff);
    this.base = simulateSynapse(effective(baseFor(sc.transmitter), { transmitter: sc.transmitter }, 0));
    this.syncSliders();
    this.renderMetrics();
  }

  syncSliders() {
    for (const f of SLIDERS) {
      const v = this.sliders[f.key];
      this.$('sy-sliders').querySelector(`[data-key="${f.key}"]`).value = v;
      this.$('sy-sliders').querySelector(`[data-out="${f.key}"]`).textContent = `${v}${f.unit ? ` ${f.unit}` : ''}`;
      const eff = this.eff[f.key];
      const note = this.$('sy-sliders').querySelector(`[data-note="${f.key}"]`);
      note.textContent = Math.abs(eff - v) > 0.5
        ? `實際作用：${eff.toFixed(0)}（${this.scenario.name}${eff < v ? '降低' : '提高'} ${Math.round(Math.abs(eff - v) / Math.max(v, 1) * 100)}%）`
        : '';
    }
    this.$('sy-dose').value = Math.round(this.dose * 100);
    this.$('sy-dose-out').textContent = `${Math.round(this.dose * 100)}%`;
  }

  renderMetrics() {
    const b = this.base.summary;
    const c = this.cur.summary;
    const clear = (s) => (s.clear == null ? `> ${Math.round(s.clearWindow)} ms` : `${s.clear.toFixed(0)} ms`);
    const change = (x, y) => {
      if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) < 1e-6) return '—';
      const p = ((y - x) / x) * 100;
      if (Math.abs(p) < 2) return '差不多';
      return `${p > 0 ? '+' : ''}${p.toFixed(0)}%`;
    };
    const rows = [
      ['峰值濃度', b.peak.toFixed(0), c.peak.toFixed(0), change(b.peak, c.peak)],
      ['平均濃度', b.meanConc.toFixed(1), c.meanConc.toFixed(1), change(b.meanConc, c.meanConc)],
      ['清除到 10% 所需時間', clear(b), clear(c), b.clear != null && c.clear != null ? change(b.clear, c.clear) : (c.clear == null && b.clear != null ? '清不完' : '—')],
      ['平均受體反應', `${b.meanResp.toFixed(1)}%`, `${c.meanResp.toFixed(1)}%`, change(b.meanResp, c.meanResp)],
      ['突觸後平均放電', `${b.meanFire.toFixed(1)} Hz`, `${c.meanFire.toFixed(1)} Hz`, change(b.meanFire, c.meanFire)],
    ];
    this.$('sy-metrics').innerHTML = `<table class="metrics"><thead><tr><th></th><th>基準狀態</th><th>目前情境</th><th>變化</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><th scope="row">${r[0]}</th><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td></tr>`).join('')}</tbody></table>`;
  }

  tick(realDt) {
    const prev = this.time;
    if (this.playing) {
      this.time += realDt * MS_PER_SECOND * this.speed;
      if (this.time >= DURATION) this.time -= DURATION; // 循環播放
    }
    const looped = this.time < prev;
    const spiked = this.playing && this.cur.spikes.some((s) => (looped ? s > prev || s <= this.time : s > prev && s <= this.time));
    const shown = this.hover ?? this.time; // 回看中就顯示回看的時間點
    const i = Math.min(this.cur.t.length - 1, Math.round(shown / this.cur.dt));
    const st = {
      C: this.cur.conc[i],
      O: this.cur.occ[i],
      Oag: this.cur.occAg[i],
      block: this.eff.block,
      efflux: this.eff.efflux,
      agonist: this.eff.agonist,
      reuptakeBlocked: this.eff.reuptake < this.sliders.reuptake * 0.6,
      kU: this.cur.kU,
      kD: this.cur.kD,
      spiked,
    };
    this.anim.update(st, realDt);

    setText(this.$('sy-play'), this.playing ? '⏸ 暫停' : '▶ 播放');
    setText(this.$('sy-live-conc'), this.cur.conc[i].toFixed(1));
    setText(this.$('sy-live-resp'), `${this.cur.resp[i].toFixed(1)}%`);
    setText(this.$('sy-live-fire'), `${this.cur.fire[i].toFixed(1)} Hz`);
    setText(this.$('sy-live-time'), this.hover != null ? `回看 ${this.hover.toFixed(0)} / ${DURATION} ms` : `${this.time.toFixed(0)} / ${DURATION} ms`);
    this.$('sy-live-time').classList.toggle('scrubbing', this.hover != null);
    this.drawChart();
  }

  drawChart() {
    const def = CHARTS[this.chartKind];
    const a = this.base[def.key];
    const b = this.cur[def.key];
    let yMax = def.y ? def.y[1] : Math.max(10, ...a, ...b) * 1.1;
    yMax = niceMax(yMax);
    const ticks = Array.from({ length: 5 }, (_, k) => Math.round((yMax / 4) * k));
    drawLineChart(this.$('sy-chart'), {
      x: [0, DURATION],
      y: [0, yMax],
      yTicks: ticks,
      xLabel: '時間 (ms)',
      yLabel: def.unit,
      series: [
        { t: this.base.t, v: a, color: '#38BDF8', label: '基準狀態', width: 1.5 },
        { t: this.cur.t, v: b, color: '#FDE68A', label: `目前：${this.scenario.name}`, width: 2 },
      ],
      cursor: this.time,
      hover: this.hover != null ? { x: this.hover, label: hoverLabel(this, def, this.hover) } : null,
    });
  }
}

function hoverLabel(lab, def, t) {
  const i = Math.min(lab.cur.t.length - 1, Math.round(t / lab.cur.dt));
  const unit = def.unit === '%' ? '%' : def.unit === 'Hz' ? ' Hz' : '';
  return `${t.toFixed(0)} ms・基準 ${lab.base[def.key][i].toFixed(1)}${unit}・目前 ${lab.cur[def.key][i].toFixed(1)}${unit}`;
}

function niceMax(v) {
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}
