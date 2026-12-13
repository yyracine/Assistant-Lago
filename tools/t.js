'use strict';
const FR = require('../renderer/fr-core.js');
for (const f of ['ui', 'ui2', 'x', 'msg', 'srcx']) require('../renderer/fr-dict-' + f + '.js');
const s = 'abrir_site {"url":"https://studio.youtube.com"}\nabrir_app {"nome":"obs"}\ndizer Tudo pronto para a live!';
console.log(JSON.stringify(FR.translate(s)));
console.log('taille dict:', FR.size());
