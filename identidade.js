'use strict';
/* Identidade do Cockpit Backstage OS: nome, id, pasta de dados e o que nasce desligado.
   Fica num lugar só para este app nunca dividir arquivo, Chaveiro, link ou rotina com o
   Cockpit original, que pode estar instalado no mesmo Mac. */
const path = require('path');

const NOME = 'Cockpit Backstage OS';
const APP_ID = 'com.sanchesbastidores.cockpit-backstage-os';
const PASTA_USERDATA = 'cockpit-backstage-os';        // dentro de app.getPath('appData')
const PASTA_DADOS = '.cockpit-backstage-os';          // dentro da pasta do usuário
const dadosHome = (home) => path.join(String(home || ''), PASTA_DADOS);

/* Porta do acesso pelo celular, só em 127.0.0.1. O Cockpit original usa a 7788. */
const PORTA_WEB = 7798;

/* Recursos que abrem porta ou trocam a tela. modoWeb só deixa o interruptor existir: o acesso nasce
   desligado e quem liga é a pessoa, em Ajustes › Celular. Os outros seguem desligados: não há ajuste, config nem variável de ambiente que ligue:
   só mudando este arquivo (os testes ligam no próprio processo, para conferir o código guardado). */
const RECURSOS = {
  modoWeb: true,     // acesso pelo celular (servidor-web.js), só pelo Tailscale
  jusIa: false,      // ponte local da Jus IA (jusia.js): abriria porta
  telaViva: false,   // interface lida de <dados>/tela-viva em vez do pacote
};

module.exports = { NOME, APP_ID, PASTA_USERDATA, PASTA_DADOS, dadosHome, PORTA_WEB, RECURSOS };
