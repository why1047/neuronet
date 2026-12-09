// 圖論分析：把神經網路當成有向圖

// 每個神經元的入度與出度
export function degrees(net) {
  const result = new Map();
  for (const id of net.neurons.keys()) {
    result.set(id, { in: net.in.get(id).size, out: net.out.get(id).size });
  }
  return result;
}

// 樞紐神經元：連線總數最多的神經元（可能同分多個）
export function hubs(net) {
  const deg = degrees(net);
  let best = 0;
  for (const d of deg.values()) best = Math.max(best, d.in + d.out);
  if (best === 0) return { ids: [], degree: 0 };
  const ids = [...deg].filter(([, d]) => d.in + d.out === best).map(([id]) => id);
  return { ids, degree: best };
}

// 沒有任何連線的神經元
export function isolated(net) {
  return [...degrees(net)].filter(([, d]) => d.in + d.out === 0).map(([id]) => id);
}

// BFS：從 start 出發，在連接結構上能到達哪些神經元，以及要經過幾條突觸
// excitatoryOnly：只沿興奮性突觸走（抑制性突觸不會把訊號往下傳）
export function bfs(net, start, { excitatoryOnly = false } = {}) {
  const hops = new Map([[start, 0]]);
  const order = [];
  const usedSynapses = new Set();
  const queue = [start];
  while (queue.length) {
    const id = queue.shift();
    order.push(id);
    for (const s of net.outgoing(id)) {
      if (excitatoryOnly && s.type !== 'E') continue;
      if (hops.has(s.to)) continue;
      hops.set(s.to, hops.get(id) + 1);
      usedSynapses.add(s.id);
      queue.push(s.to);
    }
  }
  return { order, hops, reachable: order.filter((id) => id !== start), synapses: usedSynapses };
}

// Dijkstra：以突觸延遲為權重，找出訊號最快抵達的路徑
// 注意：最短延遲路徑不代表訊號一定能傳到，還要看每一站是否達到閾值。
export function dijkstra(net, source, target, { excitatoryOnly = false } = {}) {
  const dist = new Map();
  const prev = new Map(); // neuronId → synapse
  const done = new Set();
  for (const id of net.neurons.keys()) dist.set(id, Infinity);
  dist.set(source, 0);

  while (done.size < net.neurons.size) {
    let u = null;
    let best = Infinity;
    for (const [id, d] of dist) {
      if (!done.has(id) && d < best) {
        best = d;
        u = id;
      }
    }
    if (u == null) break;
    done.add(u);
    if (u === target) break;
    for (const s of net.outgoing(u)) {
      if (excitatoryOnly && s.type !== 'E') continue;
      const nd = best + s.delay;
      if (nd < dist.get(s.to)) {
        dist.set(s.to, nd);
        prev.set(s.to, s);
      }
    }
  }

  if (!Number.isFinite(dist.get(target))) return null;
  const neurons = [target];
  const synapses = [];
  let cur = target;
  while (cur !== source) {
    const s = prev.get(cur);
    synapses.unshift(s.id);
    cur = s.from;
    neurons.unshift(cur);
  }
  return { delay: dist.get(target), neurons, synapses };
}

// DFS 找回饋迴路（有向環），找到第一個就回傳
export function findCycle(net) {
  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = new Map();
  const viaSynapse = new Map(); // neuronId → 走進來的突觸
  for (const id of net.neurons.keys()) color.set(id, WHITE);

  for (const start of net.neurons.keys()) {
    if (color.get(start) !== WHITE) continue;
    // 用迭代避免大型網路遞迴太深
    const stack = [{ id: start, edges: net.outgoing(start), i: 0 }];
    color.set(start, GRAY);
    while (stack.length) {
      const frame = stack[stack.length - 1];
      if (frame.i >= frame.edges.length) {
        color.set(frame.id, BLACK);
        stack.pop();
        continue;
      }
      const s = frame.edges[frame.i++];
      const c = color.get(s.to);
      if (c === WHITE) {
        color.set(s.to, GRAY);
        viaSynapse.set(s.to, s);
        stack.push({ id: s.to, edges: net.outgoing(s.to), i: 0 });
      } else if (c === GRAY) {
        // 找到回到堆疊中節點的邊 → 有環
        const neurons = [s.to];
        const synapses = [s.id];
        let cur = s.from;
        while (cur !== s.to) {
          neurons.unshift(cur);
          const via = viaSynapse.get(cur);
          synapses.unshift(via.id);
          cur = via.from;
        }
        neurons.unshift(s.to);
        return { neurons, synapses };
      }
    }
  }
  return null;
}

export function summary(net) {
  let excitatory = 0;
  let inhibitory = 0;
  for (const s of net.synapses.values()) (s.type === 'E' ? excitatory++ : inhibitory++);
  return {
    neurons: net.neurons.size,
    synapses: net.synapses.size,
    excitatory,
    inhibitory,
    hubs: hubs(net),
    isolated: isolated(net),
    cycle: findCycle(net),
  };
}
