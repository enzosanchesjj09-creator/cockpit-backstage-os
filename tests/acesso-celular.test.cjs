'use strict';
// Acesso pelo celular: desligado por padrão, só em 127.0.0.1, porta própria, só Tailscale.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { WebSocket } = require('ws');
const { loadMain } = require('./main-harness.cjs');
const { criar } = require('../servidor-web');
const ts = require('../tailscale-celular');
const identidade = require('../identidade');

const raiz = path.resolve(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const SENHA = 'senha-de-teste';
const subir = async (t, extra = {}) => {
  const s = criar({ pastaRenderer: path.join(raiz, 'renderer'), handlers: {}, ouvintes: new Set(), porta: 0, senha: SENHA, somenteTailscale: true, ...extra });
  t.after(() => s.fechar()); await s.pronto; return s;
};
const pedir = (s, o = {}) => new Promise((ok, ruim) => {
  const r = http.request({ host: '127.0.0.1', port: s.servidor.address().port, path: '/', ...o }, (res) => { res.resume(); res.on('end', () => ok(res)); });
  r.on('error', ruim); r.end(o.corpo);
});
const servindo = (porta, p = '443', extra = {}) => ({ TCP: { [p]: { HTTPS: true } }, Web: { ['mac.rede.ts.net:' + p]: { Handlers: { '/': { Proxy: 'http://127.0.0.1:' + porta } } } }, ...extra });

test('desligado por padrão: sem config nada abre, nada pergunta ao Tailscale e a senha não aparece', () => {
  const h = loadMain(), st = h.call('web:estado');
  assert.equal(st.ligado, false); assert.equal(st.endereco, ''); assert.equal(st.senha, ''); assert.equal(st.tailscale, null);
  assert.equal(h.evaluate('web'), null);
  assert.equal(h.spawned.length, 0);
  assert.match(ler('main.js'), /if \(RECURSOS\.modoWeb && cfgInicial\.webLigado && cfgInicial\.webSeguroConfirmado\)/);
  assert.doesNotMatch(ler('renderer/index.html'), /id="chkWeb"[^>]*checked/);
});

test('escuta só em 127.0.0.1, com ou sem somenteTailscale, e desligar fecha a porta', async (t) => {
  for (const somenteTailscale of [true, false]) {
    const s = await subir(t, { somenteTailscale });
    assert.equal(s.servidor.address().address, '127.0.0.1');
    const fechou = new Promise((r) => s.servidor.once('close', r));
    const port = s.servidor.address().port;
    s.fechar(); await fechou;
    await assert.rejects(new Promise((ok, ruim) => http.get({ host: '127.0.0.1', port }, ok).on('error', ruim)), /ECONNREFUSED/);
  }
  assert.equal((ler('servidor-web.js').match(/\.listen\(/g) || []).length, 1);
  assert.doesNotMatch(ler('servidor-web.js'), /0\.0\.0\.0/);
});

test('porta própria: o main sobe na 7798, nunca na 7788 do Cockpit original', async () => {
  assert.equal(identidade.PORTA_WEB, 7798);
  const h = loadMain();
  h.evaluate(`const req=require;require=n=>n==='./servidor-web.js'?{criar:o=>{globalThis.__op=o;return {endereco:o.endereco,pronto:Promise.resolve(),fechar(){}};}}:req(n);
    enderecoTailscale=async()=>'https://teste';manterAcordado=()=>{};`);
  const st = await h.call('web:ligar', true);
  assert.equal(st.ligado, true); assert.equal(st.porta, 7798);
  assert.equal(h.evaluate('__op.porta'), 7798); assert.equal(h.evaluate('__op.somenteTailscale'), true);
  assert.match(st.senha, /^([a-f0-9]{4}-){5}[a-f0-9]{4}$/, '24 caracteres sorteados');
  assert.equal(h.evaluate('__op.senha'), st.senha);
  for (const f of ['main.js', 'servidor-web.js', 'tailscale-celular.js']) assert.ok(!ler(f).includes('7788'), f);
});

test('arquivos do acesso entram no pacote', () => {
  const { files } = JSON.parse(ler('package.json')).build;
  for (const f of ['servidor-web.js', 'tailscale-celular.js']) assert.ok(files.includes(f), f);
});

test('detecção de sockets: modo usuário da agência, ~/.tailscale e serviço do sistema; sem nenhum, o padrão', () => {
  const agencia = path.join('/casa', '.tailscale-agencia', 'tailscaled.sock');
  const lista = ts.socketsConhecidos('/casa');
  for (const s of [agencia, path.join('/casa', '.tailscale', 'tailscaled.sock'), '/var/run/tailscaled.socket']) assert.ok(lista.includes(s), s);
  assert.deepEqual(ts.acharSockets('/casa', (s) => s === agencia), [agencia]);
  assert.deepEqual(ts.acharSockets('/casa', () => false), ['']);
  assert.doesNotMatch(ler('tailscale-celular.js'), /require\('fs'\)|readFile/, 'só caminho de socket, nunca conteúdo');
});

test('main tenta todos os sockets, usa o que serve a nossa porta e só roda leitura', async () => {
  const h = loadMain();
  const a = h.HOME + '/.tailscale-agencia/tailscaled.sock', b = h.HOME + '/.tailscale/tailscaled.sock';
  h.put(a, ''); h.put(b, '');
  h.evaluate('globalThis').__resp = { ['--socket=' + a]: servindo(7788), ['--socket=' + b]: servindo(7798, '7798') };
  h.evaluate('globalThis.__args=[];rodar=async(_b,args)=>{__args.push([...args]);return {err:null,out:JSON.stringify(__resp[args[0]]),errout:""};}');
  assert.equal(await h.evaluate('enderecoTailscale()'), 'https://mac.rede.ts.net:7798');
  assert.equal(h.evaluate('JSON.stringify(__args)'), JSON.stringify([a, b].map((s) => ['--socket=' + s, 'serve', 'status', '--json'])));
});

test('sem serve: diz a porta, dá o comando exato e o endereço direto do modo usuário', async () => {
  const h = loadMain(), a = h.HOME + '/.tailscale-agencia/tailscaled.sock'; h.put(a, '');
  h.evaluate(`globalThis.__args=[];rodar=async(_b,args)=>{__args.push(args.slice(1).join(' '));
    return {err:null,out:args.includes('serve')?'{}':JSON.stringify({BackendState:'Running',TUN:false,CertDomains:null,Self:{TailscaleIPs:['100.64.0.9','fd7a::1']}}),errout:''};}`);
  assert.equal(await h.evaluate('enderecoTailscale()'), 'Sem endereço: o Tailscale não está servindo a porta 7798');
  const e = JSON.parse(h.evaluate('JSON.stringify(estadoTailscale)'));
  assert.match(e.texto, /ainda não está servindo a porta 7798/);
  assert.equal(e.comando, 'tailscale --socket=' + a + ' serve --bg --https=7798 http://127.0.0.1:7798');
  assert.equal(e.avisoHttps, true); assert.equal(e.direto, 'http://100.64.0.9:7798');
  assert.equal(h.evaluate("__args.join('|')"), 'serve status --json|status --json');
});

test('Tailscale sem resposta: avisa, sem comando', async () => {
  const h = loadMain();
  h.evaluate("rodar=async()=>({err:new Error('fora do ar'),out:'',errout:''})");
  assert.match(await h.evaluate('enderecoTailscale()'), /^Sem endereço/);
  assert.equal(h.evaluate('estadoTailscale.comando'), '');
});

test('lerServe: só a porta exata, na raiz; entende Foreground, http e Funnel', () => {
  assert.equal(ts.lerServe({}, 7798), null);
  assert.equal(ts.lerServe(servindo(7788), 7798), null);
  assert.equal(ts.lerServe(servindo(77980), 7798), null);
  assert.equal(ts.lerServe({ Web: { 'x:443': { Handlers: { '/sub': { Proxy: 'http://127.0.0.1:7798' } } } } }, 7798), null);
  assert.deepEqual(ts.lerServe(servindo(7798), 7798), { endereco: 'https://mac.rede.ts.net', funnel: false });
  assert.equal(ts.lerServe({ Foreground: { s1: servindo(7798, '8443') } }, 7798).endereco, 'https://mac.rede.ts.net:8443');
  assert.equal(ts.lerServe({ ...servindo(7798, '80'), TCP: { 80: { HTTP: true } } }, 7798).endereco, 'http://mac.rede.ts.net');
  assert.equal(ts.lerServe(servindo(7798, '443', { AllowFunnel: { 'mac.rede.ts.net:443': true } }), 7798).funnel, true);
  assert.equal(ts.comandoServe({ bin: '/Meus Apps/tailscale', socket: '', porta: 7798 }), "'/Meus Apps/tailscale' serve --bg --https=7798 http://127.0.0.1:7798");
});

test('pedido vindo do Funnel (internet) é recusado na página e no WebSocket', async (t) => {
  const s = await subir(t), headers = { 'Tailscale-Funnel-Request': '?1' };
  assert.equal((await pedir(s, { headers })).statusCode, 403);
  assert.notEqual((await pedir(s)).statusCode, 403);
  const ws = new WebSocket('ws://127.0.0.1:' + s.servidor.address().port + '/ws', { headers });
  assert.equal(await new Promise((r) => ws.on('close', r)), 1008);
});

test('login: cookie próprio, com Secure quando chega por https; senha errada trava em 5', async (t) => {
  const s = await subir(t);
  const entrar = (senha, h = {}) => pedir(s, { method: 'POST', path: '/entrar', corpo: 's=' + senha, headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...h } });
  const c = String((await entrar(SENHA, { 'X-Forwarded-Proto': 'https' })).headers['set-cookie']);
  assert.match(c, /^ckbos=[a-f0-9]{64};.*HttpOnly; SameSite=Strict; Secure$/);
  assert.doesNotMatch(String((await entrar(SENHA)).headers['set-cookie']), /Secure/);
  for (let i = 0; i < 5; i++) assert.equal((await entrar('errada')).statusCode, 401);
  assert.equal((await entrar('errada')).statusCode, 429);
});

test('"Conferir de novo" relê o endereço sem reabrir o servidor', async () => {
  const h = loadMain();
  h.evaluate(`globalThis.__n=0;const req=require;require=n=>n==='./servidor-web.js'?{criar:o=>{__n++;return {endereco:o.endereco,pronto:Promise.resolve(),fechar(){}};}}:req(n);
    globalThis.__end='Sem endereço: x';enderecoTailscale=async()=>__end;manterAcordado=()=>{};`);
  assert.equal((await h.call('web:ligar', true)).endereco, 'Sem endereço: x');
  h.evaluate("__end='https://novo'");
  assert.equal((await h.call('web:ligar', true)).endereco, 'https://novo');
  assert.equal(h.evaluate('__n'), 1);
  assert.equal((await h.call('web:ligar', false)).senha, '');
});

test('cartão Celular não fala de telemetria', () => {
  const cartao = ler('renderer/index.html').match(/<div class="aj-gtit">Celular<\/div>[\s\S]*?<\/section>/)[0];
  const src = ler('renderer/app.js'), pinta = src.slice(src.indexOf('function pintarWeb'), src.indexOf('let webLeitura'));
  assert.doesNotMatch(cartao + pinta, /telemetria/i);
});
