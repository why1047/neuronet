// 情境：阿茲海默症（神經退化）——簡化模型
// 看到熟悉的臉 → 海馬迴 → 喚起記憶片段（名字、聲音、一起去過的地方）→ 至少兩個片段一起，才「想起來」。
// 每按一次「退化一步」，就有一部分突觸或神經元流失。一開始還有備援，後來就想不起來了。
// 真正的病因（類澱粉蛋白、tau 蛋白等）不在這個模型裡，這裡只示意「突觸與神經元流失」的後果。

const STEPS = [
  { text: '「一起去過的地方」這段記憶的突觸流失', apply: (net, r) => weaken(net, r.hippo, r.place, 4) },
  { text: '「聲音」這段記憶的突觸也流失了', apply: (net, r) => weaken(net, r.hippo, r.voice, 6) },
  { text: '「名字」這段記憶的突觸減弱', apply: (net, r) => weaken(net, r.hippo, r.name, 12) },
  { text: '海馬迴的神經元流失', apply: (net, r) => net.removeNeuron(r.hippo) },
];

function weaken(net, from, to, w) {
  const s = net.findSynapse(from, to);
  if (s) s.weight = w;
}

export default {
  id: 'alzheimer',
  group: '疾病（簡化模型）',
  name: '阿茲海默症（神經退化）',
  summary: '記憶靠很多片段一起被喚起。突觸與神經元一點一點流失，一開始還想得起來，後來就想不起來了。',

  build(net) {
    const face = net.addNeuron({ label: '看到熟悉的臉', x: 120, y: 310 });
    const hippo = net.addNeuron({ label: '海馬迴', x: 340, y: 310 });
    const name = net.addNeuron({ label: '記憶：名字', x: 620, y: 120 });
    const voice = net.addNeuron({ label: '記憶：聲音', x: 620, y: 310 });
    const place = net.addNeuron({ label: '記憶：一起去過的地方', x: 620, y: 500 });
    const recall = net.addNeuron({ label: '想起來了！', x: 880, y: 310 });

    net.addSynapse(face.id, hippo.id, { type: 'E', weight: 20, delay: 4 });
    for (const m of [name, voice, place]) {
      net.addSynapse(hippo.id, m.id, { type: 'E', weight: 20, delay: 5 });
      net.addSynapse(m.id, recall.id, { type: 'E', weight: 8, delay: 5 });
    }
    return { face: face.id, hippo: hippo.id, name: name.id, voice: voice.id, place: place.id, recall: recall.id };
  },

  actions: [
    {
      label: '看到熟悉的臉（回想）',
      run(sim, net, ctx) {
        ctx.state.kind = 'recall';
        sim.stimulate(ctx.roles.face, 30);
      },
    },
    {
      label: '神經退化一步',
      run(sim, net, ctx) {
        const step = ctx.state.step ?? 0;
        if (step >= STEPS.length) return;
        STEPS[step].apply(net, ctx.roles);
        sim.queue.filter((ev) => net.neurons.has(ev.target));
        ctx.state.step = step + 1;
        ctx.state.kind = 'degen';
      },
    },
  ],

  observe(sim, net, ctx) {
    const r = ctx.roles;
    const step = ctx.state.step ?? 0;
    const lines = [`退化程度：${step} / ${STEPS.length}${step ? `（最近一次：${STEPS[step - 1].text}）` : ''}`];
    if (ctx.lastAction == null || ctx.state.kind === 'degen') {
      lines.push(step === 0 ? '先按「看到熟悉的臉」，再一步一步按「神經退化一步」，每退化一次就回想一次。' : '按「看到熟悉的臉」看看還想不想得起來。');
      return lines;
    }
    const since = ctx.lastAction;
    if (sim.t - since < 25) {
      lines.push('回想中……');
      return lines;
    }
    const pieces = [r.name, r.voice, r.place].filter((id) => sim.spikesSince(since, id).length > 0).length;
    const recalled = sim.spikesSince(since, r.recall).length > 0;
    lines.push(recalled
      ? `想起來了：喚起 ${pieces} / 3 個記憶片段。${step > 0 ? '雖然有突觸流失，剩下的片段還夠用（大腦的備援）。' : ''}`
      : `⚠ 想不起來：只喚起 ${pieces} / 3 個記憶片段，不足以拼回完整的記憶。`);
    lines.push('病因（類澱粉蛋白、tau 蛋白等）不在模型內，這裡只示意突觸與神經元流失的後果。');
    return lines;
  },
};
