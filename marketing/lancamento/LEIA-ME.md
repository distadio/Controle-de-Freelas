# Enxoval de lançamento do Controle & Freela

Material para divulgar o app no Instagram **@pulodogatoead** e no Status do WhatsApp: vídeos, artes, gravações da operação do app,
roteiros, legendas e calendário. Abra `galeria.html` no navegador para ver tudo de uma vez.

Tudo o que aparece nas telas foi gravado do **app de verdade**, rodando com dados de exemplo (a pessoa, os contratantes e as vagas
são fictícios). A identidade é a do próprio app: preto, o dourado do olho do gato e o letreiro Bebas Neue.

## O que tem aqui

| Pasta | Conteúdo |
|---|---|
| `videos/` | 11 vídeos prontos, 1080 × 1920 (9:16), 30 qps, H.264. Vão com a faixa de áudio em silêncio: a trilha você escolhe no Instagram. |
| `artes/feed/` | 4 posts de feed, 1080 × 1350 |
| `artes/carrossel/` | 1 carrossel de 10 lâminas, 1080 × 1350 |
| `artes/stories/` | 10 stories (servem para o Status do WhatsApp), 1080 × 1920 |
| `artes/destaques/` | 7 capas de destaque, 1080 × 1920 com o ícone no centro |
| `gravacoes/` | 11 gravações cruas da operação do app, 1080 × 2280, 60 qps, sem moldura nem texto |
| `roteiros/ROTEIROS.md` | Roteiro cena a cena de cada vídeo, com tempos, texto na tela, locução sugerida e legenda |
| `roteiros/LEGENDAS.md` | Legendas das artes, bio, figurinhas dos stories, hashtags e respostas prontas |
| `roteiros/CALENDARIO.md` | Calendário de 17 dias: aquecimento, lançamento e duas semanas de conteúdo |
| `previa/` | Folhas de prévia das artes e dos ganchos dos vídeos |
| `fontes/` | Os programas que geraram tudo, para refazer ou criar peças novas |

## Vídeos

| Arquivo | Duração | Para quê |
|---|---|---|
| `01-teaser-lancamento.mp4` | 24 s | Anúncio do lançamento. Fixar no perfil. |
| `02-reel-agenda-e-caches.mp4` | 26 s | Lançar um freela e dar baixa no cachê |
| `03-reel-cobranca-com-pix.mp4` | 21 s | Invoice em PDF com PIX, em três passos |
| `04-reel-meu-caixa.mp4` | 25 s | Meu caixa e a ficha dos contratantes |
| `05-reel-mural-do-freela.mp4` | 21 s | Mural do Freela e Minha semana |
| `06-reel-mei-e-dashboard.mp4` | 23 s | Aviso do limite do MEI e o dashboard |
| `07-tour-completo.mp4` | 56 s | O app inteiro, em 11 recursos |
| `status-01-vem-ai.mp4` | 9 s | Aquecimento ("Em breve") |
| `status-02-chegou.mp4` | 14 s | Anúncio curto para Status e Stories |
| `status-03-modo-escuro.mp4` | 12 s | Recurso leve: modo escuro |
| `status-04-minha-semana.mp4` | 13 s | Rotina de segunda-feira |

Cada vídeo segue a mesma estrutura: **gancho** em texto nos 2 primeiros segundos, **demonstração** com a gravação real do app dentro
de um celular (toques visíveis, legendas curtas e aproximações nos pontos importantes) e **cartão final** com a chamada e o @.
Os textos ficam fora das faixas que o Instagram cobre com botões e legenda.

## Gravações do app (`gravacoes/`)

| Arquivo | O que mostra |
|---|---|
| `app-abertura.mp4` | Abertura, entrada no app, calendário do mês e lista de freelas |
| `app-novo-freela.mp4` | Menu +, novo freela preenchido e salvo; o calendário e os totais atualizam |
| `app-dar-baixa.mp4` | Freela atrasado marcado como pago; "A receber" atualiza |
| `app-invoice.mp4` | Nova invoice: contratante, vencimento, PIX e o PDF pronto |
| `app-caixa.mp4` | Meu caixa: saldo, quanto preciso fazer, custos fixos, próximos meses |
| `app-contratantes.mp4` | Quem deve por mês e a ficha de um contratante |
| `app-dashboard.mp4` | Dashboard financeiro inteiro |
| `app-mural.mp4` | Mural do Freela com posts da área |
| `app-semana.mp4` | Minha semana |
| `app-mei.mp4` | Aviso do MEI ao entrar e a tela de configuração |
| `app-escuro.mp4` | Modo escuro |

Servem para montar vídeos novos em qualquer editor (CapCut, Canva, Premiere) ou para repostar como "tela gravada".

## Antes de publicar: confira estes pontos

1. **Chamada final.** Os vídeos e as artes dizem "Grátis • Link na bio". Deixe o link do app na bio antes do primeiro post.
2. **Lojas.** Nenhuma peça cita Play Store ou App Store. Quando o app estiver publicado, vale acrescentar isso na legenda.
3. **Trilha.** Os vídeos não têm música. A sugestão de estilo de cada um está em `ROTEIROS.md`.
4. **Vagas do Mural.** As vagas e os cursos que aparecem são de demonstração. A legenda do reel do Mural já avisa isso.
5. **Datas.** As gravações mostram janeiro de 2027. Se o lançamento atrasar muito, vale regravar (veja abaixo).

## Como refazer ou criar peças novas (`fontes/`)

Precisa de Node 20 ou mais novo, do Google Chrome e do FFmpeg. Na raiz do projeto: `npm install` e `npm i --no-save playwright-core`.

| O que | Onde | Como |
|---|---|---|
| Regravar o app | `fontes/gravador/` | Suba o app (`npm run dev`) e rode `node gravacoes.mjs <roteiro>` dentro da pasta. Os dados de exemplo estão em `seed.mjs` e as vagas em `mural-demo.json`. Copie os clipes de `clips/` para `gravacoes/` com o prefixo `app-`. |
| Mudar um vídeo | `fontes/videos/` | Edite `videos.mjs` (gancho, cenas, legendas, cartão final) e rode `./render.sh <id>`. O vídeo sai em `fontes/videos/saida/`. |
| Mudar uma arte | `fontes/artes/` | Edite `artes.mjs` e rode `node artes.mjs [parte do nome]`. As imagens saem em `fontes/artes/png/`. |
| Atualizar os roteiros | `fontes/videos/` | `node roteiros.mjs ../../roteiros/ROTEIROS.md` |

O gravador abre o app num Chrome sem janela, avança o relógio da página quadro a quadro e fotografa cada quadro em 1080 × 2280.
Por isso o movimento sai liso (60 qps) em qualquer computador, e a data mostrada é sempre 15/01/2027, definida em `lib.mjs`.
Em Mac com processador Apple, se o Node for de arquitetura Intel, o Chrome fica lento: use
`CHROME=/caminho/para/um/atalho` apontando para o Chrome nativo.

Os vídeos são montados com o HyperFrames (HTML que vira vídeo). O `render.sh` baixa a versão certa sozinho.
