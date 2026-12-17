'use strict';
/* C3 (17/12) — fora do "sem pedir permissão" o Claude subia com --setting-sources project,local e
   perdia os comandos e skills de ~/.claude: "/automacao ..." virava comando desconhecido. A fonte
   "user" voltou, e o --settings sem-bypass continua tirando o defaultMode. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadMain } = require('./main-harness.cjs');

const MODOS = { manual: 'manual', 'auto-edit': 'acceptEdits', plan: 'plan', auto: 'auto' };
const AJUSTES = {
  defaultMode: 'bypassPermissions',
  permissions: { defaultMode: 'bypassPermissions', additionalDirectories: ['/cockpit-test/home'], allow: ['Read'] },
};
const depois = (args, flag) => {
  assert.equal(args.filter(a => a === flag).length, 1, flag + ' aparece uma vez só');
  return args[args.indexOf(flag) + 1];
};
function carregar() {
  const h = loadMain();
  h.put(h.HOME + '/.claude/settings.json', JSON.stringify(AJUSTES));
  return h;
}
function subir(h, opts) {
  h.evaluate('claudeStart("p1", ' + JSON.stringify({ cwd: h.HOME, ...opts }) + ')');
  const proc = h.spawned.filter(p => p.args.includes('--print')).at(-1);
  assert.ok(proc, 'o Claude subiu');
  return proc.args;
}
function conferirSemBypass(h, arquivo) {
  const d = JSON.parse(h.files.get(arquivo).toString('utf8'));
  assert.equal(d.defaultMode, undefined);
  assert.equal(d.permissions.defaultMode, undefined);
  assert.equal(d.permissions.additionalDirectories, undefined);
  assert.deepEqual(d.permissions.allow, ['Read'], 'o resto dos ajustes fica');
}

for (const [modo, esperado] of Object.entries(MODOS)) {
  test('chat Claude em "' + modo + '": user,project,local junto do --settings sem-bypass', () => {
    const h = carregar();
    const args = subir(h, { approval: modo });
    assert.equal(depois(args, '--setting-sources'), 'user,project,local');
    assert.match(depois(args, '--settings'), /claude-settings-sem-bypass\.json$/);
    conferirSemBypass(h, depois(args, '--settings'));
    assert.equal(depois(args, '--permission-mode'), esperado);
    assert.ok(!args.includes('--dangerously-skip-permissions'));
  });
}

test('chat Claude no bypass não ganha --setting-sources', () => {
  const args = subir(carregar(), { approval: 'bypass' });
  assert.ok(args.includes('--dangerously-skip-permissions'));
  assert.ok(!args.includes('--setting-sources'));
  assert.ok(!args.some(a => /sem-bypass/.test(a)));
});

test('IA de chave continua sem os ajustes pessoais, dentro e fora do bypass', () => {
  for (const approval of ['manual', 'auto', 'bypass']) {
    const h = carregar();
    h.evaluate('provedores.ambiente = () => ({})');
    const args = subir(h, { approval, provedor: 'deepseek', model: 'deepseek-chat' });
    assert.equal(depois(args, '--setting-sources'), 'project,local', approval);
    assert.ok(args.includes('--disable-slash-commands'));
  }
});

test('Continuar no Terminal segue a mesma regra do chat, com e sem conector desligado', () => {
  const h = carregar();
  const extras = (modo) => JSON.parse(h.evaluate(
    'JSON.stringify(g6ExtrasDoTerminal(HOME)({ engine: "claude", modo: ' + JSON.stringify(modo) + ' }))'));
  for (const modo of Object.keys(MODOS)) {
    const args = extras(modo);
    assert.equal(depois(args, '--setting-sources'), 'user,project,local', modo);
    conferirSemBypass(h, depois(args, '--settings'));
  }
  assert.ok(!extras('bypass').includes('--setting-sources'));

  h.evaluate('g6DesligadosDaPasta = () => ["claude.ai Gmail"]');
  const args = extras('manual');
  assert.equal(depois(args, '--setting-sources'), 'user,project,local');
  assert.match(depois(args, '--settings'), /claude-settings-terminal\.json$/);
  conferirSemBypass(h, depois(args, '--settings'));
  assert.ok(!extras('bypass').includes('--setting-sources'));
});
