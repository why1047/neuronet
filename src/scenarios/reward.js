// 情境：獎勵迴路／成癮
// 腹側被蓋區（VTA）釋放多巴胺 → 伏隔核（NAc）→ 前額葉（愉悅感）、海馬迴（記住這件事）
// 自然獎勵：訊號適量、會自己平息。
// 成癮物質：多巴胺回收被阻斷，訊號在突觸停留很久、伏隔核連續發火；
//           每用一次，受體就減少一些（權重下降）→ 耐受性：平常的快樂不再足夠。

const NORMAL_WEIGHT = 18;
const MIN_WEIGHT = 6;

function rewardSynapse(net, ctx) {
  return net.findSynapse(ctx.roles.vta, ctx.roles.nac);
}

export default {
  id: 'reward',
  group: '成癮',
  name: '獎勵迴路／成癮',
  summary: '比較自然獎勵與成癮物質。成癮物質讓訊號過強、持續太久，之後受體變少，產生耐受性。',

  build(net) {
    const vta = net.addNeuron({ label: '腹側被蓋區（多巴胺）', x: 170, y: 310 });
    const nac = net.addNeuron({ label: '伏隔核', x: 480, y: 310 });
    const pfc = net.addNeuron({ label: '前額葉（愉悅感）', x: 810, y: 170 });
    const hip = net.addNeuron({ label: '海馬迴（記住這件事）', x: 810, y: 450 });

    net.addSynapse(vta.id, nac.id, { type: 'E', weight: NORMAL_WEIGHT, delay: 8 });
    net.addSynapse(nac.id, pfc.id, { type: 'E', weight: 18, delay: 8 });
    net.addSynapse(nac.id, hip.id, { type: 'E', weight: 18, delay: 10 });

    return { vta: vta.id, nac: nac.id, pfc: pfc.id, hip: hip.id };
  },

  actions: [
    {
      label: '自然獎勵（吃到喜歡的食物）',
      run(sim, net, ctx) {
        ctx.state.kind = 'natural';
        sim.stimulate(ctx.roles.vta, 30);
      },
    },
    {
      label: '成癮物質',
      run(sim, net, ctx) {
        ctx.state.kind = 'drug';
        ctx.state.doses = (ctx.state.doses ?? 0) + 1;
        const s = rewardSynapse(net, ctx);
        sim.stimulate(ctx.roles.vta, 30);
        if (!s) return;
        // 多巴胺回收被阻斷：在突觸間隙停留，連續刺激伏隔核
        const pulse = s.weight + 6;
        for (let k = 0; k < 6; k++) {
          const time = sim.t + s.delay + 3 + k * 5;
          sim.schedule({ target: s.to, delta: pulse, time, synapse: s.id, emitted: time - s.delay });
        }
        // 受體減少（耐受性）
        s.weight = Math.max(MIN_WEIGHT, s.weight - 3);
      },
    },
    {
      label: '停用一段時間（受體恢復）',
      run(sim, net, ctx) {
        ctx.state.kind = 'recover';
        const s = rewardSynapse(net, ctx);
        if (s) s.weight = Math.min(NORMAL_WEIGHT, s.weight + 3);
      },
    },
  ],

  observe(sim, net, ctx) {
    const r = ctx.roles;
    const s = rewardSynapse(net, ctx);
    const w = s ? s.weight : 0;
    const lines = [`腹側被蓋區 → 伏隔核 的突觸強度：${w.toFixed(0)} mV（正常是 ${NORMAL_WEIGHT}）。`];
    if (ctx.lastAction == null) {
      lines.unshift('先按「自然獎勵」，再按幾次「成癮物質」，最後再試一次「自然獎勵」。');
      return lines;
    }
    const since = ctx.lastAction;
    const nac = sim.spikesSince(since, r.nac).length;
    const pfc = sim.spikesSince(since, r.pfc).length;
    const waited = sim.t - since > 30;

    if (ctx.state.kind === 'natural') {
      if (nac > 0) lines.push(`自然獎勵：伏隔核發火 ${nac} 次，前額葉感到愉悅 ${pfc} 次。適量，而且會自己平息。`);
      else if (waited) lines.push('伏隔核沒有反應：受體變少了（耐受性），平常的快樂已經不夠。');
      else lines.push('多巴胺訊號傳遞中……');
    } else if (ctx.state.kind === 'drug') {
      lines.push(`成癮物質阻斷多巴胺回收：伏隔核連續發火 ${nac} 次，遠超過自然獎勵。每用一次，受體就減少一些。`);
    } else if (ctx.state.kind === 'recover') {
      lines.push(w >= NORMAL_WEIGHT ? '受體已恢復正常，自然獎勵又能帶來快樂。' : `受體正在慢慢恢復（${w.toFixed(0)} / ${NORMAL_WEIGHT}）。`);
    }
    return lines;
  },
};
