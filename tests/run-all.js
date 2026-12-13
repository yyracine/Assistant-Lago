'use strict';
const { spawnSync } = require('child_process'); let bad = 0;
for (const f of ['unit-fr.js', 'unit.js', 'unit19.js', 'unit110.js', 'unit111.js', 'unit-ad.js', 'main-smoke.js']) { const r = spawnSync(process.execPath, [require('path').join(__dirname, f)], { stdio: 'inherit' }); if (r.status) bad++; }
console.log(bad ? 'HÁ FALHAS' : 'Tudo certo'); process.exit(bad ? 1 : 0);
