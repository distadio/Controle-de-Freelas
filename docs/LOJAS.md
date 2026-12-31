# Publicar nas lojas (Android e iPhone)

O app das lojas é o mesmo app do site, empacotado com o Capacitor. O projeto Android fica na
pasta `android/` e o do iPhone na pasta `ios/`.

**Situação do iPhone (31/12/2026):** o app compila no Xcode 27.3 e as telas foram percorridas no simulador.
O app está registrado na Apple e o arquivo da loja já saiu assinado num teste (1.0.2, compilação 3), mas nenhum
arquivo foi enviado. Faltam os passos que só o dono da conta faz: ver [iPhone](#iphone-passo-a-passo).

**Situação do Android (28/12/2026):** a versão 1.0.0 está no **teste interno** da Play Store (Android 16 / API 36 como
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
  npm run build:nativo                  # monta o app e copia para android/ e ios/
  cd android && ./gradlew bundleRelease # gera app/build/outputs/bundle/release/app-release.aab
  ```
  `npx cap open android` abre o projeto no Android Studio para rodar no celular por USB.

## iPhone: passo a passo

O projeto está pronto em `ios/`. Os textos, as respostas e as imagens da loja estão em
[loja/FICHA-APP-STORE.md](../loja/FICHA-APP-STORE.md). Faça nesta ordem.

### 1. Entrar com a conta de desenvolvedor no Xcode (feito em 31/12/2026)

Fica aqui para repetir em outro computador.

1. Xcode › Ajustes › **Contas** › **+** › Conta Apple. Entre com a conta de desenvolvedor nova.
2. Abra `ios/App/App.xcodeproj`, clique em **App** na coluna da esquerda, depois em **Signing & Capabilities**.
3. Em **Team**, escolha a equipe da conta nova (a paga; não a que diz "Personal Team"). Deixe "Automatically manage signing"
   marcado: o Xcode cria sozinho o certificado e o cadastro do app na Apple, já com o "Entrar com a Apple".

### 2. Criar o ID do Google para o iPhone (feito em 31/12/2026)

O ID "Controle & Freela (iPhone)" já está em `ios/google.xcconfig`. No simulador, a tela de login do Google abre com ele.

Sem ele o app esconde o login do Google, o backup no Drive e a Google Agenda. O resto funciona.

1. [Google Cloud](https://console.cloud.google.com/apis/credentials) › no topo, o mesmo projeto do site (o dos IDs
   que começam com `542665329030-`).
2. Criar credenciais › **ID do cliente OAuth** › tipo **iOS**.
3. Nome: "Controle & Freela (iPhone)". ID do pacote: `br.com.pulodogatoead.controlefreelas`. O resto fica vazio.
4. Copie o ID criado, tire o final `.apps.googleusercontent.com` e cole em `ios/google.xcconfig`:
   ```
   GOOGLE_IOS_ID = 542665329030-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```

Esse ID não é segredo: ele vai dentro do app. O servidor das contas já aceita qualquer ID desse projeto.

### 3. Criar a chave do "Entrar com a Apple" (feito em 31/12/2026)

A chave "Controle e Freela login" e o `apple-equipe.txt` já estão em `dados-controle-freelas/`, na Hostinger.
Os passos ficam para o caso de precisar trocar a chave.

A Apple exige esse login em app que oferece o do Google. A chave serve para desfazer a ligação quando a pessoa
exclui a conta, outra exigência.

1. [Conta de desenvolvedor](https://developer.apple.com/account/resources/authkeys/list) › **Keys** › **+**.
2. Nome: "Controle e Freela login". Marque **Sign in with Apple** › **Configure** › escolha o app
   `br.com.pulodogatoead.controlefreelas` (na lista, "XC br com pulodogatoead controlefreelas") › Save › Continue › Register.
3. **Download**. O arquivo `AuthKey_XXXXXXXXXX.p8` só pode ser baixado uma vez: guarde uma cópia fora do
   repositório e não mude o nome dele.
4. Crie um arquivo de texto `apple-equipe.txt` só com o **Team ID** (em Membership details, na mesma conta).
5. No Gerenciador de Arquivos da Hostinger, ponha os dois em `dados-controle-freelas/`, a pasta que fica uma
   acima de `public_html`.

### 4. Publicar o servidor e o site

O botão da Apple, a página de suporte e a política nova dependem da versão do site que está no ramo do iPhone.
Juntar esse ramo à `main` publica tudo sozinho. Depois, abra
`https://pulodogatoead.com.br/app/api/index.php?r=estado`: tem de aparecer `"apple": true`. Enquanto
aparecer `false`, o app não mostra o botão da Apple.

### 5. Criar o app e enviar para o TestFlight

1. [App Store Connect](https://appstoreconnect.apple.com) › Apps › **+** › Novo app, com os dados da ficha.
2. Monte e envie:
   ```bash
   npm install
   npm run build:nativo
   npx cap open ios
   ```
   No Xcode: em cima, escolha "Any iOS Device" › Product › **Archive** › Distribute App › **App Store Connect**.
3. App Store Connect › TestFlight › Teste interno: adicione a sua Conta Apple e instale pelo app TestFlight. O
   teste interno não passa pela análise da Apple.
4. No iPhone, confira o que o simulador não mostra: entrar com a Apple e com o Google, backup no Drive, Google
   Agenda, excluir a conta e um lembrete tocando.
5. Só depois preencha a ficha e envie para análise.

A cada envio, aumente o número em **Build** (e a **Version**, quando mudar) em App › General. Hoje são os mesmos
do Android: 1.0.2 (3).

### O que é diferente no iPhone

| Assunto | Como ficou |
|---|---|
| Aparelhos | Só iPhone, com iOS 15 ou mais novo. No iPad ele abre em tamanho de iPhone. Para virar app de iPad, é `TARGETED_DEVICE_FAMILY` no projeto |
| Login | "Continuar com a Apple" e "Continuar com o Google". Drive e Agenda são só do Google, e o app explica isso a quem entra pela Apple |
| Patrocínio | As marcas aparecem. Os convites para anunciar ("Sua marca aqui", "Anuncie") não: a Apple exige que esse tipo de venda passe pelo sistema de pagamento dela |
| Relatório e planilhas | O relatório vira um PDF no visualizador do iPhone; as planilhas saem pelo compartilhar |
| Análise com IA | Desligada, como nos outros. Para ligar no iPhone, a Apple exige avisar e pedir permissão antes |

### Para quem mexe no código

- As dependências do iPhone usam o Swift Package Manager; não há CocoaPods.
- `src/services/nativoService.ts` tem o `ehIphone()`: tudo que muda no iPhone passa por ele. Site e Android seguem iguais.
- O pacote de login do Android traz junto o código do Facebook, com rastreamento. No iPhone ele fica de fora
  (`includePlugins` em `capacitor.config.ts`) e o login é o `ios/App/App/LoginNativoPlugin.swift`.
- A biblioteca do Google para navegador não aceita o endereço interno do iPhone; `src/services/gapiIphone.ts` fala direto com o Drive e a Agenda.
- O ícone e a imagem da abertura saem de `loja/icone/olho.png`. Trocou a arte, rode `swift scripts/gerar-icones-ios.swift`.
- Ao mudar o que o servidor guarda, atualize `ios/App/App/PrivacyInfo.xcprivacy` e a tabela da ficha.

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
