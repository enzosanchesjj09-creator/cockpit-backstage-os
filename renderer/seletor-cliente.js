/* C4 (17/12): o seletor de cliente na barra de cima (só no Mac: o index-web.html não tem o botão).
   Mostra de quem é a pasta do chat em foco e abre uma conversa na pasta de um dos 7 clientes
   (clientes-backstage.js), pelo mesmo caminho da Caixa de Ferramentas. Nunca envia nada.
   O contexto do cliente (Cérebro, Drive) entra pelo main, em claudeStart, e vale para qualquer
   chat aberto na pasta dele, venha de onde vier. */
(function () {
'use strict';
const botao = document.getElementById('btnCliente');
if (!botao || !window.ClientesBackstage || window.SEM_ELECTRON) return;

const { CLIENTES, nfc, expandir, clienteDoCwd } = window.ClientesBackstage;
let menu = null, focoAntes = null, abrindo = false;

function el(tag, classe, texto) {
  const n = document.createElement(tag);
  if (classe) n.className = classe;
  if (texto) n.textContent = texto;
  return n;
}

/* ---------- o botão ---------- */
function clienteAtivo() {
  if (!abaAtiva) return null;
  // o chat em foco manda (é a pasta que a IA recebe); aba ainda sem chat: vale a pasta da aba
  const P = focusPane && focusPane.aid === abaAtiva.id ? focusPane : null;
  return clienteDoCwd(P ? P.cwd : abaAtiva.cwd, HOME);
}
function pintar() {
  const c = clienteAtivo();
  botao.classList.toggle('tem', !!c);
  botao.querySelector('.sc-sigla').textContent = c ? c.sigla : '';
  botao.querySelector('.sc-nome').textContent = c ? c.nome : 'Clientes';
  botao.setAttribute('aria-label', c ? 'Cliente: ' + c.nome + '. Trocar de cliente' : 'Clientes');
}

/* ---------- abrir a conversa ---------- */
function avisar(texto) {
  document.querySelectorAll('#faixaAvisos [data-aviso^="cliente-pasta-"]').forEach((t) => t.remove());
  // id novo a cada vez: o X dado num aviso não cala o próximo
  mostrarAviso({ id: 'cliente-pasta-' + Date.now(), tipo: 'alerta', texto });
}
// já existe uma conversa nova e intocada nesta pasta? Volta para ela em vez de empilhar outra
function conversaIntocada(pasta) {
  return [...panes.values()].find((P) => P.engine === 'claude' && !P.estudo && !P.started && !P.busy && nfc(P.cwd) === nfc(pasta)
    && P.el.querySelector('.pane-chat > .pane-empty') && !P.el.querySelector('.p-input').value.trim() && !(P.anexos || []).length);
}
async function abrirCliente(c) {
  fechar({ semFoco: true });
  if (abrindo) return;
  abrindo = true;
  try {
    const pasta = expandir(c.pasta, HOME);
    let r = null;
    try { r = await window.api.listDir(pasta); } catch {}
    if (!r || r.error) {
      avisar(r && /ENOENT|ENOTDIR/.test(r.error) ? 'A pasta de ' + c.nome + ' não existe neste Mac: ' + c.pasta : 'Não consegui ler a pasta de ' + c.nome + ': ' + c.pasta);
      return;
    }
    const P = conversaIntocada(pasta);
    if (P) { setFocus(P); P.el.querySelector('.p-input').focus(); return; }
    window.CockpitAbrirPedido({ tipo: 'novaEm', pasta, texto: '', motor: 'claude' });
  } finally { abrindo = false; }
}

/* ---------- o menu ---------- */
function item(classe, filhos, aoClicar) {
  const b = el('button', 'sc-item ' + classe);
  b.type = 'button'; b.setAttribute('role', 'menuitem');
  b.append(...filhos);
  b.addEventListener('click', aoClicar);
  return b;
}
function abrir() {
  if (menu) return;
  if (typeof fecharMenus === 'function') fecharMenus();
  focoAntes = document.activeElement;
  const ativo = clienteAtivo();
  menu = el('div'); menu.id = 'menuClientes';
  menu.setAttribute('role', 'menu'); menu.setAttribute('aria-label', 'Clientes');
  menu.append(el('div', 'sc-cab', 'CLIENTES'));
  for (const c of CLIENTES) {
    const b = item('sc-cliente', [el('span', 'sc-sigla', c.sigla), el('span', 'sc-nome', c.nome)], () => abrirCliente(c));
    if (c === ativo) b.setAttribute('aria-current', 'true');
    menu.append(b);
  }
  const pasta = el('span', 'sc-ic'); pasta.innerHTML = ico('folder');
  menu.append(el('div', 'sc-linha'),
    item('sc-outra', [pasta, el('span', 'sc-nome', 'Outra pasta…')], () => { fechar({ semFoco: true }); telaNovaAba(!abas.size); }),
    el('div', 'sc-pe', 'Cada cliente puxa: Pasta local (CLAUDE.md, ESTADO.md, PAINEL.md) · Cérebro no Obsidian · Google Drive (só leitura)'));
  document.body.append(menu);
  const r = botao.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8)) + 'px';
  menu.style.top = r.bottom + 8 + 'px';
  botao.setAttribute('aria-expanded', 'true');
  (menu.querySelector('[aria-current]') || menu.querySelector('.sc-item')).focus({ focusVisible: false });
}
function fechar(op) {
  if (!menu) return;
  menu.remove(); menu = null;
  botao.setAttribute('aria-expanded', 'false');
  if (!(op && op.semFoco) && focoAntes && focoAntes.isConnected) focoAntes.focus();
  focoAntes = null;
}

botao.addEventListener('click', () => (menu ? fechar() : abrir()));
document.addEventListener('mousedown', (e) => {
  if (menu && !menu.contains(e.target) && !botao.contains(e.target)) fechar({ semFoco: true });
}, true);
/* na janela e em captura: com o menu aberto, o Esc fecha só ele e nunca chega ao chat (negar pedido, parar a IA) */
window.addEventListener('keydown', (e) => {
  if (!menu) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); fechar(); return; }
  if (e.key === 'Tab') { fechar({ semFoco: true }); return; }
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  e.preventDefault(); e.stopImmediatePropagation();
  const itens = [...menu.querySelectorAll('.sc-item')], i = itens.indexOf(document.activeElement);
  itens[(i + (e.key === 'ArrowDown' ? 1 : -1) + itens.length) % itens.length].focus();
}, true);
window.addEventListener('resize', () => fechar({ semFoco: true }));
window.addEventListener('blur', () => fechar({ semFoco: true }));   // clicar na parte que arrasta a janela não gera clique na tela

window.SeletorCliente = { pintar, abrir, fechar, aberto: () => !!menu };
pintar();
})();
