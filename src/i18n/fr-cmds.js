'use strict';
// Version française : convertit une commande dictée ou tapée en français vers les mots
// portugais que le moteur d'intentions local (src/intents*.js) sait déjà reconnaître.
// Les nombres, durées et heures sont lus directement en français par src/text.js.
const { fold } = require('../text');

const RULES = [];
const add = (to, ...alts) => RULES.push({ to, re: new RegExp('(?<![a-z0-9])(' + alts.join('|') + ')(?![a-z0-9])', 'g') });

// --- politesses et formules d'introduction
add('', 'est ce que', 's il te plait', 's il vous plait', 'sil te plait', 'stp', 'svp', 'peux tu', 'peux tu me', 'pourrais tu', 'pouvez vous', 'je veux', 'je voudrais', 'je souhaite', 'j aimerais', 'tu peux', 'il faut', 'on va', 'dis moi', 'dis', 'ecoute', 'hep', 'hep zeus', 'zeus', 's il te plait zeus');
add('por favor', 's il te plait', 's il vous plait', 'stp', 'svp');
// --- articles et contractions
add('o', 'le', 'la', 'les', 'l', 'ce', 'cet', 'cette', 'ces', 'mon', 'ma', 'mes', 'ton', 'ta', 'tes');
add('um', 'un', 'une'); add('dos', 'des', 'du', 'de la'); add('no', 'au'); add('nos', 'aux'); add('da', 'de la');
// --- pronoms
add('me', 'moi', 'je', 'j'); add('voce', 'tu', 'vous'); add('nos', 'nous');
// --- verbes de commande
add('abre', 'ouvre', 'ouvres', 'ouvrir', 'ouvrez', 'ouvrer', 'ouvre moi', 'affiche', 'afficher', 'lance le site');
add('fecha', 'ferme', 'fermer', 'fermez', 'ferme moi');
add('inicia', 'lance', 'lancer', 'lancez', 'demarre', 'demarrer', 'demarrez', 'execute', 'executer', 'exec', 'demarre le');
add('desliga', 'eteins', 'eteindre', 'eteignez', 'coupe', 'couper', 'coupez', 'desactive', 'desactiver', 'shutdown');
add('liga', 'allume', 'allumer', 'allumez', 'active', 'activer');
add('toca', 'joue', 'jouer', 'jouez', 'balance');
add('coloca', 'mets', 'mettre', 'mettez');
add('pausa', 'pause', 'mets en pause', 'pause la');
add('para', 'arrete', 'arreter', 'arretez', 'stop', 'stoppe');
add('proxima', 'suivant', 'suivante', 'prochaine', 'next', 'chanson suivante');
add('anterior', 'precedent', 'precedente', 'retourne', 'previous');
add('aumenta', 'augmente', 'augmenter', 'monte', 'monter', 'plus fort');
add('diminui', 'baisse', 'baisser', 'diminue', 'diminuer', 'reduis', 'reduire', 'moins fort');
add('mudo', 'muet', 'mute', 'coupe le son', 'silencieux');
add('pesquisa', 'cherche', 'chercher', 'recherche', 'rechercher', 'trouve', 'trouver', 'cherche moi');
add('limpa', 'nettoie', 'nettoyer', 'nettoie le', 'fait le menage', 'fais le menage', 'vide');
add('otimiza', 'optimise', 'optimiser', 'accelere', 'accelerer', 'booste', 'boost');
add('traduzir', 'traduis', 'traduire', 'traduction');
add('explica', 'explique', 'expliquer', 'eclaircis');
add('resume', 'resume', 'resumer', 'fais un resume', 'fais moi un resume');
add('me lembra', 'rappelle moi', 'rappelle', 'rappeler', 'souviens toi');
add('timer', 'minuteur', 'chronometre', 'chrono'); add('timer de', 'minuteur a', 'minuteur de', 'chronometre a', 'chronometre de', 'timer a');
add('alarme', 'reveil', 'alarme', 'mets un reveil', 'mets une alarme');
add('nota', 'prends note', 'ajoute une note');
add('adiciona', 'ajoute', 'ajouter', 'add', 'mets dans');
add('lista de compras', 'liste de courses', 'liste des courses', 'liste de shopping');
add('envia', 'envoie', 'envoyer', 'transfere', 'transferer');
add('chama', 'appelle', 'appeler', 'telephone', 'telephoner');
add('calcula', 'calcule', 'calculer', 'combien font');
add('converte', 'convertis', 'convertir', 'convertir en');
add('instala', 'installe', 'installer', 'telecharge', 'telecharger');
add('desinstala', 'desinstalle', 'desinstaller', 'supprime le programme');
add('reinicia', 'redemarre', 'redemarrer', 'redemarrez', 'reboot');
add('bloqueia', 'verrouille', 'verrouiller', 'bloque', 'bloquer');
add('captura', 'capture', 'capture d ecran', 'screenshot', 'fais une capture');
add('imprime', 'imprime', 'imprimer', 'lance une impression');
add('analisa', 'analyse', 'analyser', 'scanne', 'scanner');
add('status', 'etat', 'statut', 'combien il reste');
// --- noms communs
add('musica', 'musique', 'musiques', 'chanson', 'chansons', 'morceau', 'titres');
add('video', 'video', 'videos', 'clip', 'clips');
add('volume', 'volume', 'son');
add('brilho', 'luminosite', 'luminosite ecran', 'lumiere');
add('tela', 'ecran');
add('arquivo', 'fichier', 'fichiers');
add('pasta', 'dossier', 'dossiers', 'repertoire');
add('computador', 'ordinateur', 'pc', 'machine');
add('memoria', 'memoire', 'ram');
add('disco', 'disque', 'stockage');
add('bateria', 'batterie');
add('internet', 'internet', 'connexion', 'reseau', 'wi fi', 'wifi');
add('velocidade', 'vitesse', 'debit');
add('clima', 'meteo', 'quel temps fait il', 'temps qu il fait', 'temperature');
add('noticias', 'nouvelles', 'actualites', 'actus', 'infos');
add('que horas', 'quelle heure', 'quelle heure est il', 'quelle heure il est', 'il est quelle heure', 'heure');
add('', 'est il', 'y a t il', 'c est');
add('ingles', 'anglais'); add('espanhol', 'espagnol'); add('frances', 'francais'); add('italiano', 'italien'); add('alemao', 'allemand');
add('japones', 'japonais'); add('chines', 'chinois'); add('portugues', 'portugais'); add('russo', 'russe'); add('arabe', 'arabe'); add('holandes', 'neerlandais'); add('turco', 'turc'); add('polones', 'polonais');
add('em', 'en', 'dans le', 'dans la');
add('minutos', 'minutes', 'mn'); add('segundos', 'secondes', 'secs'); add('horas', 'heures');
add('downloads', 'telechargements', 'telechargement'); add('documentos', 'documents'); add('imagens', 'images'); add('musicas', 'musiques');
add('area de trabalho', 'bureau', 'bureau de travail'); add('livre', 'libre'); add('proxima musica', 'musique suivante', 'chanson suivante', 'passe la musique suivante', 'passe la chanson');
add('para a musica', 'eteins la musique', 'coupe la musique', 'eteindre la musique', 'arrete la musique');
add('anota', 'note', 'prends note', 'noter');
add('qual e', 'quelle est', 'quel est'); add('que dia e hoje', 'quelle est la date', 'quel jour sommes nous', 'on est quel jour');
add('status do sistema', 'combien de ram libre', 'combien de memoire libre', 'combien de ram', 'etat du systeme'); add('e', 'est');
add('tira um print', 'capture d ecran', 'capture l ecran', 'capture ecran', 'fais une capture d ecran', 'fais une capture'); add('tira um print da tela', 'capture');
add('pesquisar', 'cherche sur internet', 'cherche sur google');
add('data', 'date', 'quel jour');
add('volume do pc', 'volume du pc', 'son du pc');
add('lixo', 'corbeille', 'poubelle');
add('reiniciar', 'redemarrer le pc', 'redemarrer l ordinateur');
add('desligar', 'eteindre le pc', 'eteindre l ordinateur');
// --- petits mots
add('para', 'pour'); add('com', 'avec'); add('sem', 'sans'); add('e', 'et');
add('no', 'sur', 'au dessus de'); add('em', 'dans'); add('de', 'de');
add('agora', 'maintenant', 'tout de suite'); add('hoje', 'aujourd hui'); add('amanha', 'demain'); add('ontem', 'hier');
add('quanto', 'combien'); add('qual', 'quel', 'quelle', 'quels', 'quelles'); add('quem', 'qui'); add('quando', 'quand');
add('porque', 'pourquoi'); add('como', 'comment'); add('mais', 'plus'); add('menos', 'moins');
add('melhor', 'meilleur', 'meilleure'); add('proxima', 'prochain');
add('depois', 'apres', 'ensuite'); add('antes', 'avant');
add('favorito', 'favori', 'favorite', 'prefere', 'preferee');
add('grande', 'grand', 'grande'); add('pequeno', 'petit', 'petite');
add('ligado', 'allume', 'actif'); add('desligado', 'eteint', 'inactif');

const LIST = RULES.map((r) => r.re).length;

function frToPt(text) {
  let orig = String(text == null ? '' : text);
  if (!orig) return orig;
  // salutations en début de phrase retirées (mais un « bonjour » au milieu reste intact, ex. « traduis bonjour »)
  orig = orig.replace(/^\s*(?:(?:salut|bonjour|bonsoir|coucou|hello|hey|he|eh|allo|oh|yo|ok|dis|ecoute|viens)[\s,!.;:]+)?(?:assistant\s+lago|lago|zeus|zeuzinho)?[\s,!.;:]+/i, '');
  if (!orig) return orig;
  const f = fold(orig).replace(/[-'\u2019]/g, ' '); // même longueur que l'original (traits d'union/apostrophes → espaces)
  const hits = [];
  for (const r of RULES) {
    r.re.lastIndex = 0; let m;
    while ((m = r.re.exec(f)) && hits.length < 400) { hits.push({ s: m.index, e: m.index + m[0].length, w: r.to }); if (m[0].length === 0) r.re.lastIndex++; }
  }
  if (!hits.length) return orig;
  hits.sort((a, b) => a.s - b.s || (b.e - a.e));
  const kept = [];
  for (const h of hits) if (!kept.length || h.s >= kept[kept.length - 1].e) kept.push(h);
  let out = '', last = 0;
  for (const h of kept) { out += orig.slice(last, h.s) + (h.w ? h.w + ' ' : ' '); last = h.e; }
  out += orig.slice(last);
  return out.replace(/\s+/g, ' ')
    .replace(/\bde o\b/gi, 'do').replace(/\bde a\b/gi, 'da').replace(/\bde os\b/gi, 'dos').replace(/\bde as\b/gi, 'das')
    .replace(/\bem o\b/gi, 'no').replace(/\bem a\b/gi, 'na').replace(/\bpara o volume\b/gi, 'volume')
    .replace(/\bo pasta\b/gi, 'a pasta').replace(/\bo tela\b/gi, 'a tela').replace(/\bo musica\b/gi, 'a musica')
    .replace(/\bo memoria\b/gi, 'a memoria').replace(/\bo bateria\b/gi, 'a bateria').replace(/\bo data\b/gi, 'a data')
    .replace(/\bo nota\b/gi, 'a nota').replace(/\bo lista\b/gi, 'a lista').replace(/\bo imagem\b/gi, 'a imagem')
    .replace(/\bcoloca (?:o|um) timer\b/gi, 'cria um timer').replace(/\bcoloca (?:o|um) cronometro\b/gi, 'cria um timer')
    .replace(/^[\s,.;:!?-]+/, '')
    .trim();
}
module.exports = { frToPt, RULES, LIST };
