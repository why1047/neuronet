// 狀態中心：存放介面狀態，並用事件通知各模組更新
//
// 事件名稱：
//   'network'   網路結構改變（新增／刪除神經元或突觸、拖曳位置、載入情境）
//   'params'    參數改變（閾值、權重、延遲……），不需要重畫參數面板
//   'selection' 選取改變
//   'tool'      編輯工具改變
//   'running'   播放／暫停
//   'highlight' 分析結果的標示改變
//   'labels'    顯示權重的開關改變

export function createStore(initial) {
  const state = { ...initial };
  const listeners = new Map();

  return {
    state,

    set(patch, event) {
      Object.assign(state, patch);
      if (event) this.emit(event, state);
    },

    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return () => listeners.get(event).delete(fn);
    },

    emit(event, payload = state) {
      listeners.get(event)?.forEach((fn) => fn(payload));
    },
  };
}
