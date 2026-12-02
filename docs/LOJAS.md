# Publicar nas lojas (Android e iPhone)

O app das lojas é o mesmo app do site, empacotado com o Capacitor. O projeto Android já está
na pasta `android/`. **Nada disto foi testado num aparelho de verdade**: o projeto foi gerado e
configurado, mas a primeira compilação e o teste no celular precisam ser feitos no seu computador.

## O que muda no app instalado

| No navegador | No app das lojas |
|---|---|
| Lembretes só ao abrir o app | Lembretes agendados no aparelho: tocam com o app fechado (véspera do freela às 18h; às 9h o dia do freela, do vencimento, da entrega e do DAS) |
| "Baixar" salva o arquivo | PDF, backup e textos saem pelo compartilhar do celular |
| Tudo vem do site | O app fica no aparelho; Mural, patrocinadores, servidor das contas e páginas de termos continuam vindo de `pulodogatoead.com.br/app/` |

## Android: do código ao Google Play

Precisa do [Android Studio](https://developer.android.com/studio) instalado.

```bash
npm install
npm run build:nativo      # monta o app e copia para android/
npx cap open android      # abre o projeto no Android Studio
```

1. **Testar no celular.** No Android Studio, ligue o aparelho por USB (com a depuração USB ativada) e toque em ▶.
2. **Versão.** A cada envio à loja, aumente `versionCode` (número inteiro) e `versionName` em `android/app/build.gradle`.
3. **Gerar o pacote.** Build › Generate Signed App Bundle › Android App Bundle. Na primeira vez, crie a chave de assinatura (keystore). **Guarde o arquivo e as senhas**: sem eles não dá para atualizar o app depois.
4. **Enviar.** No Google Play Console, crie o app "Controle & Freela", envie o `.aab` para o teste interno e preencha a ficha da loja.

Na ficha da loja o Google pede: política de privacidade (`https://pulodogatoead.com.br/app/politica-privacidade.html`),
declaração de segurança de dados (o que a política descreve na seção 1), classificação etária e
capturas de tela. O ícone e a tela de lançamento já estão com a marca Pulo do Gato EAD.

## O que falta para o app das lojas ficar completo

### 1. Login do Google dentro do app (obrigatório para conta, Drive e Agenda)

O Google não permite o login pela janela do navegador dentro de um app instalado. No app das
lojas, portanto, **entrar na conta do Mural, o backup no Drive e a sincronização com a Agenda
ainda não funcionam**; agenda, finanças, invoices e lembretes funcionam normalmente.

Para ligar o login nativo:

1. No Google Cloud Console (projeto do app) › Credenciais, crie um **ID do cliente OAuth do tipo Android**
   com o pacote `br.com.pulodogatoead.controlefreelas` e a impressão digital SHA-1 da chave de assinatura
   (a do passo 3 acima; o Play Console também mostra a SHA-1 da chave de assinatura do app).
2. Me avise quando tiver o ID: eu ligo o plugin de login nativo e troco o fluxo do app para usá-lo.

### 2. Nome na tela de login do Google

Em Google Cloud Console › APIs e serviços › Tela de permissão OAuth, troque o nome do app para
"Controle & Freela" e o logo para o olho de gato (`public/icons/icon-512.png`). O Google pode
pedir nova verificação da marca.

### 3. Notificações enviadas pelo servidor (push)

Os lembretes do próprio usuário já tocam com o app fechado, sem servidor. O que **não** existe é
aviso disparado por outra pessoa com o app fechado (convite de trabalho, comentário, pedido de
contato): hoje eles aparecem no sino quando o app é aberto. Para isso é preciso um projeto no
Firebase (gratuito) e o arquivo `google-services.json` dele.

### 4. iPhone

Precisa de um Mac com Xcode e da conta de desenvolvedor da Apple ativa.

```bash
npx cap add ios
npm run build:nativo
npx cap open ios
```

O ícone e a tela de lançamento do iPhone ainda precisam ser gerados no Xcode a partir de
`public/icons/icon-512.png`. O login do Google também precisa de um ID do cliente do tipo iOS.

## Pagamento dentro do app (fase 5)

Hoje o pagamento entre contratante e freela é feito **por fora**: o freela envia a cobrança com
PIX copia e cola, o contratante paga no banco e avisa, e o freela confirma. Não há taxa nem
intermediário.

Receber e repassar dinheiro pelo app (com taxa por transação) depende de decisões e cadastros que
só você pode fazer: escolher o provedor de pagamento (por exemplo Mercado Pago, Asaas ou Pagar.me),
abrir a conta de empresa nele, definir a taxa e aceitar as obrigações fiscais e de atendimento que
vêm junto. Com a conta e as chaves do provedor, a integração entra na tela Trabalhos, no lugar do
"Já paguei".
