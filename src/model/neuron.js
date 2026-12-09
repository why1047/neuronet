// 神經元模型：Leaky Integrate-and-Fire（LIF）所需的參數與狀態

export const NEURON_DEFAULTS = {
  rest: -70,       // 靜止膜電位 (mV)
  threshold: -55,  // 發火閾值 (mV)
  reset: -75,      // 發火後的重設電位 (mV)
  tau: 10,         // 漏電時間常數 τ (ms)
  refractory: 2,   // 不反應期 (ms)
};

export const SPIKE_PEAK = 30;  // 圖表上顯示的動作電位峰值 (mV)
export const V_MIN = -90;      // 膜電位下限，避免抑制過頭
export const V_MAX = 60;

const PARAM_KEYS = Object.keys(NEURON_DEFAULTS);

export function createNeuron(id, props = {}) {
  const n = {
    id,
    x: props.x ?? 0,
    y: props.y ?? 0,
    label: props.label ?? `N${id}`,
  };
  for (const key of PARAM_KEYS) n[key] = props[key] ?? NEURON_DEFAULTS[key];
  resetNeuronState(n);
  return n;
}

// 清除動態狀態（膜電位、上次發火時間），參數不動
export function resetNeuronState(n) {
  n.V = n.rest;
  n.lastSpike = -Infinity;
  n.refractoryUntil = -Infinity;
}

export function serializeNeuron(n) {
  const out = { id: n.id, x: Math.round(n.x), y: Math.round(n.y), label: n.label };
  for (const key of PARAM_KEYS) out[key] = n[key];
  return out;
}
