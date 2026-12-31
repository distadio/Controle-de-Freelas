# Publicar nas lojas (Android e iPhone)

O app das lojas é o mesmo app do site, empacotado com o Capacitor. O projeto Android fica na
pasta `android/`.

**Situação (28/12/2026):** a versão 1.0.0 está no **teste interno** da Play Store (Android 16 / API 36 como
alvo, mínimo Android 7, exigido pela Proteção Automática do Google Play). As telas do menu foram percorridas
num emulador Android 15, no tamanho do Galaxy S25 Ultra e nos do Samsung DeX, e a versão de teste foi
instalada num S25 Ultra (Android 16). **Faltam:** o login do Google no aparelho, o DeX num monitor de
verdade, a ficha da loja e o teste fechado.

## O que muda no app instalado

| No navegador | No app das lojas |
|---|---|
| Lembretes só ao abrir o app | Lembretes agendados no aparelho: tocam com o app fechado (véspera do freela às 18h; às 9h o dia do freela, do vencimento, da entrega e do DAS) |
| "Baixar" salva o arquivo | PDF, planilhas, backup e textos saem pelo compartilhar do celular |
| "Exportar PDF" do relatório abre a tela de imprimir do navegador | Abre a tela de imprimir do Android, que também salva em PDF (dentro do app, a do navegador não existe) |
| Login do Google numa janela do navegador | Login com a conta Google do próprio aparelho, renovado sozinho |
| "Ver PDF" abre outra aba | O PDF abre no leitor do celular |
| No computador, o app fica num quadro do tamanho de um celular | No Samsung DeX e em tablets o app ocupa a janela: calendário à esquerda, freelas do mês à direita (a partir de 900 px de largura) |
| Tudo vem do site | O app fica no aparelho; Mural, patrocinadores, servidor das contas e páginas de termos continuam vindo de `pulodogatoead.com.br/app/` |

O mesmo pacote serve para o celular, o tablet e o Samsung DeX: não há versão separada na loja. O layout largo
usa as variantes `amplo:` e `dex:` do `tailwind.config.js`, que só valem no app instalado.

## Android: passo a passo da publicação

### 1. A chave de assinatura (upload key)

O pacote enviado à loja é assinado com uma chave sua: o arquivo `.jks` e a senha dele.
**Guarde os dois fora do repositório** (eles nunca entram no git: `android/.gitignore` barra).
Se perder, dá para pedir uma nova ao suporte do Google Play, porque a loja usa a "Assinatura de
apps do Google Play"; mas é um processo de dias.

Para compilar, a chave pode estar:

- em `android/keystore.properties` (com o `.jks` em `android/`):
  ```
  storeFile=controle-freela-upload.jks
  storePassword=...
  keyAlias=upload
  keyPassword=...
  ```
- ou nas variáveis `CF_KEYSTORE_ARQUIVO`, `CF_KEYSTORE_SENHA`, `CF_KEYSTORE_APELIDO` (é o que o GitHub usa).

### 2. Criar o app no Play Console e enviar para o teste interno

1. Play Console › Criar app › "Controle & Freela", português (Brasil), app, gratuito.
2. Teste › **Teste interno** › Criar versão › aceite a "Assinatura de apps do Google Play" › envie o `app-release.aab`.
3. Adicione seu e-mail na lista de testadores e abra o link de participação no celular para instalar.
4. Preencha a ficha da loja com `loja/FICHA-DA-LOJA.md` (textos, imagens, classificação, segurança dos dados).

### 3. Ligar o login do Google (obrigatório para conta, Drive e Agenda)

O app já tem o login nativo; falta só o Google reconhecer o app. Isso é feito por **impressão
digital da assinatura**, no mesmo projeto do Google Cloud do site (o do ID `542665329030-...`):

1. Play Console › Protegido com o Google Play › **Assinatura de apps** › "Copiar todas as impressões digitais
   do certificado" › **SHA-1**. São três: a chave atual, a anterior e a pós-quântica; o Google usa uma ou outra
   conforme a versão do Android.
2. Google Cloud Console › APIs e serviços › Credenciais › Criar credenciais › **ID do cliente OAuth › Android**:
   pacote `br.com.pulodogatoead.controlefreelas` e a SHA-1. Crie **um ID para cada SHA-1** (feito em 28/12/2026:
   "Controle & Freela (Play Store)", "(Play Store 2)" e "(Play Store 3)").
3. (Opcional, para instalar o APK direto no celular, sem a loja) crie outro ID do tipo Android com a
   SHA-1 da chave de upload.

Não é preciso mexer no código nem gerar outro pacote: o servidor das contas aceita qualquer ID de
cliente desse mesmo projeto do Google. Sem esse passo, "Entrar com Google" falha dentro do app
instalado; agenda, finanças, invoices, caixa e lembretes funcionam normalmente.

### 4. Do teste interno para a produção

Contas de desenvolvedor pessoais criadas depois de novembro de 2023 precisam antes de um **teste
fechado com pelo menos 12 testadores por 14 dias** (o Play Console avisa se for o seu caso).
Depois: Produção › Criar versão › promover a versão testada.

### Gerar uma nova versão

A cada envio à loja, aumente `versionCode` (número inteiro) e `versionName` em `android/app/build.gradle`.

- **Pelo GitHub (sem instalar nada):** aba Actions › "Gerar app Android (Play Store)" › Run workflow;
  o `.aab` fica nos artefatos da execução. Precisa dos segredos `ANDROID_KEYSTORE_BASE64`
  (o `.jks` em base64), `ANDROID_KEYSTORE_SENHA` e `ANDROID_KEYSTORE_APELIDO` em
  Settings › Secrets and variables › Actions.
- **No computador** (com o [Android Studio](https://developer.android.com/studio), ou o SDK e o Java 21):
  ```bash
  npm install
  npm run build:nativo                  # monta o app e copia para android/
  cd android && ./gradlew bundleRelease # gera app/build/outputs/bundle/release/app-release.aab
  ```
  `npx cap open android` abre o projeto no Android Studio para rodar no celular por USB.

## O que falta para o app das lojas ficar completo

### 1. Nome na tela de login do Google

Em Google Cloud Console › APIs e serviços › Tela de permissão OAuth, troque o nome do app para
"Controle & Freela" e o logo para o olho de gato (`public/icons/icon-512.png`). O Google pode
pedir nova verificação da marca.

### 2. Notificações enviadas pelo servidor (push)

Os lembretes do próprio usuário já tocam com o app fechado, sem servidor. O que **não** existe é
aviso disparado por outra pessoa com o app fechado (convite de trabalho, comentário, pedido de
contato): hoje eles aparecem no sino quando o app é aberto. Para isso é preciso um projeto no
Firebase (gratuito) e o arquivo `google-services.json` dele.

### 3. iPhone

Precisa de um Mac com Xcode e da conta de desenvolvedor da Apple ativa.

```bash
npx cap add ios
npm run build:nativo
npx cap open ios
```

O ícone e a tela de lançamento do iPhone ainda precisam ser gerados no Xcode a partir de
`public/icons/icon-512.png`. O login do Google também precisa de um ID do cliente do tipo iOS (o plugin de login nativo já está no projeto).

## Avisos do Play Console que enganam

- **"Este nome de pacote já está em uso" para qualquer nome:** aparece enquanto a conta de desenvolvedor tem
  verificações pendentes (aparelho Android e telefone). Concluídas, o mesmo nome fica disponível.
- **"A Proteção Automática requer uma versão mínima do SDK de 24":** o mínimo do app já é esse
  (`minSdkVersion` em `android/variables.gradle`); não baixe.

## Pagamento dentro do app (fase 5)

Hoje o pagamento entre contratante e freela é feito **por fora**: o freela envia a cobrança com
PIX copia e cola, o contratante paga no banco e avisa, e o freela confirma. Não há taxa nem
intermediário.

Receber e repassar dinheiro pelo app (com taxa por transação) depende de decisões e cadastros que
só você pode fazer: escolher o provedor de pagamento (por exemplo Mercado Pago, Asaas ou Pagar.me),
abrir a conta de empresa nele, definir a taxa e aceitar as obrigações fiscais e de atendimento que
vêm junto. Com a conta e as chaves do provedor, a integração entra na tela Trabalhos, no lugar do
"Já paguei".
