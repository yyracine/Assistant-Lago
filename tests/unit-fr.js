'use strict';
// Version française : vérifie la compréhension des commandes en français et la traduction à l'écran.
const assert = require('assert'); const path = require('path');
const { frToPt } = require('../src/i18n/fr-cmds');
const { parseIntent } = require('../src/intents');
const { parseDuration, parseClock, formatDuration } = require('../src/text');
const FR = require('../renderer/fr-core.js');
for (const f of ['ui', 'ui2', 'x', 'msg', 'srcx', 'fr2', 'words', 'words2', 'words3']) require('../renderer/fr-dict-' + f + '.js');

let pass = 0, fail = 0; const failures = [];
const t = (name, fn) => { try { fn(); pass++; console.log('  ok - ' + name); } catch (e) { fail++; failures.push(name + ': ' + e.message.split('\n')[0]); console.log('  FALHOU - ' + name); } };

t('nombres, durées et heures en français', () => {
  assert.strictEqual(parseDuration('cinq minutes'), 300);
  assert.strictEqual(parseDuration('une heure et demie'), 5400);
  assert.strictEqual(parseDuration('dans deux heures'), 7200);
  assert.strictEqual(parseDuration('dix secondes'), 10);
  assert.deepStrictEqual(parseClock('à 7 heures et demie'), { h: 7, m: 30 });
  assert.deepStrictEqual(parseClock('19h45'), { h: 19, m: 45 });
  assert.deepStrictEqual(parseClock('à 8 heures du soir'), { h: 20, m: 0 });
  assert.strictEqual(formatDuration(3660), '1 heure et 1 minute');
});

t('commandes dictées en français comprises par le moteur local', () => {
  const cases = [
    ['Ouvre YouTube', 'abrir_site'],
    ['joue Imagine de John Lennon', 'youtube'],
    ['mets le volume à 30', 'volume'],
    ['quelle heure est-il', 'hora_data'],
    ['quelle est la date', 'resposta_local'],
    ['rappelle-moi de boire de l eau dans 10 minutes', 'lembrete'],
    ['mets une alarme à 7 heures et demie', 'alarme'],
    ['mets le minuteur à 5 minutes', 'temporizador'],
    ['nettoie le PC', 'limpar'],
    ['éteins l ordinateur', 'energia'],
    ['verrouille le pc', 'energia'],
    ['traduis bonjour en anglais', 'traduzir'],
    ['passe la musique suivante', 'midia'],
    ['capture l écran', 'captura_tela'],
    ['ouvre le dossier téléchargements', 'abrir_pasta'],
    ['note acheter du pain', 'anotar'],
    ['combien de RAM libre', 'status_sistema'],
    ['météo à Paris', 'clima'],
    ['salut Zeus, ouvre YouTube', 'abrir_site'],
  ];
  for (const [fr, tool] of cases) {
    const it = parseIntent(frToPt(fr));
    assert.ok(it, 'non compris : ' + fr + ' -> ' + frToPt(fr));
    assert.strictEqual(it.tool, tool, fr + ' -> ' + it.tool);
  }
});

t('oui / non en français pour les confirmations', () => {
  const { YES, NO } = require('../src/brain');
  for (const s of ['oui', 'oui vas y', 'd accord', 'je confirme', 'vas y']) assert.ok(YES.test(s), s);
  for (const s of ['non', 'non merci', 'annule', 'laisse tomber', 'pas maintenant']) assert.ok(NO.test(s), s);
});

t('traduction de l’interface (phrases et fragments)', () => {
  assert.strictEqual(FR.translate('Limpar histórico'), 'Effacer l’historique');
  assert.strictEqual(FR.translate('Concluído às 14:32'), 'Terminé à 14:32');
  assert.strictEqual(FR.translate('Nada agendado.'), 'Rien de programmé.');
  assert.strictEqual(FR.translate('Abrir painel'), 'Ouvrir le panneau');
  assert.strictEqual(FR.translate('Enregistrer'), 'Enregistrer'); // déjà en français : inchangé
  assert.ok(FR.size() > 800, 'dictionnaire trop petit : ' + FR.size());
});

t('salutation du résumé du jour en français', () => {
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8');
  assert.ok(/Bonjour' : h < 18 \? 'Bon après-midi' : 'Bonsoir'/.test(src));
});

console.log(`\nfr: ${pass} ok, ${fail} falhas`);
if (fail) { console.log(failures.join('\n')); process.exit(1); }
