// 情境：學習新知（赫布學習 Hebbian learning）
// 「一起發火的神經元，會連在一起。」
// 同時看課本（視覺）＋聽講解（聽覺）→ 海馬迴整合 → 大腦皮質形成長期記憶。
// 反覆複習時，被一起使用的突觸會變強（線條變粗），最後長期記憶神經元能被喚起。

import { WEIGHT_MAX } from '../model/synapse.js';

// 赫布學習規則（教學簡化版）
//  - 協同增強：訊號抵達時，若目標已被其他輸入明顯去極化，這條突觸 +coop
//  - 赫布增強：目標發火時，最近 window ms 內發過火的上游突觸 +hebb
export function hebbian({ coop = 0.6, coopThreshold = 10, hebb = 2, window = 25, max = 30 } = {}) {
  const cap = Math.min(max, WEIGHT_MAX);
  return {
    name: 'hebbian',
    onDeliver(sim, ev, post) {
      if (ev.inhibitory) return;
      const s = sim.net.synapses.get(ev.synapse);
      if (s && post.V - post.rest >= coopThreshold) s.weight = Math.min(cap, s.weight + coop);
    },
    onSpike(sim, post, t) {
      for (const s of sim.net.incoming(post.id)) {
        if (s.type !== 'E') continue;
        const pre = sim.net.neurons.get(s.from);
        if (pre && t - pre.lastSpike <= window) s.weight = Math.min(cap, s.weight + hebb);
      }
    },
  };
}

export default {
  id: 'learning',
  group: '學習與記憶',
  name: '學習新知',
  summary: '赫布學習：「一起發火的神經元會連在一起」。反覆複習會讓用到的突觸變強，最後形成長期記憶。',

  build(net) {
    const visual = net.addNeuron({ label: '視覺輸入（看課本）', x: 170, y: 170 });
    const audio = net.addNeuron({ label: '聽覺輸入（聽講解）', x: 170, y: 450 });
    const hippo = net.addNeuron({ label: '海馬迴', x: 480, y: 310 });
    const memory = net.addNeuron({ label: '長期記憶（大腦皮質）', x: 820, y: 310 });

    net.addSynapse(visual.id, hippo.id, { type: 'E', weight: 12, delay: 5 });
    net.addSynapse(audio.id, hippo.id, { type: 'E', weight: 12, delay: 5 });
    net.addSynapse(hippo.id, memory.id, { type: 'E', weight: 7, delay: 5 });
    net.addSynapse(visual.id, memory.id, { type: 'E', weight: 7, delay: 12 });

    return { visual: visual.id, audio: audio.id, hippo: hippo.id, memory: memory.id };
  },

  setup(sim) {
    sim.plasticity = hebbian();
  },

  actions: [
    {
      label: '複習一次（看＋聽）',
      run(sim, net, ctx) {
        ctx.state.reps = (ctx.state.reps ?? 0) + 1;
        ctx.state.kind = 'both';
        sim.stimulate(ctx.roles.visual, 30);
        sim.stimulate(ctx.roles.audio, 30);
      },
    },
    {
      label: '只看課本',
      run(sim, net, ctx) {
        ctx.state.kind = 'visual';
        sim.stimulate(ctx.roles.visual, 30);
      },
    },
  ],

  toggles: [
    {
      label: '赫布學習',
      get: (sim) => sim.plasticity != null,
      set: (sim, on) => { sim.plasticity = on ? hebbian() : null; },
    },
  ],

  observe(sim, net, ctx) {
    const r = ctx.roles;
    const reps = ctx.state.reps ?? 0;
    const w = (from, to) => net.findSynapse(from, to)?.weight;
    const fmt = (v) => (v == null ? '—' : v.toFixed(1));
    const lines = [
      `已複習 ${reps} 次。海馬迴 → 長期記憶：${fmt(w(r.hippo, r.memory))} mV；視覺 → 長期記憶：${fmt(w(r.visual, r.memory))} mV。`,
    ];
    if (ctx.lastAction == null) {
      lines.unshift('按「複習一次」，觀察線條怎麼越來越粗。');
      return lines;
    }
    const recalled = sim.spikesSince(ctx.lastAction, r.memory).length > 0;
    if (recalled && ctx.state.formedAt == null) ctx.state.formedAt = reps;

    if (ctx.state.kind === 'visual') {
      lines.push(recalled
        ? '只看課本就喚起了長期記憶：這就是「聯想」，一個線索就能想起整件事。'
        : (sim.t - ctx.lastAction > 30 ? '只有視覺線索還不夠，記憶還沒被喚起，再多複習幾次。' : '訊號傳遞中……'));
    } else if (ctx.state.formedAt != null) {
      lines.push(`長期記憶在第 ${ctx.state.formedAt} 次複習時形成！之後每次複習都能穩定喚起。`);
    } else if (sim.t - ctx.lastAction > 30) {
      lines.push('長期記憶神經元還沒發火：突觸正在一點一點變強。');
    }
    if (!sim.plasticity) lines.push('赫布學習已關閉：權重不會再改變。');
    return lines;
  },
};
