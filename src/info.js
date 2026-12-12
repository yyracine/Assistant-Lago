'use strict';
// Informações ao vivo, sem chave e sem gastar cota do Gemini:
// clima (Open-Meteo), notícias (RSS de portais brasileiros) e cotações (AwesomeAPI).
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';

const WMO = { 0: ['céu limpo', '☀️'], 1: ['quase limpo', '🌤️'], 2: ['parcialmente nublado', '⛅'], 3: ['nublado', '☁️'], 45: ['neblina', '🌫️'], 48: ['neblina', '🌫️'], 51: ['garoa fraca', '🌦️'], 53: ['garoa', '🌦️'], 55: ['garoa forte', '🌧️'], 56: ['garoa gelada', '🌧️'], 57: ['garoa gelada', '🌧️'], 61: ['chuva fraca', '🌦️'], 63: ['chuva', '🌧️'], 65: ['chuva forte', '🌧️'], 66: ['chuva gelada', '🌧️'], 67: ['chuva gelada', '🌧️'], 71: ['neve fraca', '🌨️'], 73: ['neve', '🌨️'], 75: ['neve forte', '❄️'], 77: ['grãos de neve', '❄️'], 80: ['pancadas de chuva', '🌦️'], 81: ['pancadas de chuva', '🌧️'], 82: ['pancadas fortes', '⛈️'], 85: ['pancadas de neve', '🌨️'], 86: ['pancadas de neve', '🌨️'], 95: ['trovoadas', '⛈️'], 96: ['trovoadas com granizo', '⛈️'], 99: ['trovoadas com granizo', '⛈️'] };
const wmo = (c) => WMO[c] || ['tempo variável', '🌡️'];

class Cache { constructor() { this.m = new Map(); } get(k, ttl) { const v = this.m.get(k); return v && Date.now() - v.at < ttl ? v.val : null; } set(k, val) { this.m.set(k, { at: Date.now(), val }); return val; } }

class Info {
  constructor({ fetchImpl = fetch, now = () => Date.now() } = {}) { this.fetch = fetchImpl; this.now = now; this.cache = new Cache(); }
  async json(url, timeout = 12000) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
    try { const r = await this.fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: ctl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); }
  }
  async text(url, timeout = 12000) {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeout);
    try { const r = await this.fetch(url, { headers: { 'user-agent': UA, accept: 'application/rss+xml,application/xml,text/xml,*/*' }, signal: ctl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); return await r.text(); } finally { clearTimeout(t); }
  }

  // ---------------- resposta rápida da Wikipédia (reserva quando o Gemini está sem cota)
  async wiki(query) {
    const q = String(query || '').replace(/^(?:o que (?:e|são|sao)|quem (?:e|foi)|quem são|o que significa|me fala sobre|fale sobre)\s+/i, '').trim(); if (!q) throw new Error('Sobre o quê?');
    const s = await this.json(`https://pt.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&format=json&srlimit=5&origin=*`); const hits = (s.query && s.query.search) || []; if (!hits.length) throw new Error('Não achei nada sobre isso.');
    const nf = (x) => String(x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean); const qw = nf(q);
    const score = (h) => { const tw = nf(h.title); const eq = tw.join(' ') === qw.join(' ') ? 100 : 0; return eq + qw.filter((w) => tw.includes(w)).length * 10 - Math.abs(tw.length - qw.length); }; // prefere o título que bate com o nome pesquisado
    const hit = hits.map((h, k) => ({ h, sc: score(h) - k })).sort((a, b) => b.sc - a.sc)[0].h;
    const r = await this.json('https://pt.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(hit.title.replace(/ /g, '_')));
    const ex = String(r.extract || '').split(/(?<=[.!?])\s+/).slice(0, 3).join(' '); if (!ex) throw new Error('Sem resumo.'); return { title: r.title || hit.title, text: ex, url: r.content_urls && r.content_urls.desktop && r.content_urls.desktop.page };
  }

  // ---------------- clima
  async geocode(city) {
    const k = 'geo:' + city.toLowerCase(); const c = this.cache.get(k, 7 * 86400000); if (c) return c;
    const g = await this.json(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=pt&format=json`); const p = g.results && g.results[0];
    if (!p) throw new Error(`Não encontrei a cidade "${city}".`);
    return this.cache.set(k, { name: p.name, region: p.admin1 || '', country: p.country || '', lat: p.latitude, lon: p.longitude });
  }
  async weather(city) {
    city = String(city || '').trim(); if (!city) throw new Error('Diga sua cidade na aba Clima (ou em Ajustes) para eu mostrar o tempo.');
    const k = 'w:' + city.toLowerCase(); const c = this.cache.get(k, 10 * 60000); if (c) return c;
    const p = await this.geocode(city);
    const w = await this.json(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day&hourly=temperature_2m,precipitation_probability,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset,uv_index_max&timezone=auto&forecast_days=7`);
    const cur = w.current; const [txt, icon] = wmo(cur.weather_code);
    const hours = []; const hr = w.hourly; const nowIso = (cur.time || '').slice(0, 13);
    let i0 = hr.time.findIndex((t) => t.slice(0, 13) >= nowIso); if (i0 < 0) i0 = 0;
    for (let i = i0; i < Math.min(hr.time.length, i0 + 24); i++) hours.push({ time: hr.time[i], temp: Math.round(hr.temperature_2m[i]), pop: hr.precipitation_probability[i] || 0, icon: wmo(hr.weather_code[i])[1] });
    const d = w.daily; const days = d.time.map((t, i) => ({ date: t, min: Math.round(d.temperature_2m_min[i]), max: Math.round(d.temperature_2m_max[i]), pop: d.precipitation_probability_max[i] || 0, text: wmo(d.weather_code[i])[0], icon: wmo(d.weather_code[i])[1], uv: d.uv_index_max ? Math.round(d.uv_index_max[i]) : null }));
    return this.cache.set(k, { place: p.name + (p.region ? ', ' + p.region : ''), now: { temp: Math.round(cur.temperature_2m), feels: Math.round(cur.apparent_temperature), humidity: cur.relative_humidity_2m, wind: Math.round(cur.wind_speed_10m), text: txt, icon, day: !!cur.is_day }, hours, days, sunrise: (d.sunrise[0] || '').slice(11, 16), sunset: (d.sunset[0] || '').slice(11, 16), at: this.now() });
  }
  weatherSpeech(w, quando = 'agora') {
    const dn = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long' });
    if (quando === 'semana') return `Previsão da semana em ${w.place}: ` + w.days.slice(0, 5).map((d, i) => `${i === 0 ? 'hoje' : i === 1 ? 'amanhã' : dn(d.date)}, ${d.text}, de ${d.min} a ${d.max} graus${d.pop >= 40 ? ` e ${d.pop}% de chuva` : ''}`).join('; ') + '.';
    if (quando === 'amanha') { const d = w.days[1]; return `Amanhã em ${w.place}: ${d.text}, mínima de ${d.min} e máxima de ${d.max} graus, ${d.pop}% de chance de chuva.`; }
    const d = w.days[0]; const rain = d.pop >= 50 ? ' Leve um guarda-chuva.' : d.pop >= 25 ? ' Pode chover um pouco.' : '';
    return `Agora em ${w.place} faz ${w.now.temp} graus (sensação de ${w.now.feels}), ${w.now.text}. Hoje a máxima é ${d.max} e a mínima ${d.min}, com ${d.pop}% de chance de chuva.${rain}`;
  }

  // ---------------- notícias
  static FEEDS = {
    brasil: [['G1', 'https://g1.globo.com/rss/g1/'], ['Folha', 'https://feeds.folha.uol.com.br/emcimadahora/rss091.xml'], ['CNN Brasil', 'https://www.cnnbrasil.com.br/feed/']],
    tecnologia: [['Tecmundo', 'https://rss.tecmundo.com.br/feed'], ['Canaltech', 'https://canaltech.com.br/rss/'], ['G1 Tecnologia', 'https://g1.globo.com/rss/g1/tecnologia/']],
    games: [['Tecmundo Games', 'https://www.tecmundo.com.br/voxel/feed'], ['IGN Brasil', 'https://br.ign.com/feed.xml']],
    esportes: [['ge', 'https://ge.globo.com/rss/ge/'], ['Folha Esporte', 'https://feeds.folha.uol.com.br/esporte/rss091.xml']],
    economia: [['G1 Economia', 'https://g1.globo.com/rss/g1/economia/'], ['Folha Mercado', 'https://feeds.folha.uol.com.br/mercado/rss091.xml']],
    mundo: [['G1 Mundo', 'https://g1.globo.com/rss/g1/mundo/'], ['Folha Mundo', 'https://feeds.folha.uol.com.br/mundo/rss091.xml']],
    ciencia: [['G1 Ciência e Saúde', 'https://g1.globo.com/rss/g1/ciencia-e-saude/'], ['Folha Ciência', 'https://feeds.folha.uol.com.br/ciencia/rss091.xml']],
    entretenimento: [['G1 Pop & Arte', 'https://g1.globo.com/rss/g1/pop-arte/'], ['Folha Ilustrada', 'https://feeds.folha.uol.com.br/ilustrada/rss091.xml']],
  };
  static TOPIC_LABEL = { brasil: 'Brasil', tecnologia: 'Tecnologia', games: 'Games', esportes: 'Esportes', economia: 'Economia', mundo: 'Mundo', ciencia: 'Ciência e saúde', entretenimento: 'Entretenimento' };
  static parseRss(xml, source) {
    const out = []; const dec = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/\s+/g, ' ').trim();
    const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi) || [];
    for (const b of blocks) {
      const g = (tag) => { const m = b.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i')); return m ? m[1] : ''; };
      const title = dec(g('title')); if (!title) continue;
      let link = dec(g('link')); if (!link) { const m = b.match(/<link[^>]*href=["']([^"']+)["']/i); link = m ? m[1] : ''; }
      const rawDesc = g('description') || g('summary') || g('content:encoded');
      const img = ((b.match(/<media:(?:content|thumbnail)[^>]*url=["']([^"']+)["']/i) || b.match(/<enclosure[^>]*url=["']([^"']+\.(?:jpe?g|png|webp)[^"']*)["']/i) || rawDesc.match(/<img[^>]*src=["']([^"']+)["']/i) || [])[1]) || '';
      const t = Date.parse(dec(g('pubDate') || g('published') || g('updated') || g('dc:date')));
      if (/^https?:\/\//.test(link)) out.push({ title, link, source, at: isNaN(t) ? 0 : t, img: /^https?:\/\//.test(img) ? img : '', summary: dec(rawDesc).slice(0, 220) });
    }
    return out;
  }
  async news(topics = ['brasil'], { limit = 12 } = {}) {
    const key = 'n:' + topics.join(','); const c = this.cache.get(key, 15 * 60000); if (c) return c;
    const feeds = []; for (const t of topics) for (const f of (Info.FEEDS[t] || [])) feeds.push([t, ...f]);
    const res = await Promise.allSettled(feeds.map(async ([t, name, url]) => Info.parseRss(await this.text(url), name).slice(0, 12).map((x) => ({ ...x, topic: t }))));
    const seen = new Set(); const all = [];
    for (const r of res) if (r.status === 'fulfilled') for (const it of r.value) { const k2 = it.title.toLowerCase().slice(0, 60); if (!seen.has(k2)) { seen.add(k2); all.push(it); } }
    if (!all.length) throw new Error('Não consegui carregar as notícias agora. Confira a internet.');
    // intercala os assuntos para a lista não ficar toda de um tema
    const by = topics.map((t) => all.filter((x) => x.topic === t).sort((a, b) => b.at - a.at)); const mix = [];
    for (let i = 0; mix.length < limit * 2 && by.some((l) => i < l.length); i++) for (const l of by) if (i < l.length) mix.push(l[i]);
    return this.cache.set(key, mix.slice(0, limit));
  }
  newsSpeech(list, n = 4) { return list.length ? 'As principais notícias: ' + list.slice(0, n).map((x, i) => `${i + 1}, ${x.title.replace(/[.!?]+$/, '')}`).join('. ') + '.' : 'Não achei notícias agora.'; }

  // ---------------- cotações
  static COINS = { USD: 'Dólar', EUR: 'Euro', GBP: 'Libra', BTC: 'Bitcoin', ETH: 'Ethereum', ARS: 'Peso argentino', JPY: 'Iene', CAD: 'Dólar canadense', CNY: 'Yuan', CHF: 'Franco suíço', AUD: 'Dólar australiano', PYG: 'Guarani', USDT: 'Tether', DOGE: 'Dogecoin', SOL: 'Solana' };
  async quotes(codes = ['USD', 'EUR', 'GBP', 'BTC', 'ETH', 'ARS']) {
    codes = [...new Set(codes.map((c) => String(c).toUpperCase()).filter((c) => /^[A-Z]{3,5}$/.test(c) && c !== 'BRL'))]; const key = 'q:' + codes.join(','); const c = this.cache.get(key, 90000); if (c) return c;
    const j = await this.json('https://economia.awesomeapi.com.br/json/last/' + codes.map((x) => x + '-BRL').join(','));
    const out = codes.map((code) => { const q = j[code + 'BRL']; return q ? { code, name: Info.COINS[code] || q.name.split('/')[0], bid: parseFloat(q.bid), pct: parseFloat(q.pctChange), high: parseFloat(q.high), low: parseFloat(q.low), at: Number(q.timestamp) * 1000 || this.now() } : null; }).filter(Boolean);
    if (!out.length) throw new Error('Não consegui as cotações agora.');
    return this.cache.set(key, out);
  }
  static money(v) { return v >= 1000 ? v.toLocaleString('pt-BR', { maximumFractionDigits: 0 }) : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: v < 1 ? 4 : 2 }); }
  quoteSpeech(list) { return list.map((q) => `${q.name} a ${Info.money(q.bid)} reais${Math.abs(q.pct) >= 0.1 ? `, ${q.pct > 0 ? 'subindo' : 'caindo'} ${String(Math.abs(q.pct).toFixed(1)).replace('.', ',')}%` : ''}`).join('. ') + '.'; }
  // converte valores entre moedas usando a cotação em reais de cada uma
  async convert(amount, from, to) {
    from = from.toUpperCase(); to = to.toUpperCase(); const need = [from, to].filter((x) => x !== 'BRL'); const q = need.length ? await this.quotes(need) : [];
    const rate = (c) => (c === 'BRL' ? 1 : (q.find((x) => x.code === c) || {}).bid); const a = rate(from), b = rate(to); if (!a || !b) throw new Error('Não tenho a cotação dessa moeda.');
    return amount * a / b;
  }
}
module.exports = { Info, wmo };
