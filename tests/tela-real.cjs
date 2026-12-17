'use strict';
// Apoio dos testes de tela: o index.html de verdade num Chromium, com o Mac simulado (preload trocado
// por respostas do teste). Nenhuma IA é iniciada e nada sai para a rede.
const { chromium } = require('playwright');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const root = path.resolve(__dirname, '..');
const mapping = [...fs.readFileSync(path.join(root, 'preload.js'), 'utf8').matchAll(/(\w+):[^\n]*ipcRenderer\.invoke\('([^']+)'/g)].map((m) => [m[1], m[2]]);
const callbacks = ['onInbox', 'onTermEvent', 'onPaneEvent', 'onCodexEvent', 'onMenu', 'onErroApp', 'onMotoresAtualizado'];

function padrao(ch) {
  if (ch === 'fs:list') return [];
  if (ch === 'sys:home') return '/qa';
  if (ch === 'config:get') return { defCwd: '/qa/projeto', tema: 'escuro', autoAtualizarMotores: false };
  if (ch === 'motores:disponiveis') return { claude: true, codex: true, gemini: true, grok: true, acp: true };
  if (ch === 'web:estado') return { ligado: false };
  if (ch === 'conta:ler') return { nome: 'QA', logado: true };
  if (ch === 'uso:ler' || ch === 'ligacoes:ler') return {};
  if (ch === 'sessions:titulo' || ch === 'sessao:nomeCurto') return '';
  if (/sessions:|skills:|prompts:ler|contas:listar|codex:models|motores:versoes|rotinas:|torre:/.test(ch)) return [];
  if (ch === 'git:status') return { branch: 'qa', arquivos: [] };
  if (ch === 'quadro:rascunhoLer') return null;
  if (ch === 'inbox:pasta') return '/qa/inbox';
  return { ok: true };
}

/* `responder(canal, arg)`: devolver undefined cai no padrão acima. */
async function abrirTela({ nome, responder = () => undefined }) {
  const output = process.env.COCKPIT_QA_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-' + nome + '-'));
  fs.mkdirSync(output, { recursive: true });
  const errors = [], chamadas = [];
  const server = http.createServer((req, res) => {
    const file = path.resolve(root, 'renderer', '.' + decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(path.join(root, 'renderer') + path.sep)) { res.writeHead(403).end(); return; }
    res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' })[path.extname(file)] || 'application/octet-stream');
    fs.readFile(file, (e, d) => (e ? res.writeHead(404).end() : res.end(d)));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  let browser;
  const fechar = async () => { if (browser) await browser.close(); server.close(); };
  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) errors.push(m.text()); });
    await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
    await page.exposeFunction('__qaInvoke', (ch, arg) => {
      chamadas.push({ ch, arg });
      const r = responder(ch, arg);
      return r === undefined ? padrao(ch) : r;
    });
    await page.addInitScript(({ mapping, callbacks }) => {
      const obs = {};
      window.__qaMenu = (a) => { for (const f of obs.onMenu || []) f(a); };
      window.api = Object.fromEntries(mapping.map(([nome, ch]) => [nome, (arg) => window.__qaInvoke(ch, arg)]));
      for (const n of callbacks) window.api[n] = (f) => { (obs[n] ||= []).push(f); };
    }, { mapping, callbacks });
    await page.goto('http://127.0.0.1:' + server.address().port + '/index.html');
    await page.locator('#naOk').click();
    await page.locator('.p-input').first().waitFor();
    return { page, errors, chamadas, output, fechar };
  } catch (e) { await fechar(); throw e; }
}

module.exports = { abrirTela, root };
