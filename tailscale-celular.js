'use strict';
/* O que o Cockpit pergunta ao Tailscale para o acesso pelo celular. Só LEITURA: acha o socket,
   entende o "serve status" e monta o comando que a PESSOA roda. Nunca liga, muda nem desliga o
   serve, e nunca abre arquivo de login ou estado do Tailscale. */
const path = require('path');

/* O tailscaled pode rodar como serviço do sistema ou em modo usuário (--tun=userspace-networking),
   com o socket na pasta de quem instalou. Nesse modo o Mac não ganha interface 100.x: procurar o
   endereço nas placas de rede não acha nada, por isso tudo passa pelo socket. */
function socketsConhecidos(home) {
  return [
    path.join(home, '.tailscale-agencia', 'tailscaled.sock'),
    path.join(home, '.tailscale', 'tailscaled.sock'),
    '/var/run/tailscaled.socket',                  // macOS, serviço do sistema
    '/var/run/tailscale/tailscaled.sock',          // Linux
  ];
}

// sem socket nenhum sobra '': o comando tailscale procura o dele (app da App Store, Windows)
function acharSockets(home, existe) {
  const achados = socketsConhecidos(home).filter((s) => { try { return existe(s); } catch { return false; } });
  return achados.length ? achados : [''];
}

// só vale destino neste Mac e na NOSSA porta exata (:7798 não pode casar com :77980, nem com a de outro Cockpit)
function apontaPara(proxy, porta) {
  const m = /^(?:https?:\/\/)?(?:127\.0\.0\.1|localhost|\[::1\]):(\d+)\/?$/i.exec(String(proxy || ''));
  return !!m && Number(m[1]) === Number(porta);
}

/* Lê a resposta do "serve status --json" e devolve o endereço que entrega a nossa porta, ou null.
   O serve em primeiro plano (sem --bg) vem dentro de Foreground, com o mesmo formato. */
function lerServe(json, porta) {
  const sv = json && typeof json === 'object' ? json : {};
  let reserva = null;
  for (const c of [sv, ...Object.values(sv.Foreground || {})]) {
    for (const [alvo, site] of Object.entries((c && c.Web) || {})) {
      // a tela usa caminhos a partir da raiz: servida em /algo ela não abre
      const raiz = site && site.Handlers && site.Handlers['/'];
      if (!raiz || !apontaPara(raiz.Proxy, porta)) continue;
      const m = /^(.*):(\d+)$/.exec(alvo), host = m ? m[1] : alvo, p = m ? m[2] : '443';
      const tcp = (c.TCP && c.TCP[p]) || {};
      const https = tcp.HTTPS === true || (tcp.HTTP !== true && p === '443');
      const achado = {
        endereco: (https ? 'https://' : 'http://') + host + (p === (https ? '443' : '80') ? '' : ':' + p),
        funnel: !!(c.AllowFunnel && c.AllowFunnel[alvo]),
      };
      if (https) return achado;
      reserva = reserva || achado;
    }
  }
  return reserva;
}

const citar = (s) => (/^[\w@%+=:,./-]+$/.test(s) ? s : "'" + String(s).replace(/'/g, "'\\''") + "'");

/* O endereço https usa a mesma porta do Cockpit (e não a 443) para não passar por cima de um serve
   que já exista, como o do Cockpit original. */
function comandoServe({ bin, socket, porta }) {
  return [bin || 'tailscale', ...(socket ? ['--socket=' + socket] : []),
    'serve', '--bg', '--https=' + porta, 'http://127.0.0.1:' + porta].map(citar).join(' ');
}

module.exports = { socketsConhecidos, acharSockets, lerServe, comandoServe };
