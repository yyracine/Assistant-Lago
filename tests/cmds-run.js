const D = require('./cmds-data'); const { parseIntent } = require('../src/intents'); let ok = 0; const bad = []; const seen = new Set();
for (const c of D.cases) { if (seen.has(c.t)) continue; seen.add(c.t); const r = parseIntent(c.t); const t = r && r.tool; if (c.tool.split('|').includes(t)) ok++; else bad.push(c.t + ' => ' + t + '   (esperado ' + c.tool + ')'); }
console.log(ok + '/' + seen.size); console.log(bad.slice(0, +(process.argv[2] || 60)).join('\n'));
