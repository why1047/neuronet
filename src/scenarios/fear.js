// 情境：恐懼制約（Fear conditioning）——恐懼症、創傷後壓力的簡化模型
// 原本中性的聲音和危險一起出現幾次之後，杏仁核學會「聽到聲音＝危險」，光聽到聲音就害怕。
// 「消除學習」不是把記憶擦掉，而是前額葉學會去抑制杏仁核；壓力大、前額葉功能下降時，恐懼可能又回來。

import { hebbian } from './learning.js';

export default {
  id: 'fear',
  group: '學習與記憶',
  name: '恐懼制約（恐懼症）',
  summary: '中性的聲音和危險一起出現幾次，光聽到聲音就會害怕；消除學習靠前額葉抑制杏仁核，記憶本身還在。',

  build(net) {
    const sound = net.addNeuron({ label: '聲音（原本中性）', x: 150, y: 170 });
    const danger = net.addNeuron({ label: '危險（例如被咬）', x: 150, y: 470 });
    const pfc = net.addNeuron({ label: '前額葉（安全學習）', x: 470, y: 90 });
    const amyg = net.addNeuron({ label: '杏仁核', x: 480, y: 360 });
    const fear = net.addNeuron({ label: '恐懼反應（心跳加快、僵住）', x: 820, y: 360 });

    net.addSynapse(sound.id, amyg.id, { type: 'E', weight: 7, delay: 6 });
    net.addSynapse(danger.id, amyg.id, { type: 'E', weight: 22, delay: 6 });
    net.addSynapse(amyg.id, fear.id, { type: 'E', weight: 20, delay: 6 });
    net.addSynapse(sound.id, pfc.id, { type: 'E', weight: 20, delay: 2 });
    net.addSynapse(pfc.id, amyg.id, { type: 'I', weight: 0, delay: 2 });
    return { sound: sound.id, danger: danger.id, pfc: pfc.id, amyg: amyg.id, fear: fear.id };
  },

  setup(sim) {
    sim.plasticity = hebbian();
  },

  actions: [
    {
      label: '聲音＋危險一起出現（制約）',
      run(sim, net, ctx) {
        ctx.state.kind = 'pair';
        ctx.state.pairs = (ctx.state.pairs ?? 0) + 1;
        sim.stimulate(ctx.roles.sound, 30);
        sim.stimulate(ctx.roles.danger, 30);
      },
    },
    {
      label: '只有聲音',
      run(sim, net, ctx) {
        ctx.state.kind = 'sound';
        sim.stimulate(ctx.roles.sound, 30);
      },
    },
    {
      label: '只有聲音、而且很安全（消除學習）',
      run(sim, net, ctx) {
        ctx.state.kind = 'extinction';
        ctx.state.safe = (ctx.state.safe ?? 0) + 1;
        const s = net.findSynapse(ctx.roles.pfc, ctx.roles.amyg);
        if (s) s.weight = Math.min(30, s.weight + 6);
        sim.stimulate(ctx.roles.sound, 30);
      },
    },
  ],

  toggles: [
    {
      label: '前額葉抑制（壓力大時會變弱）',
      get: (sim) => sim.inhibitionEnabled,
      set: (sim, on) => { sim.inhibitionEnabled = on; },
    },
  ],

  observe(sim, net, ctx) {
    const r = ctx.roles;
    const wSound = net.findSynapse(r.sound, r.amyg)?.weight ?? 0;
    const wPfc = net.findSynapse(r.pfc, r.amyg)?.weight ?? 0;
    const lines = [`聲音 → 杏仁核：${wSound.toFixed(1)} mV（恐懼記憶）；前額葉 → 杏仁核抑制：${wPfc.toFixed(0)} mV（安全記憶）。`];
    if (ctx.lastAction == null) {
      lines.unshift('先按「只有聲音」確認不會害怕，再按幾次「聲音＋危險」，然後再聽一次聲音。');
      return lines;
    }
    const since = ctx.lastAction;
    const afraid = sim.spikesSince(since, r.fear).length > 0;
    const waited = sim.t - since > 25;
    if (!waited && ctx.state.kind !== 'pair') {
      lines.push('聲音訊號傳遞中……');
    } else if (ctx.state.kind === 'pair') {
      lines.push(`第 ${ctx.state.pairs} 次一起出現：危險讓杏仁核發火，同時發火的「聲音 → 杏仁核」連結被強化。`);
    } else if (afraid) {
      lines.push(!sim.inhibitionEnabled && wPfc > 0
        ? '⚠ 壓力大、前額葉抑制變弱，恐懼又回來了：消除學習只是把恐懼壓住，記憶本身還在（恐懼復發）。'
        : '⚠ 光聽到聲音就引發恐懼反應：杏仁核已經把聲音和危險連在一起了。');
    } else {
      lines.push(wPfc > 0 && wSound >= 15
        ? `聽到聲音但不害怕了：前額葉在杏仁核之前送出抑制。注意「聲音 → 杏仁核」仍有 ${wSound.toFixed(0)} mV，恐懼記憶沒有被擦掉。`
        : '聽到聲音，沒有恐懼反應：聲音還是中性的。');
    }
    return lines;
  },
};
