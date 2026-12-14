// NeuroNet 進入點：建立三個模式（單一神經元／突觸／網路），並啟動動畫迴圈

import { createStore } from './store.js';
import { Network } from './model/network.js';
import { Simulator } from './engine/simulator.js';
import { NetworkView } from './editor/render.js';
import { attachInteractions } from './editor/interactions.js';
import { Inspector } from './panels/inspector.js';
import { Monitor } from './panels/monitor.js';
import { AnalysisPanel } from './panels/analysis.js';
import { ScenarioPanel } from './panels/scenario.js';
import { SCENARIOS, getScenario, loadScenario } from './scenarios/index.js';
import { hebbian } from './scenarios/learning.js';
import { saveLocal, loadLocal, downloadJSON, readJSONFile, FORMAT_VERSION } from './utils/storage.js';
import { NeuronLab } from './neuron/panel.js';
import { SynapseLab } from './synapse/panel.js';
import { initModes } from './modes.js';
import { attachScrub } from './ui/chart.js';
import { WINDOW_MS } from './panels/monitor.js';

// 1× 速度時，真實世界 1 秒 = 模擬 20 ms（放慢 50 倍，肉眼才看得到訊號傳遞）
const BASE_MS_PER_SECOND = 20;

const $ = (sel) => document.querySelector(sel);

const store = createStore({
  tool: 'select',
  synapseType: 'E',
  selection: null,
  running: true,
  speed: 1,
  showWeights: true,
  highlight: null,
});
const net = new Network();
const sim = new Simulator(net);
let scrubTime = null; // 回看的時間點（網路模式）；null = 目前狀態

// ---------- 提示訊息 ----------
let toastTimer = null;
function notify(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

// ---------- 播放控制 ----------
function setRunning(running) {
  if (running && sim.halted) {
    notify('模擬已停止，請先按「重設」。');
    running = false;
  }
  store.set({ running }, 'running');
}

function stimulate(id) {
  if (sim.halted) {
    notify('模擬已停止，請先按「重設」。');
    return;
  }
  sim.stimulate(id, 30);
  if (!store.state.running) setRunning(true);
}

sim.on('halt', (reason) => {
  setRunning(false);
  notify(reason);
});

// ---------- 情境 ----------
const app = {
  store, net, sim,
  scenario: SCENARIOS[0],
  ctx: null,

  loadScenario(id) {
    this.scenario = getScenario(id) ?? SCENARIOS[0];
    this.ctx = loadScenario(this.scenario, net, sim);
    store.set({ selection: null, highlight: null });
    store.emit('network');
    store.emit('selection');
    scenarioPanel.render();
    setRunning(true);
  },

  runAction(i) {
    const action = this.scenario.actions?.[i];
    if (!action) return;
    if (sim.halted) {
      notify('模擬已停止，請先按「重設」。');
      return;
    }
    this.ctx.lastAction = sim.t;
    action.run(sim, net, this.ctx);
    store.emit('network'); // 有些動作會改權重或移除神經元（例如阿茲海默症的退化）
    if (!store.state.running) setRunning(true);
  },

  setToggle(i, on) {
    this.scenario.toggles?.[i]?.set(sim, on, net, this.ctx);
    store.emit('params');
  },
};

// ---------- 建立畫面元件 ----------
const svg = $('#canvas');
const view = new NetworkView(svg, { store, net, sim });
attachInteractions(svg, { store, net, sim, view, notify, stimulate });
const inspector = new Inspector($('#inspector'), { store, net, sim, stimulate });
const monitor = new Monitor({
  vCanvas: $('#v-chart'),
  vTitle: $('#v-title'),
  rasterCanvas: $('#raster'),
  stats: { time: $('#stat-time'), total: $('#stat-total'), rate: $('#stat-rate'), active: $('#stat-active') },
}, { store, net, sim });
new AnalysisPanel($('#analysis'), { store, net });
const scenarioPanel = new ScenarioPanel({
  list: $('#scenario-list'),
  select: $('#sc-select'),
  title: $('#sc-title'),
  summary: $('#sc-summary'),
  actions: $('#sc-actions'),
  toggles: $('#sc-toggles'),
  observe: $('#sc-observe'),
}, app);

// ---------- 工具列 ----------
function syncTools() {
  for (const b of document.querySelectorAll('[data-tool]')) {
    const on = b.dataset.tool === store.state.tool;
    b.classList.toggle('active', on);
    b.setAttribute('aria-pressed', on);
  }
  svg.dataset.tool = store.state.tool;
}
document.querySelectorAll('[data-tool]').forEach((b) =>
  b.addEventListener('click', () => store.set({ tool: b.dataset.tool }, 'tool')));
store.on('tool', syncTools);

document.querySelectorAll('[data-syntype]').forEach((b) =>
  b.addEventListener('click', () => {
    store.set({ synapseType: b.dataset.syntype });
    document.querySelectorAll('[data-syntype]').forEach((x) => {
      x.classList.toggle('active', x === b);
      x.setAttribute('aria-pressed', x === b);
    });
    if (store.state.tool !== 'connect') store.set({ tool: 'connect' }, 'tool');
  }));

$('#show-weights').addEventListener('change', (e) => store.set({ showWeights: e.target.checked }, 'labels'));

const playBtn = $('#btn-play');
store.on('running', () => {
  if (store.state.running) scrubTime = null; // 繼續播放就結束回看
  playBtn.textContent = store.state.running ? '⏸ 暫停' : '▶ 播放';
  playBtn.setAttribute('aria-pressed', store.state.running);
});
playBtn.addEventListener('click', () => setRunning(!store.state.running));
$('#btn-step').addEventListener('click', () => {
  setRunning(false);
  scrubTime = null;
  sim.advance(1);
});
$('#btn-reset').addEventListener('click', () => {
  scrubTime = null;
  sim.reset();
  app.ctx.lastAction = null;
  store.emit('params');
  setRunning(true);
});
$('#btn-reload').addEventListener('click', () => app.loadScenario(app.scenario.id));
$('#speed').addEventListener('change', (e) => store.set({ speed: Number(e.target.value) }));

// ---------- 存檔 ----------
function snapshot() {
  return {
    app: 'NeuroNet',
    version: FORMAT_VERSION,
    savedAt: new Date().toISOString(),
    scenario: app.scenario.id,
    roles: app.ctx.roles,
    settings: { inhibitionEnabled: sim.inhibitionEnabled, plasticity: sim.plasticity?.name ?? null },
    network: net.toJSON(),
  };
}

function applySnapshot(data) {
  // 先在暫存網路試載入，確定沒問題才取代目前的網路
  const probe = new Network();
  probe.load(data.network);
  net.load(data.network);
  app.scenario = getScenario(data.scenario) ?? getScenario('blank');
  app.ctx = { roles: data.roles ?? {}, lastAction: null, state: {} };
  sim.inhibitionEnabled = data.settings?.inhibitionEnabled !== false;
  sim.plasticity = data.settings?.plasticity === 'hebbian' ? hebbian() : null;
  sim.reset();
  store.set({ selection: null, highlight: null });
  store.emit('network');
  store.emit('selection');
  scenarioPanel.render();
  setRunning(true);
}

$('#btn-save').addEventListener('click', () => {
  notify(saveLocal(snapshot()) ? '已儲存在這個瀏覽器。' : '儲存失敗（瀏覽器可能停用了儲存空間）。');
});
$('#btn-load').addEventListener('click', () => {
  const data = loadLocal();
  if (!data) return notify('這個瀏覽器裡還沒有存檔。');
  try {
    applySnapshot(data);
    notify('已讀取上次的存檔。');
  } catch (err) {
    notify(`讀取失敗：${err.message}`);
  }
});
$('#btn-export').addEventListener('click', () => {
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  downloadJSON(snapshot(), `neuronet-${stamp}.json`);
});
const fileInput = $('#file-import');
$('#btn-import').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  fileInput.value = '';
  if (!file) return;
  try {
    applySnapshot(await readJSONFile(file));
    notify(`已匯入 ${file.name}`);
  } catch (err) {
    notify(`匯入失敗：${err.message}`);
  }
});

// ---------- 單一神經元與突觸模式 ----------
const neuronLab = new NeuronLab({ notify });
const synapseLab = new SynapseLab({
  // 突觸情境的「到網路模式看……」按鈕
  goToNetwork(scenarioId) {
    modes.show('network');
    app.loadScenario(scenarioId);
  },
});

// ---------- 回看：暫停時把滑鼠移到膜電位曲線或發火時間圖上 ----------
// 網路、右側檢視器與統計數字都會換成那個時間點的樣子（最近 150 ms 內）。
store.on('network', () => { scrubTime = null; });
for (const canvas of [$('#v-chart'), $('#raster')]) {
  attachScrub(canvas, {
    hasData: () => sim.t > 0,
    isPlaying: () => store.state.running,
    onGrab: () => setRunning(false),
    onScrub: (x) => { scrubTime = Math.min(sim.t, Math.max(0, sim.t - WINDOW_MS, x)); },
    onRelease: () => { scrubTime = null; },
  });
}

// ---------- 動畫迴圈：只更新目前看得到的模式 ----------
let last = performance.now();
function frame(now) {
  const realDt = Math.min(now - last, 100) / 1000; // 分頁切走再回來時不要一次跳太多
  last = now;
  if (modes.current === 'network') {
    if (store.state.running) sim.advance(realDt * BASE_MS_PER_SECOND * store.state.speed);
    const past = scrubTime != null && !store.state.running ? sim.viewAt(scrubTime) : null;
    view.update(past);
    monitor.draw(past);
    inspector.tick(past);
    scenarioPanel.tick();
  } else if (modes.current === 'neuron') {
    neuronLab.tick(realDt);
  } else if (modes.current === 'synapse') {
    synapseLab.tick(realDt);
  }
  requestAnimationFrame(frame);
}

// ---------- 啟動 ----------
syncTools();
app.loadScenario('knee');
const modes = initModes();
requestAnimationFrame(frame);

// PWA：註冊 Service Worker（需要用 http/https 開啟，直接雙擊 html 檔不會啟用）
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
