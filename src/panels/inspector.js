// 參數面板：點選神經元或突觸後，在這裡調整參數

const NEURON_FIELDS = [
  { key: 'rest', label: '靜止膜電位', min: -90, max: -50, step: 1, unit: 'mV' },
  { key: 'threshold', label: '發火閾值', min: -70, max: -30, step: 1, unit: 'mV' },
  { key: 'reset', label: '重設電位', min: -90, max: -55, step: 1, unit: 'mV' },
  { key: 'tau', label: '漏電時間常數 τ', min: 1, max: 50, step: 1, unit: 'ms' },
  { key: 'refractory', label: '不反應期', min: 0.5, max: 20, step: 0.5, unit: 'ms' },
];

const SYNAPSE_FIELDS = [
  { key: 'weight', label: '權重（每次訊號的膜電位變化）', min: 0, max: 40, step: 0.5, unit: 'mV' },
  { key: 'delay', label: '傳遞延遲', min: 0.5, max: 50, step: 0.5, unit: 'ms' },
];

function rangeField(f) {
  return `<label class="field">
    <span class="field-label">${f.label}</span>
    <span class="field-row">
      <input type="range" data-key="${f.key}" min="${f.min}" max="${f.max}" step="${f.step}">
      <output data-out="${f.key}"></output>
    </span>
  </label>`;
}

const show = (v, unit) => `${String(Math.round(v * 10) / 10).replace('-', '−')} ${unit}`;

export class Inspector {
  constructor(root, { store, net, sim, stimulate }) {
    this.root = root;
    this.store = store;
    this.net = net;
    this.sim = sim;
    this.stimulate = stimulate;
    this.live = null;
    store.on('selection', () => this.render());
    store.on('network', () => this.render());
    this.render();
  }

  current() {
    const sel = this.store.state.selection;
    if (!sel) return null;
    const obj = sel.kind === 'neuron' ? this.net.neurons.get(sel.id) : this.net.synapses.get(sel.id);
    return obj ? { kind: sel.kind, obj } : null;
  }

  render() {
    const cur = this.current();
    this.live = null;
    if (!cur) {
      this.root.innerHTML = `<h2>參數設定</h2>
        <p class="muted">點選畫布上的神經元或連線，就能在這裡調整參數。</p>`;
      return;
    }
    if (cur.kind === 'neuron') this.renderNeuron(cur.obj);
    else this.renderSynapse(cur.obj);
  }

  renderNeuron(n) {
    this.root.innerHTML = `<h2>神經元</h2>
      <label class="field"><span class="field-label">名稱</span><input type="text" data-key="label" maxlength="30"></label>
      <div class="live">
        <div class="big" data-live="v"></div>
        <div class="bar"><div data-live="bar"></div></div>
        <div class="muted small" data-live="hint"></div>
      </div>
      ${NEURON_FIELDS.map(rangeField).join('')}
      <div class="row">
        <button type="button" class="btn" data-act="stim">⚡ 刺激 +30 mV</button>
        <button type="button" class="btn danger" data-act="del">刪除</button>
      </div>`;
    this.root.querySelector('[data-key="label"]').value = n.label;
    this.bindFields(n, NEURON_FIELDS);

    this.root.querySelector('[data-key="label"]').addEventListener('input', (e) => {
      n.label = e.target.value.slice(0, 30) || `N${n.id}`;
      this.store.emit('params');
    });
    this.root.querySelector('[data-act="stim"]').addEventListener('click', () => this.stimulate(n.id));
    this.root.querySelector('[data-act="del"]').addEventListener('click', () => {
      this.net.removeNeuron(n.id);
      this.sim.queue.filter((ev) => this.net.neurons.has(ev.target));
      this.store.set({ selection: null });
      this.store.emit('network');
      this.store.emit('selection');
    });

    this.live = {
      v: this.root.querySelector('[data-live="v"]'),
      bar: this.root.querySelector('[data-live="bar"]'),
      hint: this.root.querySelector('[data-live="hint"]'),
      neuron: n,
    };
    this.tick();
  }

  renderSynapse(s) {
    const from = this.net.neurons.get(s.from);
    const to = this.net.neurons.get(s.to);
    this.root.innerHTML = `<h2>突觸</h2>
      <p class="path-line"><span data-txt="from"></span> → <span data-txt="to"></span></p>
      <label class="field"><span class="field-label">類型</span>
        <select data-key="type">
          <option value="E">興奮性（+）：提高目標膜電位</option>
          <option value="I">抑制性（−）：降低目標膜電位</option>
        </select>
      </label>
      ${SYNAPSE_FIELDS.map(rangeField).join('')}
      <div class="row">
        <button type="button" class="btn danger" data-act="del">刪除連線</button>
      </div>`;
    this.root.querySelector('[data-txt="from"]').textContent = from?.label ?? '?';
    this.root.querySelector('[data-txt="to"]').textContent = to?.label ?? '?';
    const typeSel = this.root.querySelector('[data-key="type"]');
    typeSel.value = s.type;
    typeSel.addEventListener('change', () => {
      s.type = typeSel.value === 'I' ? 'I' : 'E';
      this.store.emit('params');
    });
    this.bindFields(s, SYNAPSE_FIELDS);
    // 學習情境會自動改變權重，所以每一幀同步顯示
    this.live = {
      synapse: s,
      weightInput: this.root.querySelector('input[data-key="weight"]'),
      weightOut: this.root.querySelector('[data-out="weight"]'),
    };
    this.root.querySelector('[data-act="del"]').addEventListener('click', () => {
      this.net.removeSynapse(s.id);
      this.store.set({ selection: null });
      this.store.emit('network');
      this.store.emit('selection');
    });
  }

  bindFields(obj, fields) {
    for (const f of fields) {
      const input = this.root.querySelector(`input[data-key="${f.key}"]`);
      const out = this.root.querySelector(`[data-out="${f.key}"]`);
      input.value = obj[f.key];
      out.textContent = show(obj[f.key], f.unit);
      input.addEventListener('input', () => {
        let v = Number(input.value);
        // 閾值一定要高於靜止膜電位
        if (f.key === 'threshold' && v <= obj.rest) v = obj.rest + 1;
        if (f.key === 'rest' && v >= obj.threshold) v = obj.threshold - 1;
        obj[f.key] = v;
        input.value = v;
        out.textContent = show(v, f.unit);
        this.store.emit('params');
      });
    }
  }

  // 每一幀更新目前膜電位
  // view：回看時的過去狀態（sim.viewAt），null = 目前狀態
  tick(view = null) {
    const l = this.live;
    if (!l) return;
    if (l.synapse) {
      const text = show(l.synapse.weight, 'mV');
      if (l.weightOut.textContent !== text && document.activeElement !== l.weightInput) {
        l.weightOut.textContent = text;
        l.weightInput.value = l.synapse.weight;
      }
      return;
    }
    const n = l.neuron;
    const t = view ? view.t : this.sim.t;
    const lastSpike = view ? view.last.get(n.id) ?? -Infinity : n.lastSpike;
    const V = view ? view.V.get(n.id) ?? n.rest : n.V;
    const firing = t - lastSpike < 4 && t >= lastSpike;
    const text = firing ? '發火！' : show(V, 'mV');
    if (l.v.textContent !== text) l.v.textContent = text;
    const frac = Math.min(1, Math.max(0, (V - n.rest) / (n.threshold - n.rest)));
    l.bar.style.width = `${firing ? 100 : frac * 100}%`;
    const gap = n.threshold - V;
    l.hint.textContent = firing
      ? '達到閾值，產生動作電位'
      : V < n.rest - 1
        ? `被抑制（低於靜止膜電位 ${Math.round(n.rest - V)} mV）`
        : `距離閾值還差 ${Math.max(0, gap).toFixed(1)} mV`;
  }
}
