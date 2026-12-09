// 結構分析面板：樞紐神經元、回饋迴路、BFS 可到達、Dijkstra 最快路徑、出入度

import { summary, degrees, bfs, dijkstra } from '../analysis/graph.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class AnalysisPanel {
  constructor(root, { store, net }) {
    this.root = root;
    this.store = store;
    this.net = net;
    this.source = null;
    this.target = null;
    this.excitatoryOnly = true;
    store.on('network', () => this.render());
    store.on('params', () => this.render());

    root.addEventListener('change', (e) => {
      const k = e.target.dataset.k;
      if (k === 'source') this.source = Number(e.target.value);
      if (k === 'target') this.target = Number(e.target.value);
      if (k === 'exc') this.excitatoryOnly = e.target.checked;
      this.render();
    });
    root.addEventListener('click', (e) => {
      const act = e.target.closest('[data-hl]')?.dataset.hl;
      if (act) this.highlight(act);
    });
    this.render();
  }

  name(id) {
    return this.net.neurons.get(id)?.label ?? '?';
  }

  render() {
    // 保留下拉選單的選擇，若神經元已被刪除就改選第一個
    const ids = [...this.net.neurons.keys()];
    if (!ids.includes(this.source)) this.source = ids[0] ?? null;
    if (!ids.includes(this.target) || (this.target === this.source && ids.length > 1)) {
      this.target = ids.filter((id) => id !== this.source).pop() ?? null;
    }

    if (!ids.length) {
      this.root.innerHTML = '<h2>結構分析</h2><p class="muted">網路是空的。</p>';
      return;
    }

    const sum = summary(this.net);
    const deg = degrees(this.net);
    const opt = { excitatoryOnly: this.excitatoryOnly };
    this.reach = bfs(this.net, this.source, opt);
    this.path = this.source !== this.target ? dijkstra(this.net, this.source, this.target, opt) : null;
    this.cycle = sum.cycle;

    const options = (sel) => ids.map((id) => `<option value="${id}"${id === sel ? ' selected' : ''}>${esc(this.name(id))}</option>`).join('');
    const hubText = sum.hubs.ids.length ? `${sum.hubs.ids.map((id) => esc(this.name(id))).join('、')}（${sum.hubs.degree} 條）` : '—';
    const cycleText = this.cycle ? this.cycle.neurons.map((id) => esc(this.name(id))).join(' → ') : '無';
    const reachText = this.reach.reachable.length
      ? `${this.reach.reachable.map((id) => `${esc(this.name(id))}<small>（${this.reach.hops.get(id)} 步）</small>`).join('、')}`
      : '沒有可到達的神經元';
    let pathText = '請選不同的起點與終點';
    if (this.source !== this.target) {
      pathText = this.path
        ? `${this.path.neurons.map((id) => esc(this.name(id))).join(' → ')}，共 ${this.path.delay.toFixed(1)} ms`
        : '沒有路徑';
    }
    const rows = ids
      .map((id) => ({ id, ...deg.get(id) }))
      .sort((a, b) => b.in + b.out - (a.in + a.out))
      .map((d) => `<tr><td>${esc(this.name(d.id))}</td><td>${d.in}</td><td>${d.out}</td></tr>`)
      .join('');

    this.root.innerHTML = `<h2>結構分析</h2>
      <dl class="kv">
        <dt>神經元／突觸</dt><dd>${sum.neurons} ／ ${sum.synapses}</dd>
        <dt>興奮：抑制</dt><dd><span class="c-e">${sum.excitatory}</span> ： <span class="c-i">${sum.inhibitory}</span></dd>
        <dt>樞紐神經元</dt><dd>${hubText}</dd>
        <dt>孤立神經元</dt><dd>${sum.isolated.length ? sum.isolated.map((id) => esc(this.name(id))).join('、') : '無'}</dd>
        <dt>回饋迴路</dt><dd>${cycleText} ${this.cycle ? '<button type="button" class="link-btn" data-hl="cycle">標示</button>' : ''}</dd>
      </dl>

      <label class="check small"><input type="checkbox" data-k="exc"${this.excitatoryOnly ? ' checked' : ''}> 路徑只走興奮性突觸</label>

      <div class="algo">
        <div class="algo-head">BFS：從 <select data-k="source">${options(this.source)}</select> 出發可以到達</div>
        <p>${reachText} <button type="button" class="link-btn" data-hl="reach">標示</button></p>
      </div>

      <div class="algo">
        <div class="algo-head">Dijkstra：最快路徑到 <select data-k="target">${options(this.target)}</select></div>
        <p>${pathText} ${this.path ? '<button type="button" class="link-btn" data-hl="path">標示</button>' : ''}</p>
        <p class="muted small">以延遲為權重。最快的路徑不一定能傳到，還要看每一站有沒有達到閾值。</p>
      </div>

      <details class="deg">
        <summary>每個神經元的入度／出度</summary>
        <table><thead><tr><th>神經元</th><th>入度</th><th>出度</th></tr></thead><tbody>${rows}</tbody></table>
      </details>

      <button type="button" class="btn small" data-hl="clear">清除標示</button>`;
  }

  highlight(kind) {
    let hl = null;
    if (kind === 'cycle' && this.cycle) hl = { neurons: new Set(this.cycle.neurons), synapses: new Set(this.cycle.synapses) };
    if (kind === 'reach') hl = { neurons: new Set(this.reach.order), synapses: this.reach.synapses };
    if (kind === 'path' && this.path) hl = { neurons: new Set(this.path.neurons), synapses: new Set(this.path.synapses) };
    this.store.set({ highlight: hl }, 'highlight');
  }
}
