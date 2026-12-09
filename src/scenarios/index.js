// 情境登錄表：每個情境提供 build（建立網路）、actions（按鈕）、toggles（開關）、observe（觀察說明）
// toggles 的 get(sim, net, ctx) / set(sim, on, net, ctx) 可以讀寫網路與情境狀態

import knee from './kneeReflex.js';
import painGate from './painGate.js';
import learning from './learning.js';
import chronicPain from './chronicPain.js';
import fear from './fear.js';
import reward from './reward.js';
import epilepsy from './epilepsy.js';
import ms from './ms.js';
import parkinson from './parkinson.js';
import alzheimer from './alzheimer.js';

const blank = {
  id: 'blank',
  group: '自己動手',
  name: '空白畫布',
  summary: '自己動手：新增神經元、拉出興奮或抑制連線，再用「刺激」工具點神經元。',
  build() {
    return {};
  },
  observe() {
    return ['選「新增神經元」在畫布上點一下；選「連線」從一個神經元拖到另一個。'];
  },
};

export const SCENARIOS = [knee, painGate, learning, chronicPain, fear, reward, epilepsy, ms, parkinson, alzheimer, blank];

export function getScenario(id) {
  return SCENARIOS.find((s) => s.id === id) ?? null;
}

// 清空網路並載入情境，回傳情境執行時需要的 context
export function loadScenario(scenario, net, sim) {
  net.clear();
  const roles = scenario.build(net) ?? {};
  sim.plasticity = null;
  sim.inhibitionEnabled = true;
  sim.reset();
  const ctx = { roles, lastAction: null, state: {} };
  scenario.setup?.(sim, net, ctx);
  return ctx;
}
