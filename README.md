# Controle de Freelas

Agenda, pagamentos, invoices com PIX e controle de MEI para quem vive de freela em eventos,
mais o **Mural do Freela**: cursos, vagas e freelas filtrados pela área de atuação de cada um.

Aplicativo web (PWA) pensado para celular, em React + TypeScript + Vite + Tailwind. Os dados
do usuário ficam no aparelho; o backup no Google Drive e a sincronização com o Google Agenda
são opcionais.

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
| `npm test` | Testes automáticos dos serviços (inclui a conferência de `public/mural.json`) |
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
| `src/components/modals/` | Janelas: formulário, detalhes, relatório, dashboard, invoices, backup, perfil, mural |
| `src/services/` | Regras de negócio sem tela (datas, status, sub, entregas, PIX, invoices, perfil, mural) |
| `src/services/__tests__/` | Testes dos serviços |
| `public/mural.json` | Os posts do Mural do Freela |
| `docs/PRD-MURAL-DO-FREELA.md` | Parecer, decisões, fases e o que já foi feito |
| `docs/MURAL-COMO-PUBLICAR.md` | Como publicar um post no Mural |

## Chave do Google

A chave de API do Google usada pelo login, Drive e Agenda está em `vite.config.ts`. Por ser
usada no navegador ela é pública por natureza: a proteção é a restrição por domínio e por
API no Google Cloud Console.
