# Mural do Freela: como publicar um post

Há dois jeitos de um post chegar ao Mural:

1. **Pelo app** (parceiros e você): Mural › **Publicar**. O post de um parceiro comum entra em
   revisão e você aprova em Mural › **Admin**. Parceiro verificado e Admin publicam direto.
   Como funciona por dentro: [SERVIDOR-DAS-CONTAS.md](SERVIDOR-DAS-CONTAS.md).
2. **Pelo arquivo** [`public/mural.json`](../public/mural.json), descrito abaixo. Use para
   posts com **imagem**, posts **patrocinados** (selo e topo do mural) e comunicados que devem
   aparecer mesmo se o servidor das contas estiver fora do ar. Vai ao ar com `git push` na `main`.

## Passo a passo

1. Abra `public/mural.json`.
2. Copie um post existente dentro da lista `"posts"` e altere os campos.
3. Troque o `"id"` por um texto único (sugestão: data + assunto, ex. `"2026-12-05-curso-rf"`).
4. Atualize `"atualizado_em"` no topo do arquivo.
5. Rode `npm test`. O teste **"arquivo publicado"** confere o arquivo inteiro e diz o que está errado.
6. `git add`, `git commit`, `git push origin main`.

O deploy só publica se os testes passarem: um arquivo com erro não derruba o Mural que já
está no ar.

## Campos de um post

| Campo | Obrigatório | O que é |
|---|---|---|
| `id` | sim | Identificador único. Não mude depois de publicar (o app usa para "já vi", "salvo" e "na agenda") |
| `tipo` | sim | `curso`, `workshop`, `vaga`, `freela`, `novidade` ou `comunicado` |
| `titulo` | sim | Título do post |
| `texto` | sim | Texto. Use `\n` para quebra de linha |
| `autor.nome` | sim | Quem publica |
| `autor.verificado` | não | `true` mostra o ✓ ao lado do nome |
| `areas` | sim | `"todas"` ou a lista de áreas (ver abaixo) |
| `publicado_em` | sim | `AAAA-MM-DD`. Data futura = o post só aparece a partir desse dia |
| `expira_em` | não | `AAAA-MM-DD`. Depois desse dia o post some |
| `data`, `data_fim`, `hora` | não | Quando acontece. Com `data`, aparece o botão **Agenda**. Sem `expira_em`, o post some depois de `data_fim` (ou `data`) |
| `local`, `regiao`, `valor` | não | Textos livres mostrados no post |
| `contato.whatsapp` | não | Número com DDD. Liga o botão **Tenho interesse**, que abre o WhatsApp com a mensagem pronta |
| `contato.email` | não | Usado no **Tenho interesse** quando não há WhatsApp |
| `link`, `link_rotulo` | não | Link `https://` e o texto do link |
| `instagram` | não | Link `https://` do post no Instagram (vira "Ver no Instagram") |
| `imagem` | não | Caminho de uma imagem em `public/` (ex. `/app/mural/curso-rf.jpg`) ou URL `https://` |
| `patrocinado` | não | `true` mostra o selo e põe o post no topo |
| `exemplo` | não | `true` mostra o selo "Exemplo" |

## Áreas (campo `areas`)

`audio` · `iluminacao` · `video_led` · `palco` · `producao` · `artistas` · `foto_filmagem` ·
`pos_producao` · `bar_alimentacao` · `seguranca` · `recepcao` · `logistica`

## Quem vê o quê

- **Comunicado** e posts com `"areas": "todas"`: todos.
- Demais posts: só quem marcou no perfil ao menos uma das áreas do post **e** pediu aquele
  tipo de conteúdo (cursos, vagas, freelas, workshops, novidades).
- Quem ainda não preencheu o perfil vê tudo, com o convite para preencher.
- O filtro é feito no aparelho. O servidor não fica sabendo a área de ninguém.

## Diferenças entre os dois jeitos

| | Pelo app | Pelo arquivo |
|---|---|---|
| Quem publica | Parceiro, parceiro verificado, Admin | Só quem tem acesso ao projeto |
| Lista de interessados dentro do app | Sim (Meus posts) | Não: o interesse chega no WhatsApp ou e-mail |
| Imagem | Não | Sim |
| Selo de patrocinado, no topo | Não | Sim |
| Denúncia pelos usuários | Sim | Não |
| Aparece sem o servidor das contas | Só a última cópia baixada | Sim |

## O que ainda não existe

- **Editar um post do app depois de publicado.** Hoje é remover e publicar de novo.
- **Contadores de visualização.**
