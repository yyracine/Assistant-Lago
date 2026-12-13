'use strict';
// Liste les chaÃ®nes d'un fichier (ou d'un motif) qui ne sont pas encore traduites.
const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const FR = require(path.join(ROOT, 'renderer/fr-core.js'));
for (const f of ['ui', 'ui2', 'x', 'msg', 'srcx', 'fr2', 'words', 'words2', 'words3']) { try { require(path.join(ROOT, 'renderer/fr-dict-' + f + '.js')); } catch {} }
const list = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/out/pt-strings.json'), 'utf8'));
const sub = process.argv[2] || '';
const limit = +(process.argv[3] || 400);
const ACC = /[Ã£ÃµÃ¡Ã¢Ã Ã§Ã©ÃªÃ­Ã³Ã´ÃµÃº]/i;
const PTW = /\b(nÃ£o|vocÃª|para|uma|dos|das|estÃ¡|aqui|mais|seu|sua|tudo|como|quando|porque|tambÃ©m|jÃ¡|agora|depois|abrir|fechar|salvar|cancelar|limpar|arquivo|pasta|programa|computador|memÃ³ria|voz|falar|isso|isto|meu|minha|tem|vai|era|foi|sÃ£o|nesta|onde|qual|quem|pode|faÃ§a|fazer|dele|dela|nÃ³s|eles|elas|muito|pouco|sem|atÃ©|entre|cada|outro|outra|novo|nova|primeiro|Ãºltima|hoje|ontem|amanhÃ£|hora|minuto|segundo|usar|tela|botÃ£o|janela|ajustes|configuraÃ§Ã£o|instalar|desinstalar|backup|limpeza|internet|site|sites|vÃ­deo|mÃºsica|notÃ­cia|notÃ­cias|clima|tempo|lembrete|lembretes|famÃ­lia|remÃ©dio|senha|seguranÃ§a|aviso|erro|sucesso|carregando|aguarde|copiar|colar|mover|renomear|excluir|apagar|criar|editar|nome|tamanho|data|valor|total|buscar|procurar|resultado|lista|campo|escolha|selecione|modo|simples|fÃ¡cil|completo|rÃ¡pido|lento|ativo|inativo|ligado|desligado|apenas|sobre|estes|estas|esses|essas|nada|algo|todo|toda|todos|todas|mesmo|mesma|ainda|antes|durante|enquanto|entÃ£o|assim|pois|mas|porÃ©m|contudo|embora|sempre|nunca|outros|outras|pelos|pelas|num|numa|ao|aos|Ã s|pelo|pela|entÃ£o|daqui|disso|nisso|aqui|ali|sÃ³|jÃ¡|tudo|bem|nÃ£o|sim)\b/i;
const rows = [];
for (const e of list) {
  if (sub && !e.files.some((f) => f.replace(/\\/g, '/').toLowerCase().includes(sub.replace(/\\/g, '/').toLowerCase()))) continue;
  if (FR.translate(e.s) !== e.s) continue;              // dÃ©jÃ  traduit
  if (!ACC.test(e.s) && !PTW.test(e.s)) continue;        // probablement pas du portugais
  if (e.s.length > 600) continue;
  rows.push({ s: e.s, f: e.files[0], n: e.files.length });
}
rows.sort((a, b) => a.s.length - b.s.length);
console.log('restant:', rows.length);
for (const r of rows.slice(0, limit)) console.log((process.env.ORIGIN ? r.f + '\t' : '') + JSON.stringify(r.s));


