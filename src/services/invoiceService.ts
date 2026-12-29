import { Freela } from '../types';
import { isMultiDay, daysBetween } from './bloqueioService';
import { PixConfig, TIPOS_CHAVE_PIX, normalizarChavePix, gerarPixCopiaECola } from './pixService';
import { Marca, MARCA_PADRAO, hexParaRgb, textoSobre, clarear, corDeTexto, fundoDoLogo } from './marcaService';
import { brl } from './formatoService';
import { recebidoDe, temParcial } from './recebimentoService';
import { textoDrt } from './perfilService';

export interface Prestador {
    nome: string;
    documento?: string; // CPF/CNPJ
    contato?: string;   // telefone / e-mail
    // Registro profissional (DRT/SRTE): sai como responsável técnico. undefined = nunca preenchido
    // aqui, e aí vale o do Meu perfil; '' = a pessoa tirou de propósito.
    drt?: string;
    drt_uf?: string;
}

// O prestador com o registro profissional do Meu perfil, quando os dados de cobrança não têm o dele
export const prestadorComDrt = (p: Prestador, perfil?: { drt?: string; drt_uf?: string } | null): Prestador =>
    p.drt === undefined && perfil?.drt ? { ...p, drt: perfil.drt, drt_uf: perfil.drt_uf || '' } : p;

// "Responsável técnico · DRT/SRTE 12345/SP", ou '' sem registro
export const linhaResponsavelTecnico = (p: Prestador): string => {
    const t = textoDrt({ drt: p.drt, drt_uf: p.drt_uf });
    return t ? `Responsável técnico · ${t}` : '';
};

// Dados do cliente para a cobrança (todos opcionais): saem no bloco "Contratante" do PDF
export interface ClienteCobranca {
    documento?: string;   // CNPJ / CPF
    responsavel?: string; // aos cuidados de
    contato?: string;     // e-mail ou telefone
}

export const clienteLimpo = (c?: ClienteCobranca | null): ClienteCobranca | null => {
    const limpo = {
        documento: (c?.documento || '').trim(),
        responsavel: (c?.responsavel || '').trim(),
        contato: (c?.contato || '').trim(),
    };
    return limpo.documento || limpo.responsavel || limpo.contato ? limpo : null;
};

export interface InvoiceData {
    numero: string;       // ex: 2026-0001
    emissao: string;      // YYYY-MM-DD
    vencimento: string;   // YYYY-MM-DD
    prestador: Prestador;
    contratante: string;
    cliente?: ClienteCobranca | null;
    itens: Freela[];
    observacoes?: string;
    pix?: PixConfig | null;
    marca?: Marca | null; // logo e cor do cabeçalho
    segundaVia?: boolean;
    pagaEm?: string | null; // invoice já paga: sai como recibo, sem PIX
    recebido?: number; // paga em parte: quanto já entrou (o PDF mostra o saldo e o PIX sai com o saldo)
    recebimentos?: { data: string; valor: number }[]; // as partes recebidas, para listar no PDF
}

// Invoice emitida: fica registrada para consulta, baixa de pagamento e 2ª via
export interface InvoiceRegistro {
    id: string;
    numero: string;
    emissao: string;
    vencimento: string;
    contratante: string;
    cliente?: ClienteCobranca | null; // CNPJ, responsável e contato usados na emissão
    itens: Freela[]; // retrato dos freelas na emissão (a 2ª via sai igual à original)
    total: number;
    observacoes?: string | null;
    prestador: Prestador;
    pix: PixConfig | null;
    cor?: string; // cor do cabeçalho usada na emissão
    paga_em?: string | null; // baixa da invoice
    pagos_pela_invoice?: string[]; // freelas que a baixa marcou como pagos (para desfazer)
    cancelada?: boolean;
    baixas?: BaixaInvoice[]; // recebimentos em partes, do mais antigo para o mais novo
    created_at: string;
    updated_at?: string; // última mudança (baixa, cancelamento, troca de serviços): decide qual cópia vale ao sincronizar
}

// Uma parte do pagamento da invoice, já dividida entre os freelas dela
export interface BaixaInvoice {
    id: string;
    data: string; // YYYY-MM-DD
    valor: number;
    por_freela: Record<string, number>; // quanto entrou em cada freela (para desfazer)
    quitados: string[]; // freelas que ficaram pagos com esta baixa
}

export interface InvoiceOps {
    lista: InvoiceRegistro[];
    // tirarDas: invoices de onde cada freela sai, porque passou para esta (freela -> ids das invoices)
    registrar: (inv: InvoiceRegistro, tirarDas?: Record<string, string[]>) => void;
    moverFreelas: (ids: string[], deId: string, paraId: string) => void; // o freela fica só na invoice `paraId`
    pagar: (id: string, data: string) => void;
    pagarParte: (id: string, valor: number, data: string) => void; // baixa parcial, dividida entre os freelas
    desfazerBaixa: (id: string, baixaId: string) => void;
    desfazerPagamento: (id: string) => void;
    cancelar: (id: string) => void;
    excluir: (id: string) => void;
}

export type SituacaoInvoice = 'paga' | 'parcial' | 'vencida' | 'aberta' | 'cancelada';

export const SITUACAO_INVOICE: Record<SituacaoInvoice, { texto: string; selo: string }> = {
    paga: { texto: 'Paga', selo: 'bg-green-100 text-green-800' },
    parcial: { texto: 'Paga em parte', selo: 'bg-sky-100 text-sky-800' },
    vencida: { texto: 'Vencida', selo: 'bg-red-100 text-red-800' },
    aberta: { texto: 'Em aberto', selo: 'bg-amber-100 text-amber-800' },
    cancelada: { texto: 'Cancelada', selo: 'bg-gray-200 text-gray-700' },
};

// Situação atual, considerando também freelas pagos um a um depois da emissão
// Quanto da invoice já entrou e quanto falta, olhando os freelas como estão hoje
export const saldoInvoice = (inv: InvoiceRegistro, freelas: Freela[]): { recebido: number; falta: number } => {
    const recebido = Math.round(inv.itens.reduce((s, i) => {
        const atual = freelas.find(f => f.id === i.id);
        return s + (atual ? Math.min(i.valor, recebidoDe(atual)) : 0);
    }, 0) * 100) / 100;
    return { recebido, falta: Math.max(0, Math.round((inv.total - recebido) * 100) / 100) };
};

export const situacaoInvoice = (inv: InvoiceRegistro, freelas: Freela[], hoje: string): { situacao: SituacaoInvoice; pagaEm: string | null } => {
    if (inv.cancelada) return { situacao: 'cancelada', pagaEm: null };
    if (inv.paga_em) return { situacao: 'paga', pagaEm: inv.paga_em };
    const atuais = inv.itens.map(i => freelas.find(f => f.id === i.id)).filter((f): f is Freela => !!f);
    const pagos = atuais.filter(f => f.status === 'pago');
    if (atuais.length > 0 && pagos.length === atuais.length) {
        const ultima = pagos.reduce((m, f) => ((f.data_pagamento || '') > m ? f.data_pagamento || '' : m), '');
        return { situacao: 'paga', pagaEm: ultima || null };
    }
    if (pagos.length > 0 || atuais.some(temParcial)) return { situacao: 'parcial', pagaEm: null };
    return { situacao: inv.vencimento < hoje ? 'vencida' : 'aberta', pagaEm: null };
};

const CATEGORIAS: Record<string, string> = {
    som: 'Som', iluminacao: 'Iluminação', video: 'Vídeo', producao: 'Produção', performance: 'Performance',
    bombeiro_civil: 'Bombeiro Civil', seguranca_patrimonial: 'Segurança', fotografia: 'Fotografia',
    videomaker: 'VideoMaker', edicao_audiovisual: 'Ed. Audiovisual', mixagem_masterizacao: 'Mix/Master',
    garcom: 'Garçom', outro: 'Outro',
};

const categoriaLabel = (f: Freela) =>
    f.categoria === 'outro' && f.categoria_customizada ? f.categoria_customizada : (CATEGORIAS[f.categoria] || f.categoria);

const dataBR = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('pt-BR');

// As fontes padrão do PDF só cobrem Latin-1: troca os símbolos comuns por equivalentes e remove o resto (emojis)
const pdfText = (s?: string | null) => (s || '')
    .normalize('NFC')
    .replace(/[•∙●]/g, '·')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\u0000-ÿ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export const totalInvoice = (itens: Freela[]) => itens.reduce((s, f) => s + f.valor, 0);

export const periodoInvoice = (itens: Freela[]): { inicio: string; fim: string } | null => {
    if (itens.length === 0) return null;
    const inicio = itens.reduce((m, f) => (f.data_evento < m ? f.data_evento : m), itens[0].data_evento);
    const fim = itens.reduce((m, f) => {
        const d = isMultiDay(f) ? f.data_fim! : f.data_evento;
        return d > m ? d : m;
    }, itens[0].data_evento);
    return { inicio, fim };
};

export const nomeArquivoInvoice = (d: InvoiceData) =>
    `invoice-${d.numero}-${pdfText(d.contratante).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'contratante'}.pdf`;

// "02/11 a 09/11/2026" (o ano só aparece duas vezes quando o período vira o ano)
export const periodoCurto = (p: { inicio: string; fim: string }): string => {
    if (p.inicio === p.fim) return dataBR(p.inicio);
    const mesmoAno = p.inicio.slice(0, 4) === p.fim.slice(0, 4);
    return `${mesmoAno ? dataBR(p.inicio).slice(0, 5) : dataBR(p.inicio)} a ${dataBR(p.fim)}`;
};

// Número da próxima invoice: recomeça em 0001 a cada ano. Só é "gasto" quando a invoice sai.
export const proximoNumero = (seq: { ano: number; n: number }, ano: number): string =>
    `${ano}-${String((seq.ano === ano ? seq.n : 0) + 1).padStart(4, '0')}`;

// "vence em 5 dias", "vence hoje", "venceu há 3 dias"
export const prazoInvoice = (vencimento: string, hoje: string): { texto: string; vencida: boolean } => {
    const dias = daysBetween(hoje, vencimento);
    if (dias === 0) return { texto: 'vence hoje', vencida: false };
    if (dias === 1) return { texto: 'vence amanhã', vencida: false };
    if (dias > 1) return { texto: `vence em ${dias} dias`, vencida: false };
    if (dias === -1) return { texto: 'venceu ontem', vencida: true };
    return { texto: `venceu há ${-dias} dias`, vencida: true };
};

// Horário do serviço como sai na invoice
export const horarioDoItem = (f: Freela): string => {
    if (f.entrega) return `Entrega${f.entrega.hora ? ` até ${f.entrega.hora}` : ''}`;
    if (!f.horario_inicio) return '';
    return `${f.horario_inicio}${f.horario_fim ? ` - ${f.horario_fim}` : ''}${isMultiDay(f) ? ' (diário)' : ''}`;
};

// Linha de apoio de cada serviço: função, local e horário (o que existir)
export const detalheDoItem = (f: Freela): string =>
    [categoriaLabel(f), f.local, horarioDoItem(f), isMultiDay(f) ? 'cachê único' : '']
        .map(p => (p || '').trim())
        .filter(Boolean)
        .join(' · ');

// Texto que acompanha o PDF no WhatsApp ou no e-mail
export const mensagemDeEnvio = (d: InvoiceData): string => {
    const n = d.itens.length;
    const periodo = periodoInvoice(d.itens);
    const quem = (d.cliente?.responsavel || '').trim() || d.contratante;
    return `Olá, ${quem}! Segue a invoice nº ${d.numero}, referente a ${n} serviço${n !== 1 ? 's' : ''}`
        + `${periodo ? (periodo.inicio === periodo.fim ? ` em ${dataBR(periodo.inicio)}` : ` de ${dataBR(periodo.inicio)} a ${dataBR(periodo.fim)}`) : ''}.`
        + ` Total: ${brl(totalInvoice(d.itens))}${d.recebido ? `, já recebido ${brl(d.recebido)}, saldo de ${brl(totalInvoice(d.itens) - d.recebido)}` : ''}, com vencimento em ${dataBR(d.vencimento)}.`
        + `${d.pix ? ' O pagamento pode ser feito por PIX, pelo QR Code ou pelo copia e cola que estão no PDF.' : ''} Obrigado!`;
};

const CINZA_ESCURO: [number, number, number] = [31, 41, 55];
const CINZA_TEXTO: [number, number, number] = [55, 65, 81];
const CINZA_CLARO: [number, number, number] = [107, 114, 128];
const LINHA: [number, number, number] = [229, 231, 235];

export const gerarInvoicePdf = async (d: InvoiceData): Promise<Blob> => {
    // Bibliotecas pesadas carregadas só quando uma invoice é gerada
    const [{ jsPDF }, { default: autoTable }, QRCode] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
        import('qrcode'),
    ]);

    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    const W = doc.internal.pageSize.getWidth();
    const H = doc.internal.pageSize.getHeight();
    const M = 15;
    const total = totalInvoice(d.itens);
    // Paga em parte: o que falta é o que se cobra (no resumo, no total e no PIX)
    const recebido = d.pagaEm ? 0 : Math.min(total, Math.max(0, Math.round((d.recebido || 0) * 100) / 100));
    const saldo = Math.round((total - recebido) * 100) / 100;
    const emParte = recebido > 0;
    const periodo = periodoInvoice(d.itens);
    const n = d.itens.length;

    // Cores da marca: cabeçalho, faixas e destaques seguem a cor escolhida
    const marca = d.marca || MARCA_PADRAO;
    const COR = hexParaRgb(marca.cor);
    const TEXTO_CABECALHO = textoSobre(marca.cor);
    const COR_TEXTO = corDeTexto(marca.cor);
    const FUNDO_SUAVE = clarear(marca.cor, 0.91);

    // Texto com letras espaçadas (rótulos). À direita, a largura é calculada aqui: o alinhamento
    // do jsPDF não conta o espaçamento e o texto passaria da margem.
    const espacado = (t: string, x: number, y: number, espaco: number, alinhar: 'left' | 'right' = 'left') => {
        const largura = doc.getTextWidth(t) + espaco * (t.length - 1);
        doc.text(t, alinhar === 'right' ? x - largura : x, y, { charSpace: espaco });
    };
    const rotulo = (t: string, x: number, y: number, alinhar: 'left' | 'right' = 'left') => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(...CINZA_CLARO);
        espacado(t, x, y, 0.25, alinhar);
    };

    // ---- Cabeçalho: quem emite à esquerda (logo ou nome), INVOICE e número à direita ----
    const headerH = 34;
    doc.setFillColor(...COR);
    doc.rect(0, 0, W, headerH, 'F');

    if (marca.logo) {
        const props = doc.getImageProperties(marca.logo);
        const escala = Math.min(72 / props.width, (headerH - 12) / props.height);
        const w = props.width * escala;
        const h = props.height * escala;
        const y = (headerH - h) / 2;
        const fundo = fundoDoLogo(marca);
        if (fundo) {
            doc.setFillColor(...fundo);
            doc.roundedRect(M - 2.5, y - 2, w + 5, h + 4, 2, 2, 'F');
        }
        doc.addImage(marca.logo, props.fileType === 'PNG' ? 'PNG' : 'JPEG', M, y, w, h, 'logo', 'FAST');
    } else {
        const nome = pdfText(d.prestador.nome);
        doc.setTextColor(...TEXTO_CABECALHO);
        doc.setFont('helvetica', 'bold');
        let tamanho = 16;
        doc.setFontSize(tamanho);
        while (tamanho > 10 && doc.getTextWidth(nome) > 105) doc.setFontSize(--tamanho);
        doc.text(doc.splitTextToSize(nome, 105)[0] || '', M, headerH / 2 + 2);
    }

    doc.setTextColor(...TEXTO_CABECALHO);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    espacado('INVOICE', W - M, 16, 0.6, 'right');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.text(`Nº ${d.numero}${d.segundaVia ? '  ·  2ª via' : ''}`, W - M, 23.5, { align: 'right' });

    // ---- Quem cobra, de quem, e as datas ----
    const y0 = headerH + 11;
    const largCol = 58;
    const xPara = M + largCol + 5;
    const xDatas = xPara + largCol + 5;

    const coluna = (x: number, titulo: string, nome: string, linhas: string[]): number => {
        rotulo(titulo, x, y0);
        let y = y0 + 5.5;
        doc.setTextColor(...CINZA_ESCURO);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        (doc.splitTextToSize(nome, largCol) as string[]).slice(0, 2).forEach(l => { doc.text(l, x, y); y += 4.8; });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(...CINZA_TEXTO);
        linhas.forEach(t => {
            (doc.splitTextToSize(t, largCol) as string[]).slice(0, 2).forEach(l => { doc.text(l, x, y); y += 4.2; });
        });
        return y;
    };

    const cliente = clienteLimpo(d.cliente);
    const yDe = coluna(M, 'PRESTADOR', pdfText(d.prestador.nome), [
        ...(pdfText(d.prestador.documento) ? [`CPF/CNPJ: ${pdfText(d.prestador.documento)}`] : []),
        ...(pdfText(d.prestador.contato) ? [pdfText(d.prestador.contato)] : []),
        // Em duas linhas: na coluna estreita a frase inteira quebraria no meio do número
        ...(linhaResponsavelTecnico(d.prestador) ? ['Responsável técnico', pdfText(textoDrt({ drt: d.prestador.drt, drt_uf: d.prestador.drt_uf }))] : []),
    ]);
    const yPara = coluna(xPara, 'CONTRATANTE', pdfText(d.contratante), [
        ...(pdfText(cliente?.documento) ? [`CNPJ/CPF: ${pdfText(cliente?.documento)}`] : []),
        ...(pdfText(cliente?.responsavel) ? [`A/C: ${pdfText(cliente?.responsavel)}`] : []),
        ...(pdfText(cliente?.contato) ? [pdfText(cliente?.contato)] : []),
    ]);

    // O vencimento fica na faixa de resumo logo abaixo: aqui, só o que situa a invoice no tempo
    const datas: { r: string; v: string }[] = [
        { r: 'EMISSÃO', v: dataBR(d.emissao) },
        ...(periodo ? [{ r: 'PERÍODO', v: periodoCurto(periodo) }] : []),
        { r: 'SERVIÇOS', v: String(n) },
    ];
    let yDatas = y0;
    datas.forEach(l => {
        rotulo(l.r, xDatas, yDatas);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(...CINZA_ESCURO);
        doc.text(l.v, W - M, yDatas, { align: 'right' });
        doc.setDrawColor(...LINHA);
        doc.setLineWidth(0.2);
        doc.line(xDatas, yDatas + 2.6, W - M, yDatas + 2.6);
        yDatas += 7.2;
    });

    // ---- Faixa de resumo: quanto e até quando ----
    let y = Math.max(yDe, yPara, yDatas - 3) + 4;
    doc.setFillColor(...FUNDO_SUAVE);
    doc.roundedRect(M, y, W - 2 * M, 18, 2.5, 2.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...COR_TEXTO);
    espacado(d.pagaEm ? 'TOTAL PAGO' : emParte ? 'SALDO A PAGAR' : 'TOTAL A PAGAR', M + 6, y + 6.6, 0.25);
    espacado(d.pagaEm ? 'PAGO EM' : 'VENCIMENTO', W - M - 6, y + 6.6, 0.25, 'right');
    doc.setTextColor(...CINZA_ESCURO);
    doc.setFontSize(17);
    doc.text(brl(emParte ? saldo : total), M + 6, y + 14);
    if (emParte) {
        const larguraSaldo = doc.getTextWidth(brl(saldo));
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text(`de ${brl(total)} (já recebido ${brl(recebido)})`, M + 6 + larguraSaldo + 3, y + 13.6);
        doc.setFont('helvetica', 'bold');
    }
    doc.setFontSize(12);
    doc.text(dataBR(d.pagaEm || d.vencimento), W - M - 6, y + 13.6, { align: 'right' });
    y += 18 + 8;

    // ---- Serviços: data, descrição com a linha de apoio (função, local, horário) e valor ----
    const itens = [...d.itens].sort((a, b) => a.data_evento.localeCompare(b.data_evento) || (a.horario_inicio || '').localeCompare(b.horario_inicio || ''));
    const detalhes = itens.map(f => pdfText(detalheDoItem(f)));
    const PAD = 2.8;
    const body = itens.map((f, i) => [
        isMultiDay(f) ? `${dataBR(f.data_evento)} a\n${dataBR(f.data_fim!)}` : dataBR(f.data_evento),
        { content: pdfText(f.descricao) || 'Serviço', styles: { textColor: CINZA_ESCURO, cellPadding: { top: PAD, right: PAD, bottom: detalhes[i] ? PAD + 4 : PAD, left: PAD } } },
        brl(f.valor),
    ]);

    autoTable(doc, {
        startY: y,
        margin: { left: M, right: M, bottom: 22 },
        head: [['DATA', 'SERVIÇO', { content: 'VALOR', styles: { halign: 'right' } }]],
        body: body as any,
        theme: 'plain',
        styles: { font: 'helvetica', fontSize: 9, cellPadding: PAD, textColor: CINZA_TEXTO, lineColor: LINHA, lineWidth: { top: 0, right: 0, bottom: 0.2, left: 0 }, valign: 'top' },
        headStyles: { fillColor: FUNDO_SUAVE, textColor: COR_TEXTO, fontStyle: 'bold', fontSize: 7, lineWidth: 0, cellPadding: { top: 2.4, right: PAD, bottom: 2.2, left: PAD } },
        columnStyles: {
            0: { cellWidth: 27 },
            2: { cellWidth: 34, halign: 'right', fontStyle: 'bold', textColor: CINZA_ESCURO },
        },
        rowPageBreak: 'avoid',
        didDrawCell: (c) => {
            if (c.section !== 'body' || c.column.index !== 1) return;
            const detalhe = detalhes[c.row.index];
            if (!detalhe) return;
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(...CINZA_CLARO);
            doc.text(doc.splitTextToSize(detalhe, c.cell.width - 2 * PAD)[0] || '', c.cell.x + PAD, c.cell.y + c.cell.height - PAD + 0.2);
        },
    });

    y = ((doc as any).lastAutoTable?.finalY ?? 120) + 5;
    const garantirEspaco = (altura: number) => {
        if (y + altura > H - 22) {
            doc.addPage();
            y = 20;
        }
    };

    // ---- Total, alinhado à coluna de valores ----
    garantirEspaco(emParte ? 36 : 20);
    const largTotal = 86;
    if (emParte) {
        // Total e o que já entrou, antes do saldo em destaque
        const linha = (rotulo: string, valor: string) => {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9);
            doc.setTextColor(...CINZA_ESCURO);
            doc.text(rotulo, W - M - largTotal + 5, y + 4);
            doc.text(valor, W - M - PAD, y + 4, { align: 'right' });
            y += 6;
        };
        linha('Total dos serviços', brl(total));
        const datas = (d.recebimentos || []).map(r => dataBR(r.data).slice(0, 5));
        linha(`Já recebido${datas.length > 0 && datas.length <= 3 ? ` (${datas.join(', ')})` : ''}`, `- ${brl(recebido)}`);
        y += 1;
    }
    doc.setFillColor(...FUNDO_SUAVE);
    doc.roundedRect(W - M - largTotal, y, largTotal, 12, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...COR_TEXTO);
    espacado(d.pagaEm ? 'TOTAL PAGO' : emParte ? 'SALDO A PAGAR' : 'TOTAL A PAGAR', W - M - largTotal + 5, y + 7.6, 0.25);
    doc.setFontSize(13);
    doc.setTextColor(...CINZA_ESCURO);
    doc.text(brl(emParte ? saldo : total), W - M - PAD, y + 8, { align: 'right' });
    y += 12 + 10;

    // ---- Invoice paga: selo de quitação no lugar do PIX ----
    if (d.pagaEm) {
        garantirEspaco(22);
        doc.setFillColor(220, 252, 231);
        doc.setDrawColor(22, 163, 74);
        doc.setLineWidth(0.5);
        doc.roundedRect(M, y, W - 2 * M, 16, 2.5, 2.5, 'FD');
        doc.setTextColor(21, 128, 61);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.text(`PAGO EM ${dataBR(d.pagaEm)}`, W / 2, y + 7, { align: 'center' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.text(`Recebemos ${brl(total)} referentes aos serviços acima. Obrigado!`, W / 2, y + 12.5, { align: 'center' });
        y += 16 + 9;
    }

    // ---- Como pagar: PIX ----
    if (d.pix && !d.pagaEm) {
        const chave = normalizarChavePix(d.pix.tipo, d.pix.chave);
        const copiaECola = gerarPixCopiaECola({ chave, nome: d.pix.nome, cidade: d.pix.cidade, valor: emParte ? saldo : total, txid: d.numero });
        const qr = await QRCode.toDataURL(copiaECola, { errorCorrectionLevel: 'M', margin: 1, width: 360 });
        const xTexto = M + 48;
        const largCopia = W - M - 5 - xTexto;
        const linhasCopia: string[] = doc.setFont('courier', 'normal').setFontSize(6.5).splitTextToSize(copiaECola, largCopia - 5);
        const altCopia = 4 + linhasCopia.length * 2.8;
        const altura = Math.max(48, 33 + altCopia + 5);

        garantirEspaco(altura + 8);
        rotulo('COMO PAGAR', M, y);
        y += 3;
        doc.setDrawColor(...LINHA);
        doc.setLineWidth(0.3);
        doc.roundedRect(M, y, W - 2 * M, altura, 2.5, 2.5);
        doc.addImage(qr, 'PNG', M + 4, y + 4, 40, 40, undefined, 'FAST');

        doc.setTextColor(...COR_TEXTO);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text(`PIX de ${brl(emParte ? saldo : total)}`, xTexto, y + 9);
        doc.setTextColor(...CINZA_TEXTO);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        const tipoLabel = TIPOS_CHAVE_PIX.find(t => t.id === d.pix!.tipo)?.label || 'Chave';
        doc.text(`Chave (${tipoLabel}): ${pdfText(d.pix.chave)}`, xTexto, y + 15.5);
        doc.text(`Favorecido: ${pdfText(d.pix.nome)}`, xTexto, y + 20.5);
        doc.setTextColor(...CINZA_CLARO);
        doc.setFontSize(7.5);
        doc.text('Aponte a câmera do app do banco para o QR Code, ou copie o código abaixo (PIX Copia e Cola):', xTexto, y + 27, { maxWidth: largCopia });
        const yCopia = y + 33;
        doc.setFillColor(249, 250, 251);
        doc.roundedRect(xTexto, yCopia, largCopia, altCopia, 1.5, 1.5, 'F');
        doc.setFont('courier', 'normal');
        doc.setFontSize(6.5);
        doc.setTextColor(...CINZA_TEXTO);
        doc.text(linhasCopia, xTexto + 2.5, yCopia + 4);
        y += altura + 9;
    }

    // ---- Observações ----
    const obs = pdfText(d.observacoes);
    if (obs) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        const linhas: string[] = doc.splitTextToSize(obs, W - 2 * M);
        garantirEspaco(8 + linhas.length * 4.5);
        rotulo('OBSERVAÇÕES', M, y);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(...CINZA_TEXTO);
        doc.text(linhas, M, y + 5);
    }

    // ---- Rodapé em todas as páginas ----
    const paginas = doc.getNumberOfPages();
    for (let p = 1; p <= paginas; p++) {
        doc.setPage(p);
        doc.setDrawColor(...LINHA);
        doc.setLineWidth(0.2);
        doc.line(M, H - 13, W - M, H - 13);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(...CINZA_CLARO);
        doc.text(`Invoice nº ${d.numero}${d.segundaVia ? ' (2ª via)' : ''} · Este documento não substitui a nota fiscal · Gerada pelo app Controle & Freela, da Pulo do Gato EAD`, M, H - 8.5);
        doc.text(`Página ${p} de ${paginas}`, W - M, H - 8.5, { align: 'right' });
    }

    return doc.output('blob');
};
