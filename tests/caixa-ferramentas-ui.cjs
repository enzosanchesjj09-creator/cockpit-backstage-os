'use strict';
// Caixa de Ferramentas em navegador real, com o código real da tela e o Mac simulado. Nenhuma IA é iniciada.
// Uso: COCKPIT_QA_OUT=/pasta node tests/caixa-ferramentas-ui.cjs
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { lerTexto } = require('../caixa-catalogo');
const root = path.resolve(__dirname, '..');
const output = process.env.COCKPIT_QA_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'cockpit-caixa-ui-'));
fs.mkdirSync(output, { recursive: true });
const mapping = [...fs.readFileSync(path.join(root, 'preload.js'), 'utf8').matchAll(/(\w+):[^\n]*ipcRenderer\.invoke\('([^']+)'/g)].map((m) => [m[1], m[2]]);
const callbacks = ['onInbox', 'onTermEvent', 'onPaneEvent', 'onCodexEvent', 'onMenu', 'onErroApp', 'onMotoresAtualizado'];
const doDisco = lerTexto(fs.readFileSync(path.join(root, 'renderer/caixa-ferramentas-catalogo.js'), 'utf8'));
doDisco.gerado = '2027-01-02 08:00';
doDisco.clientes[0].nome = '<img src=x onerror=window.__furou=1>';

const errors = [], chamadas = [];
let disco = null, browser, server;
function responder(ch, arg) {
  chamadas.push({ ch, arg });
  if (ch === 'caixa:catalogo') return disco;
  if (ch === 'fs:list') return String(arg).includes('18. ANDRÉ BOSSAY') ? { error: "ENOENT: no such file or directory, scandir '" + arg + "'" } : [];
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

(async () => {
  server = http.createServer((req, res) => {
    const file = path.resolve(root, 'renderer', '.' + decodeURIComponent(req.url.split('?')[0]));
    if (!file.startsWith(path.join(root, 'renderer') + path.sep)) { res.writeHead(403).end(); return; }
    res.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' })[path.extname(file)] || 'application/octet-stream');
    fs.readFile(file, (e, d) => (e ? res.writeHead(404).end() : res.end(d)));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (/Content Security Policy/i.test(m.text())) errors.push(m.text()); });
  await page.route('**/*', (r) => (new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort()));
  await page.exposeFunction('__qaInvoke', responder);
  await page.addInitScript(({ mapping, callbacks }) => {
    const obs = {};
    window.__qaMenu = (a) => { for (const f of obs.onMenu || []) f(a); };
    window.api = Object.fromEntries(mapping.map(([nome, ch]) => [nome, (arg) => window.__qaInvoke(ch, arg)]));
    for (const n of callbacks) window.api[n] = (f) => { (obs[n] ||= []).push(f); };
  }, { mapping, callbacks });
  await page.goto('http://127.0.0.1:' + server.address().port + '/index.html');
  await page.locator('#naOk').click();
  await page.locator('.p-input').first().waitFor();

  const bt = page.locator('#btnCaixaFerramentas'), caixa = page.locator('#cf-caixa'), conversas = page.locator('.act[data-view=conversas]');
  const estado = () => page.evaluate(() => ({
    caixa: CaixaFerramentas.aberta(), icone: document.querySelector('#btnCaixaFerramentas').classList.contains('active'),
    chats: getComputedStyle(document.querySelector('#panes')).visibility, coluna: !document.querySelector('#sidebar').classList.contains('hidden'),
    conversas: document.querySelector('.act[data-view=conversas]').classList.contains('active'), paineis: panes.size,
  }));
  const ABERTA = { caixa: true, icone: true, chats: 'hidden' }, FECHADA = { caixa: false, icone: false, chats: 'visible' };
  const confere = async (quer, msg) => { const e = await estado(); for (const k in quer) assert.equal(e[k], quer[k], msg + ': ' + k + ' ' + JSON.stringify(e)); };
  const op = (col, nome) => page.locator('#cf-c-' + col + ' .cf-op').filter({ hasText: nome }).first();
  const previa = () => page.locator('#cf-previa').inputValue();

  // ---- abre e fecha ----
  if ((await estado()).coluna) await page.evaluate(() => toggleSidebar());
  await bt.click(); await confere({ ...ABERTA, coluna: false }, 'ícone abre');
  const [a, b] = await page.evaluate(() => ['#cf-caixa', '#panes'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); }));
  assert.deepEqual(a, b, 'cobre exatamente a área dos chats'); assert.ok(a[2] > 1000);
  await bt.click(); await confere(FECHADA, 'ícone fecha');
  await bt.click(); await page.keyboard.press('Escape'); await confere(FECHADA, 'Esc fecha');
  await bt.click(); await conversas.click(); await confere({ ...FECHADA, coluna: true, conversas: true }, 'Conversas volta e mostra a coluna');
  await bt.click(); await confere({ ...ABERTA, coluna: true, conversas: true }, 'abre com a coluna à vista');
  await conversas.click(); await confere({ ...FECHADA, coluna: true, conversas: true }, 'Conversas volta sem fechar a coluna');
  await bt.click(); await page.locator('.act[data-view=settings]').click(); await confere({ ...ABERTA, coluna: true }, 'Ajustes abre ao lado');
  await page.evaluate(() => toggleSidebar()); await confere({ ...ABERTA, coluna: false }, 'fechar a coluna não apaga o ícone da Caixa');
  // o Esc e o menu não alcançam o chat escondido
  await page.evaluate(() => { focusPane.busy = true; });
  await page.keyboard.press('Escape'); await confere(FECHADA, 'Esc com a IA trabalhando');
  assert.equal(chamadas.some((c) => c.ch === 'pane:interrupt'), false, 'o Esc não para a IA');
  await page.evaluate(() => { focusPane.busy = false; });
  const antes = (await estado()).paineis;
  await bt.click(); await page.evaluate(() => __qaMenu('clearPane')); await confere(ABERTA, '⌘K não passa');
  await page.evaluate(() => __qaMenu('closePane')); await confere({ ...FECHADA, paineis: antes }, '⌘W fecha só a Caixa');

  // ---- monta o pedido ----
  await bt.click();
  assert.match(await page.locator('#cf-rodape').textContent(), /embutido no app, gerado em 2026-12-17 16:20/);
  assert.equal(await page.locator('#cf-abrir').isDisabled(), true);
  await op('cliente', 'Igor Rizo').click();
  assert.match(await page.locator('#cf-c-cliente').textContent(), /Mais clientes \(7\)[\s\S]*Anteriores \(16\)/);
  await op('funil', 'CPL única').click(); await op('modo', 'Construir').click(); await op('quarto', 'Copy da página').click();
  await page.locator('#cf-detalhe').fill('página de captura');
  let t = await previa();
  assert.ok(t.startsWith('/copywriter Igor Rizo: Copy da página. página de captura (funil: CPL única (imersão gratuita))\n\n--- Montagem da Caixa de Ferramentas ---\nCliente: 14. IGOR RIZO (contexto: '), t.slice(0, 200));
  assert.match(t, /\nDestino da entrega: ~\/Projetos-IA\/CLIENTES\/14\. IGOR RIZO\/LANÇAMENTOS\/LANÇAMENTO 20 - \[LG\.PID0127\]\/PÁGINAS\/\n/);
  assert.match(t, /Registro: ao terminar, acrescente UMA linha em [^\n]+"peca":"copy-pagina","cadeira":"copywriter"/); assert.doesNotMatch(t, /REMONTAR/);
  assert.equal(await page.locator('#cf-conta').textContent(), t.length.toLocaleString('pt-BR') + ' de 8.000 caracteres');
  await page.screenshot({ path: path.join(output, 'caixa-escuro.png') });
  await page.evaluate(() => aplicarTema('claro')); await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(output, 'caixa-claro.png') });
  await caixa.evaluate((e) => { e.scrollTop = e.scrollHeight; }); await page.locator('#cf-det-previa summary').click();
  await page.locator('#cf-previa').scrollIntoViewIfNeeded();
  await page.screenshot({ path: path.join(output, 'caixa-claro-pedido.png') });
  // limite de 8.000
  await page.locator('#cf-previa').fill('x'.repeat(8001));
  assert.equal(await page.locator('#cf-abrir').isDisabled(), true); assert.match(await page.locator('#cf-aviso').textContent(), /8\.000/);

  // "Outro" nas quatro colunas
  await op('cliente', /^Outro$/).click(); await page.locator('#cf-outro-quem').fill('Cliente Zé');
  await op('funil', 'Outro funil').click(); await page.locator('#cf-outro-funil').fill('Funil novo');
  await op('modo', 'Outro').click(); await page.locator('#cf-outro-modo').fill('Organizar tudo');
  await op('quarto', /^Outra$/).click(); await page.locator('#cf-outro-quarto').fill('Nutricionista');
  t = await previa();
  assert.ok(t.startsWith('Cliente Zé: Organizar tudo (funil: Funil novo)\n'), t.slice(0, 100));
  assert.match(t, /REMONTAR: esta montagem saiu do catálogo em: para quem, funil, o que fazer, cadeira\. /);
  // performance e debate
  await op('cliente', 'Vinicius Melo').click(); await op('funil', 'Sem funil definido').click(); await op('modo', 'Performance').click(); await op('quarto', 'Revisar tudo').click();
  assert.match(await previa(), /^Revisão de performance: Vinicius Melo, Lançamento 13 \[LP\.PFB1126\]\. Período: este lançamento inteiro\.\n\nSÓ LEITURA[\s\S]*8\. Oferta e estratégia/);
  await op('modo', 'Debater').click(); await op('quarto', 'Advisor').click(); await op('quarto', 'Vale a pena este funil agora?').click();
  assert.match(await previa(), /^Quero debater com o Advisor: Vale a pena este funil agora\?\./);

  // ---- leva para o chat ----
  await op('cliente', 'André Bossay').click(); await op('funil', 'Meteórico raiz').click();
  await page.locator('#cf-abrir').click(); await page.locator('#cf-aviso.cf-erro').waitFor();
  assert.match(await page.locator('#cf-aviso').textContent(), /A pasta não existe neste Mac: ~\/Projetos-IA\/CLIENTES\/18\. ANDRÉ BOSSAY/);
  await confere({ ...ABERTA, paineis: antes }, 'pasta que não existe não abre chat');
  await op('cliente', 'Igor Rizo').click(); await op('modo', 'Construir').click();
  await page.locator('#cf-detalhe').fill('duas versões');
  t = await previa();
  await page.locator('#cf-abrir').click();
  await page.waitForFunction(() => !CaixaFerramentas.aberta());
  const chat = await page.evaluate(() => ({ texto: focusPane.el.querySelector('.p-input').value, cwd: focusPane.cwd, motor: focusPane.engine, visivel: focusPane.el.checkVisibility({ visibilityProperty: true }) }));
  assert.deepEqual(chat, { texto: t, cwd: '/qa/Projetos-IA/CLIENTES/14. IGOR RIZO', motor: 'claude', visivel: true });
  await confere({ ...FECHADA, paineis: antes + 1 }, 'chat novo');
  await page.waitForTimeout(300);
  assert.equal(chamadas.some((c) => c.ch === 'pane:send'), false, 'nada é enviado sozinho');
  await page.screenshot({ path: path.join(output, 'chat-com-pedido.png') });

  // ---- recentes e catálogo do disco ----
  disco = { ...doDisco, gerado: '2026-01-01 00:00' };
  await bt.click(); await page.waitForTimeout(100);
  assert.match(await page.locator('#cf-rodape').textContent(), /embutido no app/, 'disco mais velho não entra');
  await op('modo', 'Performance').click();
  await page.locator('.cf-rec').first().click(); assert.equal(await previa(), t, 'recente remonta o mesmo pedido');
  assert.ok(await page.evaluate(() => Object.keys(localStorage).includes('caixa:recentes')));
  disco = doDisco;
  await bt.click(); await bt.click();
  await page.waitForFunction(() => /arquivo do disco, gerado em 2027-01-02 08:00/.test(document.querySelector('#cf-rodape').textContent));
  assert.match(await page.locator('#cf-c-cliente').textContent(), /<img src=x/); assert.equal(await page.evaluate(() => window.__furou), undefined, 'catálogo nunca vira HTML');
  // janela estreita: uma ou duas colunas, sem vazar de lado
  await page.setViewportSize({ width: 900, height: 700 });
  assert.ok(await caixa.evaluate((e) => [...e.querySelectorAll('*')].every((x) => x.getBoundingClientRect().right <= e.getBoundingClientRect().right + 1)), 'nada vaza de lado');
  await caixa.evaluate((e) => { e.scrollTop = 0; }); await page.screenshot({ path: path.join(output, 'caixa-estreita.png') });
  assert.deepEqual(errors, []);
  console.log('Caixa de Ferramentas: abrir, fechar, 4 colunas, Outro, limite, pasta que falta, chat novo, recentes e catálogo do disco OK.\nImagens: ' + output);
})().catch((e) => { console.error(e, errors); process.exitCode = 1; }).finally(async () => {
  if (browser) await browser.close();
  if (server) server.close();
});
