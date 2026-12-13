'use strict';
// Rede do Assistant Lago: usa a pilha de rede do Chromium (net.fetch) — respeita proxy e certificados do Windows/antivírus —
// e cai para o fetch do Node se der erro de conexão. Também traduz o erro técnico para algo que se entende.
function makeFetch(net, base = (typeof fetch === 'function' ? fetch : null)) {
  const nets = net && typeof net.fetch === 'function' ? (u, o) => net.fetch(u, o) : null;
  const first = nets || base; const second = nets ? base : null;
  return async function zfetch(url, opts) {
    try { return await first(url, opts); }
    catch (e) {
      if (!second || (e && e.name === 'AbortError')) throw e;
      if (opts && opts.signal && opts.signal.aborted) throw e;
      try { return await second(url, opts); } catch (e2) { if (!e2.cause && e.cause) e2.cause = e.cause; throw e2; }
    }
  };
}
// motivo legível de uma falha de rede
function why(e) {
  const m = String((e && e.message) || e || ''); const code = (e && (e.code || (e.cause && e.cause.code))) || ''; const cm = String(e && e.cause && e.cause.message || '');
  const all = m + ' ' + code + ' ' + cm;
  if (/invalid header|ByteString|Invalid character in header|ERR_INVALID_CHAR/i.test(all)) return 'a chave tem caracteres inválidos (espaço, quebra de linha ou acento) — cole de novo só a chave';
  if (/ENOTFOUND|EAI_AGAIN|ERR_NAME_NOT_RESOLVED/i.test(all)) return 'o DNS não achou o site (sem internet ou DNS bloqueado)';
  if (/CERT|SELF.SIGNED|UNABLE_TO_VERIFY|ERR_SSL|ERR_CERT/i.test(all)) return 'o HTTPS foi interceptado (antivírus, proxy ou data/hora errada no PC)';
  if (/ECONNREFUSED|ERR_CONNECTION_REFUSED/i.test(all)) return 'a conexão foi recusada (firewall, VPN ou proxy)';
  if (/ECONNRESET|ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED/i.test(all)) return 'a conexão caiu no meio (firewall/antivírus ou internet instável)';
  if (/ETIMEDOUT|ERR_CONNECTION_TIMED_OUT|ERR_TIMED_OUT/i.test(all)) return 'a conexão demorou demais (internet lenta ou bloqueio)';
  if (/ERR_PROXY|PROXY/i.test(all)) return 'o proxy do Windows não deixou passar';
  if (/ERR_INTERNET_DISCONNECTED|ENETUNREACH|ERR_NETWORK_CHANGED/i.test(all)) return 'o PC está sem internet';
  return (cm || m || code || 'erro desconhecido').slice(0, 120);
}
module.exports = { makeFetch, why };
