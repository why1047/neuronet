// 編輯器互動：新增、拖曳、連線、刺激、刪除（滑鼠與觸控都能用）

import { VIEW, NODE_R } from './render.js';

export function attachInteractions(svg, { store, net, sim, view, notify, stimulate }) {
  let drag = null;  // { id, dx, dy, moved }
  let link = null;  // { from }
  let lastTap = { id: null, time: 0 }; // 自己偵測雙擊（點擊時畫面會重畫，瀏覽器的 dblclick 不可靠）

  const toSvg = (e) => {
    const p = svg.createSVGPoint();
    p.x = e.clientX;
    p.y = e.clientY;
    return p.matrixTransform(svg.getScreenCTM().inverse());
  };

  const hitOf = (target) => {
    const t = target?.closest?.('[data-neuron],[data-synapse]');
    if (!t) return null;
    return t.dataset.neuron != null
      ? { kind: 'neuron', id: Number(t.dataset.neuron) }
      : { kind: 'synapse', id: Number(t.dataset.synapse) };
  };

  const clampPos = (p) => ({
    x: Math.min(VIEW.w - NODE_R - 6, Math.max(NODE_R + 6, p.x)),
    y: Math.min(VIEW.h - NODE_R - 40, Math.max(NODE_R + 6, p.y)),
  });

  const select = (sel) => {
    const cur = store.state.selection;
    if (cur?.kind === sel?.kind && cur?.id === sel?.id) return; // 沒變就不重畫
    store.set({ selection: sel }, 'selection');
  };

  const remove = (hit) => {
    if (hit.kind === 'neuron') {
      net.removeNeuron(hit.id);
      sim.queue.filter((ev) => net.neurons.has(ev.target));
    } else {
      net.removeSynapse(hit.id);
    }
    const sel = store.state.selection;
    if (sel && ((sel.kind === 'neuron' && !net.neurons.has(sel.id)) || (sel.kind === 'synapse' && !net.synapses.has(sel.id)))) {
      store.set({ selection: null });
    }
    store.emit('network');
    store.emit('selection');
  };

  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const p = toSvg(e);
    const hit = hitOf(e.target);
    const tool = store.state.tool;

    // 雙擊（或觸控雙點）神經元＝刺激，任何工具下都有效（刪除工具除外）
    if (hit?.kind === 'neuron' && tool !== 'delete') {
      const now = performance.now();
      if (lastTap.id === hit.id && now - lastTap.time < 350) {
        lastTap = { id: null, time: 0 };
        stimulate(hit.id);
        return;
      }
      lastTap = { id: hit.id, time: now };
    }

    if (tool === 'delete') {
      if (hit) remove(hit);
      return;
    }
    if (tool === 'stimulate') {
      if (hit?.kind === 'neuron') stimulate(hit.id);
      return;
    }
    if (tool === 'connect') {
      if (hit?.kind === 'neuron') {
        link = { from: hit.id };
        svg.setPointerCapture(e.pointerId);
        view.showTempLink(net.neurons.get(hit.id), p, store.state.synapseType);
      } else {
        select(hit);
      }
      return;
    }
    if (tool === 'add' && !hit) {
      const n = net.addNeuron(clampPos(p));
      store.emit('network');
      select({ kind: 'neuron', id: n.id });
      return;
    }

    // 選取工具（或在新增模式下點到既有元素）
    select(hit);
    if (hit?.kind === 'neuron') {
      const n = net.neurons.get(hit.id);
      drag = { id: hit.id, dx: n.x - p.x, dy: n.y - p.y, moved: false };
      svg.setPointerCapture(e.pointerId);
    }
  });

  svg.addEventListener('pointermove', (e) => {
    if (!drag && !link) return;
    const p = toSvg(e);
    if (drag) {
      const n = net.neurons.get(drag.id);
      if (!n) return;
      const q = clampPos({ x: p.x + drag.dx, y: p.y + drag.dy });
      n.x = q.x;
      n.y = q.y;
      drag.moved = true;
      view.rebuild();
    }
    if (link) {
      const from = net.neurons.get(link.from);
      if (from) view.showTempLink(from, p, store.state.synapseType);
    }
  });

  const finish = (e) => {
    if (drag) {
      if (drag.moved) store.emit('network');
      drag = null;
    }
    if (link) {
      view.hideTempLink();
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const hit = hitOf(target);
      if (hit?.kind === 'neuron' && hit.id !== link.from) {
        const s = net.addSynapse(link.from, hit.id, { type: store.state.synapseType });
        if (s) {
          store.emit('network');
          select({ kind: 'synapse', id: s.id });
        } else {
          notify('這兩個神經元之間已經有同方向的連線了');
        }
      }
      link = null;
    }
  };
  svg.addEventListener('pointerup', finish);
  svg.addEventListener('pointercancel', () => {
    drag = null;
    link = null;
    view.hideTempLink();
  });

  window.addEventListener('keydown', (e) => {
    if (svg.closest('[hidden]')) return; // 網路模式沒有顯示時不處理
    if (e.target.closest?.('input, select, textarea, [role="tab"]')) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && store.state.selection) {
      e.preventDefault();
      remove(store.state.selection);
    } else if (e.key === 'Escape') {
      link = null;
      view.hideTempLink();
      store.set({ tool: 'select' }, 'tool');
    }
  });
}
