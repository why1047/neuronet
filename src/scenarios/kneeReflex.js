// 情境：膝跳反射
// 敲擊膝蓋 → 感覺神經元 → 伸肌運動神經元（收縮）
//                     └→ 中間神經元 ──抑制──→ 屈肌運動神經元（放鬆）
// 訊號另外傳到大腦，但比反射慢：反射不需要等大腦下令。

export default {
  id: 'knee',
  group: '反射與感覺',
  name: '膝跳反射',
  summary: '敲擊膝蓋時，伸肌收縮、屈肌同時被抑制。興奮與抑制一起運作，腿才會順利踢出。',

  build(net) {
    const sensory = net.addNeuron({ label: '感覺神經元', x: 160, y: 310 });
    const brain = net.addNeuron({ label: '大腦', x: 450, y: 120 });
    const inter = net.addNeuron({ label: '中間神經元', x: 450, y: 480 });
    const extensor = net.addNeuron({ label: '伸肌運動神經元', x: 790, y: 200 });
    const flexor = net.addNeuron({ label: '屈肌運動神經元', x: 790, y: 440 });

    net.addSynapse(sensory.id, extensor.id, { type: 'E', weight: 20, delay: 10 });
    net.addSynapse(sensory.id, inter.id, { type: 'E', weight: 20, delay: 6 });
    net.addSynapse(inter.id, flexor.id, { type: 'I', weight: 18, delay: 4 });
    net.addSynapse(sensory.id, brain.id, { type: 'E', weight: 20, delay: 15 });
    net.addSynapse(brain.id, extensor.id, { type: 'E', weight: 4, delay: 20 });

    return { sensory: sensory.id, brain: brain.id, inter: inter.id, extensor: extensor.id, flexor: flexor.id };
  },

  actions: [
    {
      label: '敲擊膝蓋',
      run(sim, net, ctx) {
        ctx.state.minFlexor = Infinity;
        sim.stimulate(ctx.roles.sensory, 30);
      },
    },
  ],

  observe(sim, net, ctx) {
    if (ctx.lastAction == null) return ['按「敲擊膝蓋」，或用「刺激」工具點「感覺神經元」。'];
    const r = ctx.roles;
    const since = ctx.lastAction;
    const lines = [];

    const ext = sim.spikesSince(since, r.extensor);
    lines.push(
      ext.length
        ? `伸肌運動神經元在 ${(ext[0].t - since).toFixed(1)} ms 發火 → 大腿前側肌肉收縮，小腿往前踢。`
        : '訊號正沿著感覺神經元往脊髓傳……'
    );

    const flexor = net.neurons.get(r.flexor);
    if (flexor) {
      ctx.state.minFlexor = Math.min(ctx.state.minFlexor ?? Infinity, flexor.V);
      if (ctx.state.minFlexor < flexor.rest - 1) {
        lines.push(`屈肌運動神經元被抑制到 ${ctx.state.minFlexor.toFixed(0).replace('-', '−')} mV → 後側肌肉放鬆，兩邊不會互相拉扯。`);
      }
    }

    const brain = sim.spikesSince(since, r.brain);
    if (brain.length) {
      lines.push(`大腦在 ${(brain[0].t - since).toFixed(1)} ms 才收到訊號：腿已經踢出去了，反射不必等大腦下令。`);
    }
    return lines;
  },
};
