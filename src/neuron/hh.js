// 單一神經元模型：Hodgkin–Huxley（HH）方程式
//
// 為什麼這裡不用 LIF？單一神經元模式要看動作電位的「形狀」：
// 去極化、再極化、過極化，以及鈉、鉀離子通道的開關。HH 模型直接算出這些，
// 全有全無律與不反應期也會自然出現，不需要額外規定。
//
// 電位以「相對靜止電位的偏移 u」計算（Hodgkin & Huxley 1952 原始寫法），
// 顯示時加上 −70 mV，讓靜止膜電位落在教科書常用的 −70 mV。
// 這些數值是教學示例，不代表所有神經元。

export const MODEL_VERSION = 'HH-1.0';
export const V_REST = -70;
export const THRESHOLD_HINT = -57;  // 圖上的參考閾值（實際閾值由方程式算出，約 −57 mV）
const DT = 0.005;                   // 積分步長 (ms)
const SAMPLE_EVERY = 10;            // 每 0.05 ms 記錄一點
export const SAMPLE_DT = DT * SAMPLE_EVERY;

const G_NA = 120, G_K = 36, G_L = 0.3;      // mS/cm²
const E_NA = 115, E_K = -12;                // mV（相對靜止電位）
// 教學調整（讓數值接近課本的哺乳類神經元）：
//  NA_SHIFT：鈉通道活化曲線往右移 3 mV，閾值落在約 −57 mV
//  PHI：通道開關速度加快 2 倍（相當於提高溫度），動作電位約 1 ms 寬、絕對不反應期約 3 ms
const NA_SHIFT = 3;
const PHI = 2;

function rates(u) {
  const um = u - NA_SHIFT;
  const an = Math.abs(10 - u) < 1e-6 ? 0.1 : (0.01 * (10 - u)) / (Math.exp((10 - u) / 10) - 1);
  const bn = 0.125 * Math.exp(-u / 80);
  const am = Math.abs(25 - um) < 1e-6 ? 1 : (0.1 * (25 - um)) / (Math.exp((25 - um) / 10) - 1);
  const bm = 4 * Math.exp(-um / 18);
  const ah = 0.07 * Math.exp(-u / 20);
  const bh = 1 / (Math.exp((30 - u) / 10) + 1);
  return { an: an * PHI, bn: bn * PHI, am: am * PHI, bm: bm * PHI, ah: ah * PHI, bh: bh * PHI };
}

// 調整漏電反轉電位，讓 u = 0（−70 mV）剛好是靜止平衡點
const E_L = (() => {
  const r = rates(0);
  const m = r.am / (r.am + r.bm), h = r.ah / (r.ah + r.bh), n = r.an / (r.an + r.bn);
  const iNa = G_NA * m ** 3 * h * (0 - E_NA);
  const iK = G_K * n ** 4 * (0 - E_K);
  return (iNa + iK) / G_L;
})();

// 把使用者設定轉成刺激脈衝清單
export function buildPulses({ amplitude, duration, count = 1, interval = 10, start = 5 }) {
  const pulses = [];
  for (let i = 0; i < Math.max(1, count); i++) {
    pulses.push({ t: start + i * interval, dur: duration, amp: amplitude });
  }
  return pulses;
}

// 執行一次完整模擬，回傳每 0.05 ms 的取樣結果與摘要。
// 同樣的參數一定得到同樣的結果（沒有隨機性），所以存檔只需要保存參數。
export function simulate(params) {
  const pulses = buildPulses(params);
  const last = pulses[pulses.length - 1];
  const tEnd = Math.max(40, last.t + last.dur + 25);
  const steps = Math.round(tEnd / DT);

  let u = 0;
  let { an, bn, am, bm, ah, bh } = rates(0);
  let n = an / (an + bn);
  let m = am / (am + bm);
  let h = ah / (ah + bh);

  const t = [], v = [], I = [], gm = [], gh = [], gn = [];
  for (let k = 0; k <= steps; k++) {
    const time = k * DT;
    let stim = 0;
    for (const p of pulses) if (time >= p.t && time < p.t + p.dur) stim += p.amp;

    if (k % SAMPLE_EVERY === 0) {
      t.push(round(time, 3));
      v.push(u + V_REST);
      I.push(stim);
      gm.push(m);
      gh.push(h);
      gn.push(n);
    }

    const iNa = G_NA * m ** 3 * h * (u - E_NA);
    const iK = G_K * n ** 4 * (u - E_K);
    const iL = G_L * (u - E_L);
    u += DT * (stim - iNa - iK - iL);

    ({ an, bn, am, bm, ah, bh } = rates(u));
    // 指數歐拉法更新閘門變數（數值穩定）
    m = gate(m, am, bm);
    h = gate(h, ah, bh);
    n = gate(n, an, bn);
  }

  const trace = { t, v, I, m: gm, h: gh, n: gn, dt: SAMPLE_DT };
  trace.stage = classify(trace);
  return { params: { ...params }, pulses, trace, summary: summarize(trace, pulses) };
}

function gate(x, a, b) {
  const tau = 1 / (a + b);
  const inf = a / (a + b);
  return inf + (x - inf) * Math.exp(-DT / tau);
}

// 找出每個動作電位：上升越過 −20 mV 記一次
export function findSpikes(trace) {
  const spikes = [];
  const { v } = trace;
  let i = 1;
  while (i < v.length) {
    if (v[i - 1] < -20 && v[i] >= -20) {
      let peak = i;
      while (peak + 1 < v.length && v[peak + 1] >= v[peak]) peak++;
      spikes.push({ index: i, peakIndex: peak, peak: v[peak], time: trace.t[peak] });
      i = peak + 1;
    } else {
      i++;
    }
  }
  return spikes;
}

// 每個取樣點屬於哪個階段
export const STAGES = {
  rest: { name: '靜止狀態', en: 'Resting', text: '鈉、鉀通道大多關閉，膜內比膜外負，維持在約 −70 mV。' },
  local: { name: '局部去極化', en: 'Graded potential', text: '刺激讓膜電位上升，但還沒達到閾值，停止刺激後會慢慢回到靜止電位。' },
  depol: { name: '去極化', en: 'Depolarization', text: '達到閾值後，電壓門控鈉通道大量打開，鈉離子湧入細胞，膜電位快速上升。' },
  repol: { name: '再極化', en: 'Repolarization', text: '鈉通道失活關閉，鉀通道打開，鉀離子流出細胞，膜電位下降。' },
  hyper: { name: '過極化', en: 'Hyperpolarization', text: '鉀通道關得比較慢，鉀離子持續流出，膜電位暫時低於靜止電位。' },
  recover: { name: '回復', en: 'Recovery', text: '鉀通道逐漸關閉，鈉通道從失活恢復，膜電位回到靜止狀態。' },
};

function classify(trace) {
  const { v } = trace;
  const stage = new Array(v.length).fill('rest');
  const spikes = findSpikes(trace);

  // 局部去極化：高於靜止電位 1 mV 以上
  for (let i = 0; i < v.length; i++) if (v[i] > V_REST + 1) stage[i] = 'local';

  for (const s of spikes) {
    // 去極化起點：往回找到膜電位開始快速上升的位置（越過參考閾值）
    let start = s.index;
    while (start > 0 && v[start - 1] > THRESHOLD_HINT && v[start - 1] < v[start]) start--;
    for (let i = start; i <= s.peakIndex; i++) stage[i] = 'depol';
    // 再極化：峰值後下降到靜止電位
    let i = s.peakIndex + 1;
    while (i < v.length && v[i] > V_REST) stage[i++] = 'repol';
    // 過極化：低於靜止電位，直到最低點
    let min = i;
    while (min + 1 < v.length && v[min + 1] <= v[min]) min++;
    for (let k = i; k <= min && k < v.length; k++) stage[k] = 'hyper';
    // 回復：從最低點回到靜止電位附近
    let k = min + 1;
    while (k < v.length && v[k] < V_REST - 0.5) stage[k++] = 'recover';
  }
  return stage;
}

// 不反應期判斷：鈉通道失活程度（h 越小，越多鈉通道還不能再打開）
export function refractoryState(h, stage) {
  if (stage === 'depol' || stage === 'repol' || h < 0.2) return 'absolute';
  if (h < 0.45) return 'relative';
  return 'none';
}

function summarize(trace, pulses) {
  const spikes = findSpikes(trace);
  const minV = Math.min(...trace.v);
  return {
    pulses: pulses.length,
    spikes: spikes.length,
    peaks: spikes.map((s) => round(s.peak, 1)),
    maxV: round(Math.max(...trace.v), 1),
    minV: round(minV, 1),
    spikeTimes: spikes.map((s) => round(s.time, 2)),
  };
}

function round(x, d) {
  const f = 10 ** d;
  return Math.round(x * f) / f;
}

// 預設實驗（刺激電流單位 µA/cm²，脈衝寬度 0.5 ms；這個模型的閾值約 27 µA/cm²）
export const PRESETS = [
  {
    id: 'weak',
    name: '弱刺激',
    expect: '膜電位小幅上升，沒有達到閾值，之後回到靜止電位。',
    params: { amplitude: 15, duration: 0.5, count: 1, interval: 5 },
  },
  {
    id: 'enough',
    name: '足夠刺激',
    expect: '達到閾值，產生一個完整的動作電位。',
    params: { amplitude: 55, duration: 0.5, count: 1, interval: 5 },
  },
  {
    id: 'strong',
    name: '更強的刺激',
    expect: '刺激加倍，動作電位的高度幾乎一樣：全有全無律。',
    params: { amplitude: 110, duration: 0.5, count: 1, interval: 5 },
  },
  {
    id: 'repeat',
    name: '短間隔重複刺激',
    expect: '第二次刺激落在不反應期內，沒辦法再產生動作電位。',
    params: { amplitude: 55, duration: 0.5, count: 2, interval: 2.5 },
  },
];
