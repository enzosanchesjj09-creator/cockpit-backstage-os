/* C4 (17/12): os 7 clientes da Backstage, num lugar só.
   Lido pelos dois lados, como o instrucao-visual.js:
   - a tela: <script src="clientes-backstage.js"> → window.ClientesBackstage (Caixa de Ferramentas
     e seletor de cliente no topo);
   - o main: require('./renderer/clientes-backstage') → o bloco de contexto que vai no
     --append-system-prompt do Claude.
   Sem DOM e sem require: roda no Node, no vm dos testes e no navegador.
   Entrou ou saiu cliente? Mude só a lista daqui. */
(function (raiz) {
  'use strict';

  const CASA = '~/Projetos-IA', CEREBRO = CASA + '/Cérebro da Agência/2 - Clientes/';
  const DRIVE = '~/Library/CloudStorage/GoogleDrive-enzosanchesjj09@gmail.com/My Drive/[BASTIDORES PÓS]/PROJETOS-IA/';
  // no disco a pasta do Cérebro pode ter grafia própria (Vinicius sem acento): vem separada do nome
  const cliente = (id, nome, sigla, noCerebro) => Object.freeze({ id, nome, sigla,
    pasta: CASA + '/CLIENTES/' + id,
    cerebro: CEREBRO + noCerebro + '/00 - ' + noCerebro + ' (leia primeiro).md',
    drive: DRIVE + 'CLIENTES/02 - INFOPRODUTOS/' + id });

  const CLIENTES = Object.freeze([
    cliente('14. IGOR RIZO', 'Igor Rizo', 'IR', 'Igor Rizo'),
    cliente('13. VINICIUS MELO', 'Vinícius Melo', 'VM', 'Vinicius Melo'),
    cliente('18. ANDRÉ BOSSAY', 'André Bossay', 'AB', 'André Bossay'),
    cliente('16. FRANCISCO AMARAL', 'Francisco Amaral', 'FA', 'Francisco Amaral'),
    cliente('19. PEDRO QUADRADO', 'Pedro Quadrado', 'PQ', 'Pedro Quadrado'),
    cliente('22. ANA ESTEVES', 'Ana Esteves', 'AE', 'Ana Esteves'),
    Object.freeze({ id: '00. AGÊNCIA - BACKSTAGE', nome: 'Agência Backstage', sigla: 'BS',
      pasta: CASA + '/00. AGÊNCIA - BACKSTAGE',
      cerebro: CEREBRO + 'Backstage',   // aqui é a pasta, não uma nota
      drive: DRIVE + '00. AGÊNCIA - BACKSTAGE' }),
  ]);
  const ID_AGENCIA = '00. AGÊNCIA - BACKSTAGE';

  // o macOS pode devolver "É" como letra + acento separado (NFD): toda comparação passa por aqui
  const nfc = (s) => String(s == null ? '' : s).normalize('NFC');
  const expandir = (p, home) => (p === '~' || p.startsWith('~/') ? String(home || '') + p.slice(1) : p);

  /* a pasta é de qual cliente? Vale a pasta dele e qualquer uma dentro dela. Fora disso, null. */
  function clienteDoCwd(cwd, home) {
    const casa = nfc(home).replace(/\/+$/, '');
    if (!cwd || !casa) return null;
    const alvo = expandir(nfc(cwd), casa).replace(/\/+$/, '');
    return CLIENTES.find((c) => {
      const pasta = nfc(expandir(c.pasta, casa));
      return alvo === pasta || alvo.startsWith(pasta + '/');
    }) || null;
  }

  /* catálogo da Caixa (embutido ou do disco) → o mesmo catálogo, só com os 7, nesta ordem.
     Projetos e leituras vêm do catálogo; nome e caminhos vêm daqui. */
  function normalizarCatalogo(C) {
    const clientes = CLIENTES.map((c) => {
      const lido = C.clientes.find((x) => nfc(x.id) === nfc(c.id));
      const projetos = lido ? lido.projetos : [{ id: '_geral', nome: c.id === ID_AGENCIA ? 'Agência em geral' : 'Cliente em geral',
        tag: '', tipo: '', pasta: c.pasta, grupo: '' }];
      return Object.assign({}, lido, c, { principal: true, projetos });
    });
    return Object.assign({}, C, { clientes });
  }

  /* o que o Claude recebe ao abrir numa pasta de cliente. `existe(caminho)` é do main (fs). */
  function blocoContexto(c, { home, existe }) {
    const pasta = expandir(c.pasta, home);
    const guias = ['CLAUDE.md', 'ESTADO.md', 'PAINEL.md'].filter((f) => existe(pasta + '/' + f));
    return [
      'CLIENTE DESTA CONVERSA: ' + c.nome + ' (' + c.id + ')',
      '- Pasta local: ' + pasta + (guias.length ? ' (na raiz dela: ' + guias.join(', ') + '; são grandes, busque só o que o pedido precisar)' : ''),
      '- Cérebro no Obsidian (contexto do cliente, leia antes de produzir): ' + expandir(c.cerebro, home),
      '- Google Drive do cliente: ' + expandir(c.drive, home) + '. Somente leitura, sob demanda: consulte ou liste os arquivos quando o pedido precisar, sem baixar tudo à toa. O caminho tem espaços e colchetes: use entre aspas.',
    ].join('\n');
  }

  const API = { CLIENTES, nfc, expandir, clienteDoCwd, normalizarCatalogo, blocoContexto };
  if (typeof module === 'object' && module && module.exports) module.exports = API;   // o main
  else if (raiz) raiz.ClientesBackstage = API;                                         // a tela
})(typeof window !== 'undefined' ? window : null);
