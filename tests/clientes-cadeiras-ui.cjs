'use strict';
// C4 em navegador real: o seletor de cliente do topo e as cadeiras da nova conversa. Nenhuma IA é iniciada.
// Uso: COCKPIT_QA_OUT=/pasta node tests/clientes-cadeiras-ui.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const { abrirTela } = require('./tela-real.cjs');

const NOMES = ['Igor Rizo', 'Vinícius Melo', 'André Bossay', 'Francisco Amaral', 'Pedro Quadrado', 'Ana Esteves', 'Agência Backstage'];
const CADEIRAS = ['Livre (Porteiro decide)', 'Estrategista', 'Copywriter', 'Designer', 'Editor de vídeo', 'Social media', 'Gestor de tráfego', 'Automação', 'Desenvolvedor', 'Assistente', 'Head'];
const CLIENTES = '/qa/Projetos-IA/CLIENTES/';

let tela, recusar = false;
(async () => {
  tela = await abrirTela({ nome: 'clientes-ui', responder: (ch, arg) => {
    if (ch === 'fs:list' && String(arg).includes('18. ANDRÉ BOSSAY')) return { error: "ENOENT: no such file or directory, scandir '" + arg + "'" };
    if (ch === 'pane:send' && recusar) return false;
  } });
  const { page, chamadas, errors, output } = tela;
  const foto = (n) => page.screenshot({ path: path.join(output, n + '.png') });
  const bt = page.locator('#btnCliente'), menu = page.locator('#menuClientes');
  const foco = () => page.evaluate(() => ({ cwd: focusPane.cwd, motor: focusPane.engine, texto: focusPane.el.querySelector('.p-input').value, paineis: panes.size,
    noCampo: document.activeElement === focusPane.el.querySelector('.p-input') }));
  const enviados = () => chamadas.filter((c) => c.ch === 'pane:send').map((c) => c.arg.text);
  const campoFocado = () => page.waitForFunction(() => document.activeElement === focusPane.el.querySelector('.p-input'));

  // ---- o botão e o menu ----
  assert.equal((await bt.innerText()).trim(), 'Clientes', 'fora de pasta de cliente');
  await bt.click();
  assert.deepEqual(await menu.locator('.sc-cliente .sc-nome').allInnerTexts(), NOMES);
  assert.deepEqual(await menu.locator('.sc-cliente .sc-sigla').allInnerTexts(), ['IR', 'VM', 'AB', 'FA', 'PQ', 'AE', 'BS']);
  assert.equal(await menu.locator('.sc-cab').innerText(), 'CLIENTES');
  assert.equal(await menu.locator('.sc-item').last().innerText(), 'Outra pasta…');
  assert.match(await menu.locator('.sc-pe').innerText(), /Pasta local \(CLAUDE\.md, ESTADO\.md, PAINEL\.md\) · Cérebro no Obsidian · Google Drive \(só leitura\)/);
  assert.equal(await bt.getAttribute('aria-expanded'), 'true');
  await page.waitForTimeout(200); await foto('menu-escuro');
  // Esc fecha só o menu: não alcança a IA trabalhando no chat
  await page.evaluate(() => { focusPane.busy = true; });
  await page.keyboard.press('Escape'); assert.equal(await menu.count(), 0, 'Esc fecha');
  assert.equal(chamadas.some((c) => c.ch === 'pane:interrupt'), false, 'o Esc do menu não para a IA');
  await page.evaluate(() => { focusPane.busy = false; });
  await bt.click(); await page.mouse.click(720, 600); assert.equal(await menu.count(), 0, 'clique fora fecha');
  await bt.click(); await bt.click(); assert.equal(await menu.count(), 0, 'o botão também fecha');
  await bt.click(); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowUp');
  assert.equal(await page.evaluate(() => document.activeElement.innerText.trim()), 'Outra pasta…', 'setas andam e dão a volta');
  await page.keyboard.press('Enter'); await page.locator('#novaAba:not(.hidden)').waitFor(); assert.equal(await menu.count(), 0);
  await page.locator('#naCancela').click();

  // ---- abre na pasta do cliente ----
  const antes = (await foco()).paineis;
  await bt.click(); await menu.getByText('Vinícius Melo').click();
  await page.waitForFunction(() => focusPane.cwd.endsWith('13. VINICIUS MELO')); await campoFocado();
  assert.deepEqual(await foco(), { cwd: CLIENTES + '13. VINICIUS MELO', motor: 'claude', texto: '', paineis: antes + 1, noCampo: true });
  assert.equal(await bt.locator('.sc-nome').innerText(), 'Vinícius Melo'); assert.equal(await bt.locator('.sc-sigla').innerText(), 'VM');
  await bt.click(); assert.match(await menu.locator('[aria-current]').innerText(), /Vinícius Melo/);
  await menu.getByText('Vinícius Melo').click(); await campoFocado();
  assert.equal((await foco()).paineis, antes + 1, 'conversa nova e intocada é reaproveitada');
  await bt.click(); await menu.getByText('Agência Backstage').click();
  await page.waitForFunction(() => focusPane.cwd === '/qa/Projetos-IA/00. AGÊNCIA - BACKSTAGE');
  assert.equal(await bt.locator('.sc-nome').innerText(), 'Agência Backstage');
  await page.locator('#abasLista .aba').first().click();
  assert.equal(await bt.locator('.sc-nome').innerText(), 'Clientes', 'o botão acompanha a troca de aba');
  // pasta que falta: aviso e nada trava
  const n = (await foco()).paineis;
  await bt.click(); await menu.getByText('André Bossay').click();
  await page.locator('#faixaAvisos [data-aviso^="cliente-pasta-"]').waitFor();
  assert.match(await page.locator('#faixaAvisos').innerText(), /A pasta de André Bossay não existe neste Mac/);
  assert.equal((await foco()).paineis, n);
  await page.evaluate(() => document.querySelectorAll('#faixaAvisos [data-aviso]').forEach((x) => x.remove()));
  assert.deepEqual(enviados(), [], 'nada é enviado sozinho');

  // ---- as cadeiras ----
  await bt.click(); await menu.getByText('Igor Rizo').click();
  await page.waitForFunction(() => focusPane.cwd.endsWith('14. IGOR RIZO')); await campoFocado();
  const pane = page.locator('.pane.focus'), cad = (nome) => pane.locator('.cadeira').filter({ hasText: nome });
  const ligada = () => pane.locator('.cadeira[aria-pressed=true]').allInnerTexts();
  const enviar = async (t) => { await pane.locator('.p-input').fill(t); await pane.locator('.p-input').press('Enter'); await page.waitForTimeout(80); };
  assert.deepEqual(await pane.locator('.cadeira').allInnerTexts(), CADEIRAS);
  assert.deepEqual(await ligada(), ['Livre (Porteiro decide)']);
  await cad('Designer').click(); assert.deepEqual(await ligada(), ['Designer']); await campoFocado();
  await cad('Copywriter').click(); assert.deepEqual(await ligada(), ['Copywriter'], 'uma de cada vez');
  await cad('Copywriter').click(); assert.deepEqual(await ligada(), ['Livre (Porteiro decide)'], 'clicar de novo desmarca');
  await cad('Gestor de tráfego').click();
  // nada fica por cima de nada, do painel largo ao estreito e baixo, nos três temas
  const confere = async (msg) => {
    const ruim = await pane.evaluate((el) => {
      const v = el.querySelector('.pane-empty').getBoundingClientRect(), logo = el.querySelector('.pe-logo').getBoundingClientRect();
      const bs = [...el.querySelectorAll('.cadeira')].map((b) => b.getBoundingClientRect()), fila = el.querySelector('.cadeiras').getBoundingClientRect();
      const out = [];
      if (fila.top < v.top - 1 || fila.bottom > v.bottom + 1 || fila.left < v.left - 1 || fila.right > v.right + 1) out.push('a fileira sai da área: ' + JSON.stringify([fila, v]));
      if (logo.height && bs.some((b) => b.top < logo.bottom)) out.push('cadeira por cima do logo');
      if (logo.height && logo.top < v.top) out.push('logo cortado');
      for (let i = 1; i < bs.length; i++) if (bs[i].top < bs[i - 1].bottom && bs[i].left < bs[i - 1].right) out.push('cadeiras sobrepostas');
      return out;
    });
    assert.deepEqual(ruim, [], msg);
  };
  for (const tema of ['escuro', 'claro', 'jornal']) {
    await page.evaluate((t) => aplicarTema(t), tema); await page.waitForTimeout(250);
    for (const [w, h] of [[1440, 900], [900, 700], [1440, 560], [1000, 420]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(60);
      await confere(tema + ' ' + w + 'x' + h);
      if (tema !== 'jornal') await foto('cadeiras-' + tema + '-' + w + 'x' + h);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  await page.evaluate(() => aplicarTema('claro')); await bt.click(); await page.waitForTimeout(250); await foto('menu-claro'); await page.keyboard.press('Escape');

  // 1ª mensagem: prefixa uma vez, e o seletor sai junto com a tela vazia
  await enviar('monta a campanha');
  assert.deepEqual(enviados(), ['/gestor-de-trafego monta a campanha']);
  assert.equal(await pane.locator('.cadeiras').count(), 0);
  assert.equal(await page.evaluate(() => focusPane.titulo), 'monta a campanha', 'o nome da conversa é o pedido');
  await page.evaluate(() => { focusPane.busy = false; });
  await enviar('e agora?'); assert.equal(enviados().at(-1), 'e agora?', '2ª mensagem sai como foi escrita');

  // chats lado a lado: cada um com a sua cadeira; texto que já tem "/" não duplica
  const novo = async () => { await page.evaluate(() => { novoChatNaAba('claude'); }); await page.waitForTimeout(120); };
  await novo(); await novo(); await confere('3 chats lado a lado'); await foto('cadeiras-lado-a-lado');
  await cad('Head').click();
  assert.deepEqual(await page.locator('.espaco:not(.oculta) .cadeira[aria-pressed=true]').allInnerTexts(), ['Livre (Porteiro decide)', 'Head']);
  await enviar('/automacao liga o robô'); assert.equal(enviados().at(-1), '/automacao liga o robô');
  await novo(); await enviar('sem cadeira'); assert.equal(enviados().at(-1), 'sem cadeira', 'Livre não prefixa');
  // o pedido da Caixa de Ferramentas manda, mesmo com outra cadeira marcada
  await page.evaluate(() => { CockpitAbrirPedido({ tipo: 'novaEm', pasta: focusPane.cwd, texto: '/copywriter Igor: página', motor: 'claude' }); }); await campoFocado();
  await cad('Designer').click(); await pane.locator('.p-input').press('Enter'); await page.waitForTimeout(80);
  assert.equal(enviados().at(-1), '/copywriter Igor: página');

  // esforço máximo: o "/cadeira" continua no começo; a liberação do ultracode vai na fala seguinte
  await novo(); await page.evaluate(() => { focusPane.effort = 'max'; });
  await cad('Designer').click(); await enviar('capa'); assert.equal(enviados().at(-1), '/designer capa');
  await page.evaluate(() => { focusPane.busy = false; });
  await enviar('segue'); assert.match(enviados().at(-1), /^MODO ULTRACODE[\s\S]*segue$/);

  // o motor recusou: o texto volta com o comando, e mandar de novo não duplica
  await novo(); await cad('Assistente').click(); recusar = true; await enviar('pesquisa X'); recusar = false;
  assert.equal((await foco()).texto, '/assistente pesquisa X');
  await page.evaluate(() => { focusPane.busy = false; }); await pane.locator('.p-input').press('Enter'); await page.waitForTimeout(80);
  assert.match(enviados().at(-1), /\/assistente pesquisa X$/); assert.doesNotMatch(enviados().at(-1), /\/assistente \/assistente/);

  // só no Claude: chat do Codex e pasta da VPS não mostram
  await page.evaluate(() => { novoChatNaAba('codex'); }); await page.waitForTimeout(120);
  assert.equal(await pane.locator('.pane-empty').count(), 1); assert.equal(await pane.locator('.cadeiras').count(), 0, 'Codex sem cadeiras');
  await enviar('oi'); assert.equal(enviados().at(-1), 'oi');
  await novo(); await cad('Head').click();
  await page.evaluate(async () => { await trocarMotor(focusPane, 'codex'); }); assert.equal(await pane.locator('.cadeiras').count(), 0, 'trocou de IA, o seletor sai');
  // conversa zerada volta para Livre
  await page.evaluate(async () => { await trocarMotor(focusPane, 'claude'); voltarVazio(focusPane); });
  assert.deepEqual(await ligada(), ['Livre (Porteiro decide)']);

  // janela estreita: no topo fica a sigla, sem empurrar a barra
  await page.setViewportSize({ width: 900, height: 700 });
  assert.equal(await bt.locator('.sc-nome').isVisible(), false); assert.equal(await bt.locator('.sc-sigla').isVisible(), true);
  assert.ok(await page.evaluate(() => document.querySelector('#abasTopo').scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log('Seletor de cliente e cadeiras: 7 clientes, Outra pasta, Esc, clique fora, pasta que falta, prefixo sem duplicar, claro e escuro OK.\nImagens: ' + output);
})().catch((e) => { console.error(e, tela && tela.errors); process.exitCode = 1; }).finally(() => tela && tela.fechar());
