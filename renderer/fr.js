/* Assistant Lago FR — couche de traduction à l'écran (remplace le portugais par le français
   dans le DOM, y compris le contenu créé après le chargement). */
(() => {
  'use strict';
  if (window.__frDisable) return; // utilisé par les outils de vérification (texte d'origine)
  const FR = window.ZeusFR; if (!FR) return;
  const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'KBD', 'SAMP', 'TEXTAREA', 'CANVAS', 'SVG', 'VIDEO', 'AUDIO']);
  const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  const seenText = new WeakMap();
  const seenAttr = new WeakMap();
  const qText = new Set(), qEl = new Set();
  let queued = false;

  function skipped(el, allowTextarea) {
    for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (SKIP_TAGS.has(e.tagName) && !(allowTextarea && e.tagName === 'TEXTAREA')) return true;
      if (e.hasAttribute && e.hasAttribute('data-fr-skip')) return true;
      if (e.classList && (e.classList.contains('no-fr') || e.classList.contains('user-text'))) return true;
      if (e.isContentEditable) return true;
    }
    return false;
  }
  function txText(n) {
    const v = n.nodeValue; if (!v || !/\p{L}/u.test(v)) return;
    if (seenText.get(n) === v) return;
    if (skipped(n.parentElement)) { seenText.set(n, v); return; }
    const out = FR.translate(v);
    if (out !== v) { seenText.set(n, out); n.nodeValue = out; } else seenText.set(n, v);
  }
  function txAttr(el, name) {
    const v = el.getAttribute && el.getAttribute(name); if (!v) return;
    let m = seenAttr.get(el); if (!m) { m = Object.create(null); seenAttr.set(el, m); }
    if (m[name] === v) return;
    if (skipped(el, true)) { m[name] = v; return; }
    const out = FR.translate(v); m[name] = out;
    if (out !== v) el.setAttribute(name, out);
  }
  function txEl(el) {
    for (const a of ATTRS) txAttr(el, a);
    if (el.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(el.type || '')) txAttr(el, 'value');
    if (el.tagName === 'OPTGROUP' && el.label) txAttr(el, 'label');
  }
  function flush() {
    queued = false;
    const texts = [...qText], els = [...qEl]; qText.clear(); qEl.clear();
    for (const n of texts) { try { if (n.isConnected !== false) txText(n); } catch {} }
    for (const e of els) { try { if (e.isConnected !== false) txEl(e); } catch {} }
  }
  const kick = () => { if (!queued) { queued = true; setTimeout(flush, 0); } };
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) { qText.add(root); kick(); return; }
    if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
    if (root.nodeType === 1) { if (SKIP_TAGS.has(root.tagName)) return; if (root.getAttribute && root.hasAttribute('data-fr-skip')) return; qEl.add(root); }
    let w; try { w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, null); } catch { return; }
    let n = w.nextNode(); let guard = 0;
    while (n && guard++ < 40000) {
      if (n.nodeType === 3) qText.add(n); else { if (!SKIP_TAGS.has(n.tagName) || n.tagName === 'TEXTAREA') qEl.add(n); }
      n = w.nextNode();
    }
    kick();
  }
  function start() {
    try { document.documentElement.lang = 'fr'; } catch {}
    walk(document.body || document.documentElement);
    const mo = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === 'characterData') { qText.add(m.target); }
        else if (m.type === 'attributes') {
          if (m.attributeName === 'value' && !(m.target.tagName === 'INPUT' && /^(button|submit|reset)$/i.test(m.target.type || ''))) continue;
          qEl.add(m.target);
        } else { for (const n of m.addedNodes) walk(n); }
      }
      kick();
    });
    mo.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat(['value', 'label']) });
    // titre de la fenêtre
    const fixTitle = () => { try { const t = FR.translate(document.title); if (t !== document.title) document.title = t; } catch {} };
    fixTitle(); setTimeout(fixTitle, 300);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
  window.frTranslate = (s) => FR.translate(s);
})();
