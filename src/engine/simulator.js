// 模擬引擎：LIF 時間步進 ＋ 事件佇列
//
// 每個時間步 (DT = 0.1 ms)：
//   1. 取出所有已抵達的突觸事件，把 Δ 加到目標神經元的膜電位
//   2. 檢查是否達到閾值：達到就發火、重設、進入不反應期，
//      並為每條往外的突觸排入一個「現在 + 延遲」的事件
//   3. 沒發火的神經元漏電：V += DT/τ × (V_rest − V)
//
// 模擬時間與動畫時間分開：畫面只讀取引擎狀態，播放速度不影響計算結果。

import { EventQueue } from './eventQueue.js';
import { SPIKE_PEAK, V_MIN, V_MAX, resetNeuronState } from '../model/neuron.js';
import { synapseDelta } from '../model/synapse.js';

export const DT = 0.1;              // 時間步長 (ms)
export const HISTORY_MS = 160;      // 膜電位紀錄保留長度 (ms)
export const SPIKE_KEEP_MS = 1000;  // 發火紀錄保留長度 (ms)

export const LIMITS = {
  maxTime: 600000,   // 最長模擬時間 (ms)
  maxQueue: 20000,   // 佇列中最多同時存在的事件數
};

export class Simulator {
  constructor(network) {
    this.net = network;
    this.queue = new EventQueue();
    this.listeners = { spike: new Set(), halt: new Set() };
    this.inhibitionEnabled = true;  // 癲癇情境可關閉所有抑制性突觸
    this.plasticity = null;         // 學習情境掛上赫布學習規則
    this.reset();
  }

  on(event, fn) {
    this.listeners[event].add(fn);
    return () => this.listeners[event].delete(fn);
  }

  reset() {
    this.t = 0;
    this.acc = 0;
    this.queue.clear();
    this.spikes = [];       // [{ id, t }]
    this.totalSpikes = 0;
    this.history = new Map(); // id → { t: [], v: [] }
    this.halted = null;
    for (const n of this.net.neurons.values()) resetNeuronState(n);
  }

  // 對神經元施加外部刺激（例如使用者點擊）
  stimulate(id, amount = 30) {
    this.schedule({ target: id, delta: amount, time: this.t });
  }

  // 排入事件；synapse 有值時畫面會畫出沿著連線移動的光點
  schedule({ target, delta, time, synapse = null, emitted = time, inhibitory = false }) {
    if (this.halted) return;
    if (this.queue.size >= LIMITS.maxQueue) {
      this.halt('事件數量超過上限，已自動暫停（網路可能失控）。請按「重設」。');
      return;
    }
    this.queue.push({ target, delta, time, synapse, emitted, inhibitory });
  }

  // 前進 ms 毫秒的模擬時間（可以不是 DT 的整數倍，剩餘的累積到下次）
  advance(ms) {
    if (this.halted) return;
    this.acc += ms;
    while (this.acc >= DT - 1e-9 && !this.halted) {
      this.step();
      this.acc -= DT;
    }
  }

  step() {
    const t = Math.round((this.t + DT) * 1000) / 1000;
    this.t = t;

    // 1. 處理已抵達的事件
    while (this.queue.size && this.queue.peek().time <= t + 1e-9) {
      const ev = this.queue.pop();
      const n = this.net.neurons.get(ev.target);
      if (!n) continue;                                   // 神經元已被刪除
      if (ev.synapse != null && !this.net.synapses.has(ev.synapse)) continue; // 連線已被刪除
      if (ev.inhibitory && !this.inhibitionEnabled) continue;
      if (t < n.refractoryUntil) continue;                // 不反應期內不接受輸入
      n.V = clamp(n.V + ev.delta, V_MIN, V_MAX);
      if (this.plasticity && ev.synapse != null) this.plasticity.onDeliver?.(this, ev, n);
    }

    // 2. 發火判斷與 3. 漏電
    for (const n of this.net.neurons.values()) {
      let shown;
      if (t < n.refractoryUntil) {
        n.V = n.reset;
        shown = n.V;
      } else if (n.V >= n.threshold) {
        this.fire(n, t);
        shown = SPIKE_PEAK;
      } else {
        n.V += (DT / n.tau) * (n.rest - n.V);
        shown = n.V;
      }
      this.record(n.id, t, shown);
    }

    if (t >= LIMITS.maxTime) this.halt('已達最長模擬時間，請按「重設」。');
  }

  fire(n, t) {
    n.lastSpike = t;
    n.refractoryUntil = t + n.refractory;
    n.V = n.reset;
    this.spikes.push({ id: n.id, t });
    this.totalSpikes++;
    if (this.spikes.length > 4000 || this.spikes[0].t < t - SPIKE_KEEP_MS) {
      this.spikes = this.spikes.filter((s) => s.t >= t - SPIKE_KEEP_MS);
    }
    for (const s of this.net.outgoing(n.id)) {
      this.schedule({
        target: s.to,
        delta: synapseDelta(s),
        time: t + s.delay,
        synapse: s.id,
        emitted: t,
        inhibitory: s.type === 'I',
      });
    }
    this.plasticity?.onSpike?.(this, n, t);
    for (const fn of this.listeners.spike) fn(n, t);
  }

  record(id, t, v) {
    let h = this.history.get(id);
    if (!h) {
      h = { t: [], v: [] };
      this.history.set(id, h);
    }
    h.t.push(t);
    h.v.push(v);
    const max = Math.round(HISTORY_MS / DT);
    if (h.t.length > max + 200) {
      h.t.splice(0, h.t.length - max);
      h.v.splice(0, h.v.length - max);
    }
  }

  halt(reason) {
    if (this.halted) return;
    this.halted = reason;
    for (const fn of this.listeners.halt) fn(reason);
  }

  // 正在連線上傳遞的訊號（畫光點用）
  inFlight() {
    return this.queue.items().filter((ev) => ev.synapse != null);
  }

  /**
   * 回看用：重建時間點 tau 的畫面狀態（不改變模擬本身）。
   * 膜電位取自 history，發火時間取自 spikes，傳遞中的光點則由
   * 「tau 之前發火、還沒抵達下一個神經元」的訊號推回來。
   */
  viewAt(tau) {
    const V = new Map();
    const last = new Map();
    for (const [id, h] of this.history) {
      if (!h.t.length || tau < h.t[0]) continue;
      V.set(id, h.v[nearest(h.t, tau)]);
    }
    const flying = [];
    for (const sp of this.spikes) {
      if (sp.t > tau) break;
      last.set(sp.id, sp.t);
      for (const syn of this.net.outgoing(sp.id)) {
        if (sp.t + syn.delay > tau) {
          flying.push({ synapse: syn.id, emitted: sp.t, time: sp.t + syn.delay, inhibitory: syn.type === 'I' });
        }
      }
    }
    const since = (span) => this.spikes.filter((x) => x.t > tau - span && x.t <= tau);
    const span = Math.min(200, tau);
    const recent = span > 0 ? since(span) : [];
    const count = this.net.neurons.size;
    return {
      t: tau,
      V,
      last,
      flying,
      total: this.totalSpikes - this.spikes.filter((x) => x.t > tau).length,
      rate: count && span > 0 ? (recent.length / count) * (1000 / span) : 0,
      active: new Set(recent.filter((x) => this.net.neurons.has(x.id)).map((x) => x.id)).size,
    };
  }

  spikesSince(t0, id = null) {
    return this.spikes.filter((s) => s.t > t0 && (id == null || s.id === id));
  }

  // 最近 windowMs 內的平均發火率 (Hz / 每個神經元)
  meanRate(windowMs = 200) {
    const count = this.net.neurons.size;
    if (!count) return 0;
    const span = Math.min(windowMs, this.t);
    if (span <= 0) return 0;
    const n = this.spikes.filter((s) => s.t > this.t - span).length;
    return (n / count) * (1000 / span);
  }

  activeCount(windowMs = 200) {
    const ids = new Set();
    for (const s of this.spikes) if (s.t > this.t - windowMs && this.net.neurons.has(s.id)) ids.add(s.id);
    return ids.size;
  }
}

// 排序好的陣列中，最接近 x 的位置（找 ≤ x 的最後一筆）
function nearest(arr, x) {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (arr[mid] <= x) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}
