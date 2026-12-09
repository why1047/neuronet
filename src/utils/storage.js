// 存檔與讀檔：localStorage（瀏覽器內）＋ JSON 檔案匯入／匯出

const KEY = 'neuronet:saved';
export const FORMAT_VERSION = 1;

export function saveLocal(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function loadLocal() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? validate(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function downloadJSON(data, filename = 'neuronet.json') {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readJSONFile(file) {
  const text = await file.text();
  return validate(JSON.parse(text));
}

// 檢查並清理存檔內容，避免壞掉的檔案讓程式出錯
export function validate(data) {
  const net = data?.network;
  if (!net || !Array.isArray(net.neurons) || !Array.isArray(net.synapses)) {
    throw new Error('這不是 NeuroNet 的存檔格式');
  }
  const num = (v, fallback) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
  const neurons = net.neurons
    .filter((n) => Number.isInteger(Number(n.id)))
    .map((n) => ({
      id: Number(n.id),
      x: num(n.x, 100),
      y: num(n.y, 100),
      label: String(n.label ?? `N${n.id}`).slice(0, 40),
      rest: num(n.rest, undefined),
      threshold: num(n.threshold, undefined),
      reset: num(n.reset, undefined),
      tau: Math.max(0.5, num(n.tau, 10)),
      refractory: Math.max(0, num(n.refractory, 2)),
    }));
  const synapses = net.synapses
    .filter((s) => Number.isInteger(Number(s.from)) && Number.isInteger(Number(s.to)))
    .map((s) => ({
      id: Number.isInteger(Number(s.id)) ? Number(s.id) : undefined,
      from: Number(s.from),
      to: Number(s.to),
      type: s.type === 'I' ? 'I' : 'E',
      weight: Math.max(0, num(s.weight, 15)),
      delay: Math.max(0.1, num(s.delay, 10)),
    }));
  return { ...data, network: { neurons, synapses } };
}
