// 突觸模型：有方向的連線，分為興奮性 (E) 與抑制性 (I)

export const SYNAPSE_DEFAULTS = {
  type: 'E',    // 'E' 興奮性：提高目標膜電位；'I' 抑制性：降低目標膜電位
  weight: 15,   // 一次訊號造成的膜電位變化量 (mV)
  delay: 10,    // 傳遞延遲 (ms)
};

export const WEIGHT_MIN = 0;
export const WEIGHT_MAX = 40;

export function createSynapse(id, from, to, props = {}) {
  return {
    id,
    from,
    to,
    type: props.type === 'I' ? 'I' : 'E',
    weight: props.weight ?? SYNAPSE_DEFAULTS.weight,
    delay: Math.max(0.1, props.delay ?? SYNAPSE_DEFAULTS.delay),
  };
}

// 這條突觸傳一次訊號會讓目標膜電位改變多少
export function synapseDelta(s) {
  return s.type === 'E' ? s.weight : -s.weight;
}

export function serializeSynapse(s) {
  return {
    id: s.id,
    from: s.from,
    to: s.to,
    type: s.type,
    weight: Math.round(s.weight * 100) / 100,
    delay: s.delay,
  };
}
