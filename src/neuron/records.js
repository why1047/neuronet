// 單一神經元實驗紀錄：存在瀏覽器（localStorage），可匯出／匯入 JSON
//
// 資料關聯（對應規劃書的資料表）：
//   run（實驗紀錄）     = { id, name, scenario, params, model, savedAt, prediction, summary }
//   comparison（比較）  = { id, a, b, note, savedAt }，a、b 指向兩筆 run 的 id
// 模擬沒有隨機性，所以只要保存參數與模型版本，就能完整重播。

const KEY = 'neuronet:neuron-lab';

function read() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { runs: Array.isArray(data.runs) ? data.runs : [], comparisons: Array.isArray(data.comparisons) ? data.comparisons : [] };
  } catch {
    return { runs: [], comparisons: [] };
  }
}

function write(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function listRuns() {
  return read().runs;
}

export function listComparisons() {
  return read().comparisons;
}

export function addRun(run) {
  const data = read();
  const saved = { id: newId(), savedAt: new Date().toISOString(), ...run };
  data.runs.unshift(saved);
  return write(data) ? saved : null;
}

export function deleteRun(id) {
  const data = read();
  data.runs = data.runs.filter((r) => r.id !== id);
  data.comparisons = data.comparisons.filter((c) => c.a !== id && c.b !== id);
  write(data);
}

export function addComparison(a, b, note) {
  const data = read();
  const saved = { id: newId(), a, b, note: String(note ?? '').slice(0, 500), savedAt: new Date().toISOString() };
  data.comparisons.unshift(saved);
  return write(data) ? saved : null;
}

export function deleteComparison(id) {
  const data = read();
  data.comparisons = data.comparisons.filter((c) => c.id !== id);
  write(data);
}

export function exportData() {
  return { app: 'NeuroNet', kind: 'neuron-lab', version: 1, exportedAt: new Date().toISOString(), ...read() };
}

// 匯入時與現有紀錄合併（同 id 不重複）
export function importData(data) {
  if (data?.kind !== 'neuron-lab' || !Array.isArray(data.runs)) throw new Error('這不是單一神經元實驗紀錄檔');
  const cur = read();
  const ids = new Set(cur.runs.map((r) => r.id));
  const num = (v, lo, hi, d) => Math.min(hi, Math.max(lo, Number.isFinite(Number(v)) ? Number(v) : d));
  for (const r of data.runs) {
    if (!r?.id || ids.has(r.id) || !r.params) continue;
    cur.runs.push({
      id: String(r.id),
      name: String(r.name ?? '匯入的實驗').slice(0, 40),
      scenario: String(r.scenario ?? 'custom'),
      model: String(r.model ?? ''),
      savedAt: String(r.savedAt ?? ''),
      prediction: r.prediction === 'yes' || r.prediction === 'no' ? r.prediction : null,
      summary: r.summary ?? null,
      params: {
        amplitude: num(r.params.amplitude, 0, 200, 55),
        duration: num(r.params.duration, 0.1, 5, 0.5),
        count: Math.round(num(r.params.count, 1, 5, 1)),
        interval: num(r.params.interval, 1, 30, 5),
      },
    });
  }
  const runIds = new Set(cur.runs.map((r) => r.id));
  const cids = new Set(cur.comparisons.map((c) => c.id));
  for (const c of data.comparisons ?? []) {
    if (c?.id && !cids.has(c.id) && runIds.has(c.a) && runIds.has(c.b)) {
      cur.comparisons.push({ id: String(c.id), a: c.a, b: c.b, note: String(c.note ?? '').slice(0, 500), savedAt: String(c.savedAt ?? '') });
    }
  }
  write(cur);
}
