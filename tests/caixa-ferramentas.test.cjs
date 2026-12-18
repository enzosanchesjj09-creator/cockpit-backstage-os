'use strict';
// Caixa de Ferramentas: leitura segura do catálogo do disco, o botão na barra lateral e a CSP.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { lerTexto, lerDoDisco, caminhoDoCatalogo, TETO_BYTES } = require('../caixa-catalogo');
const { normalizarCatalogo } = require('../renderer/clientes-backstage');
const { loadMain } = require('./main-harness.cjs');

const raiz = path.join(__dirname, '..');
const ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const EMBUTIDO = ler('renderer/caixa-ferramentas-catalogo.js');
const catalogo = () => lerTexto(EMBUTIDO);
const emJs = (c) => 'window.CATALOGO = ' + JSON.stringify(c) + ';\n';

function casa(t, conteudo) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'caixa-'));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const arq = caminhoDoCatalogo(home);
  fs.mkdirSync(path.dirname(arq), { recursive: true });
  if (conteudo !== undefined) fs.writeFileSync(arq, conteudo);
  return { home, arq };
}

test('o catálogo embutido passa na conferência do formato', () => {
  const c = catalogo();
  assert.ok(c);
  assert.equal(c.gerado, '2026-12-17 16:20');
  assert.deepEqual([c.clientes.length, c.funis.length, c.entregas.length, c.lentes.length], [11, 18, 23, 8]);
});

test('arquivo bom do disco é lido', (t) => {
  const c = catalogo(); c.gerado = '2027-01-02 08:00';
  const { home } = casa(t, emJs(c));
  assert.deepEqual(lerDoDisco({ fs, home }), c);
});

test('catálogo do disco com a agência em primeiro lugar continua aceito, e a Caixa fica só com os 7', (t) => {
  const c = catalogo(), AG = '00. AGÊNCIA - BACKSTAGE', pasta = '~/Projetos-IA/' + AG;
  c.gerado = '2027-01-02 08:00';
  c.clientes.unshift({ id: AG, nome: 'Agência', pasta, projetos: [{ id: 'P', nome: 'P', tag: '', tipo: '', pasta: pasta + '/P', grupo: '' }] });
  const lido = lerDoDisco({ fs, home: casa(t, emJs(c)).home });
  assert.ok(lido); assert.equal(lido.clientes.length, 12);
  const C = normalizarCatalogo(lido);
  assert.deepEqual(C.clientes.map((x) => x.id), ['14. IGOR RIZO', '13. VINICIUS MELO', '18. ANDRÉ BOSSAY', '16. FRANCISCO AMARAL', '19. PEDRO QUADRADO', '22. ANA ESTEVES', AG]);
  assert.ok(C.clientes.every((x) => x.principal && x.drive));
  assert.ok(lerTexto(emJs(C)), 'o catálogo só com os 7 também passa no formato');
  // a tela filtra nos dois caminhos (embutido e disco) e não tem mais "Mais clientes"
  const js = ler('renderer/caixa-ferramentas.js');
  assert.match(js, /let C = soOsSete\(window\.CATALOGO\)/); assert.match(js, /C = soOsSete\(novo\)/);
  assert.doesNotMatch(js, /Mais clientes/); assert.match(js, /Google Drive do cliente \(só leitura sob demanda/);
});

test('lixo, formato torto e código são recusados sem executar nada', () => {
  for (const x of ['', 'lixo', '{}', 'window.CATALOGO = {;', '}{', null, undefined, 42, 'window.CATALOGO = [1];']) assert.equal(lerTexto(x), null, String(x));
  globalThis.__cfExecutou = false;
  assert.equal(lerTexto('window.CATALOGO = {"a": (globalThis.__cfExecutou = true)};'), null);
  assert.equal(globalThis.__cfExecutou, false);
  delete globalThis.__cfExecutou;
  for (const campo of ['tipo_tag', 'funis', 'cadeiras', 'entregas', 'lentes', 'periodos', 'pautas', 'clientes', 'gerado', 'diario']) {
    const c = catalogo(); delete c[campo];
    assert.equal(lerTexto(emJs(c)), null, 'sem ' + campo);
  }
  for (const estraga of [(c) => { c.clientes = []; }, (c) => { c.clientes[0].projetos = []; }, (c) => { c.clientes[0].pasta = 'vps:/x'; },
    (c) => { c.funis[0].cursos = 'x'; }, (c) => { c.entregas[0].dica = null; }, (c) => { c.lentes[0].skills = {}; }, (c) => { c.gerado = 'zzz'; }]) {
    const c = catalogo(); estraga(c);
    assert.equal(lerTexto(emJs(c)), null, estraga.toString());
  }
});

test('arquivo grande é recusado pelo tamanho, antes de ler', (t) => {
  const c = catalogo(); c.sobra = 'x'.repeat(TETO_BYTES);
  assert.equal(lerTexto(emJs(c)), null);
  const { home } = casa(t, emJs(c));
  assert.equal(lerDoDisco({ fs: { statSync: fs.statSync, readFileSync: () => assert.fail('não podia ler') }, home }), null);
});

test('sem arquivo, ou com uma pasta no lugar dele, volta null', (t) => {
  assert.equal(lerDoDisco({ fs, home: casa(t).home }), null);
  const { home, arq } = casa(t); fs.mkdirSync(arq);
  assert.equal(lerDoDisco({ fs, home }), null);
});

test('no main: o canal só lê o caminho fixo, ignora o que vier da tela e não vai para o celular', () => {
  const h = loadMain();
  const c = catalogo(); c.gerado = '2027-01-02 08:00';
  // o caminho sai de dentro do main simulado (sempre com '/'): calculado aqui fora, no Windows viria com '\' e o arquivo não seria achado
  h.files.set(h.evaluate("require('./caixa-catalogo').caminhoDoCatalogo(HOME)"), Buffer.from(emJs(c)));
  h.files.set('/outro.js', Buffer.from('segredo'));
  assert.equal(h.call('caixa:catalogo', '/outro.js').gerado, c.gerado);
  assert.equal(h.evaluate("'caixa:catalogo' in HANDLERS"), false);
  assert.doesNotMatch(ler('servidor-web.js') + ler('renderer/web.js'), /caixa:catalogo/);
  assert.ok(JSON.parse(ler('package.json')).build.files.includes('caixa-catalogo.js'));
  assert.doesNotMatch(ler('caixa-catalogo.js'), /\beval\(|new Function|vm\./);
});

test('index.html: botão na barra lateral, só script do próprio app e nada no celular', () => {
  const html = ler('renderer/index.html');
  const nav = html.match(/<nav id="activitybar">([\s\S]*?)<\/nav>/)[1];
  const bt = nav.match(/<button[^>]*id="btnCaixaFerramentas"[^>]*>/)[0];
  assert.match(bt, /class="act"/); assert.match(bt, /title="Caixa de Ferramentas"/);
  assert.doesNotMatch(bt, /data-view/, 'sem data-view: a lógica das vistas laterais não mexe nela');
  assert.match(html, /script-src 'self' 'wasm-unsafe-eval';/);
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length > 10);
  for (const [, attrs, dentro] of scripts) {
    const src = (attrs.match(/src="([^"]+)"/) || [])[1];
    assert.ok(src && !/^(?:[a-z]+:|\/\/)/i.test(src), 'script de fora ou inline: ' + attrs);
    assert.equal(dentro.trim(), '');
  }
  assert.doesNotMatch(html, /\son(?:click|load|error|input)=/i);
  const ordem = (f) => scripts.findIndex((s) => s[1].includes('"' + f + '"'));
  assert.ok(ordem('app.js') < ordem('caixa-ferramentas-catalogo.js') && ordem('caixa-ferramentas-catalogo.js') < ordem('caixa-ferramentas.js'));
  assert.doesNotMatch(ler('renderer/index-web.html'), /caixa-ferramentas|btnCaixaFerramentas/);
});

test('a tela não usa eval, link cockpit:// nem HTML vindo do catálogo', () => {
  const js = ler('renderer/caixa-ferramentas.js');
  assert.doesNotMatch(js, /\beval\(|new Function|innerHTML|location\.href|:\/\/nova/);
  const ids = [...ler('renderer/index.html').split('id="cf-caixa"')[1].split('<script')[0].split('id="novaAba"')[0].matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(ids.includes('cf-previa'));
  for (const id of ids) if (id !== 'novaAba') assert.match(id, /^cf-/);
  const alvo = {}; vm.runInNewContext(EMBUTIDO, { window: alvo });
  assert.equal(JSON.stringify(alvo.CATALOGO), JSON.stringify(catalogo()), 'o embutido é só dado');
});
