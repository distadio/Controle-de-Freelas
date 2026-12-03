# Patrocínio: espaços, como publicar e como medir

A tela de abertura do app é o principal espaço comercial: todo mundo passa por ela cada vez
que abre o app. Este guia explica o que dá para vender, como pôr uma marca no ar e como tirar
o relatório para o patrocinador.

Não há rede de anúncios (AdSense, AdMob). Só aparecem marcas que você publicar.

## Os espaços

| Espaço | Onde aparece | Quem vê | Campo `cota` |
|---|---|---|---|
| **Oferecimento global** | Cartão grande da abertura | Todos | `oferecimento`, com `"areas": "todas"` |
| **Oferecimento de nicho** | O mesmo cartão | Só quem tem a área no perfil | `oferecimento`, com `"areas": ["audio"]` |
| **Apoio** | Faixa de marcas, abaixo do cartão (até 4 por vez) | Todos ou por área | `apoio` |
| **Post patrocinado** | Topo do Mural do Freela | A área do post | No `mural.json`, com `"patrocinado": true` ([guia do Mural](MURAL-COMO-PUBLICAR.md)) |

Como o cartão de oferecimento é um só por abertura, quando há mais de uma marca para a mesma
pessoa elas **se revezam**: a cada abertura entra a próxima. O campo `peso` dá mais aberturas a
quem pagou mais (peso 2 aparece o dobro de peso 1).

Quem ainda não preencheu o perfil vê só os patrocinadores globais.

Sem nenhuma marca no ar, o cartão mostra "Sua marca aqui" e leva à página
[`/app/anuncie.html`](../public/anuncie.html), que apresenta os espaços e recebe os pedidos de proposta.

### Para mostrar a um interessado

Abra `https://pulodogatoead.com.br/app/?demo-patrocinio`. A abertura aparece cheia, com marcas
inventadas (um oferecimento global, um de nicho e três apoios). Abrindo várias vezes dá para
ver o revezamento. Essas marcas de exemplo não entram no relatório.

## A página "Anuncie" e os pedidos de proposta

A página [`/app/anuncie.html`](../public/anuncie.html) é a apresentação para quem quer patrocinar,
pensada para o celular:

- **Onde a sua marca aparece:** o passo a passo com as telas do app (abertura em três faixas,
  cartão por área, rodapé ouro/prata/bronze, laterais no computador, Mural, fatura, selo e
  painel) e a tabela de cada plano. As marcas de exemplo da abertura (`?demo-patrocinio`)
  levam direto para este trecho (`#onde-aparece`).
- **Veja a sua marca no app:** a marca sobe o logo e a arte, escolhe a cor, a frase e o botão
  e vê na hora como a abertura fica (cartão, tela inteira, marca d'água ou rodapé). A prévia
  é montada no navegador dela: nada é enviado enquanto ela só olha.
- **Pedido de proposta:** se gostar, ela marca os espaços, o público, o período e deixa
  WhatsApp ou e-mail. O pedido chega em **Mural › Admin › Pedidos**, com o logo, e o sino do
  Admin conta os pedidos novos. Ali dá para chamar no WhatsApp com a mensagem pronta, copiar
  o pedido (para montar a proposta na calculadora), marcar como respondido, arquivar e apagar.

Nada vai ao ar pelo pedido: publicar a marca continua sendo o passo abaixo, depois da
proposta aceita. O servidor aceita só PNG, JPG e WebP (logo até 1 MB, arte até 2 MB, já
reduzidos pela página), confere que é imagem de verdade, guarda os arquivos fora do site e
limita a 5 pedidos por dia por visitante. Apagar o pedido apaga também o logo e a arte.

O guia em PDF continua em `/app/guia-patrocinio.pdf` (a fonte é `docs/guia-patrocinio/guia.html`),
para mandar por e-mail ou WhatsApp.

## Como publicar uma marca

1. Ponha as imagens na pasta `public/patrocinadores/` (nomes simples, sem espaço nem acento).
2. Acrescente a marca em `public/patrocinadores.json`.
3. Publique (commit e push). Em um ou dois minutos está no ar.

```json
{
  "versao": 1,
  "patrocinadores": [
    {
      "id": "audio-pro",
      "nome": "Áudio Pro",
      "cota": "oferecimento",
      "areas": ["audio"],
      "frase": "Microfones e sistemas sem fio com condição especial para técnicos.",
      "botao": "Ver ofertas",
      "link": "https://www.exemplo.com.br/ofertas",
      "logo": "audio-pro.png",
      "cor": "#0ea5e9",
      "peso": 2,
      "inicio": "2026-12-01",
      "fim": "2027-02-28"
    },
    {
      "id": "locadora-palco",
      "nome": "Locadora Palco",
      "cota": "apoio",
      "areas": "todas",
      "link": "https://www.exemplo.com.br",
      "logo": "locadora-palco.png"
    }
  ]
}
```

| Campo | Obrigatório | O que é |
|---|---|---|
| `id` | Sim | Apelido da marca, só letras minúsculas, números e hífen. É o que aparece no relatório: não mude depois de publicar |
| `nome` | Sim | Nome da marca |
| `cota` | Sim | `oferecimento` ou `apoio` |
| `areas` | Sim | `"todas"` (global) ou a lista de áreas: `audio`, `iluminacao`, `video_led`, `palco`, `producao`, `artistas`, `foto_filmagem`, `pos_producao`, `bar_alimentacao`, `seguranca` e as demais do Anexo A do PRD |
| `regioes` | Não | Limita a campanha a regiões de patrocínio: `"sudeste"` (SP, RJ, MG, ES), `"sul_centro_oeste"` (PR, SC, RS, DF, GO, MT, MS) e `"norte_nordeste"` (os 16 estados do Norte e do Nordeste). Sem o campo, ou com as três, é Nacional. Só aparece para quem informou o estado no perfil. O antigo `ufs` (estados soltos) ainda funciona, mas a venda é por região: assim nenhum estado fica sem patrocínio |
| `frase` | Não | Chamada do cartão, até 90 letras |
| `botao` | Não | Texto do botão. Sem ele, fica "Conhecer" |
| `link` | Não | Endereço que abre ao tocar. Precisa começar com `https://` |
| `logo` | Não | Arquivo da pasta `public/patrocinadores/`. PNG com fundo transparente, cerca de 600 × 240. Sem logo, o nome é escrito |
| `arte` | Não | Imagem de fundo do cartão de oferecimento, 1200 × 800 |
| `cor` | Não | Cor da marca (`#rrggbb`), usada na faixa lateral e no botão quando não há arte |
| `peso` | Não | 1 a 10. Quantas vezes a marca entra no revezamento |
| `inicio` e `fim` | Não | Primeiro e último dia no ar. Fora do período a marca some sozinha |

Um item com erro (sem nome, `id` estranho, link sem `https`) é ignorado; o resto do arquivo
continua valendo.

## Relatório para o patrocinador

No app, com a sua conta de Admin: **Mural › Admin › Patrocínio**. Para cada marca aparecem as
exibições e os toques de hoje, dos últimos 7 dias, dos últimos 30 e do total. O botão **Copiar
relatório** monta o texto para você mandar.

- **Exibição:** a marca apareceu numa abertura do app (conta uma vez por abertura).
- **Toque:** alguém tocou na marca e foi para o link.

O servidor guarda só o total por marca e por dia. Não registra quem viu.

Além disso, o link sai marcado com `utm_source=controle_de_freelas`, `utm_medium=abertura` (ou
`apoio`) e `utm_campaign=<id>`. Quem usa Google Analytics ou parecido vê as visitas do app
separadas, sem depender do nosso relatório.

## O que oferecer na conversa

- **Segmentação:** a marca fala só com a área dela. É o argumento mais forte para marcas de nicho.
- **Exclusividade por área:** você decide publicar um único oferecimento de nicho por área. O
  app não impede dois; é um combinado comercial.
- **Pacote:** oferecimento + post patrocinado no Mural no mesmo período.
- **Cota de fundador:** preço menor para os primeiros, em troca de um período mais longo.
- **Prova de resultado:** o relatório e as visitas marcadas.

Valores e números de audiência ficam fora do site de propósito: a página "Anuncie" leva para
uma conversa no WhatsApp.

## Por que sem rede de anúncios

Rede de anúncios (AdSense, AdMob) deixaria o app mais lento para abrir, mostraria propaganda
de fora do setor, exigiria um aviso de consentimento de rastreamento e, com poucos usuários,
renderia centavos. O patrocínio direto é mais leve, combina com a ideia de cada área ver só o
que é dela e vale mais por contrato.
