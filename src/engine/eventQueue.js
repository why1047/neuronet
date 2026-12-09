// 事件佇列：以抵達時間排序的最小堆積（Min-Heap / Priority Queue）
// 同時間的事件依加入順序處理，確保結果可重現。

export class EventQueue {
  constructor() {
    this.heap = [];
    this.seq = 0;
  }

  get size() {
    return this.heap.length;
  }

  clear() {
    this.heap.length = 0;
    this.seq = 0;
  }

  peek() {
    return this.heap[0];
  }

  push(ev) {
    ev.seq = this.seq++;
    const h = this.heap;
    h.push(ev);
    let i = h.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.less(h[i], h[p])) break;
      [h[i], h[p]] = [h[p], h[i]];
      i = p;
    }
  }

  pop() {
    const h = this.heap;
    if (h.length === 0) return undefined;
    const top = h[0];
    const last = h.pop();
    if (h.length > 0) {
      h[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  // 依條件移除事件（例如刪除神經元時），之後重建堆積
  filter(pred) {
    this.heap = this.heap.filter(pred);
    for (let i = (this.heap.length >> 1) - 1; i >= 0; i--) this.siftDown(i);
  }

  // 給畫面用：目前所有尚未抵達的事件（無排序）
  items() {
    return this.heap;
  }

  siftDown(i) {
    const h = this.heap;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < h.length && this.less(h[l], h[m])) m = l;
      if (r < h.length && this.less(h[r], h[m])) m = r;
      if (m === i) return;
      [h[i], h[m]] = [h[m], h[i]];
      i = m;
    }
  }

  less(a, b) {
    return a.time < b.time || (a.time === b.time && a.seq < b.seq);
  }
}
