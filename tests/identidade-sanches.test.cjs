'use strict';
// Cockpit Backstage OS: identidade própria e nada de porta aberta. Estes testes NÃO ligam os recursos.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const { loadMain } = require('./main-harness.cjs');

const raiz = path.resolve(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const pkg = JSON.parse(ler('package.json'));
const fontes = () => [...fs.readdirSync(raiz).filter((f) => f.endsWith('.js')),
  ...fs.readdirSync(path.join(raiz, 'renderer')).filter((f) => f.endsWith('.js')).map((f) => 'renderer/' + f)];

test('nome, id e pasta de dados são os nossos', () => {
  const id = require('../identidade');
  assert.equal(pkg.name, 'cockpit-backstage-os');
  assert.equal(pkg.build.appId, id.APP_ID);
  assert.equal(pkg.build.productName, id.NOME);
  assert.ok(pkg.build.files.includes('identidade.js'));
  assert.match(ler('scripts/assinar-mac.cjs'), /identifier "com\.sanchesbastidores\.cockpit-backstage-os"/);
});

test('o main troca nome e userData antes da trava de instância e de qualquer leitura', () => {
  const src = ler('main.js');
  const nome = src.indexOf('app.setName('), dados = src.indexOf("app.setPath('userData'");
  assert.ok(nome > 0 && dados > nome);
  for (const depois of ['app.requestSingleInstanceLock', "app.getPath('userData')", 'fs.readFileSync(', "require('./plataforma')"]) {
    assert.ok(src.indexOf(depois) > dados, depois + ' roda antes de trocar a pasta de dados');
  }
});

test('nenhum código aponta para a pasta de dados do Cockpit original', () => {
  const achados = [];
  for (const f of fontes()) ler(f).split('\n').forEach((l, i) => {
    const s = f === 'leitura-mcp.js' ? l.replace("'.cockpit', '.cockpit-backstage-os'", '') : l;   // lista de pastas secretas: as duas
    if (/['"`/]\.cockpit(?![-\w])|Application Support\/cockpit(?!-)|cockpit:\/\//.test(s)) achados.push(f + ':' + (i + 1) + ' ' + l.trim().slice(0, 120));
  });
  assert.deepEqual(achados, []);
  const { PASTAS_SECRETAS_LISTA } = require('../leitura-mcp');
  for (const p of ['.cockpit', '.cockpit-backstage-os']) assert.ok(PASTAS_SECRETAS_LISTA.includes(p));
});

test('acesso pelo celular e Jus IA: desligados, sem abrir porta e fora do pacote', async () => {
  // processo limpo: aqui o ligar-recursos.cjs nunca foi carregado
  const r = execFileSync(process.execPath, ['-e', `
    const net = require('net'); let portas = 0;
    net.Server.prototype.listen = function () { portas++; return this; };
    let recusou = false;
    try { require('./servidor-web').criar({ handlers: {}, ouvintes: new Set(), porta: 0, senha: 'x', somenteTailscale: true }); } catch { recusou = true; }
    require('./jusia').criarJusia({ HOME: '/nao-existe' }).garantir().then((ok) => console.log(JSON.stringify({ recusou, ok, portas })));
  `], { cwd: raiz, encoding: 'utf8' });
  assert.deepEqual(JSON.parse(r), { recusou: true, ok: false, portas: 0 });
  for (const f of ['servidor-web.js', 'jusia.js']) assert.ok(!pkg.build.files.includes(f), f);

  const h = loadMain();
  const ligou = await h.call('web:ligar', true);
  assert.equal(ligou.ligado, false); assert.ok(ligou.error);
  assert.equal(h.call('web:estado').ligado, false);
  assert.equal(h.evaluate('jusia'), null);
  assert.equal(h.spawned.length, 0, 'nem pergunta nada ao Tailscale');
});

test('tela viva desligada e publicar-tela.sh só avisa', { skip: process.platform === 'win32' }, () => {
  const h = loadMain();
  h.evaluate("process.env.COCKPIT_TELA_VIVA = '1'; prepararTelaViva()");
  assert.equal(h.evaluate('telaVivaPasta'), null);
  const r = spawnSync('/bin/bash', [path.join(raiz, 'publicar-tela.sh'), raiz], { encoding: 'utf8' });
  assert.equal(r.status, 1); assert.match(r.stderr, /desativado/);
});
