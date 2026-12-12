'use strict';
// Ajustes no texto antes de falar: nomes em inglês e siglas que as vozes em português leem errado.
const MAP = [
  [/\byou\s?tube\b/gi, 'iutúbi'], [/\bgoogle\b/gi, 'gúgol'], [/\bwi-?fi\b/gi, 'uái-fái'], [/\bwhats\s?app\b/gi, 'uótsapi'], [/\bspotify\b/gi, 'espotifái'], [/\bshopee\b/gi, 'chopí'],
  [/\btik\s?tok\b/gi, 'tique toque'], [/\bface\s?book\b/gi, 'feicebuque'], [/\binstagram\b/gi, 'instagrã'], [/\bwindows\b/gi, 'uíndous'], [/\bgemini\b/gi, 'gêmini'], [/\bchrome\b/gi, 'crôme'],
  [/\bonline\b/gi, 'onláin'], [/\bmouse\b/gi, 'mauze'], [/\bplayer\b/gi, 'plêier'], [/\bprint\b/gi, 'print'], [/\bbluetooth\b/gi, 'blutuf'], [/\biphone\b/gi, 'aifone'], [/\bandroid\b/gi, 'andróide'],
  [/\bcpu\b/gi, 'cê pê u'], [/\bgpu\b/gi, 'gê pê u'], [/\bssd\b/gi, 'ésse ésse dê'], [/\bpc\b/gi, 'pê cê'], [/\bram\b/gi, 'rãm'], [/\busb\b/gi, 'u ésse bê'], [/\bdns\b/gi, 'dê ene ésse'], [/\bip\b/gi, 'i pê'],
  [/\bGB\b/g, 'gigabytes'], [/\bMB\b/g, 'megabytes'], [/\bKB\b/g, 'kilobytes'], [/\bGHz\b/gi, 'giga-hertz'], [/(\d)\s?°\s?C\b/g, '$1 graus'], [/(\d)\s?%/g, '$1 por cento'], [/&/g, ' e '],
];
function pronounce(text) { let s = String(text || ''); for (const [re, to] of MAP) s = s.replace(re, to); return s.replace(/\s+/g, ' ').trim(); }
module.exports = { pronounce };
