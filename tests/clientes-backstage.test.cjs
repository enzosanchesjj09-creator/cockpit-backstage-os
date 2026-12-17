'use strict';
// C4: os 7 clientes (fonte única) e o contexto do cliente no --append-system-prompt do Claude.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CLIENTES, clienteDoCwd, normalizarCatalogo, blocoContexto } = require('../renderer/clientes-backstage');
const { lerTexto } = require('../caixa-catalogo');
const { loadMain } = require('./main-harness.cjs');

const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const HOME = '/Users/qa';
const DRIVE = '~/Library/CloudStorage/GoogleDrive-enzosanchesjj09@gmail.com/My Drive/[BASTIDORES PÓS]/PROJETOS-IA/';
const IDS = ['14. IGOR RIZO', '13. VINICIUS MELO', '18. ANDRÉ BOSSAY', '16. FRANCISCO AMARAL', '19. PEDRO QUADRADO', '22. ANA ESTEVES', '00. AGÊNCIA - BACKSTAGE'];

test('são exatamente os 7 clientes, na ordem, com pasta, Cérebro e Drive', () => {
  assert.deepEqual(CLIENTES.map((c) => c.id), IDS);
  assert.deepEqual(CLIENTES.map((c) => c.nome), ['Igor Rizo', 'Vinícius Melo', 'André Bossay', 'Francisco Amaral', 'Pedro Quadrado', 'Ana Esteves', 'Agência Backstage']);
  assert.deepEqual(CLIENTES.map((c) => c.sigla), ['IR', 'VM', 'AB', 'FA', 'PQ', 'AE', 'BS']);
  assert.deepEqual(CLIENTES[1], {
    id: '13. VINICIUS MELO', nome: 'Vinícius Melo', sigla: 'VM',
    pasta: '~/Projetos-IA/CLIENTES/13. VINICIUS MELO',
    cerebro: '~/Projetos-IA/Cérebro da Agência/2 - Clientes/Vinicius Melo/00 - Vinicius Melo (leia primeiro).md',
    drive: DRIVE + 'CLIENTES/02 - INFOPRODUTOS/13. VINICIUS MELO',
  });
  assert.deepEqual(CLIENTES[6], {
    id: '00. AGÊNCIA - BACKSTAGE', nome: 'Agência Backstage', sigla: 'BS',
    pasta: '~/Projetos-IA/00. AGÊNCIA - BACKSTAGE',
    cerebro: '~/Projetos-IA/Cérebro da Agência/2 - Clientes/Backstage',
    drive: DRIVE + '00. AGÊNCIA - BACKSTAGE',
  });
});

test('acha o cliente pela pasta: raiz, subpasta, barra no fim, "~" e acento NFC ou NFD', () => {
  const id = (cwd, home = HOME) => (clienteDoCwd(cwd, home) || {}).id;
  for (const c of CLIENTES) {
    const pasta = HOME + c.pasta.slice(1);
    for (const p of [pasta, pasta + '/', pasta + '/LANÇAMENTOS/X', c.pasta]) {
      assert.equal(id(p.normalize('NFC')), c.id, p);
      assert.equal(id(p.normalize('NFD')), c.id, p + ' (NFD)');
    }
  }
  assert.notEqual('18. ANDRÉ BOSSAY'.normalize('NFD'), '18. ANDRÉ BOSSAY', 'o NFD do teste é mesmo outro texto');
  for (const p of ['', null, undefined, HOME, HOME + '/Projetos-IA', HOME + '/Projetos-IA/CLIENTES', HOME + '/Projetos-IA/CLIENTES/20. PRESLEY CAMARGO',
    HOME + '/Projetos-IA/CLIENTES/14. IGOR RIZO ANTIGO', 'vps:/Projetos-IA/CLIENTES/14. IGOR RIZO', '/outro/Projetos-IA/CLIENTES/14. IGOR RIZO']) assert.equal(id(p), undefined, String(p));
  assert.equal(id('/Projetos-IA/CLIENTES/14. IGOR RIZO', ''), undefined, 'sem HOME ainda não dá para saber');
});

test('o bloco de contexto leva Cérebro, Drive só leitura e apenas os guias que existem', () => {
  const c = CLIENTES[2], pasta = HOME + '/Projetos-IA/CLIENTES/18. ANDRÉ BOSSAY';
  const t = blocoContexto(c, { home: HOME, existe: (f) => f !== pasta + '/PAINEL.md' });
  assert.match(t, /^CLIENTE DESTA CONVERSA: André Bossay \(18\. ANDRÉ BOSSAY\)\n/);
  assert.ok(t.includes('Pasta local: ' + pasta + ' (na raiz dela: CLAUDE.md, ESTADO.md;'));
  assert.doesNotMatch(t, /PAINEL\.md|~\//);
  assert.ok(t.includes(HOME + '/Projetos-IA/Cérebro da Agência/2 - Clientes/André Bossay/00 - André Bossay (leia primeiro).md'));
  assert.ok(t.includes('Google Drive do cliente: ' + HOME + DRIVE.slice(1) + 'CLIENTES/02 - INFOPRODUTOS/18. ANDRÉ BOSSAY'));
  assert.match(t, /Somente leitura, sob demanda: [^\n]*sem baixar tudo à toa/);
  assert.doesNotMatch(blocoContexto(c, { home: HOME, existe: () => false }), /CLAUDE\.md|ESTADO\.md/);
  assert.ok(t.length < 1200, 'bloco curto');
});

test('o catálogo da Caixa sai só com os 7, com os projetos reais e sem mexer no original', () => {
  const original = lerTexto(ler('renderer/caixa-ferramentas-catalogo.js'));
  const copia = structuredClone(original);
  const C = normalizarCatalogo(original);
  assert.deepEqual(original, copia);
  assert.deepEqual(C.clientes.map((c) => c.id), IDS);
  assert.ok(C.clientes.every((c) => c.principal === true && c.drive.startsWith(DRIVE)));
  assert.equal(C.clientes[0].projetos.length, 25);
  assert.deepEqual(C.clientes[0].leituras, original.clientes[0].leituras);
  assert.deepEqual(C.clientes[6].projetos, [{ id: '_geral', nome: 'Agência em geral', tag: '', tipo: '', pasta: '~/Projetos-IA/00. AGÊNCIA - BACKSTAGE', grupo: '' }]);
  assert.deepEqual(C.funis, original.funis);
  // ids em NFD no disco, fora de ordem, com a agência cadastrada e um dos 7 faltando
  const disco = structuredClone(original);
  disco.clientes = disco.clientes.filter((c) => c.id !== '22. ANA ESTEVES').reverse().map((c) => ({ ...c, id: c.id.normalize('NFD') }));
  disco.clientes.push({ id: IDS[6], nome: 'X', pasta: '~/x', projetos: [{ id: 'P1', nome: 'P1', tag: '', tipo: '', pasta: '~/x/P1', grupo: '' }] });
  const D = normalizarCatalogo(disco);
  assert.deepEqual(D.clientes.map((c) => c.id), IDS);
  assert.equal(D.clientes[2].projetos.length, 6);
  assert.equal(D.clientes[5].projetos[0].id, '_geral');
  assert.equal(D.clientes[5].projetos[0].pasta, '~/Projetos-IA/CLIENTES/22. ANA ESTEVES');
  assert.deepEqual([D.clientes[6].nome, D.clientes[6].projetos[0].id], ['Agência Backstage', 'P1']);
});

/* ---------- main.js ---------- */
function subir(h, opts) {
  h.evaluate('claudeStart("p1", ' + JSON.stringify(opts) + ')');
  const p = h.spawned.filter((x) => x.args.includes('--print')).at(-1);
  assert.ok(p, 'o Claude subiu');
  return p.args;
}
const sistema = (args) => {
  const n = args.filter((a) => a === '--append-system-prompt').length;
  assert.ok(n <= 1, 'um --append-system-prompt só');
  return n ? args[args.indexOf('--append-system-prompt') + 1] : '';
};
const MARCA = 'CLIENTE DESTA CONVERSA';

test('main: Claude em pasta de cliente recebe o contexto, junto do que já ia', () => {
  const h = loadMain();
  const pasta = h.HOME + '/Projetos-IA/CLIENTES/14. IGOR RIZO';
  h.put(pasta + '/ESTADO.md', 'x');
  for (const approval of ['bypass', 'manual']) {
    const args = subir(h, { cwd: pasta, approval, effort: 'max' }), t = sistema(args);
    assert.ok(t.startsWith('Ultracode is on'), 'o texto de antes continua na frente');
    assert.match(t, /```grafico/);
    assert.equal(t.split(MARCA).length, 2, 'entra uma vez só');
    assert.ok(t.includes(MARCA + ': Igor Rizo (14. IGOR RIZO)\n- Pasta local: ' + pasta + ' (na raiz dela: ESTADO.md;'));
    assert.ok(t.includes(h.HOME + DRIVE.slice(1) + 'CLIENTES/02 - INFOPRODUTOS/14. IGOR RIZO. Somente leitura'));
    assert.equal(args[args.indexOf('--input-format') + 1], 'stream-json');
    assert.equal(args[args.indexOf('--output-format') + 1], 'stream-json');
  }
  assert.match(sistema(subir(h, { cwd: (h.HOME + '/Projetos-IA/00. AGÊNCIA - BACKSTAGE/PROCESSOS').normalize('NFD') })), /CLIENTE DESTA CONVERSA: Agência Backstage/);
  // com as respostas visuais desligadas e sem ultracode, o bloco vai sozinho
  h.evaluate('respostasVisuaisAgora = () => false');
  assert.ok(sistema(subir(h, { cwd: pasta })).startsWith(MARCA));
});

test('main: fora dos 7, na VPS e em IA de chave não entra nada de cliente', () => {
  const h = loadMain();
  const pasta = h.HOME + '/Projetos-IA/CLIENTES/';
  for (const cwd of [h.HOME, h.HOME + '/Projetos-IA', pasta + '20. PRESLEY CAMARGO', 'vps:/opt/x']) assert.ok(!subir(h, { cwd }).join('\n').includes(MARCA), cwd);
  h.evaluate('provedores.ambiente = () => ({})');
  assert.ok(!subir(h, { cwd: pasta + '14. IGOR RIZO', provedor: 'deepseek', model: 'deepseek-chat' }).join('\n').includes(MARCA));
});

test('index.html: seletor na ilha das abas, módulo antes de quem usa, nada no celular', () => {
  const html = ler('renderer/index.html');
  const centro = html.split('<div id="abasCentro">')[1].split('<div id="abasDir">')[0];
  assert.ok(centro.indexOf('id="btnCliente"') >= 0 && centro.indexOf('id="btnCliente"') < centro.indexOf('id="abasLista"'));
  const pos = (f) => { const i = html.indexOf('<script src="' + f + '">'); assert.ok(i > 0, f); return i; };
  assert.ok(pos('clientes-backstage.js') < pos('app.js') && pos('cadeiras-conversa.js') < pos('app.js'));
  assert.ok(pos('app.js') < pos('seletor-cliente.js') && pos('clientes-backstage.js') < pos('caixa-ferramentas.js'));
  assert.doesNotMatch(ler('renderer/index-web.html'), /btnCliente|seletor-cliente|cadeiras-conversa|clientes-backstage/);
  const css = ler('renderer/seletor-cliente.css');
  for (const id of ['#btnCliente', '#menuClientes']) assert.match(css, new RegExp(id + '\\{[^}]*-webkit-app-region:no-drag'), id);
  assert.ok(JSON.parse(ler('package.json')).build.files.includes('renderer/**/*'), 'o módulo vai no instalador');
});
