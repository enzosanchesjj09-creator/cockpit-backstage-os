/* C4 (17/12): as 10 cadeiras da casa na tela de nova conversa.
   Vive dentro do .pane-empty: some sozinho quando a primeira mensagem sai. Só no motor Claude, no Mac.
   Carrega ANTES do app.js e só define funções; o app.js chama:
   - pintar(P)        no paintEngine (chat novo, troca de IA, conversa zerada);
   - aplicar(P, texto) no send(), antes da bolha: põe "/cadeira " na frente da 1ª mensagem.
   O que está à vista é o que vale: sem o seletor na tela, nada é prefixado. */
(function (raiz) {
  'use strict';

  const CADEIRAS = [
    { comando: '', nome: 'Livre (Porteiro decide)' },
    { comando: 'estrategista', nome: 'Estrategista' },
    { comando: 'copywriter', nome: 'Copywriter' },
    { comando: 'designer', nome: 'Designer' },
    { comando: 'editor-de-video', nome: 'Editor de vídeo' },
    { comando: 'social-media', nome: 'Social media' },
    { comando: 'gestor-de-trafego', nome: 'Gestor de tráfego' },
    { comando: 'automacao', nome: 'Automação' },
    { comando: 'desenvolvedor', nome: 'Desenvolvedor' },
    { comando: 'assistente', nome: 'Assistente' },
    { comando: 'head', nome: 'Head' },
  ];

  // os comandos das cadeiras moram no ~/.claude deste Mac: na VPS e no celular o seletor não aparece
  const serve = (P) => P.engine === 'claude' && !P.estudo && !raiz.SEM_ELECTRON && !/^vps:/i.test(String(P.cwd || ''));
  const vazioDe = (P) => P.el.querySelector('.pane-chat > .pane-empty');

  function marcar(P, caixa) {
    for (const b of caixa.children) b.setAttribute('aria-pressed', String(b.dataset.cadeira === (P.cadeira || '')));
  }
  function pintar(P) {
    const vazio = vazioDe(P);
    if (!vazio) return;
    let caixa = vazio.querySelector('.cadeiras');
    vazio.classList.toggle('com-cadeiras', serve(P));
    if (!serve(P)) { if (caixa) caixa.remove(); return; }
    if (!caixa) {
      caixa = document.createElement('div');
      caixa.className = 'cadeiras';
      caixa.setAttribute('role', 'group');
      caixa.setAttribute('aria-label', 'Cadeira desta conversa');
      for (const c of CADEIRAS) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'cadeira'; b.dataset.cadeira = c.comando; b.textContent = c.nome;
        b.addEventListener('click', (e) => {
          P.cadeira = P.cadeira === c.comando ? '' : c.comando;
          marcar(P, caixa);
          // clique do mouse: o próximo passo é escrever. Pelo teclado o foco fica na fileira.
          if (e.detail) { const campo = P.el.querySelector('.p-input'); if (campo) campo.focus(); }
        });
        caixa.append(b);
      }
      vazio.append(caixa);
    }
    marcar(P, caixa);
  }

  function aplicar(P, texto) {
    const cadeira = P.cadeira;
    if (!cadeira || !serve(P) || !vazioDe(P)) return texto;
    P.cadeira = '';
    return texto.startsWith('/') ? texto : ('/' + cadeira + ' ' + texto).trim();
  }

  raiz.CadeirasConversa = { CADEIRAS, pintar, aplicar };
})(window);
