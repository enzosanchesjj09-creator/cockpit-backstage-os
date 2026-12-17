/* Vista "Atividade" da coluna da esquerda: os eventos de atividade.jsonl, do mais novo ao mais
   antigo, separados por dia. Só leitura; quem grava é o main (atividade.js). */
(function (raiz) {
  'use strict';
  const MOTIVO = { limite: 'limite de uso', login: 'login', sobrecarga: 'serviço sobrecarregado', rede: 'conexão',
    contexto: 'conversa longa demais', modelo: 'modelo indisponível', 'nao-instalado': 'não instalado', saiu: 'encerrou com erro' };
  const el = (tag, cls, txt) => { const e = document.createElement(tag); e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const visivel = () => { const v = document.querySelector('.side-view[data-view="atividade"]'), l = document.querySelector('#sidebar');
    return !!v && !v.classList.contains('hidden') && !l.classList.contains('hidden'); };

  function titulo(e) {
    const motor = e.motor ? nomeDoMotor(e.motor) : 'motor';
    if (e.evento === 'app-aberto') return 'App aberto';
    if (e.evento === 'motor-caiu') return 'Conexão caiu: ' + motor;
    if (e.evento === 'erro-motor') return 'Erro: ' + motor;
    return 'Erro do app';
  }
  function detalhe(e) {
    return [MOTIVO[e.motivo], e.nome, e.codigo && 'código ' + e.codigo, e.local].filter(Boolean).join(' · ');
  }
  function dia(d) {
    const zero = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const n = Math.round((zero(new Date()) - zero(d)) / 864e5);
    return n === 0 ? 'Hoje' : n === 1 ? 'Ontem' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }
  function pintar(itens) {
    const cx = document.querySelector('#atvLista'); if (!cx) return;
    const nos = []; let diaAtual = '';
    for (const e of itens) {
      const d = new Date(e.em); if (isNaN(d)) continue;
      if (dia(d) !== diaAtual) { diaAtual = dia(d); nos.push(el('div', 'atv-dia', diaAtual)); }
      const item = el('div', 'atv-item' + (e.evento === 'app-aberto' ? '' : ' erro'));
      const cab = el('div', 'atv-cab');
      cab.append(el('span', 'atv-tit', titulo(e)), el('span', 'atv-hora', d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })));
      item.append(cab);
      const det = detalhe(e); if (det) item.append(el('div', 'atv-det', det));
      item.append(el('div', 'atv-det', [e.usuario, e.maquina, e.versao && 'v' + e.versao].filter(Boolean).join(' · ')));
      nos.push(item);
    }
    cx.replaceChildren(...(nos.length ? nos : [el('div', 'atv-vazio', 'Nenhum evento ainda')]));
  }
  async function atualizar() {
    if (!raiz.api.atividadeListar) return;
    try { pintar(await raiz.api.atividadeListar()); } catch (e) { console.error('atividade:', e); }
  }

  // erro da própria tela: só nome e arquivo:linha saem daqui (o main confere de novo)
  function erroDaTela(e) {
    if (!raiz.api || !raiz.api.atividadeErro) return;
    const x = e || {};
    raiz.api.atividadeErro({ name: String(x.name || 'Error'), stack: String(x.stack || '').slice(0, 4000) }).catch(() => {});
  }
  raiz.addEventListener('error', (e) => { if (e && e.error) erroDaTela(e.error); });
  raiz.addEventListener('unhandledrejection', (e) => erroDaTela(e && e.reason));

  const rel = document.querySelector('#atvRecarregar');
  if (rel) rel.addEventListener('click', atualizar);
  setInterval(() => { if (!document.hidden && visivel()) atualizar(); }, 30000);
  raiz.Atividade = { atualizar };
})(window);
