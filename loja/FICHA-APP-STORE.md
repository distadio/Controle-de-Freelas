# Ficha do app na App Store (iPhone)

Textos e respostas prontos para copiar no App Store Connect. Limites e tamanhos conferidos na ajuda da
Apple em 31/12/2026. O caminho completo, na ordem, está em [docs/LOJAS.md](../docs/LOJAS.md).

Aqui não se cita outra loja nem outro sistema de celular: a Apple recusa.

## Criar o app

| Campo | Valor |
|---|---|
| Plataforma | iOS |
| Nome (até 30) | Controle & Freela |
| Idioma principal | Português (Brasil) |
| ID do pacote | `br.com.pulodogatoead.controlefreelas` |
| SKU (código só seu) | `controle-e-freela` |
| Acesso de usuários | Acesso total |

Na loja aparece como vendedor o **seu nome**, porque a conta de desenvolvedor é de pessoa física.

## Textos

**Subtítulo (até 30)**

Agenda, cachê e cobrança

**Texto promocional (até 170; pode mudar sem nova versão)**

Seus freelas, cachês e cobranças num lugar só, e as vagas da sua área no Mural. Funciona sem conta e sem internet.

**Palavras-chave (até 100 bytes; esta lista usa os 100, então para pôr uma tire outra)**

freelancer,show,evento,diaria,mei,pix,fatura,recibo,tecnico,som,luz,musico,produtor,caixa,palco,vaga

**Descrição**

O Controle & Freela é o caderno de quem vive de freela em shows, eventos, teatro e audiovisual: técnicos de som, luz e vídeo, produtores, músicos, fotógrafos e equipes de apoio.

AGENDA E CACHÊS
• Calendário do mês com cada freela: pago, pendente ou atrasado.
• Total do mês, quanto falta receber e quem está devendo.
• Controle do limite do MEI no mês e no ano.
• Trabalhos com prazo de entrega (edição, mixagem) e freelas com substituto.

COBRANÇA SEM CONSTRANGIMENTO
• Invoice em PDF com seus dados, seu logo e PIX com QR Code.
• Ficha de cada contratante: quanto já pagou e quanto deve.

MEU CAIXA
• Custos fixos, gastos do mês e saldo.
• Quanto você precisa fazer no mês para fechar as contas.

MURAL DO FREELA
• Vagas, freelas, cursos e workshops da sua área.
• Perfil profissional com suas funções e avaliações.

PARA QUEM CONTRATA
• Monte a equipe do evento por função, convide seus contatos e acompanhe custos e confirmações.

SEUS DADOS SÃO SEUS
• Agenda, cachês, invoices e caixa ficam no seu iPhone e funcionam sem conta e sem internet.
• Cópia de segurança opcional no seu Google Drive e na sua Google Agenda.
• Lembretes de freela, vencimento, entrega e DAS, mesmo com o app fechado.

Feito pela Pulo do Gato EAD.

**Novidades desta versão:** a primeira versão não pede.

| Campo | Valor |
|---|---|
| URL de suporte (obrigatória, com contato) | https://pulodogatoead.com.br/app/suporte.html |
| URL de marketing (opcional) | https://pulodogatoead.com.br/app |
| URL da política de privacidade | https://pulodogatoead.com.br/app/politica-privacidade.html |
| Copyright | 2026 Pulo do Gato EAD |

A página de suporte só abre depois que esta versão do site for publicada.

## Capturas de tela

| Tamanho | Pasta | Precisa? |
|---|---|---|
| iPhone médio, 1206 × 2622 | `loja/capturas-iphone/1206x2622/` | **Sim** (o tamanho exigido hoje) |
| iPhone grande, 1320 × 2868 | `loja/capturas-iphone/1320x2868/` | Recomendado; sem ele a Apple amplia as outras |

Seis em cada, na ordem do número. São telas do app no simulador, com pessoas, marcas e valores inventados.
O app é só para iPhone, então a Apple não pede capturas de iPad.

A partir de abril de 2027 ela também vai exigir capturas do iPhone Duo (o dobrável) de apps feitos com o
Xcode atual.

## Categoria, preço e países

| Campo | Resposta |
|---|---|
| Categoria principal | Produtividade |
| Categoria secundária | Finanças |
| Preço | Gratuito |
| Compras dentro do app | Nenhuma |
| Países | Só o Brasil na primeira publicação |
| Regra da União Europeia (comerciante) | Fica para quando o app for para lá |
| Conteúdo de terceiros | Sim: posts de usuários e marcas patrocinadoras, enviados por eles |

## Classificação etária

| Pergunta | Resposta | Por quê |
|---|---|---|
| Controles dos pais / verificação de idade | Não | |
| Acesso irrestrito à internet | Não | Links abrem no Safari |
| Conteúdo gerado por usuários | **Sim** | Mural, comentários e avaliações |
| Rede social | **Sim** | O Mural é uma lista de posts com comentários |
| Rede social bloqueada para menores de 13 | Não | |
| Mensagens e chat | **Sim** | A definição da Apple inclui publicar em público |
| Localização compartilhada | Não | Só cidade e estado, digitados |
| Publicidade | **Sim** | Marcas patrocinadoras na abertura |
| Violência, sexo, linguagem imprópria, drogas, terror, apostas, sorteios, saúde, namoro | Não / Nenhum | |

O resultado esperado é 13+. A ficha aceita uma idade maior. Como a política de privacidade diz que o app não
é para menores de 18 anos, a sugestão é subir para **18+**.

## Privacidade do app

**Coleta dados?** Sim. **Usa para rastrear?** Não, em nenhum.

Estas respostas são as mesmas do arquivo `ios/App/App/PrivacyInfo.xcprivacy`, que vai dentro do app. Mudou
uma, mude a outra. Quem declara é você: leia antes de enviar.

| Tipo na Apple | O que é no app | Ligado à pessoa? | Para quê |
|---|---|---|---|
| Nome | Nome da conta e do perfil | Sim | Funcionalidade do app |
| Endereço de e-mail | E-mail do Google ou da Apple (pode ser oculto) | Sim | Funcionalidade do app |
| Número de telefone | WhatsApp do perfil e dos posts | Sim | Funcionalidade do app |
| Outras informações de contato | LinkedIn e Instagram | Sim | Funcionalidade do app |
| Localização aproximada | Cidade e estado digitados; não usa o GPS | Sim | Funcionalidade do app |
| Informações de pagamento | Código PIX enviado na cobrança de um trabalho | Sim | Funcionalidade do app |
| Outras informações financeiras | Valor combinado nos trabalhos e eventos | Sim | Funcionalidade do app |
| E-mails ou mensagens de texto | Mensagem do interesse, do convite e da cobrança | Sim | Funcionalidade do app |
| Fotos ou vídeos | Foto da conta Google | Sim | Funcionalidade do app |
| Contatos | Conexões da Rede e pessoas anotadas na equipe; não lê a agenda do iPhone | Sim | Funcionalidade do app |
| Outro conteúdo do usuário | Posts, comentários, avaliações, eventos e denúncias | Sim | Funcionalidade do app |
| ID do usuário | Código da conta | Sim | Funcionalidade do app |
| Interação com o produto | Total de aberturas de posts | **Não** | Análise |
| Dados de publicidade | Total de exibições e toques nas marcas | **Não** | Publicidade ou marketing do desenvolvedor |

Ficam fora da declaração a agenda, os cachês, as invoices e o caixa: não saem do iPhone. A cópia no Google
Drive é a própria pessoa que manda para a conta dela.

## Criptografia

O app já declara que só usa a criptografia comum da internet (`ITSAppUsesNonExemptEncryption` = não). A
pergunta não deve aparecer; se aparecer, a resposta é "nenhum dos algoritmos mencionados".

## Informações para a análise

- **Login necessário?** Marque **Sim** e digite o e-mail e a senha de uma conta Google só de teste, direto no
  App Store Connect. **Nunca neste arquivo, que é público.** Pode ser a mesma do Google Play. Entre nela uma
  vez antes, preencha o perfil e deixe sem verificação em duas etapas.
- **Contato:** seu nome, telefone com +55 e e-mail.

**Notas para o revisor (em inglês, até 4.000 caracteres)**

```
Controle & Freela is a notebook for freelancers who work in live events in Brazil (sound, lighting, video, stage crew, musicians). The interface is in Brazilian Portuguese.

NO ACCOUNT NEEDED FOR THE MAIN FEATURES
Calendar, fees, PDF invoices, cash flow, reminders, local backup and reading the job board work without signing in and offline. Tap ENTRAR, accept the terms (Aceito) and use the yellow + button for the menu.

ACCOUNT (optional)
Needed only to post, comment, connect with people, agree on jobs and build event crews. Menu + > Meu perfil. Sign in with Apple and Google are both offered. Google is also used, only if the person wants it, to save a backup to their own Google Drive and to add jobs to their own Google Calendar. That is why the test account below is a Google account.

DELETE THE ACCOUNT
Menu + > Meu perfil > Excluir minha conta. It deletes the data from our server right away and revokes the Sign in with Apple token.

USER-GENERATED CONTENT
Posts from regular users are reviewed by our team before they go live. Every post, comment and profile has report (Denunciar) and block (Bloquear) actions. Reported content is hidden automatically after three reports, and we can remove content and block accounts. Contact: contato@pulodogatoead.com.br

PAYMENTS
The app sells nothing and has no in-app purchases. Freelancers are paid by their clients for real-world services, outside the app. The app only prints a PIX code (the Brazilian bank transfer system) on the invoice or shows it to the client. We do not process or hold money and take no fee.

SPONSORS
Brands may appear on the opening screen. There is no ad network, no tracking and no advertising identifier.

NATIVE FEATURES
Local notifications that fire with the app closed, Sign in with Apple, PDF preview and share sheet, file import and export, offline use.

"MEI" is the Brazilian tax status for individual entrepreneurs; the app helps track its yearly income limit.
```
