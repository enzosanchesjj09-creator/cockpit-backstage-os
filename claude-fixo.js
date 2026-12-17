'use strict';

/* Cópia do Claude Code num caminho que não muda (o porquê está no main.js, em CLAUDE_FIXO).

   Até a 2.1.351 o Claude era um arquivo solto: bastava copiar o arquivo. Desde a 2.1.352 ele vem
   dentro de um app (claude.app/Contents/MacOS/claude) e a assinatura da Apple cobre o pacote
   inteiro, Info.plist incluído. Copiar só o executável quebra a assinatura e o macOS mata o
   processo na largada (SIGKILL, código 137). Por isso, quando vem em pacote, copia o pacote:

     bin/claude.app/            o pacote inteiro, sempre neste mesmo lugar
     bin/claude                 atalho para claude.app/Contents/MacOS/claude

   Quem chama usa sempre bin/claude, nos dois formatos. Não roda no Windows (o main.js nem chama). */
const fsReal = require('fs');
const path = require('path');
const child = require('child_process');

const FOLGA_MS = 2;   // a data copiada pode perder a fração de milissegundo

// pasta .app que contém este executável, ou '' quando ele é um arquivo solto
function pacoteDe(executavel) {
  const macos = path.dirname(executavel), contents = path.dirname(macos), app = path.dirname(contents);
  return path.basename(macos) === 'MacOS' && path.basename(contents) === 'Contents' && /\.app$/i.test(app) ? app : '';
}

/* A mesma receita serve para o boot (síncrono, antes da janela) e para a atualização em segundo
   plano (assíncrono, sem travar os painéis): cada `yield` é uma ida ao disco. */
function* receita(io, { origem, fixo, anota }) {
  const real = yield io.realpath(origem);
  const pacote = pacoteDe(real);
  const pacoteFixo = fixo + '.app';
  const de = pacote || real, para = pacote ? pacoteFixo : fixo;
  const alvoDoAtalho = pacote ? path.join(path.basename(pacoteFixo), path.relative(pacote, real)) : '';

  function* ler(caminho) { try { return yield io.lstat(caminho); } catch { return null; } }
  function* iguais(a, b) {
    const x = yield* ler(a), y = yield* ler(b);
    if (!x || !y) return false;
    if (x.isSymbolicLink()) return y.isSymbolicLink() && (yield io.readlink(a)) === (yield io.readlink(b));
    if (x.isDirectory()) {
      if (!y.isDirectory()) return false;
      const la = (yield io.readdir(a)).sort(), lb = (yield io.readdir(b)).sort();
      if (la.join('\n') !== lb.join('\n')) return false;
      for (const nome of la) if (!(yield* iguais(path.join(a, nome), path.join(b, nome)))) return false;
      return true;
    }
    return x.isFile() && y.isFile() && x.size === y.size && Math.abs(x.mtimeMs - y.mtimeMs) < FOLGA_MS;
  }
  // só reprova quando a cópia falha e o original passa: sem codesign, ou sem assinatura, não há o que cobrar
  function* assinaturaQuebrou(copia) { return !(yield io.assinado(copia)) && !!(yield io.assinado(de)); }
  function* atalhoCerto() {
    const s = yield* ler(fixo);
    return !!s && s.isSymbolicLink() && (yield io.readlink(fixo)) === alvoDoAtalho;
  }

  const atalhoOk = !pacote || (yield* atalhoCerto());
  if (atalhoOk && (yield* iguais(de, para)) && !(yield* assinaturaQuebrou(para))) return false;

  yield io.mkdir(path.dirname(fixo));
  const novo = para + '.novo', velho = pacoteFixo + '.velho', atalhoNovo = fixo + '.atalho';
  for (const resto of [novo, velho, atalhoNovo]) yield io.rm(resto);   // sobra de uma cópia interrompida
  try {
    yield io.cp(de, novo);
    if (!pacote) yield io.chmod(novo, 0o755);
    if (yield* assinaturaQuebrou(novo)) throw new Error('a cópia do Claude saiu com a assinatura inválida');

    if (!pacote) {
      yield io.rename(novo, fixo);     // troca atômica: quem está rodando não cai
      yield io.rm(pacoteFixo);         // pacote que sobrou, se a versão voltou a ser arquivo solto
    } else {
      yield io.symlink(alvoDoAtalho, atalhoNovo);
      io.trocarPasta(novo, pacoteFixo, velho);
      yield io.rename(atalhoNovo, fixo);
      yield io.rm(velho);
    }
  } catch (e) {
    for (const resto of [novo, atalhoNovo]) { try { yield io.rm(resto); } catch {} }
    throw e;
  }
  anota('copiei o Claude para o caminho fixo', de);
  return true;
}

/* Pasta não troca de lugar num rename só. Os dois vão seguidos e síncronos, para nenhum chat
   nascer no meio; se o segundo falhar, a cópia antiga volta. */
function trocarPasta(fs) {
  return (novo, alvo, velho) => {
    let tinha = true;
    try { fs.renameSync(alvo, velho); } catch (e) { if (e.code !== 'ENOENT') throw e; tinha = false; }
    try { fs.renameSync(novo, alvo); } catch (e) { if (tinha) fs.renameSync(velho, alvo); throw e; }
  };
}

const ARGS_ASSINATURA = (alvo) => ['--verify', alvo];
const OPCOES_CP = { recursive: true, preserveTimestamps: true, verbatimSymlinks: true };
const OPCOES_RM = { recursive: true, force: true };

function ioSync(fs, assinado) {
  return {
    realpath: (p) => fs.realpathSync(p), lstat: (p) => fs.lstatSync(p), readlink: (p) => fs.readlinkSync(p),
    readdir: (p) => fs.readdirSync(p), mkdir: (p) => fs.mkdirSync(p, { recursive: true }),
    rm: (p) => fs.rmSync(p, OPCOES_RM), cp: (a, b) => fs.cpSync(a, b, OPCOES_CP), chmod: (p, m) => fs.chmodSync(p, m),
    rename: (a, b) => fs.renameSync(a, b), symlink: (a, b) => fs.symlinkSync(a, b), trocarPasta: trocarPasta(fs),
    assinado: assinado || ((alvo) => {
      try { child.execFileSync('/usr/bin/codesign', ARGS_ASSINATURA(alvo), { stdio: 'ignore', timeout: 30000 }); return true; }
      catch { return false; }
    }),
  };
}

function ioAsync(fs, assinado) {
  const p = fs.promises;
  return {
    realpath: (a) => p.realpath(a), lstat: (a) => p.lstat(a), readlink: (a) => p.readlink(a),
    readdir: (a) => p.readdir(a), mkdir: (a) => p.mkdir(a, { recursive: true }),
    rm: (a) => p.rm(a, OPCOES_RM), cp: (a, b) => p.cp(a, b, OPCOES_CP), chmod: (a, m) => p.chmod(a, m),
    rename: (a, b) => p.rename(a, b), symlink: (a, b) => p.symlink(a, b), trocarPasta: trocarPasta(fs),
    assinado: assinado || ((alvo) => new Promise((ok) => {
      child.execFile('/usr/bin/codesign', ARGS_ASSINATURA(alvo), { timeout: 30000 }, (e) => ok(!e));
    })),
  };
}

/* Deixam `fixo` pronto para rodar. Devolvem true quando copiaram, false quando já estava em dia,
   e lançam erro quando não deu (a cópia que já estava lá fica como estava). */
function garantirSync({ fs = fsReal, assinado, anota = () => {}, ...o }) {
  const g = receita(ioSync(fs, assinado), { ...o, anota });
  let r = g.next();
  while (!r.done) r = g.next(r.value);
  return r.value;
}
// uma de cada vez: duas cópias juntas mexeriam na mesma pasta .novo
let fila = Promise.resolve();
function garantirAsync(o) {
  const vez = fila.then(() => copiarAsync(o));
  fila = vez.catch(() => {});
  return vez;
}
async function copiarAsync({ fs = fsReal, assinado, anota = () => {}, ...o }) {
  const g = receita(ioAsync(fs, assinado), { ...o, anota });
  let r = g.next();
  while (!r.done) {
    let valor;
    try { valor = await r.value; } catch (e) { r = g.throw(e); continue; }
    r = g.next(valor);
  }
  return r.value;
}

module.exports = { garantirSync, garantirAsync, pacoteDe };
