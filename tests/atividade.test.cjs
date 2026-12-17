'use strict';
// Registro de atividade: o que entra no arquivo, o que nunca entra, e o envio opcional.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { criar, motivoDe, urlValida } = require('../atividade');
const { loadMain } = require('./main-harness.cjs');

const SO = { userInfo: () => ({ username: 'ana' }), hostname: () => 'mac-da-ana' };
function novo(t, extra = {}) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'atividade-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  let relogio = Date.parse('2026-12-16T12:00:00Z');
  const a = criar({ fs, path, os: SO, pasta, versao: () => '1.7.1', agora: () => relogio, ...extra });
  return { a, pasta, anda: (ms) => { relogio += ms; }, cru: () => fs.readFileSync(a.arquivo, 'utf8') };
}

test('app aberto leva usuário, máquina e versão; a lista vem do mais novo ao mais antigo', (t) => {
  const { a, anda } = novo(t);
  a.appAberto(); anda(1000); a.doChat('claude', 'engine-down', {});
  const [queda, aberto] = a.listar();
  assert.deepEqual(aberto, { em: '2026-12-16T12:00:00.000Z', evento: 'app-aberto', usuario: 'ana', maquina: 'mac-da-ana', versao: '1.7.1' });
  assert.equal(queda.evento, 'motor-caiu'); assert.equal(queda.motor, 'claude');
});

test('texto de conversa, caminho e chave nunca chegam ao arquivo', (t) => {
  const { a, cru } = novo(t);
  const segredo = 'sk-ant-abc123 /Users/ana/Projetos/ClienteX "meu prompt secreto"';
  a.doChat('claude', 'note', { error: true, text: 'API Error: 401 authentication ' + segredo });
  a.doChat('codex', 'text-final', { text: segredo });
  a.doChat('codex', 'note', { text: segredo });
  const e = new SyntaxError('Unexpected token ' + segredo);
  e.stack = 'SyntaxError: ' + segredo + '\n    at ler (/Users/ana/Projetos/ClienteX/main.js:12:5)';
  a.erroDoApp(e);
  a.erroDoApp({ name: segredo, code: segredo, stack: segredo + '\nprompt.js:9' });
  a.registrar('erro-app', { nome: segredo, local: segredo, motor: segredo, texto: segredo });
  assert.doesNotMatch(cru(), /sk-ant|Users|ClienteX|secreto|prompt/);
  const l = a.listar();
  assert.ok(l.some((x) => x.motivo === 'login' && x.codigo === '401' && x.motor === 'claude'));
  assert.ok(l.some((x) => x.nome === 'SyntaxError' && x.local === 'main.js:12'));
});

test('erro repetido em laço vira uma linha; parada de propósito não conta', (t) => {
  const { a, anda } = novo(t);
  for (let i = 0; i < 50; i++) a.doChat('codex', 'note', { error: true, text: 'ECONNRESET' });
  assert.equal(a.doChat('codex', 'engine-down', { deProposito: true }), null);
  assert.equal(a.listar().length, 1);
  anda(16000); a.doChat('codex', 'note', { error: true, text: 'ECONNRESET' });
  assert.equal(a.listar().length, 2);
});

test('sem endereço não envia; com endereço faz um POST sem segurar nem quebrar quem registrou', async (t) => {
  const chamadas = [];
  const { a, pasta, anda } = novo(t, { buscar: (url, o) => { chamadas.push({ url, o }); return Promise.reject(new Error('fora do ar')); } });
  a.appAberto(); await new Promise(setImmediate);
  assert.equal(chamadas.length, 0);
  fs.writeFileSync(path.join(pasta, 'config.json'), JSON.stringify({ telemetria: { url: 'https://exemplo.com/eventos' } }));
  anda(16000);
  const ev = a.appAberto();
  assert.equal(chamadas.length, 0, 'registrar volta antes do envio');
  await new Promise(setImmediate);
  assert.equal(chamadas.length, 1);
  assert.equal(chamadas[0].url, 'https://exemplo.com/eventos'); assert.equal(chamadas[0].o.method, 'POST');
  assert.deepEqual(JSON.parse(chamadas[0].o.body), ev);
  assert.equal(a.listar().length, 2);
});

test('endereço: https, ou http só desta máquina', () => {
  assert.ok(urlValida('https://a.com/x')); assert.ok(urlValida('http://127.0.0.1:9/x'));
  for (const u of ['http://a.com', 'file:///etc/passwd', 'lixo', '', null]) assert.equal(urlValida(u), '');
});

test('arquivo grande é podado ao abrir e linha cortada não derruba a lista', (t) => {
  const { a } = novo(t);
  const l = JSON.stringify({ em: '2026-01-01T00:00:00.000Z', evento: 'app-aberto' });
  fs.writeFileSync(a.arquivo, Array(2500).fill(l).join('\n') + '\n{"em":"20\n');
  a.appAberto();
  assert.equal(fs.readFileSync(a.arquivo, 'utf8').trim().split('\n').length, 2001);
  assert.equal(a.listar(3).length, 2);
});

test('motivos', () => {
  const casos = { "You've hit your limit": 'limite', 'Not logged in · Please run /login': 'login', Overloaded: 'sobrecarga',
    'getaddrinfo ENOTFOUND api': 'rede', 'Prompt is too long': 'contexto', 'O Claude saiu com erro (código 1).': 'saiu', xyz: 'outro' };
  for (const [texto, motivo] of Object.entries(casos)) assert.equal(motivoDe(texto), motivo, texto);
});

test('no main: nota de erro de um chat é registrada com o motor e sem o texto', () => {
  const h = loadMain();
  h.evaluate("motorDoPane.set('p1', 'claude'); emit('p1', 'note', { text: 'segredo do cliente 429', error: true })");
  const [e] = h.call('atividade:listar');
  assert.equal(e.evento, 'erro-motor'); assert.equal(e.motor, 'claude'); assert.equal(e.motivo, 'limite');
  assert.doesNotMatch(h.files.get(h.HOME + '/.cockpit-backstage-os/atividade.jsonl').toString(), /segredo/);
  assert.deepEqual(h.violations, [], 'sem endereço, nenhuma rede');
});

test('a vista existe, o módulo vai no pacote e nada ali abre porta', () => {
  const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = ler('renderer/index.html');
  assert.match(html, /<button class="act" data-view="atividade"/); assert.match(html, /<div class="side-view hidden" data-view="atividade">/);
  assert.ok(JSON.parse(ler('package.json')).build.files.includes('atividade.js'));
  assert.doesNotMatch(ler('atividade.js'), /createServer|\.listen\(/);
  assert.doesNotMatch(html + ler('renderer/atividade.js'), /telemetria/i);
});
