'use strict';
/* Catálogo da Caixa de Ferramentas que mora no disco (só leitura).
   O arquivo é "window.CATALOGO = {...};". Aqui ele NUNCA é executado: sai o JSON entre o primeiro
   "{" e o último "}", passa por JSON.parse e pela conferência do formato. Qualquer problema = null,
   e a tela segue com o catálogo embutido (renderer/caixa-ferramentas-catalogo.js).
   O caminho é fixo: nada que venha da tela escolhe o arquivo. */
const path = require('path');

const TETO_BYTES = 2 * 1024 * 1024;
const caminhoDoCatalogo = (home) => path.join(home, 'Projetos-IA', '_SISTEMA', 'CAIXA-DE-FERRAMENTAS', 'catalogo.js');

const txt = (v) => typeof v === 'string';
const cheio = (v) => txt(v) && v.length > 0;
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const lista = (v, ok) => Array.isArray(v) && v.every(ok);
const opcional = (v, ok) => v === undefined || ok(v);
const pastaOk = (v) => txt(v) && /^(~\/|\/)/.test(v);

const projetoOk = (p) => obj(p) && cheio(p.id) && cheio(p.nome) && txt(p.tag) && txt(p.tipo) && pastaOk(p.pasta) && txt(p.grupo) && opcional(p.leia, txt);
const clienteOk = (c) => obj(c) && cheio(c.id) && cheio(c.nome) && pastaOk(c.pasta) && lista(c.projetos, projetoOk) && c.projetos.length > 0
  && opcional(c.cerebro, txt) && opcional(c.debriefings, txt) && opcional(c.historicoAdvisor, txt) && opcional(c.leituras, (l) => lista(l, txt));
const funilOk = (f) => obj(f) && cheio(f.id) && cheio(f.nome) && txt(f.resumo) && txt(f.agente) && lista(f.metodo, txt) && txt(f.numeros) && lista(f.cursos, txt);
const entregaOk = (e) => obj(e) && cheio(e.id) && cheio(e.nome) && txt(e.grupo) && txt(e.cadeira) && txt(e.destino) && txt(e.dica);
const lenteOk = (l) => obj(l) && cheio(l.id) && cheio(l.nome) && txt(l.olha) && lista(l.skills, txt);

/* tudo que a tela usa sem perguntar precisa estar aqui: catálogo torto não pode quebrar a Caixa */
function formatoOk(c) {
  return obj(c)
    && txt(c.gerado) && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(c.gerado)   // a tela compara como texto
    && cheio(c.diario)
    && obj(c.tipo_tag) && Object.values(c.tipo_tag).every((t) => obj(t) && cheio(t.nome) && lista(t.funis, txt))
    && obj(c.cadeiras) && Object.values(c.cadeiras).every(cheio)
    && lista(c.funis, funilOk) && c.funis.length > 0
    && lista(c.entregas, entregaOk) && c.entregas.length > 0
    && lista(c.lentes, lenteOk) && c.lentes.length > 0
    && lista(c.periodos, cheio) && c.periodos.length > 0
    && lista(c.pautas, (p) => obj(p) && cheio(p.cadeira) && lista(p.itens, txt))
    && lista(c.clientes, clienteOk) && c.clientes.length > 0 && c.clientes.some((x) => x.pasta.includes('/CLIENTES/'))
    && opcional(c.cadeirasSemComando, (l) => lista(l, txt));
}

/* texto do arquivo → catálogo conferido, ou null */
function lerTexto(texto) {
  if (!txt(texto) || Buffer.byteLength(texto) > TETO_BYTES) return null;
  const a = texto.indexOf('{'), b = texto.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    const c = JSON.parse(texto.slice(a, b + 1));
    return formatoOk(c) ? c : null;
  } catch { return null; }
}

function lerDoDisco({ fs, home }) {
  try {
    const arquivo = caminhoDoCatalogo(home), st = fs.statSync(arquivo);
    if (!st.isFile() || st.size > TETO_BYTES) return null;   // o tamanho é visto ANTES de ler
    return lerTexto(fs.readFileSync(arquivo, 'utf8'));
  } catch { return null; }
}

module.exports = { lerTexto, lerDoDisco, caminhoDoCatalogo, TETO_BYTES };
