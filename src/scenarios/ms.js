// 情境：多發性硬化症（髓鞘受損）
// 運動指令從大腦沿著軸突一段一段傳到肌肉。髓鞘受損後，每一段傳得更慢、更弱，
// 有一段甚至單次訊號傳不過去，要連續、用力的指令（時間加成）才通得過：手腳無力、反應變慢。

import { burst, latency } from './helpers.js';

const SEGMENTS = 3;
const NORMAL = { weight: 20, delay: 3 };
// 受損後每一段的權重與延遲（第 2 段最嚴重）
const DAMAGED = [{ weight: 16, delay: 10 }, { weight: 13, delay: 12 }, { weight: 16, delay: 10 }];

function axonSynapses(net, ctx) {
  const ids = [ctx.roles.cortex, ...ctx.roles.segments, ctx.roles.motor];
  const list = [];
  for (let i = 1; i < ids.length - 1; i++) list.push(net.findSynapse(ids[i], ids[i + 1]));
  return list; // 軸突段之間的連線（段1→段2、段2→段3、段3→運動神經元）
}

function applyDamage(net, ctx, on) {
  axonSynapses(net, ctx).forEach((s, i) => {
    if (!s) return;
    const p = on ? DAMAGED[i] : NORMAL;
    s.weight = p.weight;
    s.delay = p.delay;
  });
  ctx.state.damaged = on;
}

export default {
  id: 'ms',
  group: '疾病（簡化模型）',
  name: '多發性硬化症（髓鞘受損）',
  summary: '髓鞘受損讓訊號傳得慢又弱，有時單次指令傳不到肌肉，要更用力才動得了。',

  build(net) {
    const cortex = net.addNeuron({ label: '運動皮質（下指令）', x: 90, y: 300 });
    const segments = [];
    for (let i = 0; i < SEGMENTS; i++) {
      segments.push(net.addNeuron({ label: `軸突段 ${i + 1}`, x: 260 + i * 160, y: i % 2 ? 380 : 220 }));
    }
    const motor = net.addNeuron({ label: '脊髓運動神經元', x: 740, y: 300 });
    const muscle = net.addNeuron({ label: '肌肉收縮', x: 910, y: 300 });
    const chain = [cortex, ...segments, motor, muscle];
    for (let i = 0; i < chain.length - 1; i++) net.addSynapse(chain[i].id, chain[i + 1].id, { type: 'E', ...NORMAL });
    return { cortex: cortex.id, segments: segments.map((n) => n.id), motor: motor.id, muscle: muscle.id };
  },

  setup(sim, net, ctx) {
    if (ctx) ctx.state.damaged = false;
  },

  actions: [
    {
      label: '下指令（一次）',
      run(sim, net, ctx) {
        ctx.state.kind = 'single';
        sim.stimulate(ctx.roles.cortex, 30);
      },
    },
    {
      label: '用力下指令（連續 3 次）',
      run(sim, net, ctx) {
        ctx.state.kind = 'burst';
        burst(sim, ctx.roles.cortex, 3, 3);
      },
    },
  ],

  toggles: [
    {
      label: '髓鞘受損',
      get: (sim, net, ctx) => !!ctx?.state.damaged,
      set: (sim, on, net, ctx) => applyDamage(net, ctx, on),
    },
  ],

  observe(sim, net, ctx) {
    const r = ctx.roles;
    if (ctx.lastAction == null) {
      return ['先按「下指令」看正常的速度，再打開「髓鞘受損」比較。'];
    }
    const since = ctx.lastAction;
    const lat = latency(sim, since, r.muscle);
    const waited = sim.t - since > (ctx.state.damaged ? 70 : 30);
    const lines = [];
    if (lat != null) {
      lines.push(`肌肉在 ${lat.toFixed(1)} ms 收縮${ctx.state.damaged ? '（正常約 15 ms，髓鞘受損後慢了很多）' : '（髓鞘完整，訊號跳躍傳導很快）'}。`);
      if (ctx.state.damaged && ctx.state.kind === 'burst') lines.push('連續指令讓訊號在受損的那一段累加（時間加成），才勉強通過：病人常說「要很用力才動得了」。');
    } else if (waited) {
      const stuck = r.segments.find((id) => sim.spikesSince(since, id).length === 0);
      lines.push(`⚠ 指令沒有傳到肌肉${stuck ? `，傳不到「${net.neurons.get(stuck)?.label}」` : ''}：受損的軸突段單次訊號不夠強。試試「用力下指令」。`);
    } else {
      lines.push('指令沿著軸突傳遞中……');
    }
    return lines;
  },
};
