'use strict';
// Ajustements du texte avant la parole (version française) : les marques et sigles
// anglophones sont réécrits pour que la voix française les prononce correctement.
const MAP = [
  [/\byou\s?tube\b/gi, 'youtub'], [/\bgoogle\b/gi, 'gougol'], [/\bwi-?fi\b/gi, 'oui-fi'], [/\bwhats\s?app\b/gi, 'ouatsap'], [/\bspotify\b/gi, 'spotifaille'], [/\bshopee\b/gi, 'chopi'],
  [/\btik\s?tok\b/gi, 'tik tok'], [/\bface\s?book\b/gi, 'fessebouc'], [/\binstagram\b/gi, 'instagrram'], [/\bwindows\b/gi, 'ouindauze'], [/\bgemini\b/gi, 'jémini'], [/\bchrome\b/gi, 'krôme'],
  [/\bonline\b/gi, 'on-laïne'], [/\bmouse\b/gi, 'mawss'], [/\bplayer\b/gi, 'pléyœur'], [/\bbluetooth\b/gi, 'bloutouss'], [/\biphone\b/gi, 'aï-fone'], [/\bandroid\b/gi, 'androïd'],
  [/\bcpu\b/gi, 'cé pé u'], [/\bgpu\b/gi, 'gé pé u'], [/\bssd\b/gi, 'esse esse dé'], [/\bpc\b/gi, 'pé cé'], [/\bram\b/gi, 'ram'], [/\busb\b/gi, 'u esse bé'], [/\bdns\b/gi, 'dé enne esse'], [/\bip\b/gi, 'i pé'],
  [/\bGB\b/g, 'gigaoctets'], [/\bMB\b/g, 'mégaoctets'], [/\bKB\b/g, 'kilooctets'], [/\bGHz\b/gi, 'gigahertz'], [/(\d)\s?°\s?C\b/g, '$1 degrés'], [/(\d)\s?%/g, '$1 pour cent'], [/&/g, ' et '],
];
function pronounce(text) { let s = String(text || ''); for (const [re, to] of MAP) s = s.replace(re, to); return s.replace(/\s+/g, ' ').trim(); }
module.exports = { pronounce };
