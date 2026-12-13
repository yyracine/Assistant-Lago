# Assistant Lago — version française (notes de travail)

Branche git : `version-francaise` (modifications indexées, non commitées : identité git non configurée).

## Nom de l'application
- Nom affiché (fenêtre, barre d'état, installateur, appId `tech.assistantlago.app`) : **Assistant Lago**.
- Nom prononcé / mot de réveil : **Assistant Lago** (surnoms par défaut : « Lago », « Assistant »).
  On peut donc dire « Salut Lago » ou « Salut Assistant Lago ».
- Dossiers de données : `%APPDATA%\Assistant Lago`, `Documents\Assistant Lago`, `Images\Assistant Lago`.
- Migration automatique depuis l'ancienne version « Zeus » : réglages, clés, notes et rappels sont repris,
  et le nom/les phrases de veille/les voix portugaises y sont convertis au français.

## Architecture de la traduction
- `renderer/fr-core.js` : moteur PT→FR (phrases entières + fragments).
- `renderer/fr-dict-*.js` : dictionnaires (~1550 entrées) — interface, modules, messages, blagues, libellés isolés.
- `renderer/fr.js` : traduction à l'écran (nœuds texte, infobulles, placeholders, `title`, options, titre de fenêtre).
- `src/i18n/fr.js` : menus natifs, dialogues, notifications, texte prononcé (processus principal).
- `src/i18n/fr-cmds.js` : pont FR→PT pour le moteur de commandes local ; `src/text.js` lit nombres/durées/heures en français.
- Voix : edge `fr-FR` (Denise, Éloïse, Henri, Vivienne, Rémy), Windows `fr-FR`, Piper `fr_FR` (Siwis…).
- Transcription : Whisper Groq `lang=fr`, Gemini « Transcris en français ».

## Menus
- Menu de la barre d'état : libellés écrits directement en français dans `main.js` (Ouvrir le panneau, Fixer/détacher,
  Boost PC maintenant, Mode concentration, Panneau matériel flottant, Notes et rappels, Écouter maintenant, Veille,
  Mode confidentialité, Démarrer avec Windows, Quitter).
- Menus contextuels et dialogues natifs : traduits par `Menu.buildFromTemplate` + enrobage de `dialog.*`.
- Menus du panneau (onglets, sous-onglets, listes) : traduits à l'écran par `renderer/fr.js`.

## Vérification
- `node tests/unit-fr.js` : 5/5 ; `tests/main-smoke.js` 36/36 ; `tests/unit.js` 140/141 (échec piper = environnement Windows).
- Contrôle de l'application réelle via CDP (`tools/live-check.js`, `tools/show-text.js`) : interface entièrement française.
- Outils de mesure : `tools/collect-pt.js` (textes d'origine), `tools/find-hybrids.js` (traductions partielles),
  `tools/missing.js`, `tools/missing-words.js`.

## Reste à faire (optionnel)
- Quelques blagues/dictons très secondaires et l'aide détaillée de certains modules restent partiellement en portugais.
