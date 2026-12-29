import React, { useState, useMemo, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { Freela } from '../../types';
import BaseModal from './BaseModal';
import DadosCobrancaModal, {
    CamposPix, CHAVE_MARCA, CHAVE_PIX_PADRAO, CHAVE_PRESTADOR, PRESTADOR_VAZIO, erroDoPix, pixVazio, resumoDoPix,
} from './DadosCobrancaModal';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { normalizeName, nameKey } from '../../services/textService';
import { periodoFreelaTexto, addDays } from '../../services/bloqueioService';
import { PixConfig } from '../../services/pixService';
import {
    Prestador, InvoiceData, InvoiceOps, ClienteCobranca, clienteLimpo, detalheDoItem, gerarInvoicePdf, mensagemDeEnvio,
    nomeArquivoInvoice, prazoInvoice, proximoNumero, totalInvoice, prestadorComDrt, linhaResponsavelTecnico,
} from '../../services/invoiceService';
import type { Perfil } from '../../services/perfilService';
import { Marca, MARCA_PADRAO, clarear, corDeTexto, fundoDoLogo, rgbParaHex, textoSobre } from '../../services/marcaService';
import { brl } from '../../services/formatoService';
import { hojeLocal } from '../../services/statusService';
import { aReceberDe, recebidoDe, temParcial } from '../../services/recebimentoService';
import { invoicesPorFreela } from '../../services/invoiceRecebimentoService';
import ConflitoInvoiceModal from './ConflitoInvoiceModal';
import { ehNativo, enviarArquivoNativo, verPdfNoAparelho } from '../../services/nativoService';

interface InvoiceModalProps {
    isOpen: boolean;
    onClose: () => void;
    freelas: Freela[];
    contratanteInicial?: string;
    periodoInicial?: { start: string; end: string } | null;
    invoiceOps?: InvoiceOps; // registra a invoice emitida
}

type Passo = 1 | 2 | 3;

const hoje = () => hojeLocal();
const dataBR = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('pt-BR');

const inputClass = 'w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent text-sm';
const labelClass = 'block text-xs font-medium text-gray-700 mb-1';
const cartao = 'bg-white rounded-xl shadow-sm p-4';
const tituloCartao = 'text-sm font-bold text-gray-900';

const statusInfo: Record<string, { badge: string; text: string; dica: string }> = {
    pago: { badge: 'bg-green-100 text-green-800', text: 'Pago', dica: 'Este freela já foi pago.' },
    pendente: { badge: 'bg-yellow-100 text-yellow-800', text: 'Pendente', dica: 'Este freela ainda não foi pago.' },
    atrasada: { badge: 'bg-red-100 text-red-800', text: 'Atrasado', dica: 'O pagamento deste freela já passou do vencimento.' },
};

const PASSOS: { n: Passo; titulo: string; dica: string }[] = [
    { n: 1, titulo: 'Serviços', dica: 'Etapa 1: escolher o contratante e os serviços que entram na cobrança.' },
    { n: 2, titulo: 'Cobrança', dica: 'Etapa 2: vencimento, forma de pagamento e dados do contratante.' },
    { n: 3, titulo: 'Enviar', dica: 'Etapa 3: conferir como ficou e enviar o PDF.' },
];

const PRAZOS: { dias: number; texto: string }[] = [
    { dias: 0, texto: 'À vista' },
    { dias: 7, texto: '7 dias' },
    { dias: 15, texto: '15 dias' },
    { dias: 30, texto: '30 dias' },
];

const InvoiceModal: React.FC<InvoiceModalProps> = ({ isOpen, onClose, freelas, contratanteInicial, periodoInicial, invoiceOps }) => {
    // Dados que valem para todas as invoices: editados em "Meus dados de cobrança"
    const [prestadorSalvo] = useLocalStorage<Prestador>(CHAVE_PRESTADOR, PRESTADOR_VAZIO);
    // O registro profissional (DRT/SRTE) vem do Meu perfil quando não foi preenchido nos dados de cobrança
    const [perfilLocal] = useLocalStorage<Perfil | null>('controle_freelas_perfil', null);
    const prestador = useMemo(() => prestadorComDrt(prestadorSalvo, perfilLocal), [prestadorSalvo, perfilLocal]);
    const [pixPadrao, setPixPadrao] = useLocalStorage<PixConfig | null>(CHAVE_PIX_PADRAO, null);
    const [marca] = useLocalStorage<Marca>(CHAVE_MARCA, MARCA_PADRAO);
    const [sequencia, setSequencia] = useLocalStorage<{ ano: number; n: number }>('controle_freelas_invoice_seq', { ano: 0, n: 0 });
    // CNPJ, responsável e contato de cada contratante: lembrados para a próxima invoice dele
    const [clientes, setClientes] = useLocalStorage<Record<string, ClienteCobranca>>('controle_freelas_clientes_cobranca', {});

    // Contratantes com totais em aberto (nomes normalizados, sem duplicatas)
    const contratantes = useMemo(() => {
        const mapa = new Map<string, { nome: string; aberto: number }>();
        freelas.forEach(f => {
            const k = nameKey(f.contratante);
            if (!k) return;
            const e = mapa.get(k) || { nome: normalizeName(f.contratante), aberto: 0 };
            if (f.status !== 'pago') e.aberto += aReceberDe(f);
            mapa.set(k, e);
        });
        return [...mapa.values()].sort((a, b) => b.aberto - a.aberto || a.nome.localeCompare(b.nome, 'pt-BR'));
    }, [freelas]);

    const [passo, setPasso] = useState<Passo>(1);
    const [contratante, setContratante] = useState('');
    const [de, setDe] = useState('');
    const [ate, setAte] = useState('');
    const [somenteAbertos, setSomenteAbertos] = useState(true);
    const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
    const [vencimento, setVencimento] = useState(addDays(hoje(), 7));
    const [observacoes, setObservacoes] = useState('');
    const [cliente, setCliente] = useState<ClienteCobranca>({});
    const [incluirPix, setIncluirPix] = useState(true);
    const [pixDaVez, setPixDaVez] = useState<PixConfig | null>(null); // chave digitada nesta invoice
    const [trocandoPix, setTrocandoPix] = useState(false);
    const [guardarPix, setGuardarPix] = useState(true);
    const [dados, setDados] = useState<{ aviso: string | null } | null>(null); // "Meus dados de cobrança" aberto
    const [gerando, setGerando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);       // o que falta preencher
    const [erroPdf, setErroPdf] = useState(false);                // o PDF não pôde ser montado
    const [aviso, setAviso] = useState<string | null>(null);
    const [pronto, setPronto] = useState<{ blob: Blob; arquivo: string; dados: InvoiceData; emitida: boolean } | null>(null);
    const versao = useRef(0);

    // Um freela só pode estar em uma invoice (canceladas não contam). Marcar aqui um que já está em
    // outra pergunta de qual ele sai; se sair da outra, a troca acontece quando esta for emitida.
    const jaFaturado = useMemo(() => invoicesPorFreela(invoiceOps?.lista || []), [invoiceOps?.lista]);
    const numerosDe = (id: string) => (jaFaturado.get(id) || []).map(i => i.numero);
    const [saemDasOutras, setSaemDasOutras] = useState<Set<string>>(new Set());
    const [conflitos, setConflitos] = useState<Freela[]>([]); // esperando a escolha

    useEffect(() => {
        if (!isOpen) return;
        const inicial = contratanteInicial && contratantes.find(c => nameKey(c.nome) === nameKey(contratanteInicial));
        setPasso(1);
        setContratante(inicial ? inicial.nome : (contratantes[0]?.nome || ''));
        setDe(periodoInicial?.start || '');
        setAte(periodoInicial?.end || '');
        setSomenteAbertos(true);
        setVencimento(addDays(hoje(), 7));
        setObservacoes('');
        setIncluirPix(true);
        setPixDaVez(null);
        setTrocandoPix(false);
        setGuardarPix(true);
        setDados(null);
        setPronto(null);
        setErro(null);
        setErroPdf(false);
        setAviso(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    // Trocou o contratante: carrega os dados de cobrança guardados dele
    useEffect(() => {
        setCliente(clientes[nameKey(contratante)] || {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [contratante, isOpen]);

    const candidatos = useMemo(() => freelas
        .filter(f => nameKey(f.contratante) === nameKey(contratante))
        .filter(f => (!de || f.data_evento >= de) && (!ate || f.data_evento <= ate))
        .filter(f => !somenteAbertos || f.status !== 'pago')
        .sort((a, b) => a.data_evento.localeCompare(b.data_evento)),
    [freelas, contratante, de, ate, somenteAbertos]);

    // Nova lista de candidatos: marcados por padrão, exceto os que já estão em outra invoice
    useEffect(() => {
        setSelecionados(new Set(candidatos.filter(f => !jaFaturado.has(f.id)).map(f => f.id)));
        setSaemDasOutras(new Set());
        setConflitos([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [candidatos]);

    const pixEmUso = pixDaVez || pixPadrao;
    const editandoPix = incluirPix && (trocandoPix || !pixPadrao);
    const emitida = !!pronto?.emitida;

    // Qualquer alteração invalida o PDF já gerado (depois de emitida, a invoice não muda mais)
    useEffect(() => {
        if (emitida) return;
        versao.current += 1;
        setPronto(null);
        setErroPdf(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [contratante, de, ate, somenteAbertos, selecionados, vencimento, observacoes, prestador, incluirPix, pixDaVez, pixPadrao, marca, cliente]);

    const itens = candidatos.filter(f => selecionados.has(f.id));
    const total = totalInvoice(itens);
    // Freela com parte já recebida: a invoice cobra só o que falta
    const jaRecebido = Math.round(itens.filter(temParcial).reduce((s, f) => s + recebidoDe(f), 0) * 100) / 100;

    // O número só é "consumido" quando a invoice é enviada ou baixada
    const ano = new Date().getFullYear();
    const numero = pronto?.dados.numero || proximoNumero(sequencia, ano);

    const alternar = (f: Freela) => {
        if (!selecionados.has(f.id) && jaFaturado.has(f.id)) return setConflitos([f]);
        setSelecionados(prev => {
            const novo = new Set(prev);
            if (novo.has(f.id)) novo.delete(f.id); else novo.add(f.id);
            return novo;
        });
        setSaemDasOutras(prev => new Set([...prev].filter(id => id !== f.id)));
    };
    const marcarTodos = () => {
        setSelecionados(prev => new Set([...prev, ...candidatos.filter(f => !jaFaturado.has(f.id)).map(f => f.id)]));
        setConflitos(candidatos.filter(f => jaFaturado.has(f.id) && !selecionados.has(f.id)));
    };
    const resolverConflito = (sairDe: 'esta' | 'outra', todos: boolean) => {
        const ids = (todos ? conflitos : conflitos.slice(0, 1)).map(f => f.id);
        if (sairDe === 'outra') {
            setSelecionados(prev => new Set([...prev, ...ids]));
            setSaemDasOutras(prev => new Set([...prev, ...ids]));
        }
        setConflitos(conflitos.slice(ids.length));
    };
    // Para o aviso da última etapa: de quais invoices os freelas vão sair
    const invoicesQuePerdem = [...new Set(itens.filter(f => saemDasOutras.has(f.id)).flatMap(f => jaFaturado.get(f.id) || []))];
    const numerosQuePerdem = invoicesQuePerdem.map(i => i.numero);
    // Invoice que fica sem nenhum serviço é cancelada junto
    const vaoCancelar = invoicesQuePerdem.filter(i => i.itens.every(x => selecionados.has(x.id) && saemDasOutras.has(x.id))).map(i => i.numero);

    const iniciarTrocaDoPix = () => {
        setPixDaVez(pixEmUso ? { ...pixEmUso } : pixVazio(prestador.nome));
        setGuardarPix(!pixPadrao);
        setTrocandoPix(true);
    };
    // Sem chave guardada, os campos já aparecem abertos
    useEffect(() => {
        if (isOpen && passo === 2 && incluirPix && !pixPadrao && !pixDaVez) setPixDaVez(pixVazio(prestador.nome));
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, passo, incluirPix, pixPadrao]);

    const irPara = (alvo: Passo) => {
        setErro(null);
        setAviso(null);
        if (alvo >= 2 && itens.length === 0) {
            setPasso(1);
            return setErro('Marque pelo menos um serviço para cobrar.');
        }
        if (alvo === 3) {
            if (!vencimento) { setPasso(2); return setErro('Escolha a data de vencimento.'); }
            if (incluirPix) {
                const e = pixEmUso ? erroDoPix(pixEmUso) : 'Informe a chave PIX, ou desligue o pagamento por PIX.';
                if (e) { setPasso(2); if (pixPadrao) iniciarTrocaDoPix(); return setErro(e); }
            }
            if (!prestador.nome.trim()) {
                setPasso(2);
                return setDados({ aviso: 'Para emitir a invoice falta o seu nome (ou o da sua empresa). Preencha abaixo e salve.' });
            }
        }
        setPasso(alvo);
    };

    const gerar = async () => {
        const v = versao.current;
        setGerando(true);
        try {
            const d: InvoiceData = {
                numero,
                emissao: hoje(),
                vencimento,
                prestador,
                contratante,
                cliente: clienteLimpo(cliente),
                itens,
                observacoes,
                pix: incluirPix ? pixEmUso : null,
                marca,
                recebido: jaRecebido || undefined,
            };
            const blob = await gerarInvoicePdf(d);
            if (v === versao.current) setPronto({ blob, arquivo: nomeArquivoInvoice(d), dados: d, emitida: false });
        } catch (e) {
            console.error('Falha ao gerar invoice:', e);
            if (v === versao.current) setErroPdf(true);
        } finally {
            setGerando(false);
        }
    };

    // Na última etapa o PDF é montado sozinho, para já sair pronto para enviar
    useEffect(() => {
        if (isOpen && passo === 3 && !pronto && !gerando && !erroPdf) gerar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, passo, pronto, gerando, erroPdf]);

    // Na primeira vez que a invoice sai (envio ou download): consome o número e registra em Invoices
    const confirmarEmissao = () => {
        if (!pronto || pronto.emitida) return;
        const d = pronto.dados;
        setSequencia({ ano, n: (sequencia.ano === ano ? sequencia.n : 0) + 1 });
        if (d.pix && pixDaVez && guardarPix) setPixPadrao(d.pix);
        const k = nameKey(d.contratante);
        const semK = { ...clientes };
        delete semK[k];
        setClientes(d.cliente ? { ...semK, [k]: d.cliente } : semK);
        invoiceOps?.registrar({
            id: `inv_${Date.now()}`,
            numero: d.numero,
            emissao: d.emissao,
            vencimento: d.vencimento,
            contratante: d.contratante,
            cliente: d.cliente || null,
            itens: d.itens,
            total: totalInvoice(d.itens),
            observacoes: d.observacoes || null,
            prestador: d.prestador,
            pix: d.pix || null,
            cor: d.marca?.cor,
            created_at: new Date().toISOString(),
        }, Object.fromEntries(d.itens.filter(f => saemDasOutras.has(f.id)).map(f => [f.id, (jaFaturado.get(f.id) || []).map(i => i.id)])));
        setPronto({ ...pronto, emitida: true });
    };

    // No app das lojas, baixar e enviar são o "compartilhar" do celular. A invoice só é emitida se saiu mesmo.
    const enviarPeloCelular = async () => {
        if (pronto && await enviarArquivoNativo(pronto.blob, pronto.arquivo, mensagemDeEnvio(pronto.dados)) === 'enviou') confirmarEmissao();
    };

    const baixar = () => {
        if (!pronto) return;
        if (ehNativo()) { void enviarPeloCelular(); return; }
        const url = URL.createObjectURL(pronto.blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = pronto.arquivo;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        confirmarEmissao();
    };

    // Só olhar o PDF não emite: o número continua livre até enviar ou baixar
    const ver = () => {
        if (!pronto) return;
        if (ehNativo()) { void verPdfNoAparelho(pronto.blob, pronto.arquivo); return; }
        const url = URL.createObjectURL(pronto.blob);
        if (!window.open(url, '_blank')) setAviso('O navegador bloqueou a nova aba. Use "Baixar PDF" para ver o arquivo.');
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    };

    const enviar = async () => {
        if (!pronto) return;
        if (ehNativo()) return enviarPeloCelular();
        setAviso(null);
        const arquivo = new File([pronto.blob], pronto.arquivo, { type: 'application/pdf' });
        const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
        if (nav.canShare && nav.canShare({ files: [arquivo] })) {
            try {
                await nav.share({ files: [arquivo], title: `Invoice ${pronto.dados.numero}`, text: mensagemDeEnvio(pronto.dados) });
                confirmarEmissao();
            } catch (e) {
                if ((e as Error).name !== 'AbortError') setAviso('Não foi possível abrir o compartilhamento. Use "Baixar PDF".');
            }
        } else {
            baixar();
            setAviso('Este navegador não envia arquivos direto para outros apps. O PDF foi baixado: anexe-o na conversa do WhatsApp ou no e-mail.');
        }
    };

    const todosMarcados = candidatos.length > 0 && candidatos.every(f => selecionados.has(f.id));
    const abertoDoContratante = contratantes.find(c => nameKey(c.nome) === nameKey(contratante))?.aberto || 0;
    const prazo = vencimento ? prazoInvoice(vencimento, hoje()) : null;
    const temDadosDoCliente = !!clienteLimpo(cliente);

    // ---- Etapa 1: quem e o quê ----
    const etapaServicos = (
        <>
            <div className={`${cartao} space-y-3`}>
                <div data-dica="Quem vai receber a cobrança. A lista mostra quanto cada contratante ainda deve a você.">
                    <label htmlFor="invContratante" className={labelClass}>Contratante</label>
                    <select id="invContratante" value={contratante} onChange={(e) => setContratante(e.target.value)} className={inputClass}>
                        {contratantes.map(c => (
                            <option key={c.nome} value={c.nome}>
                                {c.nome}{c.aberto > 0 ? ` — ${brl(c.aberto)} em aberto` : ''}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="grid grid-cols-2 gap-1 bg-gray-100 p-1 rounded-lg">
                    <button
                        type="button"
                        onClick={() => setSomenteAbertos(true)}
                        aria-pressed={somenteAbertos}
                        className={`py-2 rounded-md text-xs font-bold ${somenteAbertos ? 'bg-white text-purple-700 shadow-sm' : 'text-gray-600'}`}
                        data-dica="Mostra só os freelas deste contratante que ainda não foram pagos."
                    >
                        Só em aberto
                    </button>
                    <button
                        type="button"
                        onClick={() => setSomenteAbertos(false)}
                        aria-pressed={!somenteAbertos}
                        className={`py-2 rounded-md text-xs font-bold ${!somenteAbertos ? 'bg-white text-purple-700 shadow-sm' : 'text-gray-600'}`}
                        data-dica="Mostra todos os freelas deste contratante, inclusive os já pagos."
                    >
                        Todos
                    </button>
                </div>
                <div className="grid grid-cols-2 gap-3">
                    <div data-dica="Mostra só os freelas a partir desta data. Deixe vazio para não limitar.">
                        <label htmlFor="invDe" className={labelClass}>De</label>
                        <input id="invDe" type="date" value={de} onChange={(e) => setDe(e.target.value)} className={inputClass} />
                    </div>
                    <div data-dica="Mostra só os freelas até esta data. Deixe vazio para não limitar.">
                        <label htmlFor="invAte" className={labelClass}>Até</label>
                        <input id="invAte" type="date" value={ate} min={de || undefined} onChange={(e) => setAte(e.target.value)} className={inputClass} />
                    </div>
                </div>
                {(de || ate) && (
                    <button type="button" onClick={() => { setDe(''); setAte(''); }} className="text-xs font-semibold text-purple-600" data-dica="Tira o filtro de datas e mostra os freelas de qualquer período.">
                        Limpar período
                    </button>
                )}
            </div>

            <div className={cartao}>
                <div className="flex items-center justify-between mb-3">
                    <h4 className={tituloCartao} data-dica="Cada freela marcado vira uma linha da invoice. Os que já estão em outra invoice vêm desmarcados.">Serviços a cobrar</h4>
                    {candidatos.length > 0 && (
                        <button
                            type="button"
                            onClick={() => { if (todosMarcados) { setSelecionados(new Set()); setSaemDasOutras(new Set()); } else marcarTodos(); }}
                            className="text-xs font-semibold text-purple-600"
                            data-dica={todosMarcados ? 'Desmarca todos os serviços da lista.' : 'Marca todos os serviços da lista.'}
                        >
                            {todosMarcados ? 'Desmarcar todos' : 'Marcar todos'}
                        </button>
                    )}
                </div>
                {candidatos.length === 0 ? (
                    <p className="text-center py-4 text-gray-500 text-sm">
                        Nenhum freela {somenteAbertos ? 'em aberto ' : ''}deste contratante{de || ate ? ' no período' : ''}.
                        {somenteAbertos && abertoDoContratante === 0 ? ' Toque em "Todos" para ver os já pagos.' : ''}
                    </p>
                ) : (
                    <div className="space-y-2">
                        {candidatos.map(f => {
                            const st = statusInfo[f.status] || statusInfo.pendente;
                            const marcado = selecionados.has(f.id);
                            return (
                                <label
                                    key={f.id}
                                    className={`flex items-center gap-3 p-2.5 rounded-lg border cursor-pointer ${marcado ? 'border-purple-300 bg-purple-50' : 'border-gray-200'}`}
                                    data-dica={marcado ? 'Este serviço entra na invoice. Toque para tirar.' : 'Este serviço está fora da invoice. Toque para incluir.'}
                                >
                                    <input type="checkbox" checked={marcado} onChange={() => alternar(f)} className="w-5 h-5 flex-shrink-0" />
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-semibold text-gray-900 truncate">{f.descricao}</p>
                                        <p className="text-xs text-gray-500 truncate">
                                            {periodoFreelaTexto(f)}{f.horario_inicio ? ` • ${f.horario_inicio}${f.horario_fim ? `–${f.horario_fim}` : ''}` : ''}
                                        </p>
                                        {jaFaturado.has(f.id) && (
                                            <p className="text-[11px] font-semibold text-amber-700" data-dica={saemDasOutras.has(f.id) ? 'Quando esta invoice for enviada, o freela sai da outra. Desmarque para deixar como está.' : 'Cada freela fica em uma invoice só. Se marcar, o app pergunta de qual das duas ele sai.'}>
                                                {saemDasOutras.has(f.id) ? `Vai sair da invoice ${numerosDe(f.id).join(' e ')}` : `Já está na invoice ${numerosDe(f.id).join(' e ')}`}
                                            </p>
                                        )}
                                    </div>
                                    <div className="text-right flex-shrink-0">
                                        <p className="text-sm font-bold text-gray-900">{brl(f.valor)}</p>
                                        {temParcial(f) && <p className="text-[11px] font-semibold text-sky-700 whitespace-nowrap" data-dica="Parte deste freela que já entrou. A invoice cobra só o que falta.">falta {brl(aReceberDe(f))}</p>}
                                        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${st.badge}`} data-dica={st.dica}>{st.text}</span>
                                    </div>
                                </label>
                            );
                        })}
                    </div>
                )}
            </div>
        </>
    );

    // ---- Etapa 2: condições da cobrança ----
    const etapaCobranca = (
        <>
            <div className={`${cartao} space-y-3`}>
                <h4 className={tituloCartao} data-dica="Até quando o contratante deve pagar. A data sai em destaque no PDF.">Vencimento</h4>
                <div className="grid grid-cols-4 gap-1.5">
                    {PRAZOS.map(p => {
                        const data = addDays(hoje(), p.dias);
                        const ativo = vencimento === data;
                        return (
                            <button
                                key={p.dias}
                                type="button"
                                onClick={() => setVencimento(data)}
                                aria-pressed={ativo}
                                className={`py-2 rounded-lg text-xs font-bold border ${ativo ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-gray-700 border-gray-300'}`}
                                data-dica={p.dias === 0 ? 'Vencimento hoje: pagamento à vista.' : `Vencimento daqui a ${p.dias} dias, em ${dataBR(data)}.`}
                            >
                                {p.texto}
                            </button>
                        );
                    })}
                </div>
                <div data-dica="Escolha outra data de vencimento, se nenhum dos prazos acima servir.">
                    <label htmlFor="invVenc" className={labelClass}>Data{prazo ? ` (${prazo.texto})` : ''}</label>
                    <input id="invVenc" type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} className={inputClass} />
                </div>
            </div>

            <div className={`${cartao} space-y-3`}>
                <h4 className={tituloCartao} data-dica="Como o contratante paga. Com PIX, o PDF leva um QR Code já no valor da invoice.">Pagamento</h4>
                <label className="flex items-center gap-3 cursor-pointer" data-dica="Ligado, o PDF sai com o QR Code e o copia e cola do PIX no valor total.">
                    <input type="checkbox" checked={incluirPix} onChange={(e) => setIncluirPix(e.target.checked)} className="w-5 h-5" />
                    <span className="text-sm text-gray-800">Receber por PIX (QR Code no PDF)</span>
                </label>
                {incluirPix && !editandoPix && pixEmUso && (
                    <div className="flex items-center justify-between gap-3 bg-gray-50 rounded-lg px-3 py-2.5">
                        <div className="min-w-0" data-dica="A chave PIX que vai no QR Code desta invoice.">
                            <p className="text-sm font-semibold text-gray-900 truncate">{resumoDoPix(pixEmUso)}</p>
                            <p className="text-xs text-gray-500 truncate">Favorecido: {pixEmUso.nome}{pixDaVez ? ' • só nesta invoice' : ''}</p>
                        </div>
                        <button type="button" onClick={iniciarTrocaDoPix} className="flex-shrink-0 text-xs font-bold text-purple-700 border border-purple-300 rounded-lg px-3 py-1.5" data-dica="Usa outra chave PIX nesta invoice. Você escolhe se ela vira a sua chave de sempre.">
                            Trocar
                        </button>
                    </div>
                )}
                {editandoPix && pixDaVez && (
                    <div className="space-y-3">
                        <CamposPix pix={pixDaVez} onChange={setPixDaVez} prefixo="invPix" />
                        <label className="flex items-center gap-3 cursor-pointer" data-dica="Marcado, esta chave passa a entrar sozinha nas próximas invoices. Desmarcado, vale só nesta.">
                            <input type="checkbox" checked={guardarPix} onChange={(e) => setGuardarPix(e.target.checked)} className="w-5 h-5" />
                            <span className="text-sm text-gray-800">Usar esta chave também nas próximas invoices</span>
                        </label>
                        {pixPadrao && (
                            <button type="button" onClick={() => { setPixDaVez(null); setTrocandoPix(false); setErro(null); }} className="text-xs font-semibold text-purple-600" data-dica="Desiste da troca e volta para a sua chave PIX guardada.">
                                Voltar para a chave guardada
                            </button>
                        )}
                    </div>
                )}
            </div>

            <details className={cartao} open={temDadosDoCliente || undefined}>
                <summary className={`${tituloCartao} cursor-pointer`} data-dica="CNPJ, responsável e contato do contratante. Opcional: ficam guardados para as próximas invoices dele.">
                    Dados de {contratante || 'contratante'} <span className="font-normal text-xs text-gray-500">(opcional)</span>
                </summary>
                <div className="space-y-3 mt-3">
                    <div data-dica="CNPJ ou CPF de quem vai pagar. Muitas empresas só lançam o pagamento com esse dado na cobrança.">
                        <label htmlFor="invCliDoc" className={labelClass}>CNPJ / CPF</label>
                        <input id="invCliDoc" value={cliente.documento || ''} onChange={(e) => setCliente({ ...cliente, documento: e.target.value })} className={inputClass} placeholder="00.000.000/0001-00" inputMode="numeric" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div data-dica="A pessoa que recebe a cobrança dentro da empresa. Sai no PDF como A/C.">
                            <label htmlFor="invCliResp" className={labelClass}>Aos cuidados de</label>
                            <input id="invCliResp" value={cliente.responsavel || ''} onChange={(e) => setCliente({ ...cliente, responsavel: e.target.value })} className={inputClass} placeholder="Nome do responsável" />
                        </div>
                        <div data-dica="E-mail ou telefone do contratante, para constar na invoice.">
                            <label htmlFor="invCliContato" className={labelClass}>Contato</label>
                            <input id="invCliContato" value={cliente.contato || ''} onChange={(e) => setCliente({ ...cliente, contato: e.target.value })} className={inputClass} placeholder="E-mail ou telefone" />
                        </div>
                    </div>
                </div>
            </details>

            <div className={cartao} data-dica="Um recado que sai no fim do PDF, como pedir o comprovante ou informar outra forma de pagamento.">
                <label htmlFor="invObs" className={`${tituloCartao} block mb-2`}>Observações <span className="font-normal text-xs text-gray-500">(opcional)</span></label>
                <textarea id="invObs" value={observacoes} onChange={(e) => setObservacoes(e.target.value)} rows={2} maxLength={400} className={inputClass} placeholder="Ex: favor enviar o comprovante após o pagamento." />
            </div>

            <div className={`${cartao} flex items-center justify-between gap-3`}>
                <div className="flex items-center gap-3 min-w-0" data-dica="Quem emite a invoice: seu nome, documento, logo e cor. Valem para todas as invoices.">
                    <span className="w-9 h-9 rounded-lg flex-shrink-0 flex items-center justify-center overflow-hidden border border-gray-200" style={{ background: marca.cor }}>
                        {marca.logo && <img src={marca.logo} alt="" className="max-w-full max-h-full object-contain" />}
                    </span>
                    <div className="min-w-0">
                        <p className="text-xs text-gray-500">Emitida por</p>
                        <p className={`text-sm font-semibold truncate ${prestador.nome ? 'text-gray-900' : 'text-amber-700'}`}>{prestador.nome || 'Falta preencher seu nome'}</p>
                    </div>
                </div>
                <button type="button" onClick={() => setDados({ aviso: null })} className="flex-shrink-0 text-xs font-bold text-purple-700 border border-purple-300 rounded-lg px-3 py-1.5" data-dica="Abre os seus dados de cobrança: nome, CPF ou CNPJ, chave PIX guardada, logo e cor.">
                    {prestador.nome ? 'Alterar' : 'Preencher'}
                </button>
            </div>
        </>
    );

    // ---- Etapa 3: conferir e enviar ----
    const textoDoCabecalho = rgbParaHex(textoSobre(marca.cor));
    const fundoSuave = rgbParaHex(clarear(marca.cor, 0.91));
    const corDestaque = rgbParaHex(corDeTexto(marca.cor));
    const fundoLogo = fundoDoLogo(marca);
    const cli = clienteLimpo(cliente);
    const rotuloPapel: React.CSSProperties = { fontSize: 9, fontWeight: 700, letterSpacing: '0.06em', color: '#6b7280' };

    const etapaEnviar = (
        <>
            {/* Como a invoice vai sair (papel sempre claro, igual ao PDF) */}
            <div className="rounded-xl overflow-hidden shadow-sm border border-gray-200" style={{ background: '#ffffff', color: '#374151' }} data-dica="Resumo do que vai no PDF. Para corrigir algo, volte às etapas anteriores.">
                <div className="flex items-center justify-between gap-3 px-4 py-3" style={{ background: marca.cor, color: textoDoCabecalho }}>
                    <div className="min-w-0 flex-1">
                        {marca.logo ? (
                            <img src={marca.logo} alt="Seu logo" className="max-h-9 max-w-[65%] object-contain" style={fundoLogo ? { background: rgbParaHex(fundoLogo), padding: 3, borderRadius: 4 } : undefined} />
                        ) : (
                            <p className="font-bold text-sm truncate">{prestador.nome}</p>
                        )}
                    </div>
                    <div className="text-right flex-shrink-0 leading-tight">
                        <p className="font-black text-base tracking-wider">INVOICE</p>
                        <p className="text-[11px] opacity-90">Nº {numero}</p>
                    </div>
                </div>
                <div className="p-4 space-y-3">
                    <div className="grid grid-cols-2 gap-3 text-[11px] leading-snug">
                        <div className="min-w-0">
                            <p style={rotuloPapel}>PRESTADOR</p>
                            <p className="font-bold text-xs truncate" style={{ color: '#1f2937' }}>{prestador.nome}</p>
                            {prestador.documento && <p className="truncate">CPF/CNPJ: {prestador.documento}</p>}
                            {prestador.contato && <p className="truncate">{prestador.contato}</p>}
                            {linhaResponsavelTecnico(prestador) && <p className="truncate" data-dica="Seu registro profissional (DRT/SRTE), que sai como responsável técnico no PDF.">{linhaResponsavelTecnico(prestador)}</p>}
                        </div>
                        <div className="min-w-0">
                            <p style={rotuloPapel}>CONTRATANTE</p>
                            <p className="font-bold text-xs truncate" style={{ color: '#1f2937' }}>{contratante}</p>
                            {cli?.documento && <p className="truncate">CNPJ/CPF: {cli.documento}</p>}
                            {cli?.responsavel && <p className="truncate">A/C: {cli.responsavel}</p>}
                            {cli?.contato && <p className="truncate">{cli.contato}</p>}
                        </div>
                    </div>
                    <div className="flex items-end justify-between gap-3 rounded-lg px-3 py-2" style={{ background: fundoSuave }}>
                        <div>
                            <p style={{ ...rotuloPapel, color: corDestaque }}>{jaRecebido > 0 ? 'SALDO A PAGAR' : 'TOTAL A PAGAR'}</p>
                            <p className="text-xl font-black leading-tight" style={{ color: '#1f2937' }}>{brl(total - jaRecebido)}</p>
                            {jaRecebido > 0 && <p className="text-[10px]" style={{ color: '#6b7280' }}>de {brl(total)} (já recebido {brl(jaRecebido)})</p>}
                        </div>
                        <div className="text-right">
                            <p style={{ ...rotuloPapel, color: corDestaque }}>VENCIMENTO</p>
                            <p className="text-sm font-bold" style={{ color: '#1f2937' }}>{vencimento ? dataBR(vencimento) : '—'}</p>
                        </div>
                    </div>
                    <div>
                        {itens.map(f => (
                            <div key={f.id} className="flex items-start justify-between gap-3 py-1.5" style={{ borderBottom: '1px solid #e5e7eb' }}>
                                <div className="min-w-0">
                                    <p className="text-xs truncate" style={{ color: '#1f2937' }}>{f.descricao}</p>
                                    <p className="text-[10px] truncate" style={{ color: '#6b7280' }}>{periodoFreelaTexto(f)} · {detalheDoItem(f)}</p>
                                </div>
                                <p className="text-xs font-bold whitespace-nowrap" style={{ color: '#1f2937' }}>{brl(f.valor)}</p>
                            </div>
                        ))}
                    </div>
                    <p className="text-[11px]">
                        <span style={rotuloPapel}>PAGAMENTO </span>
                        {incluirPix && pixEmUso ? `PIX com QR Code · ${resumoDoPix(pixEmUso)}` : 'Sem PIX no PDF'}
                    </p>
                    {observacoes.trim() && (
                        <p className="text-[11px]"><span style={rotuloPapel}>OBSERVAÇÕES </span>{observacoes.trim()}</p>
                    )}
                </div>
            </div>

            {erroPdf ? (
                <div className="bg-red-50 border-2 border-red-300 rounded-lg p-3 space-y-2" role="alert">
                    <p className="text-sm font-medium text-red-800">Não foi possível montar o PDF. Verifique sua conexão e tente de novo.</p>
                    <button type="button" onClick={() => setErroPdf(false)} className="w-full bg-purple-600 text-white py-2.5 rounded-lg font-semibold text-sm" data-dica="Tenta montar o PDF outra vez.">
                        Tentar de novo
                    </button>
                </div>
            ) : !pronto ? (
                <p className="text-center text-sm text-gray-500 py-3" role="status">Montando o PDF…</p>
            ) : (
                <div className={`${cartao} space-y-2.5 border-2 ${emitida ? 'border-green-400' : 'border-transparent'}`}>
                    <p className="text-sm font-bold text-gray-900 text-center">
                        {emitida ? `Invoice nº ${pronto.dados.numero} emitida` : 'PDF pronto'}
                    </p>
                    {emitida && invoiceOps && (
                        <p className="text-xs text-green-700 text-center font-semibold">
                            Ficou guardada em Invoices. Quando o pagamento entrar, dê baixa por lá.
                        </p>
                    )}
                    {!emitida && numerosQuePerdem.length > 0 && (
                        <p className="text-xs text-amber-900 bg-amber-50 border border-amber-300 rounded-lg p-2.5">
                            Ao enviar ou baixar, os freelas repetidos saem da invoice {numerosQuePerdem.join(' e ')}.
                            {vaoCancelar.length > 0 ? ` A ${vaoCancelar.join(' e a ')} fica sem serviços e será cancelada: avise o contratante, se já tiver enviado.` : ' Se ela já foi enviada, mande a 2ª via corrigida ao contratante.'}
                        </p>
                    )}
                    <button type="button" onClick={enviar} className="w-full bg-green-600 text-white py-3 rounded-xl hover:bg-green-700 transition font-semibold flex items-center justify-center gap-2 shadow" data-dica="Abre o WhatsApp, o e-mail ou outro app com o PDF anexado e uma mensagem pronta.">
                        📤 {emitida ? 'Enviar de novo' : `Enviar para ${contratante}`}
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={ver} className="bg-gray-100 text-gray-800 py-2.5 rounded-xl hover:bg-gray-200 transition font-semibold text-sm" data-dica="Abre o PDF para conferir como ficou. Só olhar não emite a invoice.">
                            👁️ Ver PDF
                        </button>
                        <button type="button" onClick={baixar} className="bg-gray-100 text-gray-800 py-2.5 rounded-xl hover:bg-gray-200 transition font-semibold text-sm" data-dica="Salva o PDF no aparelho e registra a invoice como emitida.">
                            ⬇️ Baixar PDF
                        </button>
                    </div>
                    {!emitida && (
                        <p className="text-[11px] text-gray-500 text-center">O número {pronto.dados.numero} só é usado quando você envia ou baixa.</p>
                    )}
                </div>
            )}
        </>
    );

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Nova invoice" titleIcon="🧾" maxWidth="sm:max-w-xl" applyPhoneAspectRatio={false}>
            {contratantes.length === 0 ? (
                <div className="p-6 text-center space-y-2 bg-gray-50 min-h-full">
                    <p className="text-4xl">🧾</p>
                    <p className="text-sm font-bold text-gray-900">Ainda não há quem cobrar</p>
                    <p className="text-sm text-gray-600">A invoice é montada a partir dos seus freelas. Cadastre um freela com o nome do contratante e volte aqui.</p>
                </div>
            ) : (
                <div className="min-h-full flex flex-col bg-gray-50">
                    {/* Etapas */}
                    <ol className="flex items-center gap-1 px-4 pt-4" aria-label="Etapas da invoice">
                        {PASSOS.map((p, i) => {
                            const atual = passo === p.n;
                            const feito = passo > p.n;
                            return (
                                <React.Fragment key={p.n}>
                                    {i > 0 && <li aria-hidden="true" className={`flex-1 h-0.5 rounded ${passo >= p.n ? 'bg-purple-500' : 'bg-gray-300'}`} />}
                                    <li>
                                        <button
                                            type="button"
                                            onClick={() => irPara(p.n)}
                                            disabled={emitida}
                                            aria-current={atual ? 'step' : undefined}
                                            className="flex items-center gap-1.5 disabled:cursor-default"
                                            data-dica={p.dica}
                                        >
                                            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${atual ? 'bg-purple-600 text-white' : feito ? 'bg-purple-100 text-purple-700' : 'bg-gray-200 text-gray-500'}`}>
                                                {feito ? '✓' : p.n}
                                            </span>
                                            <span className={`text-xs font-bold ${atual ? 'text-gray-900' : 'text-gray-500'}`}>{p.titulo}</span>
                                        </button>
                                    </li>
                                </React.Fragment>
                            );
                        })}
                    </ol>

                    <div className="flex-1 p-4 space-y-4">
                        {passo === 1 && etapaServicos}
                        {passo === 2 && etapaCobranca}
                        {passo === 3 && etapaEnviar}

                        {erro && (
                            <div className="bg-red-50 border-2 border-red-300 text-red-800 rounded-lg p-3 text-sm font-medium" role="alert">{erro}</div>
                        )}
                        {aviso && (
                            <div className="bg-yellow-50 border-2 border-yellow-300 text-yellow-800 rounded-lg p-3 text-sm font-medium" role="status">{aviso}</div>
                        )}
                    </div>

                    {/* Barra fixa: total e próximo passo */}
                    <div className="sticky bottom-0 bg-white border-t border-gray-200 px-4 py-3 flex items-center gap-3">
                        <div className="flex-1 min-w-0" data-dica="Soma dos serviços marcados, menos o que já entrou: é o valor que será cobrado nesta invoice.">
                            <p className="text-[11px] text-gray-500 truncate">{itens.length} serviço{itens.length !== 1 ? 's' : ''} • nº {numero}</p>
                            <p className="text-lg font-black text-gray-900 leading-tight">{brl(total - jaRecebido)}</p>
                        </div>
                        {passo > 1 && !emitida && (
                            <button type="button" onClick={() => irPara((passo - 1) as Passo)} className="bg-gray-100 text-gray-700 px-4 py-3 rounded-xl font-semibold text-sm" data-dica="Volta para a etapa anterior, sem perder o que já foi preenchido.">
                                Voltar
                            </button>
                        )}
                        {passo < 3 && (
                            <button
                                type="button"
                                onClick={() => irPara((passo + 1) as Passo)}
                                disabled={itens.length === 0}
                                className="bg-purple-600 hover:bg-purple-700 text-white px-5 py-3 rounded-xl font-semibold text-sm shadow disabled:opacity-50"
                                data-dica={passo === 1 ? 'Segue para escolher o vencimento e a forma de pagamento.' : 'Segue para conferir a invoice e enviar.'}
                            >
                                {passo === 1 ? 'Continuar' : 'Conferir'}
                            </button>
                        )}
                        {emitida && (
                            <button type="button" onClick={onClose} className="bg-purple-600 hover:bg-purple-700 text-white px-5 py-3 rounded-xl font-semibold text-sm shadow" data-dica="Fecha esta tela. A invoice já está guardada em Invoices.">
                                Concluir
                            </button>
                        )}
                    </div>
                </div>
            )}

            {conflitos.length > 0 && (
                <ConflitoInvoiceModal
                    key={conflitos[0].id}
                    freela={conflitos[0]}
                    outras={numerosDe(conflitos[0].id)}
                    esta="nova invoice"
                    restantes={conflitos.length - 1}
                    aoEnviar
                    onEscolher={resolverConflito}
                    onClose={() => setConflitos([])}
                />
            )}
            {dados && ReactDOM.createPortal(
                <DadosCobrancaModal isOpen={true} onClose={() => setDados(null)} aviso={dados.aviso} />,
                document.getElementById('modal-root') || document.body,
            )}
        </BaseModal>
    );
};

export default InvoiceModal;
