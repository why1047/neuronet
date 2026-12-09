// 情境：癲癇（抑制失效）
// 8 個興奮性神經元排成一圈，每個連到下一個與下下個；中間的抑制性中間神經元（GABA）
// 收集所有興奮性神經元的活動，活動太多時把大家一起壓低。
// 抑制正常：活動擴散一下就停止。關掉抑制：興奮沿著迴路一直繞圈，停不下來。

const COUNT = 8;

export default {
  id: 'epilepsy',
  group: '疾病（簡化模型）',
  name: '癲癇（抑制失效）',
  summary: '抑制性突觸像煞車。關掉抑制後，興奮在迴路中不斷循環、反覆放電，這是癲癇發作的簡化模型。',

  build(net) {
    const cx = 500, cy = 300, radius = 230;
    const ring = [];
    for (let i = 0; i < COUNT; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / COUNT;
      ring.push(net.addNeuron({
        label: `興奮 ${i + 1}`,
        x: Math.round(cx + radius * Math.cos(a)),
        y: Math.round(cy + radius * Math.sin(a)),
      }));
    }
    const inh = net.addNeuron({ label: '抑制性中間神經元', x: cx, y: cy });

    for (let i = 0; i < COUNT; i++) {
      const n = ring[i];
      net.addSynapse(n.id, ring[(i + 1) % COUNT].id, { type: 'E', weight: 9, delay: 3 });
      net.addSynapse(n.id, ring[(i + 2) % COUNT].id, { type: 'E', weight: 9, delay: 4 });
      net.addSynapse(n.id, inh.id, { type: 'E', weight: 6, delay: 2 });
      net.addSynapse(inh.id, n.id, { type: 'I', weight: 14, delay: 2 });
    }
    return { ring: ring.map((n) => n.id), inh: inh.id };
  },

  actions: [
    {
      label: '給予一次刺激',
      run(sim, net, ctx) {
        sim.stimulate(ctx.roles.ring[0], 30);
        sim.stimulate(ctx.roles.ring[1], 30);
      },
    },
  ],

  toggles: [
    {
      label: '抑制性突觸（GABA）',
      get: (sim) => sim.inhibitionEnabled,
      set: (sim, on) => { sim.inhibitionEnabled = on; },
    },
  ],

  observe(sim, net, ctx) {
    const r = ctx.roles;
    if (ctx.lastAction == null) {
      return [
        sim.inhibitionEnabled
          ? '先在抑制正常時按「給予一次刺激」，再關掉抑制性突觸比較看看。'
          : '抑制已關閉。按「給予一次刺激」看看會發生什麼。',
      ];
    }
    const since = ctx.lastAction;
    const ringSet = new Set(r.ring);
    const excit = sim.spikesSince(since).filter((s) => ringSet.has(s.id));
    const inh = sim.spikesSince(since, r.inh);
    const recent = excit.filter((s) => s.t > sim.t - 15).length;
    const lines = [];

    if (recent === 0 && sim.t - since > 20) {
      lines.push(excit.length
        ? `活動在 ${(excit[excit.length - 1].t - since).toFixed(0)} ms 後停止，網路恢復安靜。`
        : '這次刺激沒有擴散開來。');
      if (inh.length) lines.push(`抑制性神經元在 ${(inh[0].t - since).toFixed(1)} ms 發火，把所有興奮性神經元壓低，像踩了煞車。`);
    } else if (!sim.inhibitionEnabled && sim.t - since > 40) {
      lines.push(`⚠ 抑制失效：興奮沿著迴路一直繞圈，已經放電 ${excit.length} 次還停不下來。這就是癲癇發作時神經元異常、反覆放電的簡化模型。`);
      lines.push('按「重設」讓網路恢復安靜。');
    } else {
      lines.push('興奮正在沿著迴路擴散……');
    }
    return lines;
  },
};
