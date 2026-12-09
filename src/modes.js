// 三個模式的分頁切換：單一神經元 → 突觸 → 網路（從微觀到宏觀）
// 網址會帶 #neuron / #synapse / #network，重新整理後停在同一個模式。

export const MODES = ['neuron', 'synapse', 'network'];
const DEFAULT_MODE = 'network';

export function initModes(onChange) {
  const tabs = [...document.querySelectorAll('[data-mode]')];
  let current = null;

  function show(mode, { updateHash = true } = {}) {
    if (!MODES.includes(mode)) mode = DEFAULT_MODE;
    current = mode;
    for (const t of tabs) {
      const on = t.dataset.mode === mode;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on);
      t.tabIndex = on ? 0 : -1;
    }
    for (const m of MODES) document.getElementById(`mode-${m}`).hidden = m !== mode;
    if (updateHash && location.hash !== `#${mode}`) history.replaceState(null, '', `#${mode}`);
    onChange?.(mode);
  }

  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(t.dataset.mode));
    // 鍵盤：左右鍵切換分頁
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus();
      show(next.dataset.mode);
    });
  });
  window.addEventListener('hashchange', () => show(location.hash.slice(1), { updateHash: false }));
  show(location.hash.slice(1), { updateHash: false });

  return {
    get current() {
      return current;
    },
    show,
  };
}
