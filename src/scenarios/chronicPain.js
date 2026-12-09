// 情境：慢性疼痛（中樞敏化 Central sensitization）
// 學習不一定是好事。受傷期間，疼痛和碰觸一再「一起發火」，
// 脊髓背角神經元和觸覺輸入的連結被赫布學習強化，最後輕輕碰也會痛（觸摸痛 allodynia）。

import { hebbian } from './learning.js';

const TOUCH_BASE = 7;

export default {
  id: 'chronicPain',
  group: '學習與記憶',
  name: '慢性疼痛（中樞敏化）',
  summary: '學習也會學壞：受傷期間疼痛與碰觸一再同時出現，觸覺連結被強化，最後輕輕碰也會痛。',

  build(net) {
    const touch = net.addNeuron({ label: '觸覺輸入（輕輕碰）', x: 160, y: 160 });
    const pain = net.addNeuron({ label: '痛覺輸入（受傷）', x: 160, y: 460 });
    const horn = net.addNeuron({ label: '脊髓背角神經元', x: 480, y: 310 });
    const brain = net.addNeuron({ label: '大腦：感到痛', x: 820, y: 310 });

    net.addSynapse(touch.id, horn.id, { type: 'E', weight: TOUCH_BASE, delay: 4 });
    net.addSynapse(pain.id, horn.id, { type: 'E', weight: 20, delay: 8 });
    net.addSynapse(horn.id, brain.id, { type: 'E', weight: 20, delay: 5 });
    return { touch: touch.id, pain: pain.id, horn: horn.id, brain: brain.id };
  },

  setup(sim) {
    sim.plasticity = hebbian();
  },

  actions: [
    {
      label: '受傷期間：疼痛＋碰觸',
      run(sim, net, ctx) {
        ctx.state.kind = 'injury';
        ctx.state.injuries = (ctx.state.injuries ?? 0) + 1;
        sim.stimulate(ctx.roles.touch, 30);
        sim.stimulate(ctx.roles.pain, 30);
      },
    },
    {
      label: '只是輕輕碰',
      run(sim, net, ctx) {
        ctx.state.kind = 'touch';
        sim.stimulate(ctx.roles.touch, 30);
      },
    },
    {
      label: '復健／減敏（一段時間沒有疼痛）',
      run(sim, net, ctx) {
        ctx.state.kind = 'rehab';
        const s = net.findSynapse(ctx.roles.touch, ctx.roles.horn);
        if (s) s.weight = Math.max(TOUCH_BASE, s.weight - 6);
      },
    },
  ],

  toggles: [
    {
      label: '突觸可塑性（赫布學習）',
      get: (sim) => sim.plasticity != null,
      set: (sim, on) => { sim.plasticity = on ? hebbian() : null; },
    },
  ],

  observe(sim, net, ctx) {
    const r = ctx.roles;
    const w = net.findSynapse(r.touch, r.horn)?.weight ?? 0;
    const lines = [`觸覺 → 背角神經元的連結強度：${w.toFixed(1)} mV（一開始 ${TOUCH_BASE}；到 15 左右，輕碰就會讓背角神經元發火）。`];
    if (ctx.lastAction == null) {
      lines.unshift('先按「只是輕輕碰」確認不會痛，再連按幾次「受傷期間」，最後再輕輕碰一次。');
      return lines;
    }
    const since = ctx.lastAction;
    const hurt = sim.spikesSince(since, r.brain).length > 0;
    const waited = sim.t - since > 25;
    if (ctx.state.kind === 'touch') {
      if (hurt && ctx.state.sensitizedAt == null) ctx.state.sensitizedAt = ctx.state.injuries ?? 0;
      lines.push(hurt
        ? '⚠ 只是輕輕碰，大腦卻收到痛覺訊號：這就是中樞敏化造成的「觸摸痛」。疼痛的原因已經不在傷口，而在神經系統本身。'
        : waited ? '輕輕碰不會痛：觸覺訊號太弱，背角神經元沒有發火。' : '觸覺訊號傳遞中……');
    } else if (ctx.state.kind === 'injury') {
      lines.push(`受傷第 ${ctx.state.injuries} 次：疼痛讓背角神經元發火，同時發火的觸覺連結被強化（線條變粗）。`);
    } else if (ctx.state.kind === 'rehab') {
      lines.push(w <= TOUCH_BASE ? '觸覺連結回到原本的強度：可塑性也能往回走。' : '觸覺連結慢慢減弱中，再多做幾次。');
    }
    if (!sim.plasticity) lines.push('可塑性已關閉：連結強度不會再改變。');
    return lines;
  },
};
