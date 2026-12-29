// Definição de cada vídeo: gancho, cenas (trechos das gravações do app), legendas e zooms.
// de/ate/t são tempos da gravação original (s); rate acelera o trecho.
const FRASE = 'O controle das suas finanças e os freelas da sua área, *num lugar só.*';

export const VIDEOS = {
  // ───────── Teaser de lançamento ─────────
  '01-teaser-lancamento': {
    nome: 'Teaser de lançamento',
    hook: { sel: 'Lançamento', linhas: ['Seu cachê', 'não mora no', '*WhatsApp.*'] }, hookDur: 2.7, titTam: 96,
    cenas: [
      { clip: 'abertura', de: 0.2, ate: 3.3, rate: 1.25, sobre: 'Chegou', titulo: 'O app de quem *vive de freela*' },
      { clip: 'abertura', de: 5.2, ate: 8.6, rate: 1.5, sobre: 'Agenda', titulo: 'Seu mês inteiro *numa tela*' },
      { clip: 'dar-baixa', de: 4.4, ate: 9.6, rate: 2.0, sobre: 'Cachês', titulo: 'Pago, pendente ou *atrasado*', zooms: [{ t: 5.9, dur: 1.2, escala: 1.5, oy: 100, ox: 60 }] },
      { clip: 'invoice', de: 17.3, ate: 23.6, rate: 2.4, sobre: 'Cobrança', titulo: 'Invoice em PDF *com PIX*' },
      { clip: 'caixa', de: 3.9, ate: 9.6, rate: 2.2, sobre: 'Meu caixa', titulo: 'Quanto falta pra *fechar o mês*' },
      { clip: 'mural', de: 4.2, ate: 10.2, rate: 2.3, sobre: 'Mural do Freela', titulo: 'Vagas e cursos *da sua área*' },
      { clip: 'dashboard', de: 4.2, ate: 10.6, rate: 2.5, sobre: 'Dashboard', titulo: 'Seu ano *em números*' },
    ],
    fim: { frase: 'Agenda, cachês, cobrança e MEI de quem trabalha com eventos. *De graça.*', cta: 'GRÁTIS • LINK NA BIO' }, fimDur: 3.8,
  },

  // ───────── Reel 1: agenda e cachês ─────────
  '02-reel-agenda-e-caches': {
    nome: 'Reel - Agenda e cachês',
    hook: { sel: 'Pra quem vive de freela', linhas: ['Quanto você', 'tem pra *receber*', 'este mês?'] },
    cenas: [
      { clip: 'novo-freela', de: 0.3, ate: 16.4, rate: 1.4, sobre: 'Passo 1', titulo: 'Lance o freela em *segundos*',
        legendas: [{ t: 0.7, texto: 'Toque no +', lado: 'dir', y: 1440, dur: 1.5 }, { t: 4.3, texto: 'Descrição, valor e data', lado: 'esq', y: 1330, dur: 2.6 }, { t: 12.9, texto: 'Já está na agenda ✅', lado: 'dir', y: 1360, dur: 2.3 }],
        zooms: [{ t: 13.0, dur: 2.0, escala: 1.5, oy: 100, ox: 30 }] },
      { clip: 'dar-baixa', de: 0.5, ate: 9.8, rate: 1.15, sobre: 'Passo 2', titulo: 'Recebeu? *Dê baixa* num toque',
        legendas: [{ t: 2.9, texto: 'Estava atrasado 🔴', lado: 'esq', y: 1010, dur: 1.7 }, { t: 5.8, texto: 'A receber atualizado 🟢', lado: 'dir', y: 1360, dur: 1.8 }],
        zooms: [{ t: 5.9, dur: 1.3, escala: 1.5, oy: 100, ox: 60 }] },
    ],
    fim: { frase: FRASE },
  },

  // ───────── Reel 2: cobrança com PIX ─────────
  '03-reel-cobranca-com-pix': {
    nome: 'Reel - Cobrança com PIX',
    hook: { sel: 'Cobrança sem constrangimento', linhas: ['Cobrar não', 'precisa ser', '*chato.*'] }, titTam: 96,
    cenas: [
      { clip: 'invoice', de: 5.5, ate: 10.9, rate: 1.3, sobre: 'Passo 1', titulo: 'Escolha o *contratante*',
        legendas: [{ t: 8.3, texto: 'O app junta o que ele deve', lado: 'esq', y: 1330, dur: 1.7 }] },
      { clip: 'invoice', de: 10.9, ate: 17.4, rate: 1.4, sobre: 'Passo 2', titulo: 'Vencimento e *PIX*',
        legendas: [{ t: 13.0, texto: 'PIX com QR Code no PDF', lado: 'dir', y: 1360, dur: 2.2 }] },
      { clip: 'invoice', de: 17.4, ate: 25.2, rate: 1.25, sobre: 'Passo 3', titulo: 'PDF pronto *pra enviar*',
        legendas: [{ t: 19.2, texto: 'Com a sua marca', lado: 'esq', y: 1000, dur: 1.9 }, { t: 22.2, texto: 'Envie e dê baixa depois', lado: 'dir', y: 1360, dur: 2.2 }],
        zooms: [{ t: 18.3, dur: 1.6, escala: 1.25, oy: 30, ox: 50 }] },
    ],
    fim: { frase: 'Fatura em PDF com seus dados e PIX copia e cola. *Profissional e sem climão.*' },
  },

  // ───────── Reel 3: meu caixa e contratantes ─────────
  '04-reel-meu-caixa': {
    nome: 'Reel - Meu caixa',
    hook: { sel: 'Meu caixa', linhas: ['Quantos freelas', 'pagam as suas', '*contas?*'] }, titTam: 96,
    cenas: [
      { clip: 'caixa', de: 3.7, ate: 17.2, rate: 1.3, sobre: 'Meu caixa', titulo: 'Saldo do mês e *quanto falta*',
        legendas: [{ t: 4.6, texto: 'O que entrou e o que saiu', lado: 'esq', y: 1010, dur: 2.0 }, { t: 7.9, texto: 'Quanto preciso fazer 🎯', lado: 'dir', y: 1340, dur: 2.0 }, { t: 11.2, texto: 'Custos fixos e gastos', lado: 'esq', y: 1340, dur: 2.0 }, { t: 14.8, texto: 'Previsão dos próximos meses', lado: 'dir', y: 1340, dur: 1.9 }] },
      { clip: 'contratantes', de: 3.9, ate: 16.5, rate: 1.5, sobre: 'Contratantes', titulo: 'Quem te deve e *há quanto tempo*',
        legendas: [{ t: 6.7, texto: 'Quem deve em cada mês', lado: 'dir', y: 1340, dur: 1.6 }, { t: 11.4, texto: 'Ficha de cada contratante', lado: 'esq', y: 1340, dur: 2.2 }] },
    ],
    fim: { frase: 'Custos, gastos e saldo: saiba quanto precisa fazer pra *fechar o mês.*' },
  },

  // ───────── Reel 4: mural do freela ─────────
  '05-reel-mural-do-freela': {
    nome: 'Reel - Mural do Freela',
    hook: { sel: 'Mural do Freela', linhas: ['Vaga, freela', 'e curso da', '*sua área.*'] }, titTam: 96,
    cenas: [
      { clip: 'mural', de: 1.2, ate: 10.4, rate: 1.0, sobre: 'Mural do Freela', titulo: 'Só o que *interessa a você*',
        legendas: [{ t: 4.3, texto: 'Filtrado pela sua área 🎯', lado: 'esq', y: 1010, dur: 2.0 }, { t: 6.6, texto: 'Vagas, freelas e cursos', lado: 'dir', y: 1340, dur: 1.8 }, { t: 8.6, texto: 'Tenho interesse 👋', lado: 'esq', y: 1340, dur: 1.7 }] },
      { clip: 'semana', de: 2.6, ate: 11.2, rate: 1.5, sobre: 'Minha semana', titulo: 'E a agenda *sempre à mão*' },
    ],
    fim: { frase: 'Cursos, workshops, vagas e freelas filtrados pela *sua área de atuação.*' },
  },

  // ───────── Reel 5: MEI e dashboard ─────────
  '06-reel-mei-e-dashboard': {
    nome: 'Reel - MEI e dashboard',
    hook: { sel: 'Pra quem é MEI', linhas: ['Você sabe', 'quanto já', '*faturou?*'] }, titTam: 96,
    cenas: [
      { clip: 'mei', de: 1.4, ate: 8.2, rate: 1.15, sobre: 'Limite do MEI', titulo: 'O app *avisa antes* do limite',
        legendas: [{ t: 3.4, texto: 'Mês e ano, sempre à vista', lado: 'dir', y: 1340, dur: 2.4 }] },
      { clip: 'dashboard', de: 4.1, ate: 20.0, rate: 1.45, sobre: 'Dashboard', titulo: 'Seu ano *em números*',
        legendas: [{ t: 5.2, texto: 'Faturamento e lucro líquido', lado: 'esq', y: 1010, dur: 2.0 }, { t: 9.2, texto: 'Quem te deve 💰', lado: 'dir', y: 1340, dur: 1.8 }, { t: 13.4, texto: 'De onde vem a sua receita', lado: 'esq', y: 1340, dur: 2.0 }, { t: 17.2, texto: 'Insights pro seu negócio 💡', lado: 'dir', y: 1340, dur: 1.8 }] },
    ],
    fim: { frase: 'Limite do MEI, faturamento e lucro: *tudo calculado sozinho.*' },
  },

  // ───────── Tour completo ─────────
  '07-tour-completo': {
    nome: 'Tour completo',
    hook: { sel: 'Tour completo', linhas: ['Tudo que o', 'app faz em', '*1 minuto*'] }, hookDur: 2.4, titTam: 92,
    cenas: [
      { clip: 'abertura', de: 3.4, ate: 12.4, rate: 1.9, sobre: '1 • Agenda', titulo: 'O mês inteiro: pago, pendente, *atrasado*' },
      { clip: 'novo-freela', de: 0.6, ate: 16.2, rate: 2.9, sobre: '2 • Novo freela', titulo: 'Lançar leva *segundos*' },
      { clip: 'dar-baixa', de: 1.2, ate: 9.6, rate: 1.9, sobre: '3 • Baixa', titulo: 'Recebeu? *Um toque*' },
      { clip: 'invoice', de: 6.0, ate: 25.2, rate: 3.6, sobre: '4 • Cobrança', titulo: 'Invoice em PDF *com PIX*' },
      { clip: 'contratantes', de: 4.0, ate: 16.4, rate: 2.6, sobre: '5 • Contratantes', titulo: 'Quem deve e *quanto*' },
      { clip: 'caixa', de: 3.8, ate: 17.0, rate: 2.9, sobre: '6 • Meu caixa', titulo: 'Custos, saldo e *meta do mês*' },
      { clip: 'mei', de: 1.6, ate: 7.4, rate: 1.6, sobre: '7 • MEI', titulo: 'Aviso *antes do limite*' },
      { clip: 'dashboard', de: 4.2, ate: 19.6, rate: 3.4, sobre: '8 • Dashboard', titulo: 'Seu ano *em números*' },
      { clip: 'semana', de: 2.7, ate: 11.0, rate: 2.2, sobre: '9 • Minha semana', titulo: 'Os próximos *7 dias*' },
      { clip: 'mural', de: 4.0, ate: 10.4, rate: 1.6, sobre: '10 • Mural do Freela', titulo: 'Vagas e cursos *da sua área*' },
      { clip: 'escuro', de: 1.6, ate: 9.6, rate: 2.0, sobre: '11 • Modo escuro', titulo: 'Pra usar *no backstage*' },
    ],
    fim: { frase: 'Seus dados ficam no seu aparelho e funcionam sem internet. *Grátis.*' }, fimDur: 4.0,
  },

  // ───────── Status / Stories curtos ─────────
  'status-01-vem-ai': {
    nome: 'Status - Vem aí',
    hook: { sel: 'Em breve', linhas: ['Vem aí o app', 'de quem vive', '*de freela.*'] }, hookDur: 2.8, titTam: 96,
    cenas: [{ clip: 'abertura', de: 0.1, ate: 2.4, rate: 0.75, sobre: 'Pulo do Gato EAD apresenta', titulo: 'Controle *&* Freela' }],
    fim: { frase: 'Agenda, cachês, cobrança e MEI de quem trabalha com eventos.', cta: 'EM BREVE' }, fimDur: 3.2,
  },
  'status-02-chegou': {
    nome: 'Status - Chegou',
    hook: { sel: 'Lançamento', linhas: ['*Chegou!*', 'Controle', '& Freela'] }, hookDur: 2.2, titTam: 96,
    cenas: [
      { clip: 'abertura', de: 1.6, ate: 8.6, rate: 1.5, sobre: 'Já disponível', titulo: 'Seu mês inteiro *numa tela*' },
      { clip: 'dar-baixa', de: 4.4, ate: 9.6, rate: 1.6, sobre: 'Já disponível', titulo: 'Recebeu? *Dê baixa*' },
    ],
    fim: { frase: FRASE, cta: 'GRÁTIS • LINK NA BIO' }, fimDur: 3.4,
  },
  'status-03-modo-escuro': {
    nome: 'Status - Modo escuro',
    hook: { sel: 'Detalhe que faz diferença', linhas: ['Trabalha', 'à noite?', '*Modo escuro.*'] }, hookDur: 2.3, titTam: 96,
    cenas: [{ clip: 'escuro', de: 1.4, ate: 9.6, rate: 1.25, sobre: 'Modo escuro', titulo: 'Um toque e *pronto* 🌙', legendas: [{ t: 4.3, texto: 'Sem clarão no backstage', lado: 'dir', y: 1340, dur: 2.4 }] }],
    fim: { frase: FRASE }, fimDur: 3.0,
  },
  'status-04-minha-semana': {
    nome: 'Status - Minha semana',
    hook: { sel: 'Segunda-feira', linhas: ['O que tem', 'pra *esta*', '*semana?*'] }, hookDur: 2.3, titTam: 96,
    cenas: [{ clip: 'semana', de: 0.5, ate: 11.2, rate: 1.4, sobre: 'Minha semana', titulo: 'Os próximos *7 dias*, dia a dia', legendas: [{ t: 4.2, texto: 'Freelas, entregas e vencimentos', lado: 'esq', y: 1340, dur: 2.6 }] }],
    fim: { frase: FRASE }, fimDur: 3.0,
  },
};
