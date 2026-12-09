// 情境：疼痛閘門（Gate control theory）
// 撞到時痛覺神經（C 纖維，細、慢）把訊號送往大腦；
// 揉一揉時觸覺神經（Aβ 纖維，粗、快）啟動脊髓裡的抑制性中間神經元，把「閘門」關起來。
// 這就是撞到之後會下意識去揉的原因。

import { burst, latency } from './helpers.js';

export default {
  id: 'painGate',
  group: '反射與感覺',
  name: '疼痛閘門',
  summary: '揉一揉為什麼比較不痛？觸覺訊號啟動抑制性中間神經元，在脊髓把痛覺的閘門關起來。',

  build(net) {
    const touch = net.addNeuron({ label: '觸覺神經（粗、快）', x: 150, y: 160 });
    const pain = net.addNeuron({ label: '痛覺神經（細、慢）', x: 150, y: 460 });
    const inter = net.addNeuron({ label: '抑制性中間神經元', x: 470, y: 160 });
    const proj = net.addNeuron({ label: '脊髓投射神經元', x: 560, y: 400 });
    const brain = net.addNeuron({ label: '大腦：感到痛', x: 860, y: 400 });

    net.addSynapse(touch.id, inter.id, { type: 'E', weight: 28, delay: 2 });
    net.addSynapse(touch.id, proj.id, { type: 'E', weight: 4, delay: 2 });
    net.addSynapse(pain.id, proj.id, { type: 'E', weight: 12, delay: 12 });
    net.addSynapse(pain.id, inter.id, { type: 'I', weight: 8, delay: 12 });
    net.addSynapse(inter.id, proj.id, { type: 'I', weight: 22, delay: 2 });
    net.addSynapse(proj.id, brain.id, { type: 'E', weight: 20, delay: 5 });

    return { touch: touch.id, pain: pain.id, inter: inter.id, proj: proj.id, brain: brain.id };
  },

  actions: [
    {
      label: '撞到（痛覺訊號）',
      run(sim, net, ctx) {
        ctx.state.kind = 'pain';
        burst(sim, ctx.roles.pain, 4, 4);
      },
    },
    {
      label: '撞到＋揉一揉',
      run(sim, net, ctx) {
        ctx.state.kind = 'both';
        burst(sim, ctx.roles.pain, 4, 4);
        burst(sim, ctx.roles.touch, 8, 4);
      },
    },
    {
      label: '只揉一揉',
      run(sim, net, ctx) {
        ctx.state.kind = 'touch';
        burst(sim, ctx.roles.touch, 8, 4);
      },
    },
  ],

  observe(sim, net, ctx) {
    if (ctx.lastAction == null) return ['先按「撞到」，再按「撞到＋揉一揉」比較大腦收到幾次痛覺訊號。'];
    const r = ctx.roles;
    const since = ctx.lastAction;
    const pain = sim.spikesSince(since, r.brain).length;
    const waited = sim.t - since > 45;
    const lines = [];
    if (ctx.state.kind === 'pain') {
      lines.push(pain ? `大腦收到 ${pain} 次痛覺訊號（第一次在 ${latency(sim, since, r.brain).toFixed(0)} ms）：好痛！` : waited ? '這次的痛覺訊號不夠強。' : '痛覺訊號沿著細、慢的神經往脊髓走……');
    } else if (ctx.state.kind === 'both') {
      const inter = sim.spikesSince(since, r.inter).length;
      lines.push(`觸覺神經比較快，抑制性中間神經元先發火 ${inter} 次，把投射神經元壓低。`);
      if (waited) lines.push(pain ? `大腦只收到 ${pain} 次痛覺訊號，比只有撞到時少。` : '大腦一次痛覺訊號都沒收到：閘門被關上了，所以揉一揉就比較不痛。');
    } else {
      lines.push(waited ? (pain ? '只有觸覺也讓大腦覺得痛？試著調低「觸覺 → 投射神經元」的權重。' : '只有觸覺訊號：大腦不會覺得痛。') : '觸覺訊號傳遞中……');
    }
    return lines;
  },
};
