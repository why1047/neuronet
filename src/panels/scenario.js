// 情境面板：情境清單、說明、動作按鈕、開關與即時觀察說明

import { SCENARIOS } from '../scenarios/index.js';

export class ScenarioPanel {
  constructor(els, app) {
    this.els = els;
    this.app = app;
    this.lastObserve = '';

    // 依分組顯示情境按鈕
    const groups = [...new Set(SCENARIOS.map((s) => s.group ?? '其他'))];
    els.list.innerHTML = groups.map((g) => `<div class="sc-group" role="group" aria-label="${g}">
        <div class="sc-group-title">${g}</div>
        ${SCENARIOS.filter((s) => (s.group ?? '其他') === g)
          .map((s) => `<button type="button" class="btn scenario-btn" data-scenario="${s.id}">${s.name}</button>`).join('')}
      </div>`).join('');
    // 手機版：情境卡上的下拉選單
    if (els.select) {
      els.select.innerHTML = groups.map((g) => `<optgroup label="${g}">${SCENARIOS.filter((s) => (s.group ?? '其他') === g)
        .map((s) => `<option value="${s.id}">${s.name}</option>`).join('')}</optgroup>`).join('');
      els.select.addEventListener('change', (e) => app.loadScenario(e.target.value));
    }
    els.list.addEventListener('click', (e) => {
      const id = e.target.closest('[data-scenario]')?.dataset.scenario;
      if (id) app.loadScenario(id);
    });
    els.actions.addEventListener('click', (e) => {
      const i = e.target.closest('[data-action]')?.dataset.action;
      if (i != null) app.runAction(Number(i));
    });
    els.toggles.addEventListener('change', (e) => {
      const i = e.target.dataset.toggle;
      if (i != null) app.setToggle(Number(i), e.target.checked);
    });
  }

  render() {
    const sc = this.app.scenario;
    const { els } = this;
    els.title.textContent = sc.name;
    if (els.select) els.select.value = sc.id;
    els.summary.textContent = sc.summary;
    for (const b of els.list.querySelectorAll('[data-scenario]')) {
      b.classList.toggle('active', b.dataset.scenario === sc.id);
      b.setAttribute('aria-pressed', b.dataset.scenario === sc.id);
    }
    els.actions.innerHTML = (sc.actions ?? [])
      .map((a, i) => `<button type="button" class="btn ${i === 0 ? 'primary' : ''}" data-action="${i}">${a.label}</button>`)
      .join('');
    this.renderToggles();
    this.lastObserve = '';
    this.tick();
  }

  renderToggles() {
    const sc = this.app.scenario;
    this.els.toggles.innerHTML = (sc.toggles ?? [])
      .map((t, i) => `<label class="switch"><input type="checkbox" data-toggle="${i}"${t.get(this.app.sim, this.app.net, this.app.ctx) ? ' checked' : ''}><span>${t.label}</span></label>`)
      .join('');
  }

  tick() {
    const { scenario, sim, net, ctx } = this.app;
    const lines = scenario.observe?.(sim, net, ctx) ?? [];
    const text = lines.join('\n');
    if (text === this.lastObserve) return;
    this.lastObserve = text;
    this.els.observe.replaceChildren(...lines.map((l) => {
      const p = document.createElement('p');
      p.textContent = l;
      return p;
    }));
  }
}
