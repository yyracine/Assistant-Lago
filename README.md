# Assistant Lago — assistant vocal gratuit pour Windows (version française)

**Assistant Lago** est un assistant pour Windows 10 et 11 : vous parlez (ou vous tapez) et il exécute. Il nettoie Windows, libère de la mémoire, ouvre des sites et des programmes, crée des rappels, installe des programmes en 1 clic, choisit le DNS le plus rapide, fait des sauvegardes, et propose un **Mode facile** ainsi qu'un onglet **Famille** pensés pour ceux qui sont peu à l'aise avec l'ordinateur.

> Cette version est une **traduction française** du projet original *Assistente Zeus* de **Xerife Tech** (voir `LEIA-ME.md` pour la documentation d'origine en portugais). Tout le mérite du logiciel revient à son auteur.

Gratuit. Créé par **Xerife Tech** · [xerifetech.com](https://xerifetech.com) · [youtube.com/@xerifetech](https://www.youtube.com/@xerifetech)

## Ce que Assistant Lago fait

- **Il vous parle** : dites « Salut Assistant Lago, … » (la voix est facultative et utilise la clé gratuite de Groq) ou tapez dans le chat.
- **Optimiser** : nettoyage sûr des fichiers temporaires et caches, libération de la RAM, nettoyage programmé, programmes au démarrage, désinstallation et pilotes.
- **Mode facile** : gros boutons (WhatsApp, YouTube, météo, texte plus grand), contacts favoris WhatsApp, **« C'est une arnaque ? »** pour vérifier un message ou un lien, accessibilité, guides Windows et routines en 1 clic.
- **Famille** : rappel de médicaments avec alerte à un proche, contrôle parental (sites, horaires et durée d'usage avec PIN) et traducteur, aussi à la voix.
- **Programmes** : catalogue de programmes qui s'installent seuls via winget, sans publicité.
- **Internet** : teste et applique le DNS le plus rapide, ping et débit.
- **Fichiers** : convertir, chercher, doublons, organiser et sauvegarde rapide vers clé USB, disque externe ou OneDrive.
- Et aussi : téléphone sur le PC, routines, actualités, météo, cotations, productivité, sécurité et maintenance.

## Lancer l'application (depuis les sources)

```bat
npm install
npm start
```

ou double-cliquez sur **`lancer.bat`**.

Pour générer l'installateur et la version portable : **`creer-exe.bat`** (ou `npm run dist`) ; les fichiers sortent dans `dist/`.

Prérequis : Windows 10/11 64 bits et Node.js LTS. Internet pour le chat IA, la météo, les actualités et l'installation de programmes.

## Ce qui a été traduit en français

| Élément | Détail |
|---|---|
| Interface | Panneau, onglets, réglages, infobulles, menus de la barre d'état et boîtes de dialogue natives (`renderer/fr*.js`) |
| Voix | Voix neuronales françaises (Denise, Éloïse, Henri, Vivienne, Rémy), voix Windows `fr-FR`, prononciation des marques adaptée |
| Reconnaissance vocale | Transcription en français (Whisper de Groq / Gemini) |
| Commandes | Les phrases dites en français sont converties vers le moteur de commandes (`src/i18n/fr-cmds.js`), avec nombres, durées et heures en français |
| IA | Les consignes données aux modèles sont en français : les réponses sont donc en français |
| Dates et formats | `fr-FR` partout (dates, nombres, recherche YouTube, géocodage météo) |

Détails techniques :

- `renderer/fr-core.js` — moteur de traduction portugais → français (phrases entières + fragments).
- `renderer/fr-dict-*.js` — dictionnaires (interface, modules, messages, descriptions d'outils).
- `renderer/fr.js` — applique la traduction à l'écran, y compris sur le contenu ajouté après le chargement.
- `src/i18n/fr.js` — côté processus principal : menus, dialogues natifs, notifications et tout ce qui est prononcé.
- `src/i18n/fr-cmds.js` — pont de commandes français → portugais pour le moteur d'intentions local (compréhension hors ligne).
- `tests/unit-fr.js` — tests dédiés à la version française (`npm test` l'exécute en premier).

## Adaptation des commandes

Les outils internes gardent leurs identifiants d'origine (portugais) : c'est invisible pour l'utilisateur, et cela permet de suivre les mises à jour du projet original. Les commandes courantes sont comprises **sans IA** :

- « ouvre YouTube », « joue Imagine de John Lennon », « mets le volume à 30 »
- « quelle heure est-il », « quelle est la date »
- « rappelle-moi de boire de l'eau dans 10 minutes », « mets une alarme à 7 heures et demie », « mets le minuteur à 5 minutes »
- « nettoie le PC », « éteins l'ordinateur », « verrouille le PC »
- « traduis bonjour en anglais », « passe la musique suivante », « capture l'écran »
- « ouvre le dossier téléchargements », « note acheter du pain », « combien de RAM libre », « météo à Paris »

## Publicité et clé à vie

Assistant Lago est **entièrement gratuit**. Ce sont les sponsors qui le financent, d'où une publicité discrète en pied de page (elle n'ouvre jamais de fenêtre toute seule).

Si vous voulez, **vous pouvez devenir sponsor** : dans **✕ Fermer la publicité**, un paiement unique donne une **clé à vie** valable sur 10 ordinateurs et supprime toutes les publicités.

## Confidentialité

Assistant Lago tourne sur votre ordinateur. La voix n'est écoutée que lorsque vous activez le microphone. Les clés d'IA sont stockées chiffrées sur votre PC.

## Tests

```bat
npm test
```

Les tests d'origine restent en portugais (ils vérifient le comportement) ; `tests/unit-fr.js` couvre la couche française. Sur une machine sans Python, 7-Zip ni binaire Piper, quelques tests d'environnement échouent (docx/PDF/piper) : c'est indépendant de la traduction.

---
© Xerife Tech. Tous droits réservés. Traduction française non officielle.
