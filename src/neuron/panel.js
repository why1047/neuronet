// 單一神經元模式：動作電位實驗
// 流程：選實驗 → 先猜會不會產生動作電位 → 開始 → 同步看動畫、曲線、階段說明 → 儲存、比較

import { simulate, PRESETS, STAGES, MODEL_VERSION, THRESHOLD_HINT, V_REST, refractoryState } from './hh.js';
import { NeuronView, PARTS } from './view.js';
import * as records from './records.js';
import { drawLineChart, attachScrub } from '../ui/chart.js';
import { downloadJSON } from '../utils/storage.js';

const MS_PER_SECOND = 3;     // 1× 時，真實 1 秒 = 模擬 3 ms
const STEP_MS = 0.1;         // 單步前進的模擬時間

const FIELDS = [
  { key: 'amplitude', label: '刺激強度', min: 0, max: 120, step: 1, unit: 'µA/cm²' },
  { key: 'duration', label: '刺激時間（每次）', min: 0.1, max: 3, step: 0.1, unit: 'ms' },
  { key: 'count', label: '刺激次數', min: 1, max: 5, step: 1, unit: '次' },
  { key: 'interval', label: '兩次刺激的間隔', min: 1, max: 20, step: 0.5, unit: 'ms' },
];

const COLORS = ['#FDE68A', '#38BDF8'];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mv = (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`.replace('-', '−');

export class NeuronLab {
  constructor({ notify }) {
    this.notify = notify;
    this.$ = (id) => document.getElementById(id);
    this.speed = 1;
    this.time = 0;
    this.playing = false;
    this.result = null;
    this.compare = null; // { runs: [run, run], results: [r, r] }
    this.hover = null;   // 回看的時間點（滑鼠在曲線上時）；null = 顯示目前播放位置

    this.view = new NeuronView(this.$('nl-neuron'), (part) => this.showPart(part));
    this.buildControls();
    this.setPreset('enough');
    this.renderRecords();
  }

  // ---------- 介面建立 ----------
  buildControls() {
    const presets = this.$('nl-presets');
    presets.innerHTML = PRESETS.map((p) => `<button type="button" class="btn preset" data-preset="${p.id}">${p.name}</button>`).join('');
    presets.addEventListener('click', (e) => {
      const id = e.target.closest('[data-preset]')?.dataset.preset;
      if (id) this.setPreset(id);
    });

    const fields = this.$('nl-fields');
    fields.innerHTML = FIELDS.map((f) => `<label class="field">
        <span class="field-label">${f.label}</span>
        <span class="field-row"><input type="range" data-key="${f.key}" min="${f.min}" max="${f.max}" step="${f.step}"><output data-out="${f.key}"></output></span>
      </label>`).join('');
    fields.addEventListener('input', (e) => {
      const key = e.target.dataset.key;
      if (!key) return;
      this.params[key] = Number(e.target.value);
      this.scenario = 'custom';
      this.name = '自訂實驗';
      this.invalidate();
      this.syncFields();
    });

    for (const r of document.querySelectorAll('input[name="nl-predict"]')) {
      r.addEventListener('change', () => {
        this.prediction = r.value;
        this.renderResult();
      });
    }

    this.$('nl-start').addEventListener('click', () => (this.playing ? this.pause() : this.start()));
    this.$('nl-step').addEventListener('click', () => this.step());
    this.$('nl-reset').addEventListener('click', () => this.reset());
    this.$('nl-speed').addEventListener('change', (e) => { this.speed = Number(e.target.value); });

    this.$('nl-save').addEventListener('click', () => this.saveRun());
    this.$('nl-compare-btn').addEventListener('click', () => this.startCompare());
    this.$('nl-compare-end').addEventListener('click', () => this.endCompare());
    this.$('nl-compare-save').addEventListener('click', () => this.saveComparison());
    this.$('nl-export').addEventListener('click', () => downloadJSON(records.exportData(), 'neuronet-neuron-lab.json'));
    const file = this.$('nl-import-file');
    this.$('nl-import').addEventListener('click', () => file.click());
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      file.value = '';
      if (!f) return;
      try {
        records.importData(JSON.parse(await f.text()));
        this.renderRecords();
        this.notify(`已匯入 ${f.name}`);
      } catch (err) {
        this.notify(`匯入失敗：${err.message}`);
      }
    });

    this.$('nl-records').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const id = btn.dataset.id;
      if (btn.dataset.act === 'replay') this.replay(id);
      if (btn.dataset.act === 'delete') {
        records.deleteRun(id);
        this.renderRecords();
      }
    });
    this.$('nl-records').addEventListener('change', () => this.syncCompareButton());

    // 回看：暫停或播完後，把滑鼠移到膜電位曲線上，左右的狀態都會換成那個時間點
    attachScrub(this.$('nl-chart'), {
      hasData: () => !!this.result && !this.compare && this.time > 0,
      isPlaying: () => this.playing,
      onGrab: () => this.pause(),
      onScrub: (x) => { this.hover = Math.min(this.time, Math.max(0, x)); },
      onRelease: () => { this.hover = null; },
    });
    this.$('nl-comparisons').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const c = records.listComparisons().find((x) => x.id === btn.dataset.id);
      if (btn.dataset.act === 'open-cmp' && c) this.openCompare(c.a, c.b, c.note);
      if (btn.dataset.act === 'del-cmp') {
        records.deleteComparison(btn.dataset.id);
        this.renderRecords();
      }
    });
  }

  syncFields() {
    for (const f of FIELDS) {
      const input = this.$('nl-fields').querySelector(`[data-key="${f.key}"]`);
      input.value = this.params[f.key];
      this.$('nl-fields').querySelector(`[data-out="${f.key}"]`).textContent = `${this.params[f.key]} ${f.unit}`;
    }
    // 只有一次刺激時，間隔沒有意義
    this.$('nl-fields').querySelector('[data-key="interval"]').disabled = this.params.count <= 1;
    this.$('nl-title').textContent = this.name;
    for (const b of this.$('nl-presets').querySelectorAll('[data-preset]')) {
      const on = b.dataset.preset === this.scenario;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on);
    }
  }

  setPreset(id) {
    const p = PRESETS.find((x) => x.id === id) ?? PRESETS[0];
    this.scenario = p.id;
    this.name = p.name;
    this.params = { ...p.params };
    this.invalidate();
    this.syncFields();
  }

  // 參數改變：清除舊結果與預測，回到開始前
  invalidate() {
    this.hover = null;
    this.result = null;
    this.time = 0;
    this.playing = false;
    this.prediction = null;
    for (const r of document.querySelectorAll('input[name="nl-predict"]')) r.checked = false;
    this.renderResult();
  }

  // ---------- 播放控制 ----------
  ensureResult() {
    if (!this.result) this.result = simulate(this.params);
    return this.result;
  }

  get end() {
    return this.result ? this.result.trace.t[this.result.trace.t.length - 1] : 0;
  }

  start() {
    this.hover = null;
    this.ensureResult();
    if (this.time >= this.end) this.time = 0;
    this.playing = true;
  }

  pause() {
    this.playing = false;
  }

  step() {
    this.hover = null;
    this.ensureResult();
    this.playing = false;
    this.time = Math.min(this.end, Math.round((this.time + STEP_MS) * 1000) / 1000);
    if (this.time >= this.end) this.renderResult();
  }

  reset() {
    this.hover = null;
    this.playing = false;
    this.time = 0;
    this.renderResult();
  }

  tick(realDt) {
    if (this.playing && this.result) {
      this.time += realDt * MS_PER_SECOND * this.speed;
      if (this.time >= this.end) {
        this.time = this.end;
        this.playing = false;
        this.renderResult();
      }
    }
    this.render();
  }

  // ---------- 畫面更新 ----------
  // 畫面要顯示的時間：回看中就用回看的時間點
  get viewTime() {
    return this.hover ?? this.time;
  }

  index() {
    if (!this.result) return -1;
    const tr = this.result.trace;
    return Math.min(tr.v.length - 1, Math.max(0, Math.round(this.viewTime / tr.dt)));
  }

  render() {
    const startBtn = this.$('nl-start');
    const label = this.playing ? '⏸ 暫停' : this.result && this.time > 0 && this.time < this.end ? '▶ 繼續' : '▶ 開始';
    if (startBtn.textContent !== label) startBtn.textContent = label;

    const trace = this.result?.trace ?? null;
    this.view.update(trace, this.viewTime);

    const i = this.index();
    const v = i >= 0 ? trace.v[i] : V_REST;
    const stageKey = i >= 0 ? trace.stage[i] : 'rest';
    const st = STAGES[stageKey];
    setText(this.$('nl-stage-name'), st.name);
    setText(this.$('nl-stage-en'), st.en);
    setText(this.$('nl-stage-text'), st.text);
    this.$('nl-stage-card').dataset.stage = stageKey;
    setText(this.$('nl-v'), `${mv(v)} mV`);
    const stim = trace && trace.I[i] > 0 ? '・正在刺激' : '';
    setText(this.$('nl-time'), this.hover != null
      ? `回看 ${this.hover.toFixed(2)} ms${stim}（移開曲線或按開始回到目前）`
      : `模擬時間 ${this.time.toFixed(2)} ms${stim}`);
    this.$('nl-time').classList.toggle('scrubbing', this.hover != null);

    // 離子通道
    const m = i >= 0 ? trace.m[i] : 0.05;
    const h = i >= 0 ? trace.h[i] : 0.6;
    const n = i >= 0 ? trace.n[i] : 0.32;
    const naOpen = Math.min(1, (m ** 3 * h) / 0.35);
    const naInact = 1 - h;
    const kOpen = Math.min(1, n ** 4 / 0.35);
    bar(this.$('nl-na-open'), naOpen);
    bar(this.$('nl-na-inact'), naInact);
    bar(this.$('nl-k-open'), kOpen);
    setText(this.$('nl-na-text'), naOpen > 0.25 ? '大量開啟：Na⁺ 湧入細胞'
      : naOpen > 0.004 ? '開始打開：Na⁺ 流入細胞'
        : h < 0.3 ? '失活：暫時無法再打開' : '關閉，可以被活化');
    setText(this.$('nl-k-text'), kOpen > 0.25 ? '開啟：K⁺ 流出細胞' : '大多關閉');
    const ref = refractoryState(h, stageKey);
    const refText = {
      absolute: '絕對不反應期：再強的刺激也無法產生新的動作電位',
      relative: '相對不反應期：需要比平常更強的刺激',
      none: '可以產生動作電位',
    }[ref];
    setText(this.$('nl-refractory'), refText);
    this.$('nl-refractory').dataset.state = ref;

    this.drawChart();
  }

  drawChart() {
    const canvas = this.$('nl-chart');
    if (this.compare) {
      const ends = this.compare.results.map((r) => r.trace.t[r.trace.t.length - 1]);
      drawLineChart(canvas, {
        x: [0, Math.max(...ends)],
        y: [-90, 40],
        yTicks: [-90, -70, -50, -30, -10, 10, 30],
        xLabel: '時間 (ms)',
        hLines: [
          { y: THRESHOLD_HINT, color: '#F59E0B', label: '閾值 約 −57' },
          { y: V_REST, color: '#64748B', label: '靜止 −70' },
        ],
        series: this.compare.results.map((r, k) => ({
          t: r.trace.t, v: r.trace.v, color: COLORS[k], label: this.compare.runs[k].name, width: 2,
        })),
      });
      return;
    }
    const r = this.result;
    const end = r ? this.end : 40;
    drawLineChart(canvas, {
      x: [0, end],
      y: [-90, 40],
      yTicks: [-90, -70, -50, -30, -10, 10, 30],
      xLabel: '時間 (ms)',
      hLines: [
        { y: THRESHOLD_HINT, color: '#F59E0B', label: '閾值 約 −57' },
        { y: V_REST, color: '#64748B', label: '靜止 −70' },
      ],
      marks: (r?.pulses ?? []).map((p) => ({ x: p.t, width: p.dur, color: '#F59E0B' })),
      series: r ? [{ t: r.trace.t, v: r.trace.v, color: '#FDE68A', upTo: this.time }] : [],
      cursor: r ? this.time : null,
      hover: r && this.hover != null ? { x: this.hover, label: `${this.hover.toFixed(2)} ms・${mv(r.trace.v[this.index()])} mV` } : null,
    });
  }

  showPart(part) {
    const p = PARTS[part];
    this.$('nl-part').innerHTML = `<strong>${p.name}</strong> <span class="muted small">${p.en}</span><br>${p.text}`;
  }

  // 播放結束後顯示結果與預測對錯
  renderResult() {
    const box = this.$('nl-result');
    const preset = PRESETS.find((p) => p.id === this.scenario);
    const done = this.result && this.time >= this.end;
    const lines = [];
    if (!done) {
      lines.push(this.prediction
        ? `你猜：${this.prediction === 'yes' ? '會' : '不會'}產生動作電位。按「開始」看結果。`
        : '先在「先猜猜看」選會不會產生動作電位，再按「開始」。');
      if (preset) lines.push(`預期：${preset.expect}`);
    } else {
      const s = this.result.summary;
      if (s.spikes === 0) {
        lines.push(`沒有產生動作電位：膜電位最高只到 ${mv(s.maxV)} mV，沒有達到約 −57 mV 的閾值。`);
      } else if (s.pulses === 1) {
        lines.push(`產生 1 個動作電位，峰值 ${mv(s.peaks[0])} mV，之後過極化到 ${mv(s.minV)} mV。`);
      } else {
        lines.push(`${s.pulses} 次刺激，產生 ${s.spikes} 個動作電位（峰值 ${s.peaks.map(mv).join('、')} mV）。`);
        if (s.spikes < s.pulses) lines.push('有刺激落在不反應期內，沒辦法產生新的動作電位。');
        if (s.peaks.length > 1 && s.peaks[1] < s.peaks[0] - 3) lines.push('後面的動作電位比較小：落在相對不反應期，鈉通道還沒完全恢復。');
      }
      if (this.scenario === 'strong') lines.push('和「足夠刺激」比較：刺激加倍，峰值只差 1～3 mV（來自刺激電流本身），這就是全有全無律。');
      if (this.prediction) {
        const ok = (this.prediction === 'yes') === s.spikes > 0;
        lines.push(ok ? '✓ 你猜對了！' : '✗ 跟你猜的不一樣，看看曲線有沒有超過閾值。');
      }
    }
    box.replaceChildren(...lines.map((t) => {
      const p = document.createElement('p');
      p.textContent = t;
      return p;
    }));
    this.$('nl-save').disabled = !this.result;
  }

  // ---------- 實驗紀錄 ----------
  saveRun() {
    const r = this.ensureResult();
    const saved = records.addRun({
      name: this.name,
      scenario: this.scenario,
      params: { ...this.params },
      model: MODEL_VERSION,
      prediction: this.prediction ?? null,
      summary: r.summary,
    });
    this.notify(saved ? `已儲存「${this.name}」` : '儲存失敗（瀏覽器可能停用了儲存空間）');
    this.renderRecords();
  }

  replay(id) {
    const run = records.listRuns().find((r) => r.id === id);
    if (!run) return;
    if (run.model !== MODEL_VERSION) this.notify('這筆紀錄是用舊版模型存的，重播結果可能不同。');
    this.endCompare();
    this.scenario = run.scenario ?? 'custom';
    this.name = run.name;
    this.params = { ...run.params };
    this.invalidate();
    this.syncFields();
    this.start();
  }

  checkedIds() {
    return [...this.$('nl-records').querySelectorAll('input[type="checkbox"]:checked')].map((c) => c.value);
  }

  syncCompareButton() {
    this.$('nl-compare-btn').disabled = this.checkedIds().length !== 2;
  }

  startCompare() {
    const [a, b] = this.checkedIds();
    if (a && b) this.openCompare(a, b, '');
  }

  openCompare(a, b, note) {
    const runs = records.listRuns();
    const ra = runs.find((r) => r.id === a);
    const rb = runs.find((r) => r.id === b);
    if (!ra || !rb) return;
    this.compare = { runs: [ra, rb], results: [simulate(ra.params), simulate(rb.params)] };
    this.$('nl-compare').hidden = false;
    this.$('nl-compare-title').textContent = `疊圖比較：${ra.name} vs ${rb.name}`;
    this.$('nl-compare-note').value = note ?? '';
    const fmt = (r) => `${r.name}：${r.summary?.spikes ?? '?'} 個動作電位，最高 ${mv(r.summary?.maxV ?? 0)} mV`;
    this.$('nl-compare-summary').textContent = `${fmt(ra)}；${fmt(rb)}`;
  }

  endCompare() {
    this.compare = null;
    this.$('nl-compare').hidden = true;
  }

  saveComparison() {
    if (!this.compare) return;
    const [ra, rb] = this.compare.runs;
    const saved = records.addComparison(ra.id, rb.id, this.$('nl-compare-note').value);
    this.notify(saved ? '已儲存比較與觀察' : '儲存失敗');
    this.renderRecords();
  }

  renderRecords() {
    const runs = records.listRuns();
    const box = this.$('nl-records');
    if (!runs.length) {
      box.innerHTML = '<p class="muted small">還沒有紀錄。做完實驗後按「儲存本次實驗」。</p>';
    } else {
      const rows = runs.map((r) => {
        const p = r.params;
        const pred = r.prediction ? ((r.prediction === 'yes') === (r.summary?.spikes > 0) ? '✓' : '✗') : '—';
        const time = r.savedAt ? new Date(r.savedAt).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
        return `<tr>
          <td><input type="checkbox" value="${esc(r.id)}" aria-label="選取 ${esc(r.name)}"></td>
          <td>${esc(r.name)}</td>
          <td class="small">${p.amplitude} µA/cm²・${p.duration} ms・${p.count} 次${p.count > 1 ? `・間隔 ${p.interval} ms` : ''}</td>
          <td>${r.summary?.spikes ?? '?'} 個動作電位</td>
          <td>${pred}</td>
          <td class="small muted">${esc(time)}</td>
          <td class="actions"><button type="button" class="link-btn" data-act="replay" data-id="${esc(r.id)}">重播</button>
              <button type="button" class="link-btn danger-text" data-act="delete" data-id="${esc(r.id)}">刪除</button></td>
        </tr>`;
      }).join('');
      box.innerHTML = `<div class="table-scroll"><table class="records-table">
        <thead><tr><th></th><th>實驗</th><th>參數</th><th>結果</th><th>預測</th><th>時間</th><th></th></tr></thead>
        <tbody>${rows}</tbody></table></div>`;
    }
    this.syncCompareButton();

    const cmps = records.listComparisons();
    const byId = new Map(runs.map((r) => [r.id, r]));
    this.$('nl-comparisons').innerHTML = cmps.length
      ? `<h3 class="small muted">已儲存的比較</h3><ul class="cmp-list">${cmps.map((c) => `<li>
          <strong>${esc(byId.get(c.a)?.name ?? '?')} vs ${esc(byId.get(c.b)?.name ?? '?')}</strong>
          ${c.note ? `<span class="muted">— ${esc(c.note)}</span>` : ''}
          <button type="button" class="link-btn" data-act="open-cmp" data-id="${esc(c.id)}">開啟</button>
          <button type="button" class="link-btn danger-text" data-act="del-cmp" data-id="${esc(c.id)}">刪除</button></li>`).join('')}</ul>`
      : '';
  }
}

function setText(el, text) {
  if (el.textContent !== text) el.textContent = text;
}

function bar(el, frac) {
  el.style.width = `${Math.round(Math.min(1, Math.max(0, frac)) * 100)}%`;
}
