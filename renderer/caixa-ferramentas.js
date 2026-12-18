/* Caixa de Ferramentas: monta o pedido em 4 colunas e abre um chat na pasta do cliente com o texto
   escrito no campo (nunca envia). Veio do HTML avulso da Caixa; as funções do texto (linhasContexto,
   destino, registro, pronto, frase, texto) são as MESMAS de lá: mudou lá, mude aqui.
   Só no Mac: o index-web.html não carrega este arquivo.
   Ids e classes daqui têm o prefixo cf- ($, el e op põem sozinhos). */
(function () {
'use strict';
const botao = document.getElementById('btnCaixaFerramentas'), caixa = document.getElementById('cf-caixa');
if (!botao || !caixa || !window.CATALOGO || !window.ClientesBackstage || window.SEM_ELECTRON) return;

// C4: todo catálogo (embutido ou do disco) entra só com os 7 clientes de clientes-backstage.js
const soOsSete = window.ClientesBackstage.normalizarCatalogo;
let C = soOsSete(window.CATALOGO), origem = 'embutido no app';
const $ = (id) => document.getElementById('cf-' + id);
const TETO = 8000;
const guarda = {
  ler(k, d) { try { const v = JSON.parse(localStorage.getItem('caixa:' + k)); return v == null ? d : v; } catch { return d; } },
  por(k, v) { try { localStorage.setItem('caixa:' + k, JSON.stringify(v)); } catch {} }
};
const MODOS = [
  { id: 'construir', nome: 'Construir', sub: 'Produzir uma peça (estrutura)' },
  { id: 'performance', nome: 'Performance', sub: 'Revisar o que está rodando, só leitura' },
  { id: 'decidir', nome: 'Debater e decidir', sub: 'Sentar com uma cadeira: projeção, ROI, debriefing, brainstorm' }
];
const S = { cliente: null, projeto: null, funil: undefined, modo: null, entrega: null, cadeiraLivre: '', lentes: [], periodo: C.periodos[0], cadeiraD: null, pauta: '', detalhe: '', cadeiraO: '', outro: { quem: '', funil: '', modo: '', quarto: '' } };
let mexeuNaPrevia = false;

/* "Outro": o que não está no catálogo. A pessoa escreve na coluna; nada é cadastrado. O chat lê e remonta a estrutura. */
const raizDe = (c) => { const x = c.clientes.find(k => k.pasta.includes('/CLIENTES/')); return x ? x.pasta.split('/CLIENTES/')[0] : '~/Projetos-IA'; };
let RAIZ = raizDe(C);
const o = (k) => S.outro[k].trim();
const usa = {
  quem: () => S.cliente === '*' || S.projeto === '*',
  funil: () => S.funil === '*',
  modo: () => S.modo === 'outro',
  quarto: () => (S.modo === 'construir' && S.entrega === 'outra') || (S.modo === 'performance' && S.lentes.includes('*')) || (S.modo === 'decidir' && (S.cadeiraD === '*' || S.pauta === '*')) || (S.modo === 'outro' && S.cadeiraO === '*')
};
const cli = () => S.cliente === '*' ? { id: '*', nome: 'Outro', pasta: RAIZ, projetos: [] } : (C.clientes.find(c => c.id === S.cliente) || null);
const proj = () => { const c = cli(); if (!c) return null; return S.projeto === '*' ? { id: '*', nome: 'Outro', tag: '', tipo: '', pasta: c.pasta, grupo: '' } : (c.projetos.find(p => p.id === S.projeto) || null); };
const fun = () => S.funil === '*' ? { id: '*', nome: o('funil') || 'outro funil', resumo: '', agente: '', metodo: [], numeros: '', cursos: [] } : (C.funis.find(f => f.id === S.funil) || null);
const solto = (p) => p.id === '_geral' || p.id === '*';
const quem = () => { const c = cli(), p = proj(); return c.id === '*' ? o('quem') : c.nome + (p.id === '*' ? ', ' + o('quem') : ''); };
const ent = () => C.entregas.find(e => e.id === S.entrega) || null;
const nomeCadeira = (id) => id === 'advisor' ? 'Advisor' : (C.cadeiras[id] || id);

/* o catálogo entra sempre por textContent/atributo, nunca por HTML */
function el(tag, attrs, filhos) {
  const n = document.createElement(tag);
  for (const k in (attrs || {})) {
    if (k === 'text') n.textContent = attrs[k];
    else if (k === 'class' || k === 'id') n.setAttribute(k, 'cf-' + attrs[k]);
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), attrs[k]);
    else n.setAttribute(k, attrs[k]);
  }
  for (const f of [].concat(filhos || [])) if (f) n.append(f);
  return n;
}
function op(nome, sub, ligado, aoClicar) {
  const b = el('button', { class: 'op', type: 'button', 'aria-pressed': ligado ? 'true' : 'false', onclick: aoClicar }, [document.createTextNode(nome)]);
  if (sub) b.append(el('small', { text: sub }));
  return b;
}
function grupo(titulo, itens, classe) { const g = [el('div', { class: classe || 'lista' }, itens)]; if (titulo) g.unshift(el('h3', { text: titulo })); return g; }
let focar = '';
function outro(k, nome, sub, ligado, aoClicar, dica) {
  const b = op(nome, sub, ligado, () => { focar = k; aoClicar(); }); b.classList.add('cf-outro');
  if (!ligado) return [b];
  return [b, el('input', { type: 'text', id: 'outro-' + k, value: S.outro[k], placeholder: dica, 'aria-label': dica, autocomplete: 'off', oninput: (ev) => { S.outro[k] = ev.target.value; pintaPedido(); } })];
}

/* ---------- coluna 1: cliente e projeto ---------- */
function pintaCliente() {
  const raiz = $('c-cliente'); raiz.replaceChildren();
  const botao = (c) => op(c.nome, '', S.cliente === c.id, () => {
    if (S.cliente === c.id) return;
    limpaDetalhe();
    S.cliente = c.id; S.projeto = guarda.ler('proj:' + c.id, null);
    if (!proj()) S.projeto = c.projetos[0].id;
    aoTrocarProjeto(); pinta();
  });
  raiz.append(el('div', { class: 'fichas' }, C.clientes.map(botao).concat(outro('quem', 'Outro', '', S.cliente === '*', () => { if (S.cliente !== '*') { limpaDetalhe(); S.cliente = '*'; S.projeto = '*'; S.funil = undefined; } pinta(); }, 'Qual cliente ou projeto? Escreva aqui'))));
  const c = cli(); if (!c || c.id === '*') return;
  const porGrupo = {};
  for (const p of c.projetos) (porGrupo[p.grupo] = porGrupo[p.grupo] || []).push(p);
  for (const g of Object.keys(porGrupo)) {
    const lista = porGrupo[g], visiveis = g === 'Lançamentos' ? lista.slice(0, 4) : lista, resto = g === 'Lançamentos' ? lista.slice(4) : [];
    const b = (p) => op(p.nome, p.tag, S.projeto === p.id, () => {
      if (S.projeto !== p.id) limpaDetalhe();
      S.projeto = p.id; guarda.por('proj:' + c.id, p.id); aoTrocarProjeto(); pinta();
    });
    raiz.append(...grupo(g, visiveis.map(b)));
    if (resto.length) raiz.append(el('details', resto.some(p => p.id === S.projeto) ? { open: '' } : {}, [el('summary', { text: 'Anteriores (' + resto.length + ')' }), el('div', { class: 'lista', style: 'margin-top:6px' }, resto.map(b))]));
  }
  raiz.append(el('div', { class: 'lista', style: 'margin-top:8px' }, outro('quem', 'Outro projeto', 'Não está na lista: você escreve', S.projeto === '*', () => { if (S.projeto !== '*') { limpaDetalhe(); S.projeto = '*'; S.funil = undefined; } pinta(); }, 'Qual projeto? Escreva aqui')));
}
function limpaDetalhe() {
  S.detalhe = '';
  $('detalhe').value = '';
  S.outro = { quem: '', funil: '', modo: '', quarto: '' };
}
function aoTrocarProjeto() {
  const p = proj(); if (!p) return;
  const lembrado = guarda.ler('funil:' + S.cliente + ':' + p.id, undefined);
  if (lembrado !== undefined) { S.funil = lembrado === '' ? null : (C.funis.some(f => f.id === lembrado) ? lembrado : undefined); return; }
  const sug = (C.tipo_tag[p.tipo] || { funis: [] }).funis;
  S.funil = sug.length === 1 ? sug[0] : undefined;
}

/* ---------- coluna 2: funil ---------- */
function pintaFunil() {
  const raiz = $('c-funil'); raiz.replaceChildren();
  const p = proj();
  if (!p) { raiz.append(el('div', { class: 'vazio', text: 'Escolha o cliente primeiro.' })); return; }
  const sug = (C.tipo_tag[p.tipo] || { funis: [] }).funis;
  const marca = (id) => { S.funil = id; guarda.por('funil:' + S.cliente + ':' + p.id, id === null ? '' : id); pinta(); };
  const b = (f) => op(f.nome, f.resumo, S.funil === f.id, () => marca(f.id));
  const sugeridos = C.funis.filter(f => sug.includes(f.id)), demais = C.funis.filter(f => !sug.includes(f.id));
  if (sugeridos.length) raiz.append(...grupo('Combina com ' + (C.tipo_tag[p.tipo].nome) + ' (' + p.tag + ')', sugeridos.map(b)));
  const semFunil = op('Sem funil definido', 'Pergunta acima do funil, ou ainda não sei', S.funil === null, () => marca(null));
  if (sugeridos.length) raiz.append(el('details', (S.funil && S.funil !== '*' && !sug.includes(S.funil)) ? { open: '' } : {}, [el('summary', { text: 'Mais funis (' + demais.length + ')' }), el('div', { class: 'lista', style: 'margin-top:6px' }, demais.map(b))]));
  else raiz.append(...grupo('', demais.map(b)));
  raiz.append(el('div', { class: 'lista', style: 'margin-top:8px' }, [semFunil].concat(outro('funil', 'Outro funil', 'Não está na lista: você escreve', S.funil === '*', () => marca('*'), 'Qual funil? Escreva aqui'))));
}

/* ---------- coluna 3: modo ---------- */
function pintaModo() {
  const troca = (id) => { if (S.modo !== id) S.outro.quarto = ''; S.modo = id; pinta(); };
  $('c-modo').replaceChildren(el('div', { class: 'lista' }, MODOS.map(m => op(m.nome, m.sub, S.modo === m.id, () => troca(m.id))).concat(outro('modo', 'Outro', 'Outro objetivo: você escreve', S.modo === 'outro', () => troca('outro'), 'O que você quer fazer? Escreva aqui'))));
}

/* ---------- coluna 4: peça, lentes ou pauta ---------- */
function pintaQuarto() {
  const raiz = $('c-quarto'); raiz.replaceChildren();
  if (S.modo === 'construir') {
    $('t4').textContent = 'A peça'; $('p4').textContent = 'A cadeira vem sozinha pela peça.';
    const grupos = {};
    for (const e of C.entregas) if (e.id !== 'outra') (grupos[e.grupo] = grupos[e.grupo] || []).push(e);
    for (const g of Object.keys(grupos)) raiz.append(...grupo(g, grupos[g].map(e => op(e.nome, e.cadeira ? nomeCadeira(e.cadeira) : 'você escolhe a cadeira', S.entrega === e.id, () => { S.entrega = e.id; pinta(); })), 'fichas'));
    raiz.append(el('div', { class: 'lista', style: 'margin-top:12px' }, outro('quarto', 'Outra peça', 'Você escreve a peça e escolhe a cadeira', S.entrega === 'outra', () => { S.entrega = 'outra'; pinta(); }, 'Qual peça? Escreva aqui')));
    if (S.entrega === 'outra') {
      const sel = el('select', { 'aria-label': 'Cadeira', onchange: (ev) => { S.cadeiraLivre = ev.target.value; pintaPedido(); } }, [el('option', { value: '', text: 'Cadeira: deixar o Claude escolher' })].concat(Object.keys(C.cadeiras).map(k => { const o = el('option', { value: k, text: C.cadeiras[k] }); if (S.cadeiraLivre === k) o.selected = true; return o; })));
      raiz.append(el('h3', { text: 'Cadeira' }), sel);
    }
  } else if (S.modo === 'performance') {
    $('t4').textContent = 'O que revisar'; $('p4').textContent = 'Marque uma ou várias lentes.';
    const fora = S.lentes.includes('*'), todas = S.lentes.filter(x => x !== '*').length === C.lentes.length;
    raiz.append(el('div', { class: 'lista' }, [op(todas ? 'Desmarcar tudo' : 'Revisar tudo', 'Panorama geral por todas as lentes', todas, () => { S.lentes = (todas ? [] : C.lentes.map(l => l.id)).concat(fora ? ['*'] : []); pinta(); })]
      .concat(C.lentes.map(l => op(l.nome, l.olha, S.lentes.includes(l.id), () => { S.lentes = S.lentes.includes(l.id) ? S.lentes.filter(x => x !== l.id) : S.lentes.concat(l.id); pinta(); }))).concat(outro('quarto', 'Outra lente', 'Outro ponto para revisar: você escreve', fora, () => { S.lentes = fora ? S.lentes.filter(x => x !== '*') : S.lentes.concat('*'); pinta(); }, 'O que revisar? Escreva aqui'))));
    raiz.append(...grupo('Período', C.periodos.map(p => op(p, '', S.periodo === p, () => { S.periodo = p; pinta(); })), 'fichas'));
  } else if (S.modo === 'decidir') {
    $('t4').textContent = 'Com quem e sobre o quê'; $('p4').textContent = 'Uma cadeira e a pauta.';
    raiz.append(...grupo('Cadeira', C.pautas.map(p => op(nomeCadeira(p.cadeira), '', S.cadeiraD === p.cadeira, () => { S.cadeiraD = p.cadeira; S.pauta = ''; S.outro.quarto = ''; pinta(); })).concat(outro('quarto', 'Outra', '', S.cadeiraD === '*', () => { if (S.cadeiraD !== '*') S.outro.quarto = ''; S.cadeiraD = '*'; S.pauta = '*'; pinta(); }, 'Com quem e sobre o quê? Escreva aqui')), 'fichas'));
    const pc = C.pautas.find(p => p.cadeira === S.cadeiraD);
    if (pc) raiz.append(...grupo('Pauta', pc.itens.map(i => op(i, '', S.pauta === i, () => { S.pauta = i; pinta(); })).concat(outro('quarto', 'Outra pauta', 'Você escreve', S.pauta === '*', () => { S.pauta = '*'; pinta(); }, 'Qual pauta? Escreva aqui'))));
  } else if (S.modo === 'outro') {
    $('t4').textContent = 'Com qual cadeira'; $('p4').textContent = 'Opcional. Sem escolha, o Claude decide.';
    raiz.append(el('div', { class: 'fichas' }, Object.keys(C.cadeiras).map(k => op(C.cadeiras[k], '', S.cadeiraO === k, () => { S.cadeiraO = S.cadeiraO === k ? '' : k; pinta(); })).concat(outro('quarto', 'Outra', '', S.cadeiraO === '*', () => { S.cadeiraO = S.cadeiraO === '*' ? '' : '*'; pinta(); }, 'Qual cadeira? Escreva aqui'))));
  } else { $('t4').textContent = 'A peça'; $('p4').textContent = 'Escolha o que fazer primeiro.'; }
}

/* ---------- o texto do pedido (igual ao HTML da Caixa) ---------- */
function linhasContexto() {
  const c = cli(), p = proj(), f = fun(), L = [];
  if (c.id === '*') L.push('Cliente ou projeto fora do catálogo (Outro): ' + o('quem') + '. Este chat abriu na raiz (' + RAIZ + '): ache o dono e a pasta certa pelo PADRÃO DA AGÊNCIA e leia o contexto dele antes de produzir. Não achou: pergunte antes de criar pasta.');
  else {
    L.push('Cliente: ' + c.id + (c.cerebro ? ' (contexto: ' + c.cerebro + ')' : ' (pasta: ' + c.pasta + ')'));
    L.push(p.id === '*' ? 'Projeto fora do catálogo (Outro): ' + o('quem') + '. Procure a pasta dele dentro da pasta do cliente (' + c.pasta + '). Não achou: pergunte antes de criar pasta.' : p.id === '_geral' ? 'Projeto: cliente em geral, sem lançamento escolhido' : 'Projeto: ' + p.id.replace('PERPÉTUO/', 'Perpétuo, ') + ' (pasta: ' + p.pasta + ')');
    if (c.drive) L.push('Google Drive do cliente (só leitura sob demanda — consulte/liste quando o pedido precisar, sem baixar tudo à toa; este é o caminho dentro do Google Drive):' + c.drive);
  }
  if (p.leia) L.push('Antes de tudo, leia ' + p.leia + (f ? ' e confira se o funil escolhido (' + f.nome + ') bate com o que está lá. Divergiu: avise em 1 linha e pergunte qual vale antes de seguir.' : '.'));
  if (f && f.id === '*') L.push('Funil fora do catálogo (Outro): ' + o('funil') + '. A Caixa não tem método ligado a ele: procure o método que serve nas skills, nos agentes e nos cursos (~/Projetos-IA/CAPACITAÇÃO) e diga qual usou.');
  else if (f) {
    L.push('Funil: ' + f.nome + ' (' + f.resumo.charAt(0).toLowerCase() + f.resumo.slice(1) + ')');
    if (f.metodo.length) L.push('Método do funil:\n' + f.metodo.map(m => '- ' + m).join('\n'));
    if (f.numeros) L.push('Números de referência do funil: ' + f.numeros);
    if (f.cursos.length) L.push('Cursos do funil (abrir só a aula que precisar, nunca a transcrição inteira):\n' + f.cursos.map(m => '- ' + m).join('\n'));
  } else L.push('Funil: não definido');
  const NOMES = { quem: 'para quem', funil: 'funil', modo: 'o que fazer', quarto: S.modo === 'construir' ? 'peça' : S.modo === 'performance' ? 'lente' : S.modo === 'outro' ? 'cadeira' : 'cadeira ou pauta' };
  const fora = Object.keys(usa).filter(k => usa[k]()).map(k => NOMES[k]);
  if (fora.length) L.push('REMONTAR: esta montagem saiu do catálogo em: ' + fora.join(', ') + '. Leia o que eu escrevi nesses encaixes, entenda e remonte a estrutura do pedido como for preciso (dono e pasta, método do funil, cadeira, skill, revisor e destino). Antes de começar, diga em 1 linha como remontou. Não precisa cadastrar nada no catálogo.');
  return L;
}
function destino() {
  const e = ent(), c = cli(), p = proj();
  if (!e) return '';
  if (c.id === '*') return 'ache o dono e a gaveta pelo padrão da agência; na dúvida, pergunte antes de criar pasta';
  if (e.destino.includes('na raiz do cliente')) return c.pasta + '/' + e.destino.replace(/\s*\(na raiz do cliente\)/, '');
  if (e.destino.includes('raiz do lançamento')) return solto(p) ? 'nenhum lançamento escolhido: pergunte em qual lançamento salvar antes de criar pasta' : p.pasta + '/ (raiz do lançamento)';
  if (e.destino.startsWith('(')) return e.destino.replace(/[()]/g, '');
  return solto(p) ? 'gaveta certa pelo padrão da agência (nenhum lançamento escolhido: pergunte qual antes de salvar)' : p.pasta + '/' + e.destino;
}
function foraDoCatalogo() { const x = {}; for (const k in usa) if (usa[k]()) x[k] = o(k); return Object.keys(x).length ? { outro: x } : {}; }
function registro(extra) {
  const base = Object.assign({ data: new Date().toLocaleDateString('sv'), modo: S.modo, cliente: S.cliente, projeto: S.projeto, funil: S.funil || '' }, extra, foraDoCatalogo(), { resultado: '<1 frase: o que saiu ou o que travou>' });
  return 'Registro: ao terminar, acrescente UMA linha em ' + C.diario + ' neste formato: ' + JSON.stringify(base);
}
function pronto() {
  if (!cli() || !proj()) return 'Escolha o cliente e o lançamento.';
  if (usa.quem() && !o('quem')) return 'Escreva no campo "Outro" para quem é.';
  if (S.funil === undefined) return 'Escolha o funil (ou "sem funil definido").';
  if (S.funil === '*' && !o('funil')) return 'Escreva o funil no campo "Outro funil".';
  if (!S.modo) return 'Escolha o que fazer.';
  if (S.modo === 'outro') { if (!o('modo')) return 'Escreva o que fazer no campo "Outro".'; if (S.cadeiraO === '*' && !o('quarto')) return 'Escreva a cadeira no campo "Outra".'; }
  if (S.modo === 'construir') { if (!ent()) return 'Escolha a peça.'; if (S.entrega === 'outra' && !o('quarto')) return 'Escreva a peça no campo "Outra peça".'; }
  if (S.modo === 'performance') { if (!S.lentes.length) return 'Marque pelo menos uma lente.'; if (S.lentes.includes('*') && !o('quarto')) return 'Escreva o que revisar no campo "Outra lente".'; }
  if (S.modo === 'decidir') { if (!S.cadeiraD) return 'Escolha a cadeira.'; if (!S.pauta) return 'Escolha a pauta.'; if (usa.quarto() && !o('quarto')) return S.cadeiraD === '*' ? 'Escreva com quem e sobre o quê no campo "Outra".' : 'Escreva a pauta no campo "Outra pauta".'; }
  const cadeira = S.modo === 'construir' ? ent().cadeira || S.cadeiraLivre : S.modo === 'decidir' ? S.cadeiraD : S.modo === 'outro' ? S.cadeiraO : '';
  if (C.cadeirasSemComando?.includes(cadeira)) return 'O comando /' + cadeira + ' está faltando neste Mac.';
  if (cadeira === 'advisor' && C.advisorSemSkill) return 'A skill supervisor está faltando neste Mac.';
  return '';
}
function frase() {
  const p = proj(), f = fun();
  const onde = (f ? ' · ' + f.nome : '') + ' · ' + quem() + (solto(p) ? '' : ' · ' + p.nome + ' [' + p.tag + ']');
  if (S.modo === 'construir') return 'Construir: ' + (S.entrega === 'outra' ? o('quarto') : ent().nome) + onde;
  if (S.modo === 'performance') { const cat = C.lentes.filter(l => S.lentes.includes(l.id)); return 'Performance: ' + (cat.length === C.lentes.length ? ['revisar tudo'] : cat.map(l => l.nome.toLowerCase())).concat(S.lentes.includes('*') ? [o('quarto')] : []).join(', ') + onde; }
  if (S.modo === 'outro') return 'Outro: ' + o('modo') + onde;
  return 'Debater' + (S.cadeiraD === '*' ? ': ' + o('quarto') : ' com ' + nomeCadeira(S.cadeiraD) + ': ' + (S.pauta === '*' ? o('quarto') : S.pauta)) + onde;
}
function texto() {
  const c = cli(), p = proj(), f = fun(), d = S.detalhe.trim(), ctx = linhasContexto();
  if (S.modo === 'construir') {
    const e = ent(), cad = e.cadeira || S.cadeiraLivre, peca = (S.entrega === 'outra' ? o('quarto') : e.nome) + (d ? '. ' + d : '');
    const abre = (cad ? '/' + cad + ' ' : '') + quem() + ': ' + peca + (f ? ' (funil: ' + f.nome + ')' : '');
    return [abre, '', '--- Montagem da Caixa de Ferramentas ---'].concat(ctx, [
      'Destino da entrega: ' + destino(),
      'Regras desta montagem:',
      '- O método do funil é contexto: leia antes de produzir. A skill e o revisor continuam sendo os da cadeira.',
      cad === 'head' ? '- São várias peças: o Head divide entre as cadeiras. Não inicie o sistema OS do funil inteiro sem eu pedir.' : '- É uma peça só: não inicie o sistema OS do funil inteiro' + (f && f.agente ? ' (' + f.agente + ')' : '') + '.',
      '- Faltou dado para produzir (fase, leva, data, oferta, de onde vem o número citado)? Pergunte tudo de uma vez antes de começar.',
      cad ? '' : '- Nenhuma cadeira foi escolhida: use a cadeira certa pelo ROTEAMENTO e diga qual.',
      registro({ peca: e.id, cadeira: cad || '' })
    ]).filter((l, i) => l !== '' || i === 1).join('\n');
  }
  if (S.modo === 'performance') {
    const ls = C.lentes.filter(l => S.lentes.includes(l.id));
    return ['Revisão de performance: ' + quem() + (solto(p) ? '' : ', ' + p.nome + ' [' + p.tag + ']') + (f ? ', funil ' + f.nome : '') + '. Período: ' + S.periodo + '.' + (d ? '\n' + d : ''), '',
      'SÓ LEITURA: não crie pasta de demanda, não suba nada para o Drive, não mexa em campanha, página, grupo nem automação. O resultado fica nesta conversa. A única escrita permitida é a linha de registro do fim.', '',
      '--- Montagem da Caixa de Ferramentas ---'].concat(ctx, [
      c.leituras ? 'Estado e painel do cliente (arquivos grandes: busque só a TAG do lançamento, o período e os indicadores, não leia inteiro): ' + c.leituras.join(' e ') : '',
      'Use só números deste lançamento e deste período. Número de outro lançamento entra apenas como comparação, e marcado como tal.',
      'Olhe por estas lentes, uma de cada vez:',
      ls.map((l, i) => (i + 1) + '. ' + l.nome + ': ' + l.olha + (l.skills.length ? ' (apoio: skill ' + l.skills.join(', ') + ', só a parte de leitura)' : '')).concat(S.lentes.includes('*') ? [(ls.length + 1) + '. Fora do catálogo (Outro): ' + o('quarto')] : []).join('\n'),
      'Antes de opinar, puxe os números reais do período (estado e painel do cliente, Meta Ads, painel de vendas). Número que não conseguir puxar: diga qual falta e não estime.',
      f && f.numeros ? 'Compare com os números de referência do funil.' : '',
      'Entregue: 1) panorama por lente, até 6 linhas cada: o que está bom, o que está vazando e a prova; 2) as 3 ações de maior impacto, em ordem, cada uma com a cadeira que executa; 3) pergunte qual eu quero atacar primeiro.',
      registro({ lentes: S.lentes, periodo: S.periodo })
    ]).filter((l, i) => l !== '' || i === 1 || i === 3).join('\n');
  }
  if (S.modo === 'outro') {
    const cad = S.cadeiraO && S.cadeiraO !== '*' ? S.cadeiraO : '';
    return [(cad ? '/' + cad + ' ' : '') + quem() + ': ' + o('modo') + (d ? '. ' + d : '') + (f ? ' (funil: ' + f.nome + ')' : ''), '', '--- Montagem da Caixa de Ferramentas ---'].concat(ctx, [
      'Regras desta montagem:',
      '- O que fazer saiu do catálogo: não é o Construir, o Performance nem o Debate prontos. Vale o que eu escrevi.',
      S.cadeiraO === '*' ? '- Cadeira fora do catálogo (Outro): ' + o('quarto') + '. Use a cadeira, o agente ou a skill mais próxima e diga qual.' : cad ? '' : '- Nenhuma cadeira foi escolhida: use a cadeira certa pelo ROTEAMENTO e diga qual.',
      '- O método do funil é contexto: leia antes de produzir.',
      '- Faltou dado para fazer? Pergunte tudo de uma vez antes de começar.',
      registro({ cadeira: S.cadeiraO })
    ]).filter((l, i) => l !== '' || i === 1).join('\n');
  }
  const livre = S.cadeiraD === '*', pauta = (livre || S.pauta === '*') ? o('quarto') : S.pauta, adv = S.cadeiraD === 'advisor';
  return [(livre ? 'Quero debater: ' + pauta : 'Quero debater com ' + (adv ? 'o Advisor' : 'a cadeira ' + nomeCadeira(S.cadeiraD)) + ': ' + pauta) + '.' + (d ? '\n' + d : ''), '',
    livre ? 'A cadeira desta conversa não está no catálogo (Outro): entenda pelo que eu escrevi quem deve sentar aqui, use a cadeira, o agente ou a skill mais próxima e diga qual. É conversa para decidir, não produção: não crie pasta nem suba nada (a única escrita permitida é a linha de registro do fim).'
      : adv ? 'Você é o Advisor da Backstage. Carregue a skill supervisor e use só a leitura e o parecer no chat. Pule as etapas da skill que escrevem arquivos, notas ou enviam para o Drive. A única escrita permitida neste pedido é a linha de registro do fim.'
        : 'Você senta na cadeira ' + nomeCadeira(S.cadeiraD) + ' da Backstage. É conversa para decidir, não produção: não rode o fluxo de entrega da cadeira, não crie pasta, não suba nada (a única escrita permitida é a linha de registro do fim). Leia ~/.claude/commands/' + S.cadeiraD + '.md só para saber quais skills a cadeira usa e carregue a que servir à pauta.', '',
    '--- Montagem da Caixa de Ferramentas ---'].concat(ctx, [
    adv && c.historicoAdvisor ? 'Antes do panorama, leia a nota do cliente indicada acima e ' + c.historicoAdvisor + '. Busque apenas decisões relacionadas à pauta e preserve os trechos privados.' : '',
    c.leituras ? 'Estado e painel do cliente (arquivos grandes: busque só o que a pauta pede, não leia inteiro): ' + c.leituras.join(' e ') : '',
    'Se a pauta for maior que este lançamento (meta do ano, calendário, quais funis), olhe o histórico inteiro do cliente' + (c.debriefings ? ': ' + c.debriefings : '') + '.',
    'Como conduzir:',
    '1. Leia o contexto e os números reais antes de opinar. Diga o que não conseguiu ler.',
    '2. Panorama em até 10 linhas.',
    '3. As perguntas que mudam a decisão, todas de uma vez.',
    '4. Depois das minhas respostas: opções com a conta feita, prós, contras e a sua recomendação.',
    'Só grave decisão (nota no Cérebro do cliente) depois que eu confirmar.',
    registro({ cadeira: S.cadeiraD, pauta: pauta })
  ]).filter((l, i) => l !== '' || i === 1 || i === 3).join('\n');
}

/* ---------- painel de baixo ---------- */
function pintaPedido(manterPrevia) {
  const falta = pronto(), ok = !falta;
  $('frase').textContent = cli() && proj() && S.modo && ok ? frase() : 'Monte o pedido acima.';
  $('falta').textContent = falta;
  const e = ent();
  $('rot-detalhe').textContent = S.modo === 'construir' && e && e.id !== 'outra' ? 'Detalhe do pedido: ' + e.dica.charAt(0).toLowerCase() + e.dica.slice(1) : S.modo === 'performance' ? 'O que mais te preocupa (opcional)' : S.modo === 'decidir' ? 'Contexto ou pergunta (opcional)' : 'Detalhe do pedido (opcional)';
  const puxa = $('puxa'); puxa.replaceChildren();
  if (ok) {
    const f = fun(), c = cli(), itens = [];
    if (S.modo === 'construir') itens.push(['Cadeira', (e.cadeira || S.cadeiraLivre) ? nomeCadeira(e.cadeira || S.cadeiraLivre) : 'Claude escolhe'], ['Salva em', destino().replace(c.pasta + '/', '')]);
    if (S.modo === 'performance') itens.push(['Modo', 'só leitura'], ['Período', S.periodo]);
    if (S.modo === 'decidir') itens.push(['Cadeira', S.cadeiraD === '*' ? 'fora do catálogo' : nomeCadeira(S.cadeiraD)]);
    if (S.modo === 'outro') itens.push(['Cadeira', S.cadeiraO === '*' ? o('quarto') : S.cadeiraO ? nomeCadeira(S.cadeiraO) : 'Claude escolhe']);
    if (f && f.id === '*') itens.push(['Funil', 'fora do catálogo: o chat procura o método']);
    else if (f) itens.push(['Método', f.metodo.length + ' arquivo(s)'], ['Cursos', f.cursos.length ? f.cursos.map(x => x.split('/').pop()).join('; ') : 'nenhum ligado']);
    itens.push(['Contexto', c.id === '*' ? 'o chat acha o dono' : c.cerebro ? 'nota do Cérebro' : 'pasta do cliente'], ['Abre em', c.pasta]);
    if (Object.keys(usa).some(k => usa[k]())) itens.push(['Outro', 'o chat lê e remonta a estrutura']);
    for (const [k, v] of itens) puxa.append(el('li', {}, [el('b', { text: k + ': ' }), document.createTextNode(v)]));
  }
  const perdeu = !manterPrevia && mexeuNaPrevia;
  if (!manterPrevia) { $('previa').value = ok ? texto() : ''; mexeuNaPrevia = false; }
  const n = $('previa').value.length, passou = ok && n > TETO;
  $('conta').textContent = ok ? n.toLocaleString('pt-BR') + ' de ' + TETO.toLocaleString('pt-BR') + ' caracteres' : '';
  $('abrir').disabled = !ok || passou || !n; $('copiar').disabled = !ok || !n;
  aviso(passou ? 'O texto passou do limite de 8.000 caracteres. Encurte o detalhe ou use "Copiar pedido".' : perdeu ? 'O texto foi refeito pelas escolhas e o ajuste feito à mão saiu. Ajuste o texto por último.' : '', 'erro');
}
function aviso(t, tipo) { const a = $('aviso'); a.textContent = t; a.className = tipo ? 'cf-' + tipo : ''; }
function pinta() { pintaCliente(); pintaFunil(); pintaModo(); pintaQuarto(); pintaPedido(); if (focar) { const i = $('outro-' + focar); focar = ''; if (i) i.focus(); } }

function lembrar() {
  const item = { rotulo: frase(), s: JSON.parse(JSON.stringify(S)) };
  const lista = [item].concat(guarda.ler('recentes', []).filter(r => r.rotulo !== item.rotulo)).slice(0, 6);
  guarda.por('recentes', lista); pintaRecentes();
}
function pintaRecentes() {
  const raiz = $('recentes'); raiz.replaceChildren();
  const lista = guarda.ler('recentes', []).filter(r => r && r.s && (r.s.cliente === '*' || C.clientes.some(c => c.id === r.s.cliente && (r.s.projeto === '*' || c.projetos.some(p => p.id === r.s.projeto)))));
  if (!lista.length) return;
  raiz.append(el('span', { text: 'Recentes:' }));
  for (const r of lista) raiz.append(el('button', { class: 'rec', type: 'button', text: r.rotulo.length > 70 ? r.rotulo.slice(0, 68) + '…' : r.rotulo, title: r.rotulo, onclick: () => {
    Object.assign(S, r.s); S.outro = Object.assign({ quem: '', funil: '', modo: '', quarto: '' }, r.s.outro); S.cadeiraO = r.s.cadeiraO || ''; if (S.funil && !fun()) S.funil = undefined;
    $('detalhe').value = S.detalhe || ''; pinta(); caixa.scrollTo({ top: caixa.scrollHeight, behavior: 'smooth' }); } }));
}
function pintaRodape() {
  $('rodape').textContent = 'Catálogo em uso: ' + origem + ', gerado em ' + C.gerado + '. ' + C.clientes.length + ' clientes, ' + C.funis.length + ' funis, ' + C.entregas.length + ' peças.';
}

/* ---------- catálogo do disco: entra só se for mais novo que o que está em uso ---------- */
async function buscarCatalogo() {
  let novo = null;
  try { novo = await window.api.caixaCatalogo(); } catch {}
  if (!novo || typeof novo.gerado !== 'string' || !Array.isArray(novo.clientes) || !(novo.gerado > C.gerado)) return;
  C = soOsSete(novo); origem = 'arquivo do disco'; RAIZ = raizDe(C);
  // o que estava escolhido e não existe mais no catálogo novo volta a ficar em aberto
  if (!cli() || !proj()) { S.cliente = S.projeto = null; S.funil = undefined; }
  if (S.funil && !fun()) S.funil = undefined;
  if (!ent()) S.entrega = null;
  S.lentes = S.lentes.filter(x => x === '*' || C.lentes.some(l => l.id === x));
  if (!C.periodos.includes(S.periodo)) S.periodo = C.periodos[0];
  if (S.cadeiraLivre && !C.cadeiras[S.cadeiraLivre]) S.cadeiraLivre = '';
  if (S.cadeiraO && S.cadeiraO !== '*' && !C.cadeiras[S.cadeiraO]) S.cadeiraO = '';
  if (S.cadeiraD && S.cadeiraD !== '*') {
    const pc = C.pautas.find(p => p.cadeira === S.cadeiraD);
    if (!pc) S.cadeiraD = null;
    if (!pc || (S.pauta !== '*' && !pc.itens.includes(S.pauta))) S.pauta = '';
  }
  pintaRecentes(); pintaRodape(); pinta();
}

/* ---------- levar o pedido para o chat ---------- */
let abrindo = false;
async function abrirNoChat() {
  if (abrindo) return;
  abrindo = true;
  try {
    const t = $('previa').value, pasta = cli().pasta;
    lembrar();
    let home = '';
    if (pasta.startsWith('~')) { try { home = await window.api.home(); } catch {} }
    // W1: no Windows a pasta inteira é C:\Users\...\Projetos-IA\..., com a barra do sistema
    const inteira = pasta.startsWith('~') ? (home ? window.ClientesBackstage.expandir(pasta, home) : '') : pasta;
    let r = null;
    if (/^(\/|[A-Za-z]:[\\/]|\\\\)/.test(inteira)) { try { r = await window.api.listDir(inteira); } catch {} }
    if (!aberta()) return;   // fechou a Caixa enquanto a pasta era conferida: desistiu
    if (!r || r.error) {
      aviso(r && /ENOENT|ENOTDIR/.test(r.error) ? 'A pasta não existe neste Mac: ' + pasta + '. Confira o nome ou use "Copiar pedido".' : 'Não consegui ler a pasta ' + pasta + '. Confira a permissão ou use "Copiar pedido".', 'erro');
      return;
    }
    if (!window.CockpitAbrirPedido({ tipo: 'novaEm', pasta: inteira, texto: t, motor: 'claude' })) {
      aviso('O chat não abriu. Use "Copiar pedido" e cole num chat da pasta do cliente.', 'erro');
      return;
    }
    fechar({ semFoco: true });   // quem põe o cursor no campo é o próprio abrirPastaDeFora
  } finally { abrindo = false; }
}

$('detalhe').addEventListener('input', (ev) => { S.detalhe = ev.target.value; pintaPedido(); });
$('previa').addEventListener('input', () => { mexeuNaPrevia = true; pintaPedido(true); });
$('abrir').addEventListener('click', abrirNoChat);
$('copiar').addEventListener('click', async () => {
  const t = $('previa').value;
  lembrar();
  const naMao = () => { const p = $('previa'); $('det-previa').open = true; p.focus(); p.select(); return document.execCommand('copy'); };
  let ok = false;
  try { ok = await Promise.race([navigator.clipboard.writeText(t).then(() => true), new Promise(r => setTimeout(() => r(false), 800))]); } catch { ok = false; }
  if (!ok) ok = naMao();
  aviso(ok ? 'Pedido copiado. Abra um chat na pasta do cliente e cole.' : 'Não consegui copiar sozinho: o texto está selecionado, aperte Cmd+C.', ok ? 'ok' : 'erro');
});

/* ---------- abrir e fechar ----------
   Os chats continuam montados e do mesmo tamanho, só invisíveis (body.cf-aberta): nada neles recomeça.
   O ícone não tem data-view: a lógica das vistas laterais (app.js) não mexe nele. */
function aberta() { return !caixa.classList.contains('hidden'); }
function marcar(on) {
  caixa.classList.toggle('hidden', !on);
  document.body.classList.toggle('cf-aberta', on);
  botao.classList.toggle('active', on);
  botao.setAttribute('aria-pressed', on ? 'true' : 'false');
}
function abrir() {
  if (aberta()) return;
  if (typeof fecharMenus === 'function') fecharMenus();   // menu de um chat não pode ficar aberto por baixo
  marcar(true);
  pintaRecentes(); pintaRodape();
  caixa.focus({ preventScroll: true });
  buscarCatalogo();
}
function fechar(op) {
  if (!aberta()) return;
  marcar(false);
  if (op && op.semFoco) return;
  const campo = typeof focusPane !== 'undefined' && focusPane && focusPane.el.querySelector('.p-input');
  if (campo) campo.focus();
}
botao.addEventListener('click', () => (aberta() ? fechar() : abrir()));
/* Conversas com a Caixa aberta = voltar ao chat. Se a coluna das conversas já está à vista, o clique
   para aqui: no caminho normal ele a fecharia. */
const btConversas = document.querySelector('#activitybar .act[data-view="conversas"]');
if (btConversas) btConversas.addEventListener('click', (e) => {
  if (!aberta()) return;
  fechar();
  if (btConversas.classList.contains('active')) e.stopImmediatePropagation();
}, true);

/* Porteiro do acaoDeMenu (app.js). true = a ação acabou aqui. O que mexeria no chat escondido não
   passa (⌘K limparia uma conversa que ele não vê); ⌘W fecha a Caixa; o que leva a um chat a fecha e segue. */
const BARRADAS = ['clearPane', 'perguntarAosDois', 'salvarVault', 'recorte', 'pickFolder', 'buscarNaConversa'];
const LEVAM_AO_CHAT = ['newPane', 'newTab', 'reabrirFechado', 'buscarConversa', 'quadro', 'ditar'];
function noMenu(a) {
  if (!aberta()) return false;
  if (a === 'closePane') { fechar(); return true; }
  if (a === 'selecionarTudo') { const at = document.activeElement; return !(at && at.matches('input, textarea')); }
  if (LEVAM_AO_CHAT.includes(a)) fechar({ semFoco: true });
  return BARRADAS.includes(a);
}

window.CaixaFerramentas = { aberta, abrir, fechar, noMenu };
pintaRecentes(); pintaRodape(); pinta();
})();
