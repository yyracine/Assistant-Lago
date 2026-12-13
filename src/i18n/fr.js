'use strict';
// Traduction vers le français côté processus principal : textes envoyés à l'écran,
// menus, boîtes de dialogue et tout ce qui est prononcé à voix haute.
const FR = require('../../renderer/fr-core.js');
for (const f of ['ui', 'ui2', 'x', 'msg', 'srcx', 'fr2', 'words', 'words2', 'words3']) { try { require('../../renderer/fr-dict-' + f + '.js'); } catch (e) { /* dictionnaire absent */ } }

// clés dont la valeur ne doit jamais être traduite (identifiants, chemins, codes)
const SKIP_KEY = /^(url|href|src|path|file|dir|id|key|token|cmd|command|args|arg|exe|img|icon|color|accent|code|name|tool|engine|model|lang|voiceId|edgeVoice|winVoice|piperVoice|voiceName|defaultPath|baseUrl|origin|serial|vendor|version|title|query|track|artist|album|playlist|song|thumb|cover)$/i;

const t = (s) => FR.translate(s);
function tDeep(v, depth = 0) {
  if (depth > 6) return v;
  if (typeof v === 'string') { if (v.length > 400 || /^[A-Za-z0-9+/=]{60,}$/.test(v)) return v; return t(v); }
  if (Array.isArray(v)) return v.map((x) => tDeep(x, depth + 1));
  if (v && typeof v === 'object' && (Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null)) {
    const out = {};
    for (const [k, val] of Object.entries(v)) out[k] = SKIP_KEY.test(k) ? val : tDeep(val, depth + 1);
    return out;
  }
  return v;
}
module.exports = { FR, t, tDeep };
