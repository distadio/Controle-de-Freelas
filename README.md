# Controle & Freela (Pulo do Gato EAD)

Agenda, pagamentos, invoices com PIX e controle de MEI para quem vive de freela em eventos,
mais o **Mural do Freela** (cursos, vagas e freelas filtrados pela área de atuação de cada um)
e a **Rede de contatos** do setor.

Aplicativo web (PWA) pensado para celular, em React + TypeScript + Vite + Tailwind. Os freelas
e as finanças ficam no aparelho; o backup no Google Drive e a sincronização com o Google Agenda
são opcionais. A conta (para publicar no Mural e usar a Rede) também é opcional e usa um
pequeno servidor em PHP + SQLite que vai junto com o app, na mesma hospedagem.

## Rodar no computador

Requer Node.js 20 ou mais novo.

```bash
npm install
npm run dev
```

O app abre em `http://localhost:5173/app/`.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run api` | Servidor das contas na sua máquina, com login de teste (precisa do PHP) |
| `npm test` | Testes automáticos dos serviços (inclui a conferência de `public/mural.json`) |
| `npm run test:api` | Testes do servidor das contas, de ponta a ponta (precisa do PHP) |
| `npm run build` | Confere os tipos e gera a pasta `dist/` |
| `npm run preview` | Serve a pasta `dist/` para conferir o build |

## Publicar

Todo `git push` na branch `main` roda os testes, faz o build e publica por FTP na Hostinger
(`.github/workflows/deploy.yml`). Se um teste falhar, nada é publicado. O andamento aparece
na aba **Actions** do repositório.

## Onde está cada coisa

| Caminho | O quê |
|---|---|
| `src/App.tsx` | Tela principal e estado do app |
| `src/components/` | Calendário, lista, cabeçalho, rodapé, menu "+" |
| `src/components/modals/` | Janelas: formulário, detalhes, relatório, dashboard, invoices, backup, perfil, mural, publicar, meus posts, rede, administração, contratantes, minha semana, lembretes |
| `src/services/` | Regras de negócio sem tela (datas, status, sub e despesas, entregas, PIX, invoices, perfil, mural, conta, sincronização com o Drive, cofre no IndexedDB, lembretes, ficha do contratante) |
| `src/contexts/` | Login do Google (Drive e Agenda) e a conta do Mural |
| `src/services/__tests__/` | Testes dos serviços |
| `public/marca/` | Logos da Pulo do Gato EAD usados na abertura e na tela Sobre |
| `public/mural.json` | Posts do Mural publicados pela administração |
| `public/api/` | Servidor das contas (PHP + SQLite): login, posts, interessados, moderação, rede |
| `scripts/testar-api.mjs` | Testes do servidor |
| `docs/PRD-MURAL-DO-FREELA.md` | Parecer, decisões, fases e o que já foi feito |
| `docs/MURAL-COMO-PUBLICAR.md` | Como publicar um post no Mural |
| `docs/PATROCINIO.md` | Espaços de patrocínio, como publicar uma marca e como tirar o relatório |
| `docs/LOJAS.md` | Como gerar o app Android e iPhone, e o que falta para publicar |
| `android/` | Projeto Android do Capacitor (gerado por `npm run build:nativo`) |
| `ios/` | Projeto do iPhone (Xcode, Swift Package Manager), atualizado por `npm run build:nativo` |
| `docs/SERVIDOR-DAS-CONTAS.md` | Como o servidor funciona, cópia de segurança e o que olhar se der erro |

## Chave do Google

A chave de API do Google usada pelo login, Drive e Agenda está em `vite.config.ts`. Por ser
usada no navegador ela é pública por natureza: a proteção é a restrição por domínio e por
API no Google Cloud Console.
