(function () {
  'use strict'; const box = document.getElementById('ks'); let lastT = 0;
  window.api.on('x:keys', (e) => {
    if (e.type === 'click') { const r = document.createElement('div'); r.className = 'rip' + (/dir|right/i.test(e.button) ? ' r' : ''); r.style.left = e.x + 'px'; r.style.top = e.y + 'px'; document.body.append(r); setTimeout(() => r.remove(), 600); return; }
    if (e.type !== 'key') return; if (Date.now() - lastT > 1400) box.replaceChildren(); lastT = Date.now(); const k = document.createElement('div'); k.className = 'kc'; k.textContent = e.text; box.append(k); while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => k.classList.add('out'), 1100); setTimeout(() => k.remove(), 1600);
  });
})();
