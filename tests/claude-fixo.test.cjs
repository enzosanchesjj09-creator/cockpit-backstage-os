'use strict';

/* C2: a 2.1.352 do Claude Code passou a vir dentro de um claude.app. Copiar só o executável
   quebrava a assinatura e o macOS matava todo chat na largada (SIGKILL, código 137).
   Aqui os dois formatos são montados numa pasta temporária, com disco de verdade. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { garantirSync, garantirAsync, pacoteDe } = require('../claude-fixo');

const pula = process.platform === 'win32' ? 'no Windows o caminho fixo não é usado' : false;
const script = (versao) => '#!/bin/sh\necho ' + versao + '\n';

function casa(t) {
  const raiz = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'claude-fixo-')));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  const origem = path.join(raiz, 'local/bin/claude'), fixo = path.join(raiz, 'cockpit/bin/claude');
  fs.mkdirSync(path.dirname(origem), { recursive: true });
  const apontar = (bin) => { fs.rmSync(origem, { force: true }); fs.symlinkSync(bin, origem); return bin; };
  const gravar = (arq, texto, modo) => { fs.mkdirSync(path.dirname(arq), { recursive: true }); fs.writeFileSync(arq, texto, { mode: modo || 0o644 });
    const quando = 1.7e9 + Number(/2\.1\.(\d+)/.exec(texto)[1]); fs.utimesSync(arq, quando, quando); };   // cada versão com a sua data
  return {
    origem, fixo, pastaFixa: path.dirname(fixo),
    solto(v) { const b = path.join(raiz, 'versions', v); gravar(b, script(v), 0o755); return apontar(b); },
    pacote(v) {
      const app = path.join(raiz, 'versions/bundles', v + '@abc', 'claude.app');
      gravar(path.join(app, 'Contents/Info.plist'), '<plist>' + v + '</plist>');
      gravar(path.join(app, 'Contents/_CodeSignature/CodeResources'), 'selo ' + v);
      gravar(path.join(app, 'Contents/MacOS/claude'), script(v), 0o755);
      return apontar(path.join(app, 'Contents/MacOS/claude'));
    },
    roda: () => execFileSync(fixo, { encoding: 'utf8' }).trim(),
    sobras: () => fs.readdirSync(path.dirname(fixo)).sort(),
  };
}

const semAssinatura = () => false;   // script de teste não é assinado: nem a cópia nem o original passam

test('C2: pacoteDe só reconhece executável dentro de .app/Contents/MacOS', { skip: pula }, () => {
  assert.equal(pacoteDe('/v/claude.app/Contents/MacOS/claude'), '/v/claude.app');
  assert.equal(pacoteDe('/v/versions/2.1.351'), '');
  assert.equal(pacoteDe('/v/x.app/claude'), '');
});

for (const [nome, garantir] of [['boot (síncrono)', garantirSync], ['segundo plano (assíncrono)', garantirAsync]]) {
  const rodar = (c, extra) => garantir({ origem: c.origem, fixo: c.fixo, assinado: semAssinatura, ...extra });

  test('C2 ' + nome + ': arquivo solto continua virando um arquivo no caminho fixo', { skip: pula }, async (t) => {
    const c = casa(t); c.solto('2.1.351');
    assert.equal(await rodar(c), true);
    assert.ok(fs.lstatSync(c.fixo).isFile());
    assert.equal(c.roda(), '2.1.351');
    assert.equal(await rodar(c), false, 'em dia: não copia de novo');
    assert.deepEqual(c.sobras(), ['claude']);
  });

  test('C2 ' + nome + ': pacote .app é copiado inteiro e o caminho real não muda entre versões', { skip: pula }, async (t) => {
    const c = casa(t); c.pacote('2.1.352');
    assert.equal(await rodar(c), true);
    const real = fs.realpathSync(c.fixo);
    assert.equal(real, path.join(c.pastaFixa, 'claude.app/Contents/MacOS/claude'));
    assert.ok(fs.existsSync(path.join(c.pastaFixa, 'claude.app/Contents/Info.plist')));
    assert.ok(fs.existsSync(path.join(c.pastaFixa, 'claude.app/Contents/_CodeSignature/CodeResources')));
    assert.equal(c.roda(), '2.1.352');
    assert.equal(await rodar(c), false, 'em dia: não copia de novo');

    c.pacote('2.1.353');
    assert.equal(await rodar(c), true);
    assert.equal(c.roda(), '2.1.353');
    assert.equal(fs.realpathSync(c.fixo), real, 'a permissão do macOS depende deste caminho');
    assert.deepEqual(c.sobras(), ['claude', 'claude.app']);
  });

  test('C2 ' + nome + ': cópia quebrada do defeito (só o executável, mesmo tamanho e data) é refeita', { skip: pula }, async (t) => {
    const c = casa(t); const bin = c.pacote('2.1.352'); const s = fs.statSync(bin);
    fs.mkdirSync(c.pastaFixa, { recursive: true });
    fs.copyFileSync(bin, c.fixo); fs.utimesSync(c.fixo, s.atime, s.mtime);
    assert.equal(await rodar(c), true);
    assert.ok(fs.lstatSync(c.fixo).isSymbolicLink());
    assert.equal(c.roda(), '2.1.352');
  });

  test('C2 ' + nome + ': pacote incompleto ou com sobra de cópia interrompida é refeito', { skip: pula }, async (t) => {
    const c = casa(t); c.pacote('2.1.352'); await rodar(c);
    fs.rmSync(path.join(c.pastaFixa, 'claude.app/Contents/Info.plist'));
    fs.mkdirSync(path.join(c.pastaFixa, 'claude.app.novo/lixo'), { recursive: true });
    fs.mkdirSync(path.join(c.pastaFixa, 'claude.app.velho/lixo'), { recursive: true });
    assert.equal(await rodar(c), true);
    assert.ok(fs.existsSync(path.join(c.pastaFixa, 'claude.app/Contents/Info.plist')));
    assert.deepEqual(c.sobras(), ['claude', 'claude.app']);
  });

  test('C2 ' + nome + ': vai de solto para pacote e volta', { skip: pula }, async (t) => {
    const c = casa(t); c.solto('2.1.351'); await rodar(c);
    c.pacote('2.1.352'); await rodar(c); assert.equal(c.roda(), '2.1.352');
    const solto = c.solto('2.1.351'); await rodar(c); assert.equal(c.roda(), '2.1.351');
    assert.ok(fs.lstatSync(c.fixo).isFile());
    assert.equal(fs.readFileSync(solto, 'utf8'), script('2.1.351'));
    assert.deepEqual(c.sobras(), ['claude']);
  });

  test('C2 ' + nome + ': assinatura inválida na cópia em dia manda refazer', { skip: pula }, async (t) => {
    const c = casa(t); c.pacote('2.1.352'); await rodar(c);
    let ruim = true;
    const assinado = (alvo) => !(ruim && alvo === c.fixo + '.app');
    assert.equal(await rodar(c, { assinado }), true);
    ruim = false;
    assert.equal(await rodar(c, { assinado }), false);
  });

  test('C2 ' + nome + ': cópia nova que sai inválida não derruba a que funcionava', { skip: pula }, async (t) => {
    const c = casa(t); c.pacote('2.1.352'); await rodar(c);
    c.pacote('2.1.353');
    await assert.rejects(async () => rodar(c, { assinado: (alvo) => !alvo.endsWith('.novo') }), /assinatura inválida/);
    assert.equal(c.roda(), '2.1.352');
    assert.deepEqual(c.sobras(), ['claude', 'claude.app']);
  });
}

test('C2: dois pedidos em segundo plano ao mesmo tempo não se atropelam', { skip: pula }, async (t) => {
  const c = casa(t); c.pacote('2.1.352');
  const o = { origem: c.origem, fixo: c.fixo, assinado: semAssinatura };
  assert.deepEqual(await Promise.all([garantirAsync(o), garantirAsync(o)]), [true, false]);
  assert.equal(c.roda(), '2.1.352');
});

test('C2: cópia que não responde é refeita com o app aberto, e o original é a reserva', async () => {
  const { loadMain } = require('./main-harness.cjs');
  for (const conserta of [true, false]) {
    const h = loadMain();
    h.put(h.HOME + '/.local/bin/claude', 'x'); h.put(h.HOME + '/.cockpit-backstage-os/bin/claude', 'x');
    h.evaluate(`CLAUDE_BIN = CLAUDE_FIXO; globalThis.__refez = 0;
      usarClaudeDeCaminhoFixoAsync = async () => { __refez++; };
      rodar = async (bin) => ({ out: bin === CLAUDE_ORIGINAL || (bin === CLAUDE_FIXO && __refez && ${conserta}) ? '2.1.352' : '', errout: '' });`);
    const v = await h.evaluate('versoesDosMotores(true)');
    assert.equal(v.claude.instalada, '2.1.352');
    assert.equal(h.evaluate('__refez'), 1);
    assert.equal(h.evaluate('CLAUDE_BIN === CLAUDE_FIXO'), conserta);
  }
});

test('C2: troca de pasta que falha no meio devolve o pacote antigo', { skip: pula }, (t) => {
  const c = casa(t); c.pacote('2.1.352');
  garantirSync({ origem: c.origem, fixo: c.fixo, assinado: semAssinatura });
  c.pacote('2.1.353');
  const fsFalho = { ...fs, renameSync(a, b) { if (a.endsWith('.novo')) throw new Error('disco'); return fs.renameSync(a, b); } };
  assert.throws(() => garantirSync({ fs: fsFalho, origem: c.origem, fixo: c.fixo, assinado: semAssinatura }), /disco/);
  assert.equal(c.roda(), '2.1.352');
});

// Assinatura de verdade (local, sem certificado) num pacote de mentira: é o defeito como aconteceu.
test('C2: com codesign real, só o executável reprova e a cópia do pacote passa', { skip: process.platform !== 'darwin' && 'só no Mac' }, async (t) => {
  const confere = (alvo) => { try { execFileSync('/usr/bin/codesign', ['--verify', alvo], { stdio: 'ignore' }); return true; } catch { return false; } };
  for (const garantir of [garantirSync, garantirAsync]) {
    const c = casa(t), bin = c.pacote('2.1.352'), app = pacoteDe(bin);
    fs.writeFileSync(path.join(app, 'Contents/Info.plist'), '<?xml version="1.0" encoding="UTF-8"?>\n<plist version="1.0"><dict>' +
      '<key>CFBundleIdentifier</key><string>teste.claude-fixo</string><key>CFBundleExecutable</key><string>claude</string>' +
      '<key>CFBundlePackageType</key><string>APPL</string></dict></plist>\n');
    fs.rmSync(path.join(app, 'Contents/_CodeSignature'), { recursive: true });
    fs.copyFileSync('/bin/echo', bin);
    execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', app], { stdio: 'ignore' });
    assert.ok(confere(app), 'o original está assinado');

    const s = fs.statSync(bin);
    fs.mkdirSync(c.pastaFixa, { recursive: true });
    fs.copyFileSync(bin, c.fixo); fs.utimesSync(c.fixo, s.atime, s.mtime);
    assert.equal(confere(c.fixo), false, 'o jeito antigo de copiar quebra a assinatura');

    assert.equal(await garantir({ origem: c.origem, fixo: c.fixo }), true);
    assert.ok(confere(c.fixo), 'a cópia nova passa na conferência');
    assert.equal(execFileSync(c.fixo, ['vivo'], { encoding: 'utf8' }).trim(), 'vivo');
    assert.equal(await garantir({ origem: c.origem, fixo: c.fixo }), false);
  }
});

test('C2: main usa o módulo nos dois caminhos, não mexe no Windows e o módulo vai no app', () => {
  const raiz = path.join(__dirname, '..');
  const src = fs.readFileSync(path.join(raiz, 'main.js'), 'utf8');
  for (const [marca, chamada] of [['\nfunction usarClaudeDeCaminhoFixo()', 'garantirSync'], ['async function usarClaudeDeCaminhoFixoAsync()', 'await claudeFixo.garantirAsync']]) {
    const ini = src.indexOf(marca), corpo = src.slice(ini, src.indexOf('\n}\n', ini));
    assert.ok(ini > 0 && corpo.includes(chamada), marca);
    assert.ok(corpo.indexOf('if (EH_WIN) return;') > 0 && corpo.indexOf('if (EH_WIN) return;') < corpo.indexOf(chamada));
  }
  assert.ok(require('../package.json').build.files.includes('claude-fixo.js'));
});
