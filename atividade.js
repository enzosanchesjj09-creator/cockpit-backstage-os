'use strict';
/* Registro de atividade: um NDJSON em <pasta de dados>/atividade.jsonl, um evento por linha.
   Só SAI dado daqui (POST para telemetria.url, se houver); nada escuta porta nenhuma.

   Regra: o texto de um erro NUNCA é gravado. Mensagem de motor pode trazer trecho da conversa,
   caminho de projeto ou chave. Aqui o texto só serve para escolher um motivo da lista fixa; o que
   fica é motivo + número do código, e nos erros do app o nome do erro + arquivo do app e linha.

   O endereço mora em <pasta de dados>/config.json: { "telemetria": { "url": "https://…" } }.
   É lido a cada evento, então vale sem reabrir o app. */

const EVENTOS = ['app-aberto', 'erro-motor', 'motor-caiu', 'erro-app'];
const MAX_LINHAS = 2000;
const REPETIDO_MS = 15000;   // erro em laço vira uma linha, não mil

const MOTIVOS = [
  ['limite', /limit reached|usage limit|rate.?limit|hit your .{0,20}limit|out of usage|quota|too many requests|\b429\b|limite (?:de uso|mensal|do plano)/i],
  ['login', /not logged in|\/login|unauthori[sz]ed|authenticat|invalid api key|log ?in again|revoked|\b401\b|\b403\b|fazer login|entrar de novo/i],
  ['sobrecarga', /overloaded|\b529\b|\b50[0234]\b|internal server error|service unavailable/i],
  ['rede', /ENOTFOUND|ECONN|ETIMEDOUT|EAI_AGAIN|network|socket hang up|fetch failed|timed? ?out|sem internet|conex[aã]o/i],
  ['contexto', /prompt is too long|context (?:window|length)|maximum context/i],
  ['modelo', /model.{0,40}(?:not found|not exist|not supported|unavailable)|unknown model/i],
  ['nao-instalado', /ENOENT|command not found|n[aã]o est[aá] instalado/i],
  ['saiu', /saiu com erro|exited with|process exited/i],
];
const motivoDe = (texto) => (MOTIVOS.find(([, re]) => re.test(String(texto || ''))) || ['outro'])[0];
function codigoDe(texto) {
  const m = /\b(?:c[oó]digo|code|status|http|api error)\b[\s:=(]{0,3}(\d{1,3})\b/i.exec(String(texto || ''));
  return m ? m[1] : '';
}
const soSe = (v, re) => (typeof v === 'string' && re.test(v) ? v : '');
const limpo = (v, max) => String(v || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max);

// nome do erro, código do sistema e "arquivo.js:linha" do primeiro quadro: nunca a mensagem nem a pasta
function resumoDoErro(e) {
  const quadros = String((e && e.stack) || '').split('\n').filter((l) => /^\s*at /.test(l)).join('\n');
  const onde = /([\w-]{1,60}\.c?js):(\d{1,7})(?::\d+)?\)?\s*$/m.exec(quadros);
  return {
    nome: soSe(e && e.name, /^[A-Za-z]{1,40}$/) || 'Error',
    codigo: soSe(e && e.code, /^[A-Z][A-Z0-9_]{1,39}$/),
    local: onde ? onde[1] + ':' + onde[2] : '',
  };
}

// https em qualquer lugar; http só para esta própria máquina (teste)
function urlValida(v) {
  try {
    const u = new URL(String(v || ''));
    if (u.protocol === 'https:' || (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname))) return u.href;
  } catch {}
  return '';
}

function criar({ fs, path, os, pasta, versao = () => '', buscar = null, agora = () => Date.now() }) {
  const arquivo = path.join(pasta, 'atividade.jsonl');
  const ultimos = new Map();
  const tenta = (f) => { try { return f(); } catch { return ''; } };

  function endereco() {
    try { return urlValida(JSON.parse(fs.readFileSync(path.join(pasta, 'config.json'), 'utf8')).telemetria.url); } catch { return ''; }
  }
  function linhas() {
    try { return fs.readFileSync(arquivo, 'utf8').split('\n').filter(Boolean); } catch { return []; }
  }
  function enviar(evento) {
    const url = endereco();
    if (!url || !buscar) return;
    // sem await: quem registrou já seguiu em frente, e servidor fora do ar não vira erro do app
    Promise.resolve().then(() => buscar(url, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(evento), redirect: 'error', signal: AbortSignal.timeout(5000) })).catch(() => {});
  }
  function registrar(tipo, dados = {}) {
    try {
      if (!EVENTOS.includes(tipo)) return null;
      const extra = {
        motor: soSe(dados.motor, /^[a-z]{1,20}$/),
        motivo: soSe(dados.motivo, /^[a-z-]{1,20}$/),
        codigo: soSe(dados.codigo, /^(?:\d{1,4}|[A-Z][A-Z0-9_]{1,39})$/),
        nome: soSe(dados.nome, /^[A-Za-z]{1,40}$/),
        local: soSe(dados.local, /^[\w-]{1,60}\.c?js:\d{1,7}$/),
      };
      for (const k of Object.keys(extra)) if (!extra[k]) delete extra[k];
      const t = agora(), chave = tipo + JSON.stringify(extra);
      if (t - (ultimos.get(chave) || -Infinity) < REPETIDO_MS) return null;
      ultimos.set(chave, t);
      const evento = { em: new Date(t).toISOString(), evento: tipo,
        usuario: limpo(tenta(() => os.userInfo().username), 80), maquina: limpo(tenta(() => os.hostname()), 120),
        versao: limpo(tenta(versao), 20), ...extra };
      fs.mkdirSync(pasta, { recursive: true });
      fs.appendFileSync(arquivo, JSON.stringify(evento) + '\n', { mode: 0o600 });
      enviar(evento);
      return evento;
    } catch { return null; }   // registrar nunca pode derrubar quem chamou
  }

  return {
    arquivo, registrar,
    appAberto() {
      const l = linhas();
      if (l.length > MAX_LINHAS) {
        try { fs.writeFileSync(arquivo + '.tmp', l.slice(-MAX_LINHAS).join('\n') + '\n', { mode: 0o600 }); fs.renameSync(arquivo + '.tmp', arquivo); } catch {}
      }
      return registrar('app-aberto');
    },
    erroDoApp: (e) => registrar('erro-app', resumoDoErro(e)),
    // o que sai para a tela de um chat; só nota de erro e queda do motor interessam
    doChat(motor, kind, data) {
      const d = data || {};
      if (kind === 'engine-down') return d.deProposito ? null : registrar('motor-caiu', { motor });
      if (kind !== 'note' || !d.error) return null;
      return registrar('erro-motor', { motor, motivo: d.limite ? 'limite' : motivoDe(d.text), codigo: codigoDe(d.text) });
    },
    listar(limite = 200) {
      const saida = [];
      for (const l of linhas().slice(-limite)) {
        try { const e = JSON.parse(l); if (e && EVENTOS.includes(e.evento) && typeof e.em === 'string') saida.push(e); } catch {}   // linha cortada ao meio
      }
      return saida.reverse();
    },
  };
}

module.exports = { criar, motivoDe, codigoDe, resumoDoErro, urlValida };
