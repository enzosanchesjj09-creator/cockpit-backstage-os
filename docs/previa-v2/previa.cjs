'use strict';
// Prévia visual sem Electron e sem IA: node docs/previa-v2/previa.cjs <rotulo>   (capturas + medidas.json)
const { chromium } = require('playwright');
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.resolve(__dirname, '../..'), rot = process.argv[2] || 'depois', out = path.join(__dirname, rot);
fs.mkdirSync(out, { recursive: true });
const mapping = [...fs.readFileSync(path.join(root, 'preload.js'), 'utf8').matchAll(/(\w+):[^\n]*ipcRenderer\.invoke\('([^']+)'/g)].map(m => [m[1], m[2]]);
const callbacks = ['onInbox', 'onTermEvent', 'onPaneEvent', 'onCodexEvent', 'onMenu', 'onErroApp', 'onMotoresAtualizado'];
const tits = ['Página de vendas do lançamento', 'Revisar criativos da leva 12', 'Robô de agenda da equipe', 'Relatório semanal de tráfego', 'Roteiro da aula de abertura', 'Planilha de leads', 'Ajustar checkout no celular', 'Copy do e-mail de boas-vindas'];
const agora = Date.now();
const sess = tits.map((t, i) => ({ id: 's' + i, title: t, titulo: t, cwd: '/qa/projeto', mtime: agora - i * 11 * 36e5, when: agora - i * 11 * 36e5, file: '/qa/s' + i + '.jsonl', engine: 'claude' }));
const RESP = '## Página pronta para revisar\n\nRefiz a dobra principal e conferi no **celular** e no computador. O arquivo está em `pagina/index.html`.\n\n1. Título mais curto, com a promessa na primeira linha\n2. Botão visível sem rolar\n3. Depoimentos em três colunas\n\n| Etapa | Antes | Agora |\n|---|---|---|\n| Carregamento | 4,1 s | 1,3 s |\n| Cliques no botão | 2,8% | 4,6% |\n\n```js\nconst pagina = abrir("index.html");\npagina.conferir({ largura: 390 });\n```\n\nFalta só você aprovar o texto do rodapé.';
function r(n, tema) {
  if (n === 'sys:home') return '/qa';
  if (n === 'config:get') return { defCwd: '/qa/projeto', tema, autoAtualizarMotores: false };
  if (n === 'motores:disponiveis') return { claude: true, codex: true, gemini: true, grok: true, acp: true };
  if (n === 'web:estado') return { ligado: false };
  if (n === 'conta:ler') return { nome: 'Conta de teste', email: 'teste@example.invalid', logado: true, plano: 'max' };
  if (n === 'uso:ler') return { sessao: { pct: 34, reset: '' }, semana: { pct: 52, reset: '' } };
  if (n === 'sistema:uso') return { cpu: { pct: 23, nucleos: 10 }, ram: { pct: 61, usado: 2e10, total: 3.2e10 }, disco: { pct: 47, usado: 2e11, total: 5e11 } };
  if (n === 'sessions:titulo' || n === 'sessao:nomeCurto') return '';
  if (n === 'sessions:claude') return sess;
  if (/sessions:|skills:|prompts:ler|contas:listar|codex:models|fs:list|motores:versoes|rotinas:|torre:/.test(n)) return [];
  if (n === 'git:status') return { branch: 'main', arquivos: [] };
  if (n === 'quadro:rascunhoLer') return null;
  if (n === 'inbox:pasta') return '/qa/inbox';
  return { ok: true };
}
const REG = ['#abasTopo', '#usoTopo', '#usoTopo .ut-ia', '#abasLista', '.aba.ativa', '#btnNovaAba', '#usoPc', '#btnNovoChat', '#activitybar', '.act[data-view=conversas]', '.act[data-view=settings]', '.act[data-view=robos]', '.act[data-view=atividade]', '#sidebar', '.side-view:not(.hidden) .side-head', '.side-view:not(.hidden) .new-chat', '#histTodas', '#histTodas .hist-item', '.settings', '.pane', '.pane-hd', '.p-chave', '.p-compactar', '.p-close', '.pane-nome', '.pane-chat', '.pane-cmp', '.p-input', '.cmp-bar', '.p-send', '.p-modo', '.p-model', '.pane-empty', '.pe-logo', '#memoriaConversa'];
(async () => {
  const srv = http.createServer((q, s) => { const f = path.join(root, 'renderer', decodeURIComponent(q.url.split('?')[0])); s.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' })[path.extname(f)] || 'application/octet-stream'); fs.readFile(f, (e, d) => e ? s.writeHead(404).end() : s.end(d)); });
  await new Promise(k => srv.listen(0, '127.0.0.1', k));
  const b = await chromium.launch(), med = {};
  for (const [tema, w, h, rm] of [['clara', 1440, 900], ['escura', 1440, 900], ['clara', 960, 640], ['jornal', 1440, 900], ['clara', 1440, 900, 'hc']]) {
    const k = tema + (rm || '') + '-' + w, ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5, contrast: rm ? 'more' : 'no-preference' }), p = await ctx.newPage();
    p.on('pageerror', e => console.log(k, 'ERRO', e.message));
    await p.addInitScript(({ mapping, callbacks, v, RESP }) => {
      const o = {}; window.__o = o;
      window.api = Object.fromEntries(mapping.map(([n, c]) => [n, async a => { if (c === 'pane:send') setTimeout(() => { for (const e of [{ kind: 'busy' }, { kind: 'text-final', id: 'x', text: RESP }, { kind: 'tokens', total: 316000, janela: 1000000 }, { kind: 'turn-end' }]) for (const cb of o.onPaneEvent || []) cb({ paneId: a.paneId, ...e }); }, 60); return v[c]; }]));
      for (const n of callbacks) window.api[n] = cb => { (o[n] ||= []).push(cb); };
    }, { mapping, callbacks, v: Object.fromEntries(mapping.map(([, c]) => [c, r(c, tema)])), RESP });
    await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
    const foto = async n => { await p.waitForTimeout(450); await p.screenshot({ path: path.join(out, k + '-' + n + '.png') });
      med[k + '/' + n] = await p.evaluate(R => Object.fromEntries(R.map(s => { const e = [...document.querySelectorAll(s)].find(x => x.offsetWidth || x.getClientRects().length); if (!e) return [s, null]; const c = e.getBoundingClientRect(); return [s, [c.x, c.y, c.width, c.height].map(n => +n.toFixed(1))]; })), REG); };
    await p.locator('#naOk').waitFor(); if (w === 1440) await foto('0-nova-aba'); await p.locator('#naOk').click();
    await p.mouse.move(700, 300); await foto('1-vazio');
    await p.locator('.act[data-view=conversas]').click(); await p.mouse.move(700, 300); await foto('2-vazio-lateral');
    await p.locator('.p-input').first().fill('Refaz a primeira dobra da página e me diz o que mudou.'); await p.locator('.p-send').first().click();
    await p.getByText('Falta só você').waitFor(); await p.mouse.move(700, 450); await foto('3-chat');
    await p.locator('.p-compactar').first().click(); await foto('4-memoria'); await p.keyboard.press('Escape');
    await p.locator('.act[data-view=settings]').click(); await p.mouse.move(700, 450); await foto('5-ajustes');
    if (w === 1440 && !rm) { await p.locator('.act[data-view=atividade]').click(); await foto('6-atividade'); }
    await p.locator('#btnNovoChat').click(); await p.waitForTimeout(300); await foto('7-dois');
    await ctx.close();
  }
  fs.writeFileSync(path.join(out, 'medidas.json'), JSON.stringify(med, null, 1));
  const ant = path.join(__dirname, 'antes/medidas.json');
  if (rot !== 'antes' && fs.existsSync(ant)) { const A = JSON.parse(fs.readFileSync(ant)); let n = 0, max = 0;
    for (const t in A) for (const s in A[t]) { const a = A[t][s], d = (med[t] || {})[s]; if (!a !== !d) { console.log('SUMIU/NASCEU', t, s, a, d); continue; } if (!a) continue; n++; const m = Math.max(...a.map((x, i) => Math.abs(x - d[i]))); max = Math.max(max, m); if (m > 0.5) console.log('DIF', t, s, a, d); }
    console.log(n + ' medidas comparadas, maior diferença ' + max + ' px'); }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
