# Controle de Freelas → plataforma: parecer e PRD

Versão 6 · 01/12/2026. Implementado até aqui: "Meu perfil" (seção 3.2), a **fase 1 do Mural**
(seção 9.1) e as **fases 2 e 3** — contas, parceiros publicando com aprovação, lista de
interessados, moderação e Rede de contatos — rodando na hospedagem atual, sem custo novo
(seção 9.3). O estado de cada item está na seção 9.2.

Este documento amadurece a ideia do **Mural do Freela**, dos perfis **Freela** e **Parceiro**,
da rede de contatos e da contratação dentro do app. Ele também incorpora as melhorias já
propostas na análise do app (seção 10).

Regra de projeto que vale para tudo: **a tela principal (agenda, lista e rodapé) não muda**.
O que é novo entra como abas e funções ao lado dela.

---

## 1. Parecer: isso é um novo modelo de negócio?

Sim. Hoje o app é uma **ferramenta individual** (agenda, cobrança, MEI): o valor não depende
de mais ninguém usar. O que você descreve é uma **rede vertical do setor de eventos**, com
três camadas que se apoiam:

| Camada | O que entrega | Quem paga |
|---|---|---|
| Ferramenta (já existe) | Agenda, finanças, invoices, MEI | Ninguém hoje; é o que traz e segura o usuário |
| Mural e rede | Cursos, vagas, freelas e workshops filtrados pela área de cada um | Parceiros e patrocinadores |
| Contratação | Convite, confirmação, cobrança entregue, pagamento, avaliação | Taxa por transação ou plano do parceiro |

**Por que tem chance de funcionar**

- A ferramenta resolve o problema do "ovo e galinha": o freela usa o app todo dia mesmo sem
  ninguém na rede. Rede social que nasce vazia morre; ferramenta que vira rede não.
- O app já sabe, sem perguntar, em que área a pessoa trabalha, com quem, quanto e quando.
  Nenhum mural genérico tem isso. É o que permite a "bolha" bem definida.
- A lista de interessados é exatamente o que escola, marca e produtora querem comprar:
  contato qualificado de técnico de som, não clique anônimo.
- O primeiro parceiro já existe: a própria Pulo do Gato EAD pode publicar cursos e validar o
  mural antes de vender espaço a terceiros.

**O que muda de verdade (e custa)**

- **Passa a existir um servidor, mas não já.** O mural com curadoria funciona com um
  arquivo na hospedagem atual. Contas, parceiros e rede exigem banco de dados, que começa
  no plano da Hostinger e só vira serviço pago com patrocínio (seção 8).
- **Passa a existir responsabilidade por conteúdo de terceiros** (denúncia, bloqueio,
  moderação, LGPD). As lojas exigem isso para publicar.
- **Privacidade vira promessa de produto.** As finanças do freela não podem vazar para a
  rede. Recomendo manter os dados financeiros no aparelho (como hoje) e pôr na nuvem só o
  que é social.

**Riscos principais**

| Risco | Como reduzir |
|---|---|
| Mural vazio ou irrelevante no começo | Curadoria própria na fase 1; abrir a parceiros só com base ativa |
| Conteúdo fora da área ("curso de barman para técnico de som") | Área de atuação obrigatória no post e no perfil; filtro rígido, não sugestão |
| Spam e golpes de vaga | Só perfis autorizados publicam; denúncia e bloqueio desde o primeiro dia |
| Parecer vínculo de emprego ou intermediação de mão de obra | Termos claros: a plataforma aproxima, não emprega; consultar advogado antes da fase 4 |
| Pagamento dentro do app (regulação, fraude, chargeback) | Deixar por último e usar um intermediador de pagamento com divisão automática |
| Avaliações difamatórias | Só avalia quem teve job confirmado na plataforma; resposta do avaliado; moderação |
| Taxa das lojas sobre venda digital | Vender patrocínio e plano de parceiro fora do app (contrato/site) |

**Recomendação:** vale seguir, em fases, com portão de decisão entre elas. A fase 1 (mural
com curadoria + área de atuação + "tenho interesse" + "adicionar à agenda") já testa a tese
com pouco risco. Contratação e pagamento só depois de haver densidade de usuários, como você
mesmo intuiu.

---

## 2. Princípios

1. **A tela principal não muda.** Novas funções entram em abas próprias.
2. **Ferramenta primeiro.** Nada do que existe hoje passa a exigir conta ou internet.
3. **Finanças são privadas.** Valores, contratantes e MEI ficam no aparelho. Só vai para a
   rede o que o usuário publicar ou autorizar de forma explícita.
4. **A bolha é do usuário.** Ele define a área de atuação; o app sugere, não impõe.
5. **Interesse é consentimento.** Tocar em "Tenho interesse" avisa, na hora, quais dados vão
   para quem publicou.
6. **Pensado para toque e para as lojas** (Android e iOS, via Capacitor).

---

## 3. Perfis

### 3.1 Tipos

| Perfil | Quem é | O que faz |
|---|---|---|
| **Freela** | Técnico, artista, operador, equipe de evento | Usa a ferramenta, vê o mural da sua área, demonstra interesse, conecta-se, é contratado |
| **Parceiro** | Quem contrata (produtora, casa, locadora), quem ensina (escola, instrutor) e quem patrocina (marca) | Publica no mural, recebe interessados, contrata, recebe cobranças |
| **Admin** | Equipe do app | Aprova parceiros, modera, publica comunicados, gerencia áreas |

**Decidido em 29/11/2026 (D1): uma conta, dois perfis.** Na entrada a pessoa escolhe
"Freela" ou "Parceiro"; esse é o perfil **inicial**, não exclusivo. A mesma conta pode abrir
o outro depois, como conta pessoal e página no Instagram: o técnico que passa serviço para
um sub também contrata, e o produtor também faz freela. Publicar no Mural continua exigindo
perfil de Parceiro aprovado (ou autorização do Admin).

### 3.2 Área de atuação (a "bolha")

Dois níveis, escolhidos no cadastro e editáveis depois:

- **Área** (ex.: Áudio, Iluminação, Vídeo e LED, Palco e estrutura, Produção, Artistas,
  Foto e filmagem, Pós-produção, Bar e alimentação, Segurança e brigada, Recepção e
  promoção, Logística).
- **Funções** dentro da área (ex., em Áudio: técnico de PA, técnico de monitor, RF, roadie
  de áudio, mixagem e masterização).

Mais: **região** (cidade e raio) e **tipos de conteúdo** que quer receber (cursos, vagas,
freelas, workshops, novidades).

A lista de áreas e funções está no Anexo A.

**O app sugere a bolha a partir do uso.** Como já conhece as categorias dos freelas lançados,
no cadastro ele propõe: "Você fez 7 freelas de Som e 2 de Iluminação. Essas são suas
áreas?". Essa conta roda no aparelho; só a escolha final vai para o servidor.

**Regra de filtro:** um post só aparece para quem tem ao menos uma área em comum com ele
(e, se o post tiver região, para quem está nela). Não há "talvez você goste" fora da bolha.
Comunicados gerais são exclusivos do Admin.

### 3.3 Perfil público

Nome, foto, áreas e funções, cidade, bio curta, links (Instagram, portfólio) e, para
parceiros, selo de verificado. O freela escolhe se aparece na busca de membros. Telefone e
e-mail nunca são públicos: só passam a um contato aceito ou a quem recebeu um interesse.

---

## 4. Mural do Freela

### 4.1 Tipos de post

| Tipo | Campos próprios | Ação principal |
|---|---|---|
| Curso ou treinamento | Data(s), carga horária, modalidade, valor, vagas | Tenho interesse · Adicionar à agenda |
| Workshop ou evento | Data, hora, local | Adicionar à agenda |
| Vaga | Função, regime, local, prazo | Tenho interesse |
| Freela (oportunidade) | Data, função, local, faixa de cachê opcional | Tenho interesse |
| Novidade (produto, marca) | Texto, imagem, link | Saiba mais |
| Comunicado (só Admin) | Texto | — |

Todo post tem: autor, área(s), região (ou "todo o Brasil"), texto, até 5 imagens ou um link
do Instagram, e validade (some do mural depois da data).

### 4.2 Quem publica

Admin, parceiros aprovados e "usuários autorizados" (freelas com permissão dada pelo
Admin, por exemplo instrutores). **Todos podem interagir.**

### 4.3 Interações

- **Tenho interesse:** registra o usuário na lista do autor. Antes de confirmar, o app
  mostra o que será compartilhado (nome, função, cidade e o contato que ele escolher).
- **Adicionar à agenda:** cria um **compromisso** na agenda do app. É um tipo novo, sem
  cachê: aparece no calendário com marcação própria, não entra em totais nem no MEI e pode
  ir para o Google Agenda como os freelas. Se o autor mudar a data, quem adicionou é avisado.
- **Salvar** e **compartilhar** (link para WhatsApp etc.).
- **Denunciar** post e **bloquear** autor. Exigência das lojas.
- **Comentários ficam fora da primeira versão** (decidido em 29/11/2026, D3): menos
  moderação no começo. Entram numa fase seguinte, com denúncia de comentário.

### 4.4 O que o autor recebe

Painel do post: visualizações, interessados, quantos adicionaram à agenda, cliques no link.
A **lista de interessados** mostra nome, função, cidade e contato autorizado, com exportação
em planilha e botão para chamar no WhatsApp.

### 4.5 Trazer um post do Instagram

Objetivo: o criador não digitar a mesma publicação duas vezes. O que é possível hoje:

| Caminho | Como funciona | Limites |
|---|---|---|
| **A. Colar ou compartilhar o link** (fase 1 pelo Admin; fase 2 para parceiros) | No Instagram, "Compartilhar em…" → Controle de Freelas (ou colar o link). O app mostra o post incorporado e o parceiro só completa data, área e tipo | O Instagram entrega o link, não a foto nem a legenda. Em 2025 a Meta tirou a miniatura e o autor da resposta de incorporação; o post aparece pelo player oficial do Instagram |
| **B. Conectar a conta do Instagram** (fase 2 em diante) | O parceiro autoriza uma vez; o app lista as publicações dele e ele escolhe qual importar, com imagem e link | Só contas profissionais (comercial ou criador). Exige aprovação do app pela Meta. A leitura da legenda por esse caminho precisa ser testada |
| **C. Compartilhar a imagem da galeria** | "Compartilhar" a foto do celular para o app e colar o texto | Sempre funciona; é o plano B |

No Android, receber "Compartilhar em…" é simples. No iPhone exige uma extensão de
compartilhamento nativa, que é trabalho à parte. O app só deve importar conteúdo da própria
conta de quem publica.

### 4.6 Patrocínio

- **Post patrocinado:** aparece marcado como "Patrocinado" para as áreas e regiões
  contratadas.
- **Destaque fixo** no topo do mural de uma área por um período.
- **Selo de parceiro oficial** e página do parceiro com todos os posts.
- **Relatório** para o patrocinador (alcance, interessados, agenda).

A segmentação por área é o produto que se vende: "todos os técnicos de áudio de São Paulo".

---

## 5. Rede de membros

- **Buscar** por nome, área, função e cidade (só quem aceitou aparecer).
- **Solicitar contato:** o outro aceita ou recusa. Aceito, cada um vê o contato do outro e
  pode chamar no WhatsApp. Sem chat próprio no começo.
- **Meus contatos:** viram sugestão no campo "Contratante" e no "Sub" dos freelas.
- **Convidar para um freela** (fase 4): manda os dados do trabalho; ao aceitar, o freela
  entra na agenda dos dois.

---

## 6. Contratação, cobrança e avaliação (fases 4 e 5)

1. **Convite:** o parceiro (ou um freela que precisa de sub) envia data, função, local e
   cachê. O convidado aceita, recusa ou contrapropõe.
2. **Confirmação:** aceito, o freela nasce na agenda do contratado já preenchido e ligado
   ao contratante. Lembrete na véspera com "confirmar presença".
3. **Cobrança entregue:** a invoice que o app já gera vai direto para a caixa "Cobranças
   recebidas" do parceiro, com status (enviada, vista, paga). Quando ele marca como paga, o
   freela é baixado sozinho no app do contratado.
4. **Avaliação:** depois do trabalho, os dois avaliam (nota e comentário curto). Só vale
   para job confirmado na plataforma; as notas ficam ocultas até os dois avaliarem ou
   passarem 7 dias.
5. **Pagamento na plataforma** (fase 5): PIX ou cartão por um intermediador com divisão
   automática; a plataforma retém a taxa. Só faz sentido com volume.

---

## 7. Navegação: modelos que não mexem na tela principal

| Modelo | Como é | Prós | Contras |
|---|---|---|---|
| A. Barra de abas embaixo | A tela de hoje vira a aba "Agenda", intacta, e ganha uma barra com Agenda · Mural · Rede · Perfil | Padrão de app de celular; o mural fica a um toque; mostra aviso de novidade | A barra ocupa ~56 px no pé da tela |
| **B. Entrada pelo menu "+" e sino no cabeçalho** (escolhido) | Nada muda na tela; "Mural", "Rede" e "Meu perfil" entram no menu que já existe, e um sino avisa novidades | Zero mudança visual; bom para um lançamento discreto | Mural escondido rende pouca visita, e visita é o que o patrocinador compra |
| **C. Deslizar para o lado** | A agenda fica como está; deslizar para a esquerda abre o Mural, com indicador de páginas | Elegante, sem barra | Conflita com o gesto que hoje troca o mês; pouco descobrível |

**Decidido em 29/11/2026 (D2): modelo B.** A tela principal fica idêntica.

Como fica:

- O menu do "+" ganha, no topo, **Mural do Freela**, **Rede de contatos** e **Meu perfil**.
- O cabeçalho ganha um **sino** com contador de novidades da área do usuário (post novo,
  resposta de contato, convite). Tocar no sino abre o Mural.
- Mural, Rede e Perfil abrem em tela cheia, com voltar para a agenda.

Pontos de atenção do modelo B:

- O menu passaria de 8 para 11 itens. Proposta: levar "Sobre o Aplicativo", "Políticas" e
  "Enviar Feedback" para dentro de "Meu perfil", mantendo o menu em 8.
- O mural fica a dois toques. O sino e as notificações push é que trazem a visita; sem
  eles o alcance cai, e alcance é o que o patrocinador compra.
- Se a visitação ficar baixa na fase 1, o modelo A (barra de abas) continua sendo o
  próximo passo natural, sem refazer as telas do Mural.

---

## 8. Custo e base técnica

Regra do projeto (29/11/2026): **crescer sem investir até haver patrocínio.** Hoje a única
infraestrutura é a hospedagem na Hostinger (onde o site já é publicado) e os repositórios
no GitHub. Infraestrutura paga só entra quando o patrocínio cobrir a conta.

### 8.1 O que não tem como ser grátis

| Item | Custo | Observação |
|---|---|---|
| Conta de desenvolvedor Apple | Anuidade | Obrigatória para publicar na App Store |
| Conta de desenvolvedor Google | Taxa única | Conta pessoal nova precisa de teste fechado com ao menos 12 testadores por 14 dias seguidos antes de pedir a publicação |

### 8.2 Níveis de infraestrutura

| Nível | O que usa | Custo novo | Limites |
|---|---|---|---|
| **1. Só o aparelho** | O próprio app | Zero | Nada é compartilhado entre pessoas |
| **2. Arquivo na Hostinger** | Um arquivo de posts publicado junto com o site, mais as imagens | Zero | Só leitura; quem publica é o Admin; sem contas nem contadores |
| **3. Banco da Hostinger** | PHP e MySQL do plano de hospedagem | Zero: o plano atual inclui (ver 8.2.1) | Servidor escrito por nós: exige cuidado com segurança e backup; hospedagem compartilhada tem teto de uso; sem tempo real |
| **4. Serviço gerenciado** | Banco, login, arquivos e push de um provedor | Mensalidade, paga pelo patrocínio | — |

#### 8.2.1 O plano atual (conferido no painel em 29/11/2026)

| Item | Valor |
|---|---|
| Plano | Business Web Hosting, servidor no Brasil, pago até 02/11/2029 |
| PHP e MySQL | Incluídos; nenhum banco criado ainda (gerência pelo phpMyAdmin) |
| Disco | 50 GB (0,06 GB em uso) |
| Arquivos e pastas | 600 mil (592 em uso) |
| Memória | 3 GB |
| PHP em paralelo | 60 processos PHP; 120 processos no total |
| Backups | Diários |

Leitura: sobra muito para as fases 2 e 3. O que limita é o número de requisições PHP ao
mesmo tempo (60), não o espaço. Como estimativa, ainda sem medição, isso atende alguns
milhares de usuários ativos com uso normal; o sinal de que está na hora de migrar é o painel mostrar os processos PHP
perto do teto em horários de pico.

#### 8.2.2 O plano é compartilhado (levantado em 29/11/2026)

O mesmo plano atende os sites da Pulo do Gato EAD (este app, o site em construção e o
`stageplot`) e o **distadiomusic.com**, que é o projeto maior: loja de softwares, contas,
simuladores e downloads. Os limites da seção 8.2.1 valem para **o plano inteiro**, não por
site. Consequências:

- **A estimativa de usuários da seção 8.2.1 é do plano, não deste app.** Quando o
  distadiomusic.com abrir ao público, os dois dividem os mesmos 60 processos PHP.
- **Bancos separados.** Este app usa um banco MySQL e um usuário de banco só dele. Nada de
  tabela compartilhada com o distadiomusic.com: públicos, políticas de privacidade e riscos
  são diferentes.
- **Reaproveitar as contas já escritas.** O distadiomusic.com já tem, no repositório
  `audiolearn-pro` (ramo `claude/hostinger-access`, pasta `marca/loja/publicar/api`), uma
  API de contas em PHP feita para esta mesma hospedagem: entrada sem senha (código por
  e-mail, passkey, Google e Apple), sessão, limites por IP e MySQL. A fase 2 daqui deve
  partir desse código em vez de escrever outro. Contas continuam separadas por produto;
  o que se reaproveita é o código.
- **Arquivos grandes fora do plano.** Os instaladores do distadiomusic.com é que podem
  encher os 50 GB; o próprio PRD de lá prevê servir downloads por uma rede de distribuição.
  O Mural só guarda imagens leves de posts.
- **Quem sai primeiro, se apertar, é a loja.** O PRD do distadiomusic.com já prevê API em
  servidor próprio. Se isso acontecer, o plano atual fica folgado para este app.

**Decidido em 29/11/2026 (D8): contas separadas por produto.** O Controle de Freelas tem as
próprias contas e o próprio banco; do distadiomusic.com reaproveita-se só o código.

Notificações: as **locais** (freela de amanhã, vencimento, DAS) saem do próprio aparelho, sem
servidor. O **push** (post novo, convite) precisa de servidor para disparar e entra no
nível 3, usando um serviço gratuito de entrega.

### 8.3 Regras que valem em todos os níveis

| Tema | Proposta |
|---|---|
| O que fica no aparelho | Freelas, valores, bloqueios, invoices, MEI: como hoje, com backup opcional no Drive do próprio usuário |
| O que vai para o servidor (a partir do nível 3) | Perfil público, áreas, posts, interesses, contatos, convites, avaliações |
| Armazenamento no app das lojas | Trocar o armazenamento atual por um nativo antes de publicar: o do navegador pode ser apagado pelo sistema no iPhone |
| Login | Google por plugin nativo (o do navegador não funciona dentro do app). Quando houver contas, oferecer também Apple e e-mail; conferir a regra vigente da Apple |
| Lojas | App que é só um site embrulhado é recusado: o acabamento nativo (voltar, área segura, compartilhar, offline) conta |
| Conteúdo de usuário | Só existe a partir do nível 3. Aí denúncia, bloqueio, filtro e resposta rápida viram pré-requisito das lojas |
| Venda de patrocínio e planos | Por contrato, fora do app, para não pagar taxa de loja |
| LGPD | Consentimento explícito no interesse e no perfil público, exportar e apagar conta, política atualizada |

### 8.4 Versão web

**Decidido em 30/11/2026 (D6): a versão web fica no ar, sempre.** Ela não é mais um estágio
antes das lojas: é a vitrine do produto.

- A **tela de abertura** é o principal espaço comercial. Todo mundo passa por ela a cada
  abertura do app, e ela pode ser mostrada a um patrocinador por um simples endereço.
- O parceiro e o Admin trabalham melhor no computador (publicar, ver interessados, moderar).
- A web não paga taxa nem espera revisão de loja, e sai do mesmo código do app das lojas.

### 8.5 Patrocínio

**Sem rede de anúncios.** Decidido em 30/11/2026: o app não usa AdSense, AdMob nem parecidos.
Só aparecem patrocinadores diretos, escolhidos pelo dono do produto. Motivos: rede de anúncios
deixa o app mais pesado e mais lento para abrir, mostra propaganda fora do setor (o contrário
da "bolha"), exige aviso de consentimento de rastreamento e paga muito pouco com base pequena.

Espaços vendáveis (detalhes e passo a passo em [PATROCINIO.md](PATROCINIO.md)):

| Espaço | Quem vê |
|---|---|
| Oferecimento global (cartão da abertura) | Todos |
| Oferecimento de nicho (cartão da abertura) | Só quem tem a área no perfil; opcionalmente só alguns estados |
| Apoio (faixa de marcas da abertura) | Todos ou por área |
| Post patrocinado no Mural | A área do post |

O patrocinador recebe o relatório de exibições e toques (Admin › Patrocínio) e as visitas
chegam marcadas no site dele. A escolha de quem vê é feita no aparelho; o servidor só soma
totais por dia, sem saber quem viu.

---

## 9. Fases

Cada fase diz o nível de infraestrutura que usa. As fases 0 a 3 não exigem custo novo.

| Fase | Nível | Entrega | Receita | Segue para a próxima se… |
|---|---|---|---|---|
| **0. Base do app** | 1 | Melhorias da seção 10, armazenamento nativo, login e compartilhamento nativos, notificações locais, **Meu perfil** (feito), app nas duas lojas | — | App estável nas lojas, com migração de dados da web |
| **1. Mural com curadoria** | 2 | Mural só de leitura, publicado pelo Admin num arquivo; filtro pela área feito no aparelho; adicionar à agenda; post patrocinado; sino com novidades; "Tenho interesse" abre o WhatsApp ou e-mail do anunciante com mensagem pronta | Patrocínio vendido direto | Parte relevante dos ativos abre o mural toda semana e os anunciantes recebem contatos reais |
| **2. Contas e parceiros** | 3 | Contas, perfil no servidor, parceiro publica com aprovação, lista de interessados dentro do app, contadores do post, relatório de funções acrescentadas, painel web do parceiro e do Admin, denúncia e bloqueio, push, importação do Instagram | Plano de parceiro e posts patrocinados | Parceiros renovam e publicam sem ajuda |
| **3. Rede** | 3 | Perfil público, busca de membros, solicitação de contato | — (retenção) | Contatos aceitos crescem mês a mês; o uso se aproxima do teto da hospedagem |
| **4. Contratação** | 4 | Migração para serviço gerenciado; convite, confirmação, cobrança entregue, avaliação | Plano de parceiro com recursos de contratação | Volume de jobs fechados na plataforma |
| **5. Pagamento** | 4 | Pagar e receber dentro do app | Taxa por transação | — |

**Gatilho de investimento:** a fase 4 só começa quando a receita de patrocínio cobrir, com
folga, a mensalidade do serviço gerenciado. Até lá tudo roda na Hostinger.

### 9.1 Como o Mural funciona na fase 1, sem servidor

- **Publicar:** os posts ficam num arquivo dentro do projeto. O Admin acrescenta o post, e
  ele vai ao ar no mesmo processo de publicação que o site já usa.
- **Filtrar:** o app baixa o arquivo e mostra só os posts das áreas e da região do perfil.
  O servidor nem fica sabendo a área de cada usuário.
- **Sem internet:** o app mostra a última versão baixada.
- **Sino:** conta os posts da área publicados depois da última visita ao mural.
- **Tenho interesse:** abre o WhatsApp ou o e-mail do anunciante com a mensagem pronta
  ("Tenho interesse no curso X. Sou técnico de PA em São Paulo."). A lista de interessados
  fica com o anunciante; dentro do app ela só passa a existir na fase 2.
- **O que não há:** contas, contadores, comentários, publicação por terceiros. Como só o
  Admin publica, não é conteúdo de usuário, e as exigências de moderação das lojas não se
  aplicam ainda.

### 9.2 O que já está implementado (30/11/2026)

**Fase 1 — Mural com curadoria**

| Item | Situação |
|---|---|
| Arquivo de posts (`public/mural.json`) publicado pelo deploy do site | Feito; guia em [MURAL-COMO-PUBLICAR.md](MURAL-COMO-PUBLICAR.md) |
| Filtro pela área e pelo tipo de conteúdo do perfil, feito no aparelho | Feito |
| Cópia no aparelho para abrir sem internet | Feito |
| Sino no cabeçalho com o número de novidades; entrada pelo menu "+" | Feito |
| "Tenho interesse" com a mensagem mostrada antes de enviar (WhatsApp, e-mail ou link) | Feito |
| "Adicionar à agenda": compromisso sem cachê, marcado no calendário, fora dos totais e do MEI | Feito |
| Salvar e compartilhar post; selo de patrocinado e de exemplo | Feito |
| Compromissos e perfil incluídos nos backups (local, arquivo e Drive) | Feito |
| Filtro por região | Feito: o perfil ganhou o estado (UF); o botão "Minha região" no Mural mostra só posts do estado ou da cidade, do país todo ou online |
| Post do Instagram incorporado | Feito: "Ver o post do Instagram aqui" abre o post dentro do app, só quando a pessoa toca (posts públicos) |
| Compromisso do Mural no Google Agenda | Feito: "Sincronizar com Google" leva também os compromissos; remover o compromisso tira o evento |
| Aviso a quem adicionou quando a data do post muda | Feito: o compromisso acompanha o post editado (data, horário, local) e o app avisa na abertura do Mural |

**Fase 2 — Contas e parceiros** (seção 9.3)

| Item | Situação |
|---|---|
| Conta opcional, com login do Google que só identifica a pessoa (não dá acesso a Drive nem Agenda) | Feito |
| Perfil guardado na conta e igual em todos os aparelhos (vale o mais recente) | Feito |
| Parceiro publica pelo app (Mural › Publicar); o post entra em revisão | Feito |
| Parceiro verificado e Admin publicam direto; só eles publicam para "todas as áreas" | Feito |
| A "bolha" no post: quem publica escolhe até 4 áreas e a região | Feito |
| Meus posts: situação (em revisão, no ar, não aprovado com o motivo), remover | Feito |
| Lista de interessados dentro do app, com copiar e baixar planilha | Feito |
| "Tenho interesse" registra na lista do anunciante; a pessoa escolhe se inclui WhatsApp e e-mail | Feito |
| Denunciar post; três denúncias tiram o post do ar até a revisão | Feito |
| "Não ver mais este autor" (no aparelho) | Feito |
| Painel do Admin dentro do app: revisão, denúncias, contas (verificar, bloquear), números | Feito |
| Relatório de funções acrescentadas pelos usuários (para promover à lista oficial) | Feito (Admin › Funções novas) |
| Excluir a conta pelo próprio app (exigência das lojas e da LGPD) | Feito |
| Limites de uso (posts por dia, tentativas de login, denúncias) | Feito |
| Política de privacidade e termos com a seção da conta | Feito; **revisar o texto** antes das lojas |
| Editar um post já publicado | Feito (Meus posts › Editar): parceiro comum volta para revisão; interessados são mantidos |
| Imagem no post do parceiro | Não feito: evita custo de armazenamento e moderação de imagem; o Admin ainda pode usar imagem pelo arquivo |
| Contadores de visualização | Feito: total de aberturas por post em Meus posts, sem registrar quem abriu |
| Notificações push | Não feito: depende do app nas lojas |
| Painel web separado para o parceiro | Não feito: o parceiro usa o próprio app, que continua no navegador (D6 decidida) |

**Fase 3 — Rede**

| Item | Situação |
|---|---|
| Aparecer na rede é escolha da pessoa (desligado por padrão) | Feito |
| Busca por nome, função ou cidade, com filtros de área, tipo e estado | Feito |
| Pedido de contato com mensagem; aceitar, recusar, cancelar | Feito |
| WhatsApp e e-mail só aparecem depois que o pedido é aceito | Feito |
| Pedidos cruzados viram contato na hora; recusa não é avisada a quem pediu | Feito |
| Avisos no sino e nos botões do Mural (pedidos, interessados novos, itens para o Admin) | Feito |
| Ficha do contratante ligada ao perfil de Parceiro | Feito em parte: a ficha existe (menu "+" › Contratantes) e tem o atalho "Procurar na Rede" pelo nome. O vínculo fixo com a conta do Parceiro fica para a fase 4 (contratação) |

**Fase 0 — Base do app**

| Item | Situação |
|---|---|
| Janelas em tela cheia no celular; Esc e botão voltar fecham a janela de cima | Feito |
| Desfazer ao excluir um freela | Feito |
| Busca em todos os meses | Feito |
| Modo escuro: selos e avisos coloridos; contraste do dia pendente | Feito |
| Área segura inferior do iPhone no rodapé e nas janelas | Feito |
| Teclado decimal nos campos de valor | Feito |
| Testes automáticos dos serviços, rodando antes de cada deploy | Feito (98 testes do app e 99 verificações do servidor) |
| Sincronização com o Drive juntando os dois lados, com registro de exclusões | Feito em 30/11/2026 (`sincService`) |
| Segunda cópia dos dados no aparelho (IndexedDB), que recupera se o armazenamento encher ou for limpo | Feito em 30/11/2026 (`cofreService`) |
| Despesas por freela, repetição mensal, Minha semana, ficha do contratante | Feito em 30/11/2026 |
| Lembretes de freela, vencimento, entrega e DAS ao abrir o app, com notificação do aparelho opcional | Feito em 30/11/2026. Aviso com o app fechado depende do app nas lojas (ou do Google Agenda, que já avisa) |
| Tela de abertura com patrocinadores (oferecimento global e de nicho, apoio), relatório de exibições e toques, página "Anuncie" | Feito em 30/11/2026 (seção 8.5) |
| Invoice em 3 etapas, dados de cobrança separados, dados do contratante (CNPJ, responsável), PDF redesenhado | Feito em 30/11/2026 |
| Baixa parcial da invoice: informa o valor recebido e o app divide entre os freelas na proporção do que falta em cada um; o freela segue pendente até completar | Feito em 01/12/2026 (`recebimentoService`). A 2ª via em PDF mostra total, já recebido e saldo, e o PIX sai com o saldo |
| Favoritos: freela que se repete vira modelo; ao lançar em outra data o formulário vem preenchido, e dá para salvar em cima ou como novo favorito | Feito em 01/12/2026 (`favoritoService`). Entram no backup local, no arquivo exportado e na sincronização com o Drive, junto com as fichas de contratantes |
| Explicação de cada função ao parar o mouse ou segurar o dedo | Feito em 30/11/2026 (`data-dica` em toda tela) |
| App nas lojas (Capacitor), armazenamento, login e compartilhamento nativos, notificações locais | Não feito: depende das contas de desenvolvedor e de aparelho para testar |

**Entregas de 01/12/2026**

| Item | Situação |
|---|---|
| Ícone do app com o olho de gato; favoritar pela tela de detalhes; favorito de festival; baixa parcial num freela avulso | Feito |
| Vínculo fixo do contratante com um perfil da Rede (Contratantes › ficha › Perfil na Rede) | Feito |
| Comentários nos posts do Mural, com apagar, denunciar (três denúncias escondem) e moderação em Admin › Comentários | Feito. Revê a decisão D3 |
| Tela principal com a identidade da marca: cabeçalho preto e dourado, calendário com pontos e legenda, barra de resumo com a faixa do MEI, botão "+" dourado, cabeçalho único nas janelas, título do freela em duas linhas | Feito |
| Termos de uso e política de privacidade com o nome novo, comentários, contratação, avaliações e lembretes | Feito; **vale uma leitura sua (ou de um advogado) antes das lojas** |
| **Fase 4, contratação** (menu "+" › Trabalhos): convite a um contato da Rede, aceite que entra na agenda, cobrança com PIX copia e cola, aviso de pagamento, confirmação de recebimento que marca o freela como pago, avaliação de 1 a 5 visível na Rede | Feito, rodando no servidor atual (sem custo novo). A migração para serviço gerenciado fica para quando o volume pedir |
| **Painel de quem contrata** (menu "+" › Meus eventos): agenda de eventos com a cor da equipe (verde completa, amarela aguardando, vermelha com vaga aberta); evento com a equipe em colunas por disciplina na tela larga e em seções no celular; cada vaga pode receber um contato da Rede (vira convite de trabalho), uma pessoa de fora do app (nome e WhatsApp, confirmação e pagamento anotados à mão) ou ser publicada no Mural; abas de custos (orçamento, comprometido, pago, a pagar, planilha), ordem do dia para enviar à equipe e ocorrências particulares | Feito (02/12/2026), no servidor atual, sem custo novo |
| **Pedido estruturado no Mural**: vaga de evento publicada já com função, data, horário, local e cachê; quem se interessa pode dizer quanto pede; o anunciante escala o interessado direto da lista; o post mostra "Vaga preenchida" quando a pessoa aceita (ou quando o anunciante marca) e deixa de aceitar interessados | Feito (02/12/2026) |
| **Página de perfil** de cada pessoa da Rede: funções, áreas, sobre, LinkedIn e Instagram, nota e avaliações, trabalhos feitos pelo app e, só para quem contrata, o histórico particular com a pessoa. Abre da Rede, da lista de interessados, da escala e de Meu perfil ("Ver minha página de perfil") | Feito (02/12/2026). **Não copia o LinkedIn**: o LinkedIn não oferece acesso público aos dados de perfil e proíbe a raspagem; a página leva ao LinkedIn da pessoa com um toque |
| **Meu caixa** (menu "+" › Meu caixa): custos fixos mensais e anuais (o anual entra como 1/12), gastos avulsos, saldo do mês pelo dia em que o dinheiro entrou ou saiu, quanto precisa entrar para pagar os custos e a retirada desejada, quantos freelas "médios" isso representa e a previsão dos três meses seguintes | Feito (02/12/2026). Fica só no aparelho e no backup; nada vai ao servidor |
| **App para as lojas**: projeto Android (`android/`), lembretes que tocam com o app fechado, compartilhar nativo | Preparado, **não testado em aparelho**. Guia e pendências em [LOJAS.md](LOJAS.md) |
| Login do Google dentro do app das lojas (conta, Drive e Agenda) | Não feito: depende de um ID de cliente Android criado no Google Cloud com a chave de assinatura |
| Notificações disparadas pelo servidor (push) | Não feito: depende de um projeto no Firebase |
| **Fase 5, pagamento dentro do app** com taxa | Não feito: depende de escolher e contratar um provedor de pagamento. Hoje o pagamento é por fora, com PIX copia e cola na cobrança |
| Formulário do freela em duas etapas e máscara de R$ | Feito em 02/12/2026: etapa 1 com o essencial (dá para salvar nela), etapa 2 com os detalhes; obrigatórios só descrição, valor e data; tipo e categoria vêm do último freela; valor com ponto de milhar e vírgula para centavos. Bloqueio e festival seguem em tela única |

### 9.3 Como as fases 2 e 3 funcionam na hospedagem atual

- **Onde roda:** um pequeno servidor em PHP dentro do próprio site (`public/api`), publicado
  junto com o app. O banco é um arquivo SQLite guardado **fora** da pasta pública (a
  publicação apaga a pasta do site a cada envio, e o banco não pode ir junto).
- **O que vai para o servidor:** o perfil, os posts, os interesses, as denúncias e os
  contatos da rede. **Freelas, valores, clientes e invoices não vão**: continuam no aparelho
  e no Drive da pessoa.
- **Login:** o app pede ao Google um token que só diz quem é a pessoa; o servidor confere
  esse token com o Google e cria uma sessão própria. O token do Drive nunca vai ao servidor.
- **Admin:** a conta do dono do app é reconhecida pelo e-mail (guardado no código só como
  impressão digital). O painel fica em Mural › Admin.
- **Se o servidor faltar:** o app esconde Publicar, Meus posts e Rede e segue funcionando
  como na fase 1.
- **Limites desta solução:** serve bem a alguns milhares de contas. Passando disso (ou
  quando entrar pagamento), é a hora do serviço gerenciado da fase 4.

Detalhes de operação, cópia de segurança e testes: [SERVIDOR-DAS-CONTAS.md](SERVIDOR-DAS-CONTAS.md).

---

## 10. Melhorias já propostas e onde entram

| Item | Situação | Fase |
|---|---|---|
| Datas no fuso certo, status atrasado, aviso de armazenamento, sincronização segura, abertura offline, aviso de MEI, rótulos | **Feito** (commit `44d7ad0`) | — |
| Regra "quem tem mais freelas vence" na sincronização | **Feito** (30/11/2026): os dois lados são juntados, com registro de exclusões | 0 |
| Armazenamento mais robusto que o atual | **Feito** (30/11/2026): segunda cópia no IndexedDB; o armazenamento nativo vem com o app nas lojas | 0 |
| Login nativo e sessão que não expira em 1 hora | Pendente; nativo na fase 0, contas na fase 2 | 0 e 2 |
| PDF, planilha e compartilhar por plugins nativos | Pendente | 0 |
| Modais em tela cheia, botão voltar do Android, área segura do iPhone | **Feito** (30/11/2026) | 0 |
| "Desfazer" ao excluir, busca em todos os meses, teclado decimal no valor | **Feito** (30/11/2026) | 0 |
| Formulário em duas etapas e valor com máscara de R$ | **Feito** (02/12/2026) | 0 |
| Notificações de freela, vencimento, entrega e DAS | **Feito em parte** (30/11/2026): lembretes ao abrir o app. Com o app fechado: depende das lojas (push) | 0 e 2 |
| Ficha do contratante | **Feito** (30/11/2026); o vínculo com a conta do Parceiro fica para a fase 4 | 3 |
| Despesas por freela, recorrência mensal, visão de semana | **Feito** (30/11/2026) | 0 |
| Identidade visual única, calendário com pontos, cards com título inteiro, barra no lugar do rodapé | **Feito** (01/12/2026), com a identidade da Pulo do Gato EAD | — |
| Testes automáticos dos serviços | **Feito** (30/11/2026); rodam antes de cada deploy | 0 |
| Limpeza de código repetido (categorias, moeda, datas) | **Feito** (30/11/2026) | 0 |

---

## 11. Decisões em aberto

- ~~**D1.** Perfis~~ — **decidido: uma conta, dois perfis**, em 29/11/2026.
- ~~**D2.** Modelo de navegação~~ — **decidido: B** (menu "+" e sino no cabeçalho), em 29/11/2026.
- ~~**D3.** Comentários~~ — decidido em 29/11/2026 que a primeira versão teria só interesse e salvar; **revisto em 01/12/2026: comentários liberados**, com denúncia e moderação.
- ~~**D4.** Áreas e funções~~ — **decidido em 29/11/2026:** as 12 áreas do Anexo A aprovadas; funções abertas, com relatório periódico para promover as novas.
- ~~**D5.** Marca~~ — **decidido em 01/12/2026:** o app passa a se chamar **Controle & Freela**, apresentado como iniciativa da **Pulo do Gato EAD**. O nome mostra os dois pilares: o *controle* (finanças, cobrança, MEI) e o *freela* (agenda hoje; captação e contratação nas próximas fases). O "&" vai em destaque dourado nas artes, para não parecer erro de digitação de "Controle de Freelas". Para a busca, o termo "controle de freelas" fica na descrição do app e da página. A abertura mostra o logo da Pulo do Gato EAD (olho de gato), "apresenta" e o letreiro, em preto e dourado; a tela Sobre explica a iniciativa. **Continuam com o nome antigo, de propósito:** a agenda criada no Google Agenda (trocar criaria uma segunda agenda), a tela de consentimento do login do Google (trocar pode exigir nova verificação) e os termos de uso e a política de privacidade (texto jurídico, a revisar antes das lojas). Logos em `public/marca/`; letreiro em Bebas Neue, empacotada com o app.
- ~~**D8.** Contas~~ — **decidido: separadas por produto**, em 29/11/2026 (seção 8.2.2).
- ~~**D6.** Versão web~~ — **decidido: fica no ar sempre**, em 30/11/2026; a tela de abertura é o principal espaço de patrocínio (seções 8.4 e 8.5).
- ~~**D7.** Plano da Hostinger~~ — **conferido em 29/11/2026:** Business Web Hosting com PHP e MySQL,
  pago até 2029. As fases 2 e 3 cabem sem custo novo (seção 8.2.1).

---

## Anexo A — Áreas e funções

Doze áreas, cada uma com suas funções. O usuário marca uma ou mais áreas e, dentro delas,
as funções. A coluna "Categoria de hoje" mostra de onde o app tira a sugestão automática.

| Área | Funções | Categoria de hoje |
|---|---|---|
| **Áudio** | Técnico de PA · Técnico de monitor · Técnico de RF · Operador de som (corporativo) · Engenheiro de sistemas · Roadie de áudio · Técnico de gravação · Mixagem e masterização | Som · Mix/Master |
| **Iluminação** | Iluminador · Operador de luz · Programador de console · Técnico e montador de luz · Eletricista de palco | Iluminação |
| **Vídeo e LED** | Operador de corte · Técnico de painel de LED · Projeção e mapping · Operador de câmera ao vivo · VJ · Transmissão ao vivo | Vídeo |
| **Palco e estrutura** | Diretor de palco · Roadie e backline · Rigger · Montador de estruturas · Carregador · Cenotécnico | — |
| **Produção** | Produtor executivo · Produtor técnico · Produtor de campo · Coordenador de evento · Tour manager | Produção |
| **Artistas e performance** | Músico · Cantor · DJ · Ator e performer · Apresentador · Dançarino | Performance |
| **Foto e filmagem** | Fotógrafo · Videomaker · Operador de drone | Fotografia · Videomaker |
| **Pós-produção** | Editor de vídeo · Colorista e motion · Editor de áudio | Ed. Audiovisual |
| **Bar e alimentação** | Garçom · Bartender · Cozinha e copa · Maître | Garçom |
| **Segurança e brigada** | Bombeiro civil · Segurança patrimonial · Controlador de acesso · Socorrista | Bombeiro Civil · Segurança |
| **Recepção e promoção** | Recepcionista · Promotor · Credenciamento · Cerimonialista | — |
| **Logística e apoio** | Motorista · Técnico de gerador · Limpeza · Montagem e decoração | — |

Regras da lista (decididas em 29/11/2026):

- **As 12 áreas estão aprovadas** e são fixas: só mudam por decisão do produto.
- **As funções são abertas.** Se a função do usuário não está na lista, ele a acrescenta no
  próprio app, dentro da área. Ela vale na hora para o perfil dele.
- **De tempos em tempos** o Admin puxa o relatório das funções acrescentadas (por área, com
  quantas pessoas usaram cada uma), junta grafias iguais e promove as que fizerem sentido
  para a lista oficial. As demais continuam valendo só para quem criou.
- Enquanto não há servidor (fases 0 e 1), as funções acrescentadas ficam salvas no aparelho; o
  relatório passa a existir quando o perfil for para o servidor (fase 2).
- Função acrescentada não segmenta o Mural até ser promovida: o filtro do Mural é pela
  **área**, que é fixa. Assim um nome inventado não cria uma bolha vazia.
- Quem usa a categoria "Outro" com texto livre escolhe a área manualmente no perfil.
- As 13 categorias dos freelas **não mudam**; a lista acima vale para o perfil e para o Mural.

---

## Fontes consultadas

- Meta, mudanças na incorporação de posts (2025): https://developers.facebook.com/blog/post/2025/04/08/oembed-updates/
- Meta, registro de mudanças da plataforma do Instagram: https://developers.facebook.com/docs/instagram-platform/changelog
- Meta, incorporar um post do Instagram: https://developers.facebook.com/docs/instagram-platform/oembed
- Meta, API do Instagram com login do Instagram: https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login
- Meta, referência de mídia do Instagram: https://developers.facebook.com/docs/instagram-platform/reference/instagram-media
- Apple, diretrizes de revisão da App Store: https://developer.apple.com/app-store/review/guidelines/
- Google Play, teste obrigatório para contas pessoais novas: https://support.google.com/googleplay/android-developer/answer/14151465
- Hostinger, limites dos planos de hospedagem: https://www.hostinger.com/support/6976044-parameters-and-limits-of-hostinger-plans-in-hostinger/
- Hostinger, bancos de dados suportados: https://www.hostinger.com/support/which-databases-and-data-tools-are-supported-at-hostinger/
