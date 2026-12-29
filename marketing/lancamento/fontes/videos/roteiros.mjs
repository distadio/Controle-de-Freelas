// Gera ROTEIROS.md a partir das definições dos vídeos (tempos reais de cada cena) + textos de direção.
import fs from 'node:fs';
import { VIDEOS } from './videos.mjs';

const GRAVACAO = {
  abertura: 'Abertura do app, toque em ENTRAR, calendário do mês e lista de freelas',
  'novo-freela': 'Menu +, Inserir Novo Freela, descrição, valor, data e contratante; salvar',
  'dar-baixa': 'Toque no freela atrasado, Marcar como Pago; o rodapé "A receber" atualiza',
  invoice: 'Invoices › Nova invoice: contratante, vencimento, PIX e o PDF pronto',
  caixa: 'Meu caixa: saldo do mês, quanto preciso fazer, custos fixos, próximos meses',
  contratantes: 'Contratantes: quem deve por mês e a ficha de um contratante',
  mural: 'Mural do Freela: posts da área de atuação, rolagem',
  semana: 'Minha semana: os próximos 7 dias, dia a dia',
  mei: 'Aviso do MEI ao entrar no app e a barra do limite no rodapé',
  dashboard: 'Dashboard: faturamento, quem te deve, mês a mês, receita por contratante, insights',
  escuro: 'Toque na lua do cabeçalho: modo escuro',
};

const DIRECAO = {
  '01-teaser-lancamento': {
    objetivo: 'Anunciar o lançamento e mostrar, em 24 segundos, tudo o que o app resolve. É o vídeo fixado do perfil.',
    onde: 'Reels (fixar no perfil), Stories e Status do WhatsApp no dia do lançamento.',
    audio: 'Trilha instrumental com batida marcada (90 a 110 BPM), estilo "tech/produto". Cortes a cada 2 s: escolha no Instagram um áudio em que a batida caia nas trocas de cena.',
    locucao: ['Seu cachê não mora no WhatsApp.', 'Chegou o Controle & Freela.', 'Seu mês inteiro numa tela.', 'Quem pagou, quem deve, quem atrasou.', 'Cobrança em PDF, com PIX.', 'Quanto falta pra fechar o mês.', 'Vagas e cursos da sua área.', 'E o seu ano em números.', 'Controle & Freela. De graça. Link na bio.'],
    legenda: 'Seu cachê não mora no WhatsApp. 👁️\n\nChegou o Controle & Freela: o app de quem vive de freela em shows, eventos, teatro e audiovisual.\n\n🗓️ Agenda do mês com cada freela: pago, pendente ou atrasado\n🧾 Cobrança em PDF com PIX copia e cola\n💰 Meu caixa: quanto falta pra fechar o mês\n📊 MEI sob controle, sem susto\n📣 Mural com vagas, freelas e cursos da sua área\n\nÉ grátis e os seus dados ficam no seu aparelho.\n\n👉 Link na bio. Marca aqui quem vive de cachê.',
  },
  '02-reel-agenda-e-caches': {
    objetivo: 'Mostrar o uso do dia a dia: lançar um freela e dar baixa quando o cachê entra.',
    onde: 'Reels e Stories. Bom para o 2º dia de campanha.',
    audio: 'Trilha leve e ritmada. Se gravar locução, deixe a música em 15% do volume.',
    locucao: ['Quanto você tem pra receber este mês?', 'No Controle & Freela, lançar um freela leva segundos: toque no mais, coloque descrição, valor e data, e pronto. Já está na agenda.', 'Recebeu? Abra o freela e marque como pago. O total a receber atualiza na hora.', 'Controle & Freela. Grátis, link na bio.'],
    legenda: 'Quanto você tem pra receber este mês? 🤔\n\nSe a resposta é "preciso olhar no WhatsApp", esse vídeo é pra você.\n\n1️⃣ Lance o freela em segundos\n2️⃣ Recebeu? Dê baixa num toque\n\nO rodapé mostra o total do mês e o que falta receber, sempre.\n\n👉 Grátis, link na bio.',
  },
  '03-reel-cobranca-com-pix': {
    objetivo: 'Atacar a dor de cobrar: mostrar a invoice em PDF com PIX saindo em três passos.',
    onde: 'Reels e Stories. Forte para compartilhamento ("manda pro contratante").',
    audio: 'Trilha confiante, mais "corporativa". Pode usar um áudio em alta com volume baixo.',
    locucao: ['Cobrar não precisa ser chato.', 'Escolha o contratante: o app já junta tudo o que ele deve.', 'Defina o vencimento. O PIX entra com QR Code no PDF.', 'Pronto: uma invoice com a sua marca, pra enviar na hora.', 'Profissional, e sem climão.'],
    legenda: 'Cobrar não precisa ser chato. 🧾\n\nEm três toques o Controle & Freela monta uma invoice em PDF com:\n✅ seus dados e a sua marca\n✅ os serviços do contratante\n✅ vencimento\n✅ PIX copia e cola com QR Code\n\nVocê envia, e depois dá baixa quando cair.\n\nProfissional e sem climão. 👉 Link na bio.',
  },
  '04-reel-meu-caixa': {
    objetivo: 'Mostrar o lado financeiro: custos fixos, saldo, meta do mês e quem está devendo.',
    onde: 'Reels. Bom para início de mês.',
    audio: 'Trilha calma, de "organização". Ritmo médio.',
    locucao: ['Quantos freelas pagam as suas contas?', 'O Meu caixa soma o que entrou, os custos fixos e os gastos, e mostra quanto você ainda precisa fazer no mês.', 'E em Contratantes você vê quem deve, quanto, e há quanto tempo.', 'Controle & Freela. Grátis, link na bio.'],
    legenda: 'Quantos freelas pagam as suas contas este mês? 💰\n\nO Meu caixa responde:\n• o que entrou dos freelas\n• custos fixos (internet, DAS, aluguel, assinaturas…)\n• gastos avulsos\n• saldo do mês e previsão dos próximos\n\nE na ficha de cada contratante: quanto já pagou, quanto deve e como costuma pagar.\n\n👉 Grátis, link na bio.',
  },
  '05-reel-mural-do-freela': {
    objetivo: 'Apresentar o Mural: oportunidades filtradas pela área de atuação.',
    onde: 'Reels e Stories. Marcar parceiros que publicam vagas e cursos.',
    audio: 'Trilha animada, de "novidade".',
    locucao: ['Vaga, freela e curso da sua área, num lugar só.', 'O Mural do Freela mostra só o que interessa a você: você escolhe a sua área e ele filtra o resto.', 'E a Minha semana deixa a agenda sempre à mão.', 'Controle & Freela. Grátis, link na bio.'],
    legenda: 'Vaga boa não devia depender de sorte. 📣\n\nNo Mural do Freela aparecem vagas, freelas, cursos e workshops filtrados pela SUA área: áudio, iluminação, vídeo, produção, palco e mais.\n\nGostou? "Tenho interesse" e pronto.\n\n🏢 É escola, produtora ou casa de show? Publique no Mural e fale com o público certo.\n\n👉 Link na bio.\n\n(As vagas do vídeo são exemplos de demonstração.)',
  },
  '06-reel-mei-e-dashboard': {
    objetivo: 'Falar com quem é MEI: limite acompanhado sozinho e números do ano.',
    onde: 'Reels. Bom perto do dia 20 (DAS) e em janeiro (declaração anual).',
    audio: 'Trilha sóbria, com um toque de alerta no começo.',
    locucao: ['Você sabe quanto já faturou este ano?', 'O Controle & Freela acompanha o limite do MEI no mês e no ano, e avisa antes de você chegar perto.', 'No Dashboard: faturamento, lucro líquido, quem te deve e de onde vem a sua receita.', 'Tudo calculado sozinho. Grátis, link na bio.'],
    legenda: 'MEI: você sabe quanto já faturou este ano? 📊\n\nO app acompanha o limite no mês e no ano e avisa ANTES de você chegar perto. Tem lembrete do DAS também.\n\nNo Dashboard:\n• faturamento e lucro líquido\n• quem te deve\n• de onde vem a sua receita\n• insights pro seu negócio\n\nTudo calculado sozinho, a partir dos freelas que você lança.\n\n👉 Grátis, link na bio.',
  },
  '07-tour-completo': {
    objetivo: 'Demonstração completa para quem quer ver o app inteiro antes de baixar. Serve de vídeo de vendas e de destaque "O app".',
    onde: 'Reels (até 90 s), destaque "O app", WhatsApp (grupos de técnicos) e site.',
    audio: 'Trilha contínua, sem vocal. Se gravar locução, use as falas abaixo, uma por cena.',
    locucao: ['Tudo o que o Controle & Freela faz, em menos de um minuto.', 'A agenda do mês, com cada freela pago, pendente ou atrasado.', 'Lançar um freela novo leva segundos.', 'Recebeu? Um toque e está baixado.', 'Cobrança em PDF, com PIX.', 'Quem deve, quanto e desde quando.', 'Custos, saldo e a meta do mês.', 'Aviso do MEI antes do limite.', 'O seu ano em números.', 'Os próximos sete dias.', 'Vagas e cursos da sua área.', 'E modo escuro, pra usar no backstage.', 'Seus dados ficam no seu aparelho. Grátis, link na bio.'],
    legenda: 'Tour completo do Controle & Freela em menos de 1 minuto. 👁️\n\n1. Agenda do mês\n2. Novo freela em segundos\n3. Baixa num toque\n4. Invoice em PDF com PIX\n5. Ficha dos contratantes\n6. Meu caixa\n7. Limite do MEI\n8. Dashboard\n9. Minha semana\n10. Mural do Freela\n11. Modo escuro\n\nSeus dados ficam no seu aparelho e funcionam sem internet.\n\n👉 Grátis, link na bio. Salva pra ver com calma.',
  },
  'status-01-vem-ai': {
    objetivo: 'Aquecimento: criar curiosidade antes do lançamento.',
    onde: 'Stories e Status do WhatsApp, 3 dias antes. Use a figurinha de contagem regressiva.',
    audio: 'Som de suspense curto ou sem áudio.',
    locucao: ['Vem aí o app de quem vive de freela.'],
    legenda: 'Vem aí. 👁️ Ative o lembrete.',
  },
  'status-02-chegou': {
    objetivo: 'Anúncio curto do lançamento para Status e Stories.',
    onde: 'Status do WhatsApp e Stories no dia do lançamento, com a figurinha de link.',
    audio: 'Mesmo áudio do teaser.',
    locucao: ['Chegou o Controle & Freela.', 'Seu mês inteiro numa tela.', 'Recebeu? Dê baixa.', 'Grátis, link na bio.'],
    legenda: 'Chegou! Controle & Freela, o app de quem vive de freela. Grátis: link na bio.',
  },
  'status-03-modo-escuro': {
    objetivo: 'Conteúdo leve de recurso: gera identificação com quem trabalha à noite.',
    onde: 'Stories e Status, segunda semana.',
    audio: 'Áudio em alta, tom de humor.',
    locucao: ['Trabalha à noite? Um toque na lua e pronto.'],
    legenda: 'Sem clarão na cara no meio do show. 🌙',
  },
  'status-04-minha-semana': {
    objetivo: 'Conteúdo de rotina para segunda-feira.',
    onde: 'Stories e Status, toda segunda.',
    audio: 'Trilha calma.',
    locucao: ['O que tem pra esta semana? Freelas, entregas e vencimentos, dia a dia.'],
    legenda: 'Segunda-feira é dia de olhar a Minha semana. 🗓️',
  },
};

const fmt = (s) => { const m = Math.floor(s / 60); const r = (s - m * 60).toFixed(1).padStart(4, '0'); return `${m}:${r}`; };
const limpo = (s) => s.replace(/\*/g, '');
let md = `# Roteiros dos vídeos

Todos os vídeos estão prontos em \`videos/\` (1080 × 1920, 30 qps, com a faixa de áudio em silêncio: a trilha você escolhe no Instagram). As tabelas abaixo trazem os tempos reais de cada cena,
para você sincronizar a trilha, gravar a locução ou pedir uma nova versão.

**Como usar a locução:** as falas são sugestões para gravar por cima (voz própria, no celular, em ambiente silencioso) ou para colar
como texto falado no editor do Instagram. Os vídeos funcionam sem locução: todo o conteúdo está escrito na tela.

**Dados de exemplo:** a pessoa (Rafa Monteiro), os contratantes e as vagas que aparecem nas gravações são fictícios.

`;
for (const [id, v] of Object.entries(VIDEOS)) {
  const d = DIRECAO[id];
  const HOOK = v.hook ? (v.hookDur ?? 2.6) : 0;
  let t = HOOK;
  const linhas = [];
  linhas.push(`| 0 | 0:00.0 a ${fmt(HOOK)} | Gancho em texto, fundo de palco | ${v.hook.sel}: **${limpo(v.hook.linhas.join(' '))}** | ${d.locucao[0] || ''} |`);
  v.cenas.forEach((c, i) => {
    const dur = (c.ate - c.de) / (c.rate ?? 1);
    const leg = (c.legendas || []).map(l => `"${l.texto}"`).join(' · ');
    linhas.push(`| ${i + 1} | ${fmt(t)} a ${fmt(t + dur)} | ${GRAVACAO[c.clip]}${(c.rate ?? 1) > 1.05 ? ` (acelerado ${String(c.rate).replace('.', ',')}×)` : ''} | ${c.sobre}: **${limpo(c.titulo)}**${leg ? `<br>Legendas: ${leg}` : ''} | ${d.locucao[i + 1] || ''} |`);
    t += dur;
  });
  const FIM = v.fimDur ?? 3.4;
  linhas.push(`| ${v.cenas.length + 1} | ${fmt(t)} a ${fmt(t + FIM)} | Cartão final: olho, CONTROLE & FREELA, @pulodogatoead | ${limpo(v.fim?.frase ?? '')} · **${v.fim?.cta ?? 'GRÁTIS • LINK NA BIO'}** | ${d.locucao[v.cenas.length + 1] || ''} |`);
  md += `## ${v.nome}

Arquivo: \`videos/${id}.mp4\` · duração ${(t + FIM).toFixed(1).replace('.', ',')} s

- **Objetivo:** ${d.objetivo}
- **Onde publicar:** ${d.onde}
- **Áudio sugerido:** ${d.audio}

| Cena | Tempo | O que aparece (gravação do app) | Texto na tela | Locução sugerida |
|---|---|---|---|---|
${linhas.join('\n')}

**Legenda do post:**

${d.legenda.split('\n').map(l => '> ' + l).join('\n')}

`;
}
fs.writeFileSync(process.argv[2] || 'ROTEIROS.md', md);
console.log('ok', md.length);
