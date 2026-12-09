// 神經網路：以鄰接表儲存的有向圖（節點 = 神經元，邊 = 突觸）

import { createNeuron, serializeNeuron } from './neuron.js';
import { createSynapse, serializeSynapse } from './synapse.js';

export class Network {
  constructor() {
    this.clear();
  }

  clear() {
    this.neurons = new Map();   // id → neuron
    this.synapses = new Map();  // id → synapse
    this.out = new Map();       // neuronId → Set(synapseId)，往外的連線
    this.in = new Map();        // neuronId → Set(synapseId)，往內的連線
    this.nextNeuronId = 1;
    this.nextSynapseId = 1;
  }

  addNeuron(props = {}) {
    const id = props.id ?? this.nextNeuronId;
    if (this.neurons.has(id)) throw new Error(`神經元 ${id} 已存在`);
    this.nextNeuronId = Math.max(this.nextNeuronId, id + 1);
    const n = createNeuron(id, props);
    this.neurons.set(id, n);
    this.out.set(id, new Set());
    this.in.set(id, new Set());
    return n;
  }

  removeNeuron(id) {
    if (!this.neurons.has(id)) return;
    const related = [...this.out.get(id), ...this.in.get(id)];
    for (const sid of related) this.removeSynapse(sid);
    this.neurons.delete(id);
    this.out.delete(id);
    this.in.delete(id);
  }

  // 回傳新突觸；自己連自己、端點不存在或已有同方向連線時回傳 null
  addSynapse(from, to, props = {}) {
    if (from === to) return null;
    if (!this.neurons.has(from) || !this.neurons.has(to)) return null;
    if (this.findSynapse(from, to)) return null;
    const id = props.id ?? this.nextSynapseId;
    this.nextSynapseId = Math.max(this.nextSynapseId, id + 1);
    const s = createSynapse(id, from, to, props);
    this.synapses.set(id, s);
    this.out.get(from).add(id);
    this.in.get(to).add(id);
    return s;
  }

  removeSynapse(id) {
    const s = this.synapses.get(id);
    if (!s) return;
    this.out.get(s.from)?.delete(id);
    this.in.get(s.to)?.delete(id);
    this.synapses.delete(id);
  }

  findSynapse(from, to) {
    for (const sid of this.out.get(from) ?? []) {
      const s = this.synapses.get(sid);
      if (s.to === to) return s;
    }
    return null;
  }

  outgoing(id) {
    return [...(this.out.get(id) ?? [])].map((sid) => this.synapses.get(sid));
  }

  incoming(id) {
    return [...(this.in.get(id) ?? [])].map((sid) => this.synapses.get(sid));
  }

  neuronByLabel(label) {
    for (const n of this.neurons.values()) if (n.label === label) return n;
    return null;
  }

  toJSON() {
    return {
      neurons: [...this.neurons.values()].map(serializeNeuron),
      synapses: [...this.synapses.values()].map(serializeSynapse),
    };
  }

  load(data) {
    this.clear();
    for (const n of data.neurons ?? []) this.addNeuron(n);
    for (const s of data.synapses ?? []) this.addSynapse(s.from, s.to, s);
  }
}
