# Cockpit Backstage OS

Versão da Sanches Bastidores. Licença MIT (ver o arquivo LICENSE).
Tem nome, id e pasta de dados próprios (`~/.cockpit-backstage-os` e `Application Support/cockpit-backstage-os`):
convive com o Cockpit original no mesmo Mac sem dividir nada.

Codex e Claude lado a lado, numa tela só. Roda no Mac e no Windows.

App de mesa (Electron) que abre vários painéis de terminal com agentes de IA rodando ao mesmo tempo. Dá pra falar com cada um e ver o gasto de tokens de cada conversa.

## O que tem dentro

- **Painéis lado a lado** — Claude Code e Codex abertos juntos, cada um no seu terminal
- **Histórico de conversa** — as sessões ficam salvas e dá pra voltar nelas
- **Medidor de tokens** — mostra quanto da janela de contexto já foi usada

## Instalar

Baixe o instalador na aba [Releases](../../releases/latest).

Antes, instale o que o Cockpit comanda (ele não traz as IAs dentro):
- **Node.js 22 ou mais novo** — [nodejs.org](https://nodejs.org)
- **Claude Code** — `npm install -g @anthropic-ai/claude-code`
- **Codex** (opcional) — `npm install -g @openai/codex`

Depois entre na sua conta pelo próprio Cockpit: **Ajustes › Contas › Vincular**.

### Mac (Apple Silicon: M1, M2, M3, M4)

1. Baixe o `Cockpit-Backstage-OS-...-Mac.dmg`, abra e arraste o Cockpit para **Aplicativos**.
2. Na primeira vez o Mac avisa que não conhece o desenvolvedor. Abra o **Terminal** e rode:
   ```bash
   xattr -cr "/Applications/Cockpit Backstage OS.app"
   ```
   Depois abra normalmente. (Ou: botão direito no app › Abrir › Abrir.)
3. Para o Cockpit enxergar todas as suas pastas: **Ajustes do Sistema › Privacidade e
   Segurança › Acesso Total ao Disco** › ligar o Cockpit. A permissão fica mesmo quando
   você instala uma versão nova.

### Windows (10 ou 11, 64 bits)

1. Baixe o `Cockpit-Backstage-OS-...-Windows.exe` e abra.
2. O Windows pode mostrar "O Windows protegeu o computador". Clique em **Mais informações ›
   Executar assim mesmo** (o app não tem certificado pago, é só isso).
3. Siga o instalador. O atalho aparece na Área de Trabalho e no Menu Iniciar.

No Windows ficam de fora só os recursos que dependem do macOS: ditado nativo e leitura de
texto em imagem (OCR). O resto é igual.

## Gerar uma versão nova

Mude o `version` do `package.json`, grave e suba uma etiqueta:

```bash
git tag v1.2.0
git push <seu-repositorio> main v1.2.0
```

O GitHub monta sozinho o instalador do Mac e o do Windows e publica em Releases
(receita em `.github/workflows/instaladores.yml`).

## Rodar a partir do código

```bash
npm install
npm start
```

Precisa de Node.js 22.12+ e do Claude Code e/ou Codex CLI já instalados na máquina.

## Conferir antes de gerar o app

```bash
npm test
npm audit
npx playwright install chromium
npm run test:ui
npm run test:electron
```

Os testes de interface usam o Chromium real no computador, celular e tablet.
O teste nativo abre uma janela Electron com `main.js`, preload e IPC reais,
usando uma pasta temporária. Os motores de IA são simulados nos dois casos:
nenhuma conta, conversa ou serviço pago é acessado.

Para guardar capturas e resultados, definir `COCKPIT_QA_OUT` com uma pasta de
evidências. O teste nativo também aceita `COCKPIT_QA_SOURCE` apontando para o
`app.asar` gerado pelo build, para conferir o conteúdo efetivamente empacotado.

Electron está fixado na versão 43.7.3, que mantém a API de clipboard usada
pelo app. Atualizações de versão principal exigem repetir os testes nativos.

## Gerar o app

```bash
npm run build       # Mac
npm run build:win   # Windows
```

O resultado sai na pasta `dist/`.

## Segurança

O acesso pelo celular nasce desligado. Quem liga é você, em **Ajustes › Celular › Liberar acesso**: o app gera uma senha aleatória e escuta só em `127.0.0.1:7798`, nunca na rede local. Quem leva a conexão até ali é o Tailscale; se falta o `tailscale serve`, o cartão mostra o comando exato (o app nunca muda o Tailscale sozinho). Desligou, a porta fecha.

A ponte da Jus IA e a "tela viva" do projeto original seguem desligadas em `identidade.js`: o app só carrega a interface do próprio pacote. Nada de senha ou chave fica dentro deste repositório — as configurações ficam na pasta de dados do app, no seu computador.

## Licença

MIT — Homero Motti


