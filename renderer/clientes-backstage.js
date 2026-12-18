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
  // W1: o Drive é guardado como caminho DENTRO do Google Drive (igual em todo computador e sem a conta
  // de ninguém). Onde ele está montado nesta máquina, o main descobre na hora (acharDrive).
  const DRIVE = '[BASTIDORES PÓS]/PROJETOS-IA/';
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

  /* W1: Mac e Windows. Quem diz o sistema é o formato da pasta do usuário (C:\Users\..., \\servidor\...),
     porque este arquivo também roda na tela, onde não há process.platform. */
  const ehWin = (p) => /^[A-Za-z]:[\\/]|\\/.test(String(p == null ? '' : p));
  const barra = (p) => (ehWin(p) ? '\\' : '/');
  const semBarraFinal = (p) => String(p == null ? '' : p).replace(/[\\/]+$/, '');
  // "~", "~/x" e "~\x" viram o caminho inteiro, com a barra do sistema da pasta do usuário
  function expandir(p, home) {
    p = String(p == null ? '' : p);
    if (p !== '~' && !/^~[\\/]/.test(p)) return p;
    const casa = String(home || ''), resto = p.slice(2);
    if (!resto) return casa;
    return ehWin(casa) ? (semBarraFinal(casa) + '\\' + resto).replace(/\//g, '\\') : semBarraFinal(casa) + '/' + resto;
  }
  // só para comparar: no Windows "\" e "/" valem igual e maiúscula não conta (c:\users = C:\Users)
  const chave = (p, win) => semBarraFinal(win ? nfc(p).replace(/\\/g, '/').toLowerCase() : nfc(p));

  /* a pasta é de qual cliente? Vale a pasta dele e qualquer uma dentro dela. Fora disso, null. */
  function clienteDoCwd(cwd, home) {
    const casa = semBarraFinal(nfc(home));
    if (!cwd || !casa) return null;
    const win = ehWin(casa), alvo = chave(expandir(cwd, casa), win);
    return CLIENTES.find((c) => {
      const pasta = chave(expandir(c.pasta, casa), win);
      return alvo === pasta || alvo.startsWith(pasta + '/');
    }) || null;
  }

  /* W1: onde o Google Drive para Computador montou a PROJETOS-IA nesta máquina. '' = não está montado.
     `existe` e `listar` são do main (fs); `perfil` é o %USERPROFILE% do Windows. */
  const UNIDADES_WIN = ['G', 'H', 'D', 'E', 'F', 'I'], MEU_DRIVE = ['My Drive', 'Meu Drive'];
  function acharDrive({ plataforma, home, perfil, existe, listar }) {
    const dentro = DRIVE.replace(/\/$/, '').split('/');
    const tenta = (s, ...partes) => { const f = partes.concat(dentro).join(s); return existe(f) ? f : ''; };
    const primeiro = (lista) => { for (const fn of lista) { let f = ''; try { f = fn(); } catch {} if (f) return f; } return ''; };
    if (plataforma === 'darwin') {
      const nuvem = semBarraFinal(home) + '/Library/CloudStorage';
      let contas = [];
      try { contas = (listar(nuvem) || []).filter((n) => String(n).startsWith('GoogleDrive-')).sort(); } catch {}
      return primeiro(contas.flatMap((conta) => MEU_DRIVE.map((m) => () => tenta('/', nuvem, conta, m))));
    }
    if (plataforma === 'win32') {
      const pasta = semBarraFinal(perfil || home).replace(/\//g, '\\') + '\\Google Drive';
      return primeiro(UNIDADES_WIN.flatMap((u) => MEU_DRIVE.map((m) => () => tenta('\\', u + ':', m)))
        .concat(MEU_DRIVE.map((m) => () => tenta('\\', pasta, m)), () => tenta('\\', pasta)));
    }
    return '';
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

  /* o que o Claude recebe ao abrir numa pasta de cliente. `existe(caminho)` é do main (fs).
     `driveBase` = a PROJETOS-IA do Drive montada nesta máquina (acharDrive); sem ela, vai o caminho
     dentro do Google Drive, nunca um caminho de disco que não existe. */
  function blocoContexto(c, { home, existe, driveBase }) {
    const s = barra(home), pasta = expandir(c.pasta, home);
    const guias = ['CLAUDE.md', 'ESTADO.md', 'PAINEL.md'].filter((f) => existe(pasta + s + f));
    const base = semBarraFinal(driveBase), noDrive = c.drive.slice(DRIVE.length);
    const leitura = 'Somente leitura, sob demanda: consulte ou liste os arquivos quando o pedido precisar, sem baixar tudo à toa.';
    return [
      'CLIENTE DESTA CONVERSA: ' + c.nome + ' (' + c.id + ')',
      '- Pasta local: ' + pasta + (guias.length ? ' (na raiz dela: ' + guias.join(', ') + '; são grandes, busque só o que o pedido precisar)' : ''),
      '- Cérebro no Obsidian (contexto do cliente, leia antes de produzir): ' + expandir(c.cerebro, home),
      base ? '- Google Drive do cliente: ' + base + barra(base) + noDrive.split('/').join(barra(base)) + '. ' + leitura + ' O caminho tem espaços e colchetes: use entre aspas.'
        : '- Google Drive do cliente (não está montado como pasta neste computador; este é o caminho dentro do Google Drive): ' + c.drive + '. ' + leitura,
    ].join('\n');
  }

  const API = { CLIENTES, DRIVE, nfc, ehWin, expandir, clienteDoCwd, acharDrive, normalizarCatalogo, blocoContexto };
  if (typeof module === 'object' && module && module.exports) module.exports = API;   // o main
  else if (raiz) raiz.ClientesBackstage = API;                                         // a tela
})(typeof window !== 'undefined' ? window : null);
