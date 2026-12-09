// 情境：帕金森氏症（多巴胺不足）——簡化模型
// 想動的時候，運動皮質的指令要通過基底核（紋狀體）才會被「放行」到視丘、再回到運動皮質執行。
// 黑質的多巴胺讓紋狀體更容易被啟動。多巴胺神經元退化後，單次指令過不了紋狀體：動作難以啟動、變慢。
// 真實的基底核有直接、間接路徑與多層抑制，這裡簡化成一條需要多巴胺幫忙的「放行」路徑。

import { burst, latency } from './helpers.js';

const DA_NORMAL = 9;
const DA_DEGENERATED = 2;

export default {
  id: 'parkinson',
  group: '疾病（簡化模型）',
  name: '帕金森氏症（多巴胺不足）',
  summary: '多巴胺幫紋狀體「放行」動作指令。黑質退化、多巴胺不足時，動作很難啟動，要反覆努力才動得了。',

  build(net) {
    const cortex = net.addNeuron({ label: '運動皮質（想動）', x: 140, y: 360 });
    const sn = net.addNeuron({ label: '黑質（多巴胺）', x: 420, y: 120 });
    const striatum = net.addNeuron({ label: '紋狀體（基底核）', x: 440, y: 360 });
    const thalamus = net.addNeuron({ label: '視丘', x: 690, y: 360 });
    const move = net.addNeuron({ label: '動作開始', x: 900, y: 360 });

    net.addSynapse(cortex.id, sn.id, { type: 'E', weight: 20, delay: 2 });
    net.addSynapse(cortex.id, striatum.id, { type: 'E', weight: 10, delay: 6 });
    net.addSynapse(sn.id, striatum.id, { type: 'E', weight: DA_NORMAL, delay: 3 });
    net.addSynapse(striatum.id, thalamus.id, { type: 'E', weight: 20, delay: 5 });
    net.addSynapse(thalamus.id, move.id, { type: 'E', weight: 20, delay: 5 });
    return { cortex: cortex.id, sn: sn.id, striatum: striatum.id, thalamus: thalamus.id, move: move.id };
  },

  actions: [
    {
      label: '想要動（一次指令）',
      run(sim, net, ctx) {
        ctx.state.kind = 'single';
        sim.stimulate(ctx.roles.cortex, 30);
      },
    },
    {
      label: '很努力想動（連續指令）',
      run(sim, net, ctx) {
        ctx.state.kind = 'burst';
        burst(sim, ctx.roles.cortex, 4, 3);
      },
    },
  ],

  toggles: [
    {
      label: '黑質多巴胺神經元退化',
      get: (sim, net, ctx) => (net?.findSynapse(ctx?.roles.sn, ctx?.roles.striatum)?.weight ?? DA_NORMAL) < DA_NORMAL,
      set: (sim, on, net, ctx) => {
        const s = net.findSynapse(ctx.roles.sn, ctx.roles.striatum);
        if (s) s.weight = on ? DA_DEGENERATED : DA_NORMAL;
      },
    },
  ],

  observe(sim, net, ctx) {
    const r = ctx.roles;
    const da = net.findSynapse(r.sn, r.striatum)?.weight ?? 0;
    const lines = [`多巴胺 → 紋狀體：${da} mV（正常 ${DA_NORMAL}）。`];
    if (ctx.lastAction == null) {
      lines.unshift('先按「想要動」看正常情況，再打開「多巴胺神經元退化」比較。');
      return lines;
    }
    const since = ctx.lastAction;
    const lat = latency(sim, since, r.move);
    const waited = sim.t - since > 40;
    if (lat != null) {
      lines.push(da < DA_NORMAL
        ? `動作在 ${lat.toFixed(1)} ms 開始：多巴胺不足時，要靠連續努力的指令累加才能通過紋狀體，所以動作慢、起步困難。`
        : `動作在 ${lat.toFixed(1)} ms 開始：皮質指令加上多巴胺的幫忙，紋狀體順利放行。`);
    } else if (waited) {
      lines.push('⚠ 想動但動不了：只有皮質指令、缺少多巴胺，紋狀體沒有達到閾值。試試「很努力想動」。');
    } else {
      lines.push('指令傳遞中……');
    }
    lines.push('真實的基底核比這複雜得多，這裡是簡化的教學模型。');
    return lines;
  },
};
