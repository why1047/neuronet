// 突觸模型：神經傳遞物質的釋放、受體結合與再回收（教學簡化版）
//
//   突觸前每次動作電位：濃度 C 瞬間增加（釋放量）
//   清除：dC/dt = 外漏 − (k_再回收 + k_分解) × C
//   受體：配體量 L = 敏感度 × C ＋ 藥物（致效劑）
//         平衡佔有率 O* = (1 − 被阻斷比例) × L / (L + K)，O 以 3 ms 時間常數趨近 O*
//   突觸後反應 = O × 100%；興奮性傳遞物質讓突觸後放電增加，抑制性讓它減少
//
// 所有數值都是任意教學單位，不是真實濃度或臨床數據。

export const SYN_MODEL_VERSION = 'synapse-1.0';
export const DURATION = 1000;  // 每次模擬 1 秒
const DT = 0.5;                // ms
const K_HALF = 60;             // 受體半飽和的配體量
const TAU_BIND = 3;            // 受體結合時間常數 (ms)
const TAU_POST = 40;           // 突觸後放電頻率的平滑時間常數 (ms)
export const RELEASE_SCALE = 100 / 60; // 預設釋放量 60 → 濃度峰值 100

export const BASE = { release: 60, reuptake: 70, receptor: 80, rate: 5 };

// 某個傳遞物質的基準滑桿（抑制性中間神經元通常放電較快，預設 20 Hz）
export function baseFor(transmitter) {
  return { ...BASE, rate: TRANSMITTERS[transmitter]?.rate ?? BASE.rate };
}

export const TRANSMITTERS = {
  dopamine: { name: '多巴胺', en: 'Dopamine', sign: 1, role: '獎賞、動機', post: '伏隔核神經元' },
  serotonin: { name: '血清素', en: 'Serotonin', sign: 1, role: '情緒、睡眠、食慾的調節', post: '情緒相關神經元' },
  gaba: { name: 'GABA', en: 'γ-Aminobutyric acid', sign: -1, role: '大腦主要的抑制性傳遞物質', post: '被抑制的神經元', rate: 20 },
  glutamate: { name: '麩胺酸', en: 'Glutamate', sign: 1, role: '大腦主要的興奮性傳遞物質', post: '興奮性神經元' },
  acetylcholine: { name: '乙醯膽鹼', en: 'Acetylcholine', sign: 1, role: '注意力、學習、肌肉收縮', post: '帶菸鹼型受體的神經元' },
  adenosine: { name: '腺苷', en: 'Adenosine', sign: -1, role: '清醒越久累積越多，讓人想睡', post: '維持清醒的神經元', rate: 20 },
};

// 依滑桿與情境計算實際使用的參數；dose = 藥物作用強度 0～1
export function effective(sliders, scenario, dose = 1) {
  const m = scenario?.mods ?? {};
  const scale = (x, mul) => x * (1 + ((mul ?? 1) - 1) * dose);
  return {
    transmitter: scenario?.transmitter ?? 'dopamine',
    release: scale(sliders.release, m.releaseMul),
    reuptake: scale(sliders.reuptake, m.reuptakeMul),
    receptor: scale(sliders.receptor, m.receptorMul),
    rate: sliders.rate,
    efflux: (m.efflux ?? 0) * dose,
    agonist: (m.agonist ?? 0) * dose,
    block: Math.min(0.95, (m.block ?? 0) * dose),
  };
}

export function simulateSynapse(eff) {
  const tr = TRANSMITTERS[eff.transmitter];
  const kU = eff.reuptake * 0.0007;
  const kD = 0.002;
  const sens = eff.receptor / 80;
  const interval = 1000 / Math.max(0.5, eff.rate);
  const spikes = [];
  for (let s = 20; s < DURATION; s += interval) spikes.push(Math.round(s * 10) / 10);

  // 突觸後神經元的放電：興奮性突觸從 2 Hz 往上加；抑制性突觸沒有抑制時 30 Hz，受體反應越大放電越少
  const postOf = (R) => (tr.sign > 0 ? 2 + 0.6 * R : 30 * Math.exp(-R / 12));

  let C = 0;
  let O = 0;
  let F = postOf(0);
  let next = 0;
  const steps = Math.round(DURATION / DT);
  const t = new Float32Array(steps + 1);
  const conc = new Float32Array(steps + 1);
  const occ = new Float32Array(steps + 1);
  const occAg = new Float32Array(steps + 1);
  const resp = new Float32Array(steps + 1);
  const fire = new Float32Array(steps + 1);

  for (let k = 0; k <= steps; k++) {
    const time = k * DT;
    while (next < spikes.length && spikes[next] <= time + 1e-9) {
      C += eff.release * RELEASE_SCALE;
      next++;
    }
    const L = sens * C + eff.agonist;
    const Oeq = (1 - eff.block) * (L / (L + K_HALF));
    O += (DT / TAU_BIND) * (Oeq - O);
    const R = O * 100;
    F += (DT / TAU_POST) * (postOf(R) - F);

    t[k] = time;
    conc[k] = C;
    occ[k] = O;
    occAg[k] = L > 0 ? O * (eff.agonist / L) : 0;
    resp[k] = R;
    fire[k] = F;

    C += DT * (eff.efflux - (kU + kD) * C);
    if (C < 0) C = 0;
  }

  return { eff, spikes, dt: DT, t, conc, occ, occAg, resp, fire, kU, kD, summary: summarize({ t, conc, resp, fire, spikes, interval }) };
}

function mean(arr) {
  let s = 0;
  for (const x of arr) s += x;
  return s / arr.length;
}

function summarize({ t, conc, resp, fire, spikes, interval }) {
  const peak = Math.max(...conc);
  // 第一次釋放後，濃度降到該次峰值 10% 需要多久（在下一次釋放之前）
  let clear = null;
  if (spikes.length) {
    const i0 = Math.round(spikes[0] / DT);
    const iEnd = Math.min(conc.length - 1, Math.round((spikes[0] + interval) / DT) - 1);
    const p0 = conc[i0];
    for (let i = i0; i <= iEnd; i++) {
      if (conc[i] <= p0 * 0.1) {
        clear = t[i] - spikes[0];
        break;
      }
    }
  }
  return {
    peak,
    meanConc: mean(conc),
    clear,                 // null = 下一次釋放前都沒清乾淨
    clearWindow: interval,
    meanResp: mean(resp),
    meanFire: mean(fire),
  };
}
