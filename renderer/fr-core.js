/* Assistant Lago FR — moteur de traduction portugais → français.
   Utilisé dans le rendu (window.ZeusFR) et dans le processus principal (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ZeusFR = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const EXACT = new Map();   // chaîne entière (normalisée) → français
  const LOOKUP = new Map();  // terme (normalisé) → français
  let TERMS = [];            // termes triés du plus long au plus court
  let re = null, dirty = false;

  const norm = (s) => String(s).replace(/\s+/g, ' ').trim().toLowerCase();
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const startsWord = (s) => /^[\p{L}\p{N}]/u.test(s);
  const endsWord = (s) => /[\p{L}\p{N}]$/u.test(s);

  function build() {
    TERMS = [...LOOKUP.keys()].sort((a, b) => b.length - a.length);
    const parts = TERMS.map((t) => (startsWord(t) ? '(?<![\\p{L}\\p{N}])' : '') + escRe(t) + (endsWord(t) ? '(?![\\p{L}\\p{N}])' : ''));
    re = parts.length ? new RegExp(parts.join('|'), 'giu') : null;
    dirty = false;
  }
  function add(obj) {
    for (const [pt, fr] of Object.entries(obj || {})) {
      if (typeof pt !== 'string' || typeof fr !== 'string' || !pt || !fr) continue;
      const k = norm(pt); if (!k || k === norm(fr)) continue;
      EXACT.set(k, fr);
      LOOKUP.set(k, fr);
    }
    dirty = true;
  }
  function caseOf(src, dst) {
    if (!dst) return dst;
    const letters = String(src).replace(/[^\p{L}]/gu, '');
    if (letters.length > 1 && letters === letters.toUpperCase()) return dst.toUpperCase();
    if (/^\p{Lu}/u.test(src)) return dst.charAt(0).toUpperCase() + dst.slice(1);
    return dst;
  }
  function translate(s) {
    if (typeof s !== 'string' || !s) return s;
    if (dirty || (!re && LOOKUP.size)) build();
    const lead = (s.match(/^\s*/) || [''])[0];
    const trail = (s.match(/\s*$/) || [''])[0];
    const core = s.slice(lead.length, s.length - trail.length);
    if (!core) return s;
    const ex = EXACT.get(norm(core));
    if (ex) return lead + caseOf(core, ex) + trail;
    if (!re) return s;
    const out = core.replace(re, (m) => { const f = LOOKUP.get(norm(m)); return f ? caseOf(m, f) : m; });
    return lead + out + trail;
  }
  // vrai si la chaîne contient au moins un terme connu (utile pour mesurer la couverture)
  function has(pt) { if (dirty) build(); return EXACT.has(norm(pt)); }
  return { add, translate, has, norm, size: () => LOOKUP.size };
});
