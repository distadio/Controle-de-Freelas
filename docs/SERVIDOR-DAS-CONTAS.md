# Servidor das contas: como funciona e como cuidar

As fases 2 e 3 do [PRD](PRD-MURAL-DO-FREELA.md) (contas, parceiros publicando, interessados,
moderação e Rede de contatos) rodam num pequeno servidor em PHP que vai junto com o app, na
hospedagem que já existe. Não há mensalidade nova.

## O que é

| Peça | Onde está | Para que serve |
|---|---|---|
| Servidor | `public/api/index.php`, `public/api/_lib/base.php` e `public/api/_lib/extras.php` (comentários e contratação) | Recebe os pedidos do app e responde em JSON |
| Banco de dados | Arquivo `dados.sqlite`, **fora** da pasta pública do site | Guarda contas, perfis, posts, interesses, denúncias e contatos |
| Lado do app | `src/services/contaService.ts`, `src/contexts/ContaContext.tsx` e as telas em `src/components/modals/` | Login, Publicar, Meus posts, Rede, Admin |

No ar, o servidor responde em `https://pulodogatoead.com.br/app/api/index.php?r=estado`.
A resposta `"ativo": true` quer dizer que o banco abriu e está tudo funcionando.

### Onde fica o banco

A publicação do site apaga a pasta do app a cada envio. Por isso o banco fica uma pasta
acima da pasta pública do domínio, em `dados-controle-freelas/`. O campo `"local"` da resposta
de `estado` diz onde ele ficou:

- `1`: fora da pasta pública (o esperado).
- `2`: não foi possível criar fora; ficou numa pasta protegida dentro do site. Funciona, mas
  vale mover (ver "Se algo der errado").
- `null` com `"ativo": false`: o servidor não conseguiu guardar dados. O app esconde as
  funções de conta e segue como antes.

## O que vai e o que não vai para o servidor

**Vai:** nome, e-mail e foto da Conta Google de quem entra (pela Apple, só nome e e-mail, que pode ser
um endereço oculto); o perfil (tipo, nome, cidade,
estado, áreas, funções, apresentação, WhatsApp); os posts; os comentários; os interesses; as
denúncias; os pedidos e contatos da rede; os trabalhos combinados pelo app (o que foi combinado,
a situação, a cobrança) e as avaliações.

**Não vai, nunca:** freelas, valores, clientes, invoices, relatórios, backups. Isso continua
no aparelho e no Google Drive da própria pessoa.

## Quem é quem

| Papel | Como vira | O que pode |
|---|---|---|
| Usuário | Entrando com o Google ou, no iPhone, com a Apple | Registrar interesse, denunciar e bloquear, usar a Rede |
| Parceiro | Marcando "Parceiro" no perfil | Publicar (o post entra em revisão) |
| Parceiro verificado ✓ | Você marca em Admin › Contas | Publicar direto, inclusive para todas as áreas |
| Admin | A conta do dono do app (reconhecida pelo e-mail) | Aprovar, recusar, apagar posts, ver denúncias, verificar e bloquear contas |

O e-mail do Admin não aparece no código: fica só a impressão digital dele (SHA-256), na lista
`CF_ADMINS` de `public/api/_lib/base.php`. Para dar a função de Admin a outra pessoa, gere a
impressão digital do e-mail dela (em minúsculas) e acrescente à lista:

```bash
printf '%s' 'email@exemplo.com' | shasum -a 256
```

## Regras que o servidor aplica

- **A bolha.** Todo post tem área. Parceiro comum escolhe até 4; "todas as áreas" só para
  Admin e verificados. O filtro por área continua sendo feito no aparelho.
- **Validade.** Post com data some depois da data. Sem data, fica 30 dias (no máximo 120).
- **Revisão.** Post de parceiro comum só aparece depois de aprovado. Recusado, o autor vê o motivo.
- **Edição.** O dono corrige o post em Meus posts › Editar. Post de parceiro comum volta para
  revisão (o texto aprovado mudou); o de Admin e verificado vale na hora. A lista de interessados
  é mantida e as denúncias antigas são encerradas. Quem pôs o post na agenda tem o compromisso
  atualizado e recebe um aviso se a data ou o horário mudarem.
- **Aberturas.** Cada post conta quantas vezes foi aberto no Mural (só o total; não guarda quem
  abriu, e o próprio autor não conta). O número aparece em Meus posts.
- **Denúncia.** Três denúncias de pessoas diferentes tiram o post do ar até você olhar.
- **Bloqueio entre pessoas.** No perfil, no post ou no comentário, qualquer conta bloqueia outra.
  Vale nos dois sentidos: um deixa de ver o outro no Mural, nos comentários, na Rede e no perfil, e
  não trocam pedidos, interesses nem convites. Ninguém é avisado. Convites sem resposta são
  encerrados; trabalhos já aceitos continuam (há cobrança em aberto). Nada é apagado: desbloquear,
  em Rede › Bloqueados, devolve o contato. Comunicados da administração aparecem mesmo assim.
- **Denúncia de pessoa.** Vai para Admin › Denúncias. Com três denúncias abertas de pessoas
  diferentes, ela sai da busca da Rede até você decidir: arquivar ou bloquear a conta.
- **Contato protegido.** Na Rede, WhatsApp e e-mail só aparecem depois que o pedido é aceito.
  Quem pede não fica sabendo de uma recusa.
- **Limites.** 6 posts e 12 edições por dia por parceiro, 12 posts no ar por parceiro, 20 pedidos de
  contato por dia, 20 denúncias por dia.
- **Comentários.** Qualquer pessoa lê; comentar pede a conta (30 por dia). Quem escreveu, o dono do
  post e a administração apagam. Três denúncias escondem o comentário até você decidir em
  Admin › Comentários.
- **Trabalhos.** Só dá para convidar quem já é contato aceito na Rede (30 convites por dia). O
  trabalho só fica "pago" quando o freela confirma que recebeu. A avaliação abre depois da data
  do trabalho, uma por trabalho para cada lado, e pode ser corrigida.
- **Pedidos de patrocínio.** A página "Anuncie" manda pedidos de proposta sem pedir conta
  (rota `patro/pedido`): só PNG, JPG ou WebP conferidos de verdade, logo até 1 MB e arte até
  2 MB, guardados em `dados-controle-freelas/pedidos/`; 5 pedidos por dia por visitante e um
  campo escondido que pega robôs. Só o Admin vê, responde, arquiva e apaga.
- **Excluir conta.** Apaga na hora o perfil, os posts, os interesses e os contatos da pessoa. Se ela
  entrou com a Apple, o servidor também desfaz a ligação na Apple.
- **E-mail oculto.** Quem escolhe "Ocultar meu e-mail" na Apple tem um endereço de encaminhamento. Ele
  não aparece para contatos nem para anunciantes.

## Entrar com a Apple (versão 10 do banco)

Arquivo `public/api/_lib/apple.php`. Só o app de iPhone usa. O servidor confere a assinatura do
comprovante com as chaves públicas da Apple, se ele foi feito para este app e se é daquele pedido.

O botão da Apple **só aparece no app depois que a chave é posta no servidor**. São dois arquivos, na
pasta `dados-controle-freelas/` (a mesma do banco, uma acima de `public_html`), nunca no repositório:

| Arquivo | O que é |
|---|---|
| `AuthKey_XXXXXXXXXX.p8` | A chave "Sign in with Apple", com o nome que veio da Apple. Ela só pode ser baixada uma vez |
| `apple-equipe.txt` | Só o Team ID da conta de desenvolvedor (10 letras e números) |

Para conferir, abra `estado`: com os dois no lugar, a resposta traz `"apple": true`. O passo a passo para
criar a chave está em [LOJAS.md](LOJAS.md), na parte do iPhone.

**A mesma pessoa pelos dois logins.** Google e Apple com o mesmo e-mail confirmado caem na mesma conta.
Com o e-mail oculto isso não é possível: viram duas contas. A conta de Admin só entra pelo Google.

**O que fica guardado:** o código da pessoa na Apple e uma autorização usada só para desfazer a ligação
quando a conta é excluída. As três colunas novas (`apple_sub`, `apple_renovacao`, `email_oculto`) são
criadas sozinhas na primeira chamada depois da publicação; nada do que existe muda.

## Cópia de segurança

A Hostinger faz backup diário da hospedagem, e a pasta do banco entra nele. Para ter uma
cópia sua, baixe pelo Gerenciador de Arquivos da Hostinger o arquivo
`dados-controle-freelas/dados.sqlite` (uma pasta acima de `public_html`). Restaurar é pôr o
arquivo de volta no mesmo lugar.

## Testar na sua máquina

Precisa do PHP instalado (`brew install php`).

```bash
npm run test:api
```

Sobe o servidor com um banco vazio numa pasta temporária e percorre contas, perfil, posts,
moderação, interesses, denúncias, rede e limites. Esse teste também roda antes de cada
publicação (se o PHP do serviço de publicação tiver SQLite).

Para ver as telas funcionando, em dois terminais:

```bash
npm run api
```

```bash
npm run dev
```

Com os dois ligados, as telas de login mostram três botões de teste (Admin, Parceiro e
Freela) que só existem na sua máquina: na hospedagem o servidor recusa esse tipo de login.
O banco de teste fica em `.dados-dev/` (fora do git); apagar a pasta zera tudo.

## Se algo der errado

| Sinal | O que olhar |
|---|---|
| `estado` responde `"ativo": false` e `"sqlite": false` | O PHP da hospedagem está sem o SQLite. No painel da Hostinger: PHP › Extensões › ligar `pdo_sqlite` e `sqlite3` |
| `estado` responde `"ativo": false` e `"sqlite": true` | O servidor não conseguiu criar a pasta do banco. Crie à mão a pasta `dados-controle-freelas` uma pasta acima de `public_html`, com permissão de escrita |
| `"local": 2` | O banco ficou dentro da pasta do site. Crie a pasta acima (linha anterior), mova o `dados.sqlite` para ela e apague a antiga |
| "Não foi possível confirmar sua conta do Google" | A hospedagem não conseguiu falar com o Google. Costuma ser passageiro; se persistir, ver se o PHP tem a extensão `curl` |
| O app do iPhone não mostra "Continuar com a Apple" | `estado` responde `"apple": false`: falta um dos dois arquivos, o Team ID está errado ou o nome da chave foi mudado |
| A página `estado` não abre (erro 404 ou 500) | A publicação falhou ou o PHP está desligado para o domínio. Conferir a última execução em GitHub › Actions |

## O que fica para a fase 4

Este servidor atende bem alguns milhares de contas. Passando disso, ou quando entrar
contratação e pagamento, o plano é migrar para um serviço gerenciado (PRD, seção 8.2). As
tabelas e as rotas já estão separadas de um jeito que facilita essa mudança.

## Painel de quem contrata (versão 6 do banco)

Arquivo `public/api/_lib/eventos.php`. Três tabelas novas, criadas sozinhas na primeira chamada depois da publicação:

| Tabela | O que guarda | Quem vê |
|---|---|---|
| `eventos` | nome, cliente, local, datas, orçamento e avisos | só o dono |
| `escala` | as vagas do evento: disciplina, função, cachê, horários e quem ocupa (conta do app, ligada a um trabalho, ou pessoa de fora com nome e WhatsApp) | só o dono; a pessoa com conta vê o convite em Trabalhos |
| `ocorrencias` | atraso, falta, hora extra, elogio ou outro, por pessoa e evento | só quem registrou |

Regras: só dá para escalar pelo app quem é contato aceito ou demonstrou interesse num post do contratante; vaga com convite enviado não muda função, cachê nem horário; tirar a pessoa cancela o convite e a avisa; vaga já paga não é removida. A vaga publicada no Mural passa pela mesma moderação dos outros posts. Excluir a conta apaga eventos, escalas e ocorrências junto.

Rotas: `eventos`, `evento`, `evento/salvar`, `evento/remover`, `escala/salvar`, `escala/atribuir`, `escala/liberar`, `escala/situacao`, `escala/remover`, `escala/publicar`, `ocorrencia/salvar`, `ocorrencia/remover`, `perfil-publico`, `posts/preenchida`.
