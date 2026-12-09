// 情境共用的小工具

// 連續刺激：從現在開始，每隔 interval ms 刺激一次，共 count 次
export function burst(sim, id, count, interval, amount = 30) {
  for (let k = 0; k < count; k++) {
    sim.schedule({ target: id, delta: amount, time: sim.t + k * interval });
  }
}

// 從某個時間點之後，某個神經元發火幾次
export function firedSince(sim, since, id) {
  return sim.spikesSince(since, id);
}

// 第一次發火距離動作開始幾 ms（沒發火回傳 null）
export function latency(sim, since, id) {
  const s = sim.spikesSince(since, id);
  return s.length ? s[0].t - since : null;
}

export const ms = (v) => `${v.toFixed(1)} ms`;
