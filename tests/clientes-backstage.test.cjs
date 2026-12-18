'use strict';
// C4: os 7 clientes (fonte única) e o contexto do cliente no --append-system-prompt do Claude.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { CLIENTES, expandir, clienteDoCwd, acharDrive, normalizarCatalogo, blocoContexto } = require('../renderer/clientes-backstage');
const { lerTexto } = require('../caixa-catalogo');
const { loadMain } = require('./main-harness.cjs');

const ler = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const HOME = '/Users/qa';
// W1: o Drive do cliente é o caminho DENTRO do Google Drive; onde está montado, cada máquina descobre
const DRIVE = '[BASTIDORES PÓS]/PROJETOS-IA/';
const NUVEM = '/Library/CloudStorage', CONTA = 'GoogleDrive-conta@exemplo.com';
const DRIVE_MAC = HOME + NUVEM + '/' + CONTA + '/My Drive/[BASTIDORES PÓS]/PROJETOS-IA';
const HOME_WIN = 'C:\\Users\\Enzo', IGOR_WIN = HOME_WIN + '\\Projetos-IA\\CLIENTES\\14. IGOR RIZO';
const DRIVE_WIN = 'G:\\Meu Drive\\[BASTIDORES PÓS]\\PROJETOS-IA';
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
  const t = blocoContexto(c, { home: HOME, existe: (f) => f !== pasta + '/PAINEL.md', driveBase: DRIVE_MAC });
  assert.match(t, /^CLIENTE DESTA CONVERSA: André Bossay \(18\. ANDRÉ BOSSAY\)\n/);
  assert.ok(t.includes('Pasta local: ' + pasta + ' (na raiz dela: CLAUDE.md, ESTADO.md;'));
  assert.doesNotMatch(t, /PAINEL\.md|~\//);
  assert.ok(t.includes(HOME + '/Projetos-IA/Cérebro da Agência/2 - Clientes/André Bossay/00 - André Bossay (leia primeiro).md'));
  assert.ok(t.includes('Google Drive do cliente: ' + DRIVE_MAC + '/CLIENTES/02 - INFOPRODUTOS/18. ANDRÉ BOSSAY. Somente leitura'));
  assert.match(t, /Somente leitura, sob demanda: [^\n]*sem baixar tudo à toa/);
  assert.match(t, /use entre aspas\.$/);
  assert.doesNotMatch(t, /\\/, 'no Mac nenhuma barra invertida');
  assert.doesNotMatch(blocoContexto(c, { home: HOME, existe: () => false }), /CLAUDE\.md|ESTADO\.md/);
  assert.ok(t.length < 1200, 'bloco curto');
});

/* ---------- W1: Windows e Drive achado na hora ---------- */
test('W1: expandir troca o "~" com a barra do sistema da pasta do usuário', () => {
  assert.equal(expandir('~/Projetos-IA/CLIENTES/14. IGOR RIZO', HOME), HOME + '/Projetos-IA/CLIENTES/14. IGOR RIZO');
  assert.equal(expandir('~/Projetos-IA/CLIENTES/14. IGOR RIZO', HOME_WIN), IGOR_WIN);
  assert.equal(expandir('~\\Projetos-IA\\CLIENTES/14. IGOR RIZO', HOME_WIN), IGOR_WIN);
  assert.equal(expandir('~/Projetos-IA', HOME_WIN + '\\'), HOME_WIN + '\\Projetos-IA', 'barra sobrando no fim do HOME');
  assert.equal(expandir('~/Projetos-IA', 'C:/Users/Enzo'), HOME_WIN + '\\Projetos-IA', 'HOME do Windows escrito com "/"');
  assert.equal(expandir('~', HOME_WIN), HOME_WIN);
  assert.equal(expandir('~', HOME), HOME);
  for (const p of ['', '/abs/x', IGOR_WIN, '~x/y', 'vps:/opt/x']) assert.equal(expandir(p, HOME_WIN), p, 'o que não começa por "~" fica como veio: ' + p);
  assert.equal(expandir(null, HOME), '');
});

test('W1: acha o cliente pela pasta no Windows: "\\" ou "/", subpasta, barra no fim, caixa e NFD', () => {
  const id = (cwd, home = HOME_WIN) => (clienteDoCwd(cwd, home) || {}).id;
  for (const c of CLIENTES) {
    const pasta = HOME_WIN + c.pasta.slice(1).replace(/\//g, '\\');
    for (const p of [pasta, pasta + '\\', pasta + '\\LANÇAMENTOS\\X', pasta + '\\LANÇAMENTOS/X', pasta.replace(/\\/g, '/'), pasta.replace(/\\/g, '/') + '/', c.pasta, c.pasta.replace(/\//g, '\\')]) {
      assert.equal(id(p.normalize('NFC')), c.id, p);
      assert.equal(id(p.normalize('NFD')), c.id, p + ' (NFD)');
    }
  }
  assert.equal(id(IGOR_WIN), '14. IGOR RIZO');
  assert.equal(id(IGOR_WIN + '\\TRÁFEGO\\CAPTAÇÃO\\LEVA 01'), '14. IGOR RIZO');
  assert.equal(id('c:\\users\\enzo\\projetos-ia\\clientes\\14. igor rizo'), '14. IGOR RIZO', 'o Windows não liga para maiúscula');
  assert.equal(id(IGOR_WIN, 'C:/Users/Enzo/'), '14. IGOR RIZO', 'HOME com "/" e barra no fim');
  for (const p of ['', null, HOME_WIN, HOME_WIN + '\\Projetos-IA', HOME_WIN + '\\Projetos-IA\\CLIENTES', HOME_WIN + '\\Projetos-IA\\CLIENTES\\20. PRESLEY CAMARGO',
    IGOR_WIN + ' ANTIGO', 'D:\\Users\\Enzo\\Projetos-IA\\CLIENTES\\14. IGOR RIZO', 'C:\\Users\\Outro\\Projetos-IA\\CLIENTES\\14. IGOR RIZO',
    'vps:/Projetos-IA/CLIENTES/14. IGOR RIZO']) assert.equal(id(p), undefined, String(p));
  // no Mac a barra invertida é letra de nome de pasta e a caixa conta: nada de Windows vaza para lá
  assert.equal(id(IGOR_WIN, HOME), undefined);
  assert.equal(id(HOME + '/projetos-ia/clientes/14. igor rizo', HOME), undefined);
});

test('W1: o Drive é achado no Mac (My Drive ou Meu Drive, qualquer conta) e sem e-mail fixo no código', () => {
  const nuvem = HOME + NUVEM, alvo = (conta, m) => nuvem + '/' + conta + '/' + m + '/[BASTIDORES PÓS]/PROJETOS-IA';
  const achar = (contas, existentes) => acharDrive({ plataforma: 'darwin', home: HOME,
    listar: (d) => { assert.equal(d, nuvem); return contas; }, existe: (f) => existentes.includes(f) });
  assert.equal(achar([CONTA], [DRIVE_MAC]), DRIVE_MAC);
  assert.equal(achar(['Dropbox', 'GoogleDrive-a@b.com', 'OneDrive-X'], [alvo('GoogleDrive-a@b.com', 'Meu Drive')]), alvo('GoogleDrive-a@b.com', 'Meu Drive'));
  assert.equal(achar(['GoogleDrive-a@b.com', 'GoogleDrive-z@b.com'], [alvo('GoogleDrive-z@b.com', 'My Drive')]), alvo('GoogleDrive-z@b.com', 'My Drive'), 'a conta que tem a pasta');
  assert.equal(achar(['Dropbox', 'GoogleDrive-a@b.com'], [alvo('Dropbox', 'My Drive')]), '', 'só conta do Google Drive');
  assert.equal(achar([CONTA], []), '');
  assert.equal(achar([], [DRIVE_MAC]), '');
  assert.equal(acharDrive({ plataforma: 'darwin', home: HOME, listar: () => { throw new Error('EPERM'); }, existe: () => true }), '', 'pasta que não lê não derruba');
  assert.equal(acharDrive({ plataforma: 'linux', home: HOME, listar: () => [CONTA], existe: () => true }), '');
  assert.doesNotMatch(ler('renderer/clientes-backstage.js') + ler('renderer/caixa-ferramentas.js') + ler('renderer/seletor-cliente.js'), /@gmail\.com|GoogleDrive-\w/);
  assert.doesNotMatch(ler('main.js'), /@gmail\.com|GoogleDrive-\w/);
});

test('W1: o Drive é achado no Windows: unidade montada (G: primeiro) ou a pasta Google Drive do usuário', () => {
  const achar = (existentes, perfil = HOME_WIN) => acharDrive({ plataforma: 'win32', home: HOME_WIN, perfil,
    listar: () => { throw new Error('no Windows não lista nada'); }, existe: (f) => existentes.includes(f) });
  const dentro = '\\[BASTIDORES PÓS]\\PROJETOS-IA';
  for (const u of ['G', 'H', 'D', 'E', 'F', 'I']) for (const m of ['My Drive', 'Meu Drive']) {
    const f = u + ':\\' + m + dentro;
    assert.equal(achar([f]), f, f);
  }
  assert.equal(achar(['H:\\My Drive' + dentro, 'G:\\Meu Drive' + dentro]), DRIVE_WIN, 'G: vem antes de H:');
  assert.equal(achar(['C:\\My Drive' + dentro, 'Z:\\My Drive' + dentro]), '', 'só as unidades combinadas');
  for (const f of [HOME_WIN + '\\Google Drive\\My Drive' + dentro, HOME_WIN + '\\Google Drive\\Meu Drive' + dentro, HOME_WIN + '\\Google Drive' + dentro]) assert.equal(achar([f]), f, f);
  assert.equal(achar(['D:\\Perfil\\Google Drive\\Meu Drive' + dentro], 'D:\\Perfil'), 'D:\\Perfil\\Google Drive\\Meu Drive' + dentro, '%USERPROFILE% manda');
  assert.equal(achar(['C:\\Users\\Enzo\\Google Drive\\My Drive' + dentro], null), HOME_WIN + '\\Google Drive\\My Drive' + dentro, 'sem %USERPROFILE%, vale o HOME');
  assert.equal(achar([]), '');
  assert.equal(acharDrive({ plataforma: 'win32', home: HOME_WIN, listar: () => [], existe: () => { throw new Error('unidade sem disco'); } }), '', 'unidade que dá erro não derruba');
});

test('W1: bloco de contexto no Windows usa só "\\" e nunca um caminho do Mac', () => {
  const c = CLIENTES[0];
  const vistos = [];
  const t = blocoContexto(c, { home: HOME_WIN, existe: (f) => { vistos.push(f); return !f.endsWith('PAINEL.md'); }, driveBase: DRIVE_WIN });
  assert.deepEqual(vistos, ['CLAUDE.md', 'ESTADO.md', 'PAINEL.md'].map((f) => IGOR_WIN + '\\' + f));
  assert.ok(t.includes('- Pasta local: ' + IGOR_WIN + ' (na raiz dela: CLAUDE.md, ESTADO.md;'));
  assert.ok(t.includes(': ' + HOME_WIN + '\\Projetos-IA\\Cérebro da Agência\\2 - Clientes\\Igor Rizo\\00 - Igor Rizo (leia primeiro).md\n'));
  assert.ok(t.includes('- Google Drive do cliente: ' + DRIVE_WIN + '\\CLIENTES\\02 - INFOPRODUTOS\\14. IGOR RIZO. Somente leitura, sob demanda:'));
  assert.doesNotMatch(t, /Library|CloudStorage|~|[A-Za-z0-9\]]\/[A-Za-z0-9\[]/, 'nem "~", nem pasta do Mac, nem caminho com "/"');
  // a agência (pasta fora de CLIENTES) e a barra sobrando no fim da raiz do Drive
  const a = blocoContexto(CLIENTES[6], { home: HOME_WIN, existe: () => false, driveBase: DRIVE_WIN + '\\' });
  assert.ok(a.includes('- Pasta local: ' + HOME_WIN + '\\Projetos-IA\\00. AGÊNCIA - BACKSTAGE\n'));
  assert.ok(a.includes(DRIVE_WIN + '\\00. AGÊNCIA - BACKSTAGE. Somente leitura'));
});

test('W1: sem o Drive montado vai o caminho dentro do Google Drive, no Mac e no Windows', () => {
  for (const [home, pasta] of [[HOME, HOME + '/Projetos-IA/CLIENTES/14. IGOR RIZO'], [HOME_WIN, IGOR_WIN]]) {
    for (const driveBase of [undefined, '', null]) {
      const t = blocoContexto(CLIENTES[0], { home, existe: () => false, driveBase });
      assert.ok(t.includes('- Pasta local: ' + pasta + '\n'), home);
      assert.ok(t.includes('caminho dentro do Google Drive): [BASTIDORES PÓS]/PROJETOS-IA/CLIENTES/02 - INFOPRODUTOS/14. IGOR RIZO. Somente leitura, sob demanda:'), home);
      assert.match(t, /não está montado como pasta neste computador/);
      assert.doesNotMatch(t, /Library|CloudStorage|GoogleDrive-|My Drive|Meu Drive|[A-Z]:\\(My|Meu)/, 'nenhum caminho de disco inventado');
      assert.doesNotMatch(t, /use entre aspas/);
      assert.ok(t.length < 1200, 'bloco curto');
    }
  }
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
    // W1: neste computador de teste o Drive não está montado → o caminho dentro do Google Drive
    assert.ok(t.includes('caminho dentro do Google Drive): ' + DRIVE + 'CLIENTES/02 - INFOPRODUTOS/14. IGOR RIZO. Somente leitura'));
    assert.doesNotMatch(t, /CloudStorage/);
    assert.equal(args[args.indexOf('--input-format') + 1], 'stream-json');
    assert.equal(args[args.indexOf('--output-format') + 1], 'stream-json');
  }
  assert.match(sistema(subir(h, { cwd: (h.HOME + '/Projetos-IA/00. AGÊNCIA - BACKSTAGE/PROCESSOS').normalize('NFD') })), /CLIENTE DESTA CONVERSA: Agência Backstage/);
  // com as respostas visuais desligadas e sem ultracode, o bloco vai sozinho
  h.evaluate('respostasVisuaisAgora = () => false');
  assert.ok(sistema(subir(h, { cwd: pasta })).startsWith(MARCA));
});

test('W1 main: com o Google Drive montado, o contexto leva o caminho achado nesta máquina', () => {
  const h = loadMain();
  const pasta = h.HOME + '/Projetos-IA/CLIENTES/14. IGOR RIZO';
  const montado = h.HOME + NUVEM + '/' + CONTA + '/Meu Drive/[BASTIDORES PÓS]/PROJETOS-IA';
  h.listagens.set(h.HOME + NUVEM, ['Dropbox', CONTA]);
  assert.match(sistema(subir(h, { cwd: pasta })), /caminho dentro do Google Drive\): \[BASTIDORES PÓS\]/, 'a conta existe, mas a pasta ainda não baixou');
  h.mkdir(montado);
  const t = sistema(subir(h, { cwd: pasta + '/LANÇAMENTOS' }));
  assert.ok(t.includes('- Google Drive do cliente: ' + montado + '/CLIENTES/02 - INFOPRODUTOS/14. IGOR RIZO. Somente leitura'), 'achou sem reabrir o app');
  assert.doesNotMatch(t, /caminho dentro do Google Drive/);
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
