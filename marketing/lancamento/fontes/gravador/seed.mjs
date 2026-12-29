// Dados de exemplo (pessoa e empresas fictícias) para as gravações do lançamento.
// "Hoje" nas gravações = sexta, 15 de janeiro de 2027.
const agora = '2027-01-02T10:00:00.000Z';
let n = 0;
const f = (o) => ({
  id: `f${++n}`, tipo_servico: 'show', categoria: 'som', status: 'pendente', declara_mei: true,
  created_at: agora, updated_at: agora, ...o,
});

export const freelas = [
  // Dezembro (histórico para o dashboard)
  f({ descricao: 'Festa de fim de ano - PA', valor: 900, data_evento: '2026-12-05', horario_inicio: '18:00', horario_fim: '02:00', contratante: 'Lume Produções', local: 'Espaço Jardim', status: 'pago', data_pagamento: '2026-12-12', tipo_servico: 'evento_corporativo' }),
  f({ descricao: 'Show Banda Aurora', valor: 1100, data_evento: '2026-12-12', horario_inicio: '16:00', horario_fim: '23:30', contratante: 'Casa Vértice', local: 'Casa Vértice', status: 'pago', data_pagamento: '2026-12-20' }),
  f({ descricao: 'Peça "O Farol" - operação de som', valor: 700, data_evento: '2026-12-18', horario_inicio: '19:00', horario_fim: '22:00', contratante: 'Teatro Aurora', local: 'Teatro Aurora', status: 'pago', data_pagamento: '2026-12-22', tipo_servico: 'teatro' }),
  f({ descricao: 'Réveillon na praia - monitor', valor: 2200, data_evento: '2026-12-31', horario_inicio: '15:00', horario_fim: '03:00', contratante: 'Festival Maré Alta', local: 'Arena da Orla', status: 'pago', data_pagamento: '2027-01-08' }),
  f({ descricao: 'Convenção de vendas', valor: 850, data_evento: '2026-11-14', contratante: 'Lume Produções', status: 'pago', data_pagamento: '2026-11-25', tipo_servico: 'evento_corporativo' }),
  f({ descricao: 'Show Trio Candeia', valor: 950, data_evento: '2026-11-21', contratante: 'Casa Vértice', status: 'pago', data_pagamento: '2026-11-30' }),
  f({ descricao: 'Festival de Primavera', valor: 1800, data_evento: '2026-10-17', contratante: 'Festival Maré Alta', status: 'pago', data_pagamento: '2026-10-30' }),
  f({ descricao: 'Workshop de mixagem ao vivo', valor: 600, data_evento: '2026-10-24', contratante: 'Estúdio Onda', status: 'pago', data_pagamento: '2026-10-26', tipo_servico: 'workshop' }),
  f({ descricao: 'Show de aniversário', valor: 1200, data_evento: '2026-09-19', contratante: 'Casa Vértice', status: 'pago', data_pagamento: '2026-09-28' }),
  f({ descricao: 'Feira de negócios', valor: 1400, data_evento: '2026-09-05', contratante: 'Lume Produções', status: 'pago', data_pagamento: '2026-09-15', tipo_servico: 'evento_corporativo' }),
  // Janeiro de 2027 (mês das gravações)
  f({ descricao: 'Peça "O Farol" - operação de som', valor: 700, data_evento: '2027-01-03', horario_inicio: '19:00', horario_fim: '22:00', contratante: 'Teatro Aurora', local: 'Teatro Aurora', status: 'pago', data_pagamento: '2027-01-06', tipo_servico: 'teatro' }),
  f({ descricao: 'Formatura - técnico de PA', valor: 1300, data_evento: '2027-01-08', horario_inicio: '17:00', horario_fim: '01:00', contratante: 'Lume Produções', local: 'Espaço Jardim', status: 'pago', data_pagamento: '2027-01-12', tipo_servico: 'festa_particular' }),
  f({ descricao: 'Show Banda Aurora - monitor', valor: 1200, data_evento: '2027-01-09', horario_inicio: '16:00', horario_fim: '23:30', contratante: 'Casa Vértice', local: 'Casa Vértice', data_vencimento: '2027-01-13' }),
  f({ descricao: 'Mixagem do EP "Maré"', valor: 1500, data_evento: '2027-01-19', contratante: 'Estúdio Onda', categoria: 'mixagem_masterizacao', tipo_servico: 'studio', declara_mei: false, entrega: { hora: '18:00', entregue: false }, data_vencimento: '2027-01-29' }),
  f({ descricao: 'Convenção anual - operador de som', valor: 1600, data_evento: '2027-01-16', horario_inicio: '07:00', horario_fim: '18:00', contratante: 'Lume Produções', local: 'Centro de Convenções', tipo_servico: 'evento_corporativo', data_vencimento: '2027-01-30', despesas: [{ descricao: 'Estacionamento', valor: 45 }] }),
  f({ descricao: 'Show Trio Candeia', valor: 1000, data_evento: '2027-01-22', horario_inicio: '18:00', horario_fim: '23:00', contratante: 'Casa Vértice', local: 'Casa Vértice', data_vencimento: '2027-02-05', sub: { nome: 'Duda Alves', contato: '', integral: false, valor: 700, pago: false } }),
  f({ descricao: 'Festival Maré Alta - PA', valor: 2800, declara_mei: false, data_evento: '2027-01-29', data_fim: '2027-01-31', horario_inicio: '12:00', horario_fim: '23:59', contratante: 'Festival Maré Alta', local: 'Arena da Orla', data_vencimento: '2027-02-10' }),
];

export const storage = {
  controle_freelas_data_v2: freelas,
  controle_freelas_privacy_policy_accepted: true,
  controle_freelas_perfil_convite: true,
  controle_freelas_aviso_login_lembrado: true,
  controle_freelas_banner_dismissed: '2027-01-15',
  controle_freelas_entregas_dismissed: '2027-01-15',
  controle_freelas_mei_avisos: { '2027-0-warning': true, '2027-0-danger': true, '2026-11-warning': true, '2026-11-danger': true, '2027-1-warning': true },
  controle_freelas_perfil: {
    tipos: ['freela'], nome: 'Rafa Monteiro', cidade: 'São Paulo', uf: 'SP',
    areas: ['audio'], funcoes: { audio: ['Técnico de PA', 'Técnico de monitor', 'Mixagem e masterização'] },
    conteudos: ['cursos', 'workshops', 'vagas', 'freelas', 'novidades'], updated_at: agora,
    drt: '0012345', drt_uf: 'SP', drt_categoria: 'tecnico',
  },
  controle_freelas_prestador: { nome: 'Rafa Monteiro', documento: '', contato: 'rafa@exemplo.com.br' },
  controle_freelas_pix_padrao: { tipo: 'email', chave: 'rafa@exemplo.com.br', nome: 'Rafa Monteiro', cidade: 'Sao Paulo' },
  controle_freelas_marca: { logo: null, cor: '#0f766e' },
  controle_freelas_custos_fixos: [
    { id: 'c1', nome: 'Internet', valor: 120, periodo: 'mensal', dia: 10, inicio: '2026-01', updated_at: agora },
    { id: 'c2', nome: 'Celular', valor: 80, periodo: 'mensal', dia: 15, inicio: '2026-01', updated_at: agora },
    { id: 'c3', nome: 'DAS do MEI', valor: 82, periodo: 'mensal', dia: 20, inicio: '2026-01', updated_at: agora },
    { id: 'c4', nome: 'Programas e assinaturas', valor: 150, periodo: 'mensal', dia: 5, inicio: '2026-01', updated_at: agora },
    { id: 'c5', nome: 'Seguro de equipamento', valor: 960, periodo: 'anual', inicio: '2026-01', updated_at: agora },
    { id: 'c6', nome: 'Aluguel', valor: 1400, periodo: 'mensal', dia: 5, inicio: '2026-01', updated_at: agora },
  ],
  controle_freelas_gastos_avulsos: [
    { id: 'g1', descricao: 'Cabo XLR e conectores', valor: 180, data: '2027-01-05', updated_at: agora },
    { id: 'g2', descricao: 'Manutenção do fone', valor: 120, data: '2027-01-11', updated_at: agora },
  ],
  controle_freelas_meta_caixa: 6000,
};

// Roda antes do app: adianta o relógio para 15/01/2027 e grava os dados (uma vez por contexto).
export const initScript = ({ storage, diasAdiante }) => {
  const RealDate = Date;
  const delta = diasAdiante * 86400000;
  class D extends RealDate {
    constructor(...a) { if (a.length === 0) super(RealDate.now() + delta); else super(...a); }
    static now() { return RealDate.now() + delta; }
  }
  // eslint-disable-next-line no-global-assign
  window.Date = D;
  if (!localStorage.getItem('__seed')) {
    for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, JSON.stringify(v));
    localStorage.setItem('__seed', '1');
  }
};
