import React, { useMemo, useState } from 'react';
import ReactDOM from 'react-dom';
import { Freela } from '../types';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { nameKey } from '../services/textService';
import { periodoFreelaTexto } from '../services/bloqueioService';
import { Marca, MARCA_PADRAO } from '../services/marcaService';
import {
    InvoiceOps, InvoiceRegistro, InvoiceData, SituacaoInvoice, SITUACAO_INVOICE,
    situacaoInvoice, saldoInvoice, gerarInvoicePdf, nomeArquivoInvoice, prazoInvoice,
} from '../services/invoiceService';
import DadosCobrancaModal, { CHAVE_MARCA } from './modals/DadosCobrancaModal';
import ConflitoInvoiceModal from './modals/ConflitoInvoiceModal';
import { brl, mascararValor, valorDoTexto } from '../services/formatoService';
import { invoicesPorFreela, recebidoPelaInvoice } from '../services/invoiceRecebimentoService';
import { hojeLocal } from '../services/statusService';
import { ratear, recebidoDe, temParcial } from '../services/recebimentoService';
import { ehNativo, compartilharArquivo, verPdfNoAparelho } from '../services/nativoService';

interface InvoicesTabProps {
    freelas: Freela[];
    ops: InvoiceOps;
    onNova: () => void; // abre a criação de uma invoice
}

type Filtro = 'todas' | 'abertas' | 'vencidas' | 'pagas' | 'canceladas';

const dataBR = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('pt-BR');
const hojeStr = () => hojeLocal();
const emAberto = (s: SituacaoInvoice) => s === 'aberta' || s === 'vencida' || s === 'parcial';

const DICA_SITUACAO: Record<SituacaoInvoice, string> = {
    paga: 'O pagamento desta invoice já entrou.',
    parcial: 'Parte do valor desta invoice já entrou (baixa parcial ou freelas pagos um a um).',
    vencida: 'Passou do vencimento e ainda não foi paga.',
    aberta: 'Enviada e aguardando o pagamento, dentro do prazo.',
    cancelada: 'Invoice cancelada: não conta nos totais.',
};

const STATUS_FREELA: Record<string, { texto: string; cor: string }> = {
    pago: { texto: 'Pago', cor: 'text-green-700' },
    pendente: { texto: 'Pendente', cor: 'text-amber-700' },
    atrasada: { texto: 'Atrasado', cor: 'text-red-600' },
};

const InvoicesTab: React.FC<InvoicesTabProps> = ({ freelas, ops, onNova }) => {
    const hoje = hojeStr();
    const [filtro, setFiltro] = useState<Filtro>('todas');
    const [busca, setBusca] = useState('');
    const [expandida, setExpandida] = useState<string | null>(null);
    const [dadosAbertos, setDadosAbertos] = useState(false);

    const lista = useMemo(() => ops.lista
        .map(inv => ({ inv, ...situacaoInvoice(inv, freelas, hoje), saldo: saldoInvoice(inv, freelas) }))
        .sort((a, b) => b.inv.emissao.localeCompare(a.inv.emissao) || b.inv.numero.localeCompare(a.inv.numero)),
    [ops.lista, freelas, hoje]);

    // Freelas que estão em mais de uma invoice (de antes de o app impedir isso)
    const onde = useMemo(() => invoicesPorFreela(ops.lista), [ops.lista]);
    const abertas = lista.filter(x => emAberto(x.situacao));
    const vencidas = lista.filter(x => x.situacao === 'vencida');
    const pagas = lista.filter(x => x.situacao === 'paga');
    const soma = (xs: typeof lista) => xs.reduce((s, x) => s + x.inv.total, 0);
    // Em aberto conta só o que falta entrar (invoice paga em parte)
    const somaFalta = (xs: typeof lista) => xs.reduce((s, x) => s + x.saldo.falta, 0);
    const termo = nameKey(busca);
    const visiveis = lista
        .filter(x => filtro === 'todas'
            || (filtro === 'abertas' && emAberto(x.situacao))
            || (filtro === 'vencidas' && x.situacao === 'vencida')
            || (filtro === 'pagas' && x.situacao === 'paga')
            || (filtro === 'canceladas' && x.situacao === 'cancelada'))
        .filter(x => !termo || nameKey(x.inv.contratante).includes(termo) || x.inv.numero.includes(termo));

    // Ações que valem sempre: criar uma invoice e ajustar os dados que entram em todas
    const acoes = (
        <div className="grid grid-cols-5 gap-2">
            <button
                onClick={onNova}
                className="col-span-3 bg-purple-600 hover:bg-purple-700 text-white py-3 rounded-xl text-sm font-semibold shadow flex items-center justify-center gap-2"
                data-dica="Monta uma cobrança em 3 etapas: escolher os serviços, definir vencimento e pagamento, conferir e enviar."
            >
                <span className="text-lg leading-none">+</span> Nova invoice
            </button>
            <button
                onClick={() => setDadosAbertos(true)}
                className="col-span-2 bg-white text-gray-800 border border-gray-300 py-3 rounded-xl text-sm font-semibold"
                data-dica="Seu nome, CPF ou CNPJ, chave PIX, logo e cor. Preenche uma vez e vale para todas as invoices."
            >
                ⚙️ Meus dados
            </button>
        </div>
    );
    const janelaDeDados = dadosAbertos && ReactDOM.createPortal(
        <DadosCobrancaModal isOpen={true} onClose={() => setDadosAbertos(false)} />,
        document.getElementById('modal-root') || document.body,
    );

    if (ops.lista.length === 0) {
        return (
            <div className="space-y-3">
                <div className="bg-white rounded-xl shadow-sm p-6 text-center space-y-3">
                    <p className="text-4xl">🧾</p>
                    <p className="text-sm font-bold text-gray-900">Nenhuma invoice emitida ainda</p>
                    <p className="text-xs text-gray-600">
                        A invoice é a cobrança que você manda ao contratante: um PDF com os serviços, o total, o vencimento e o PIX.
                        Depois de enviada, ela fica aqui para você dar baixa quando for paga e tirar a 2ª via.
                    </p>
                </div>
                {acoes}
                {janelaDeDados}
            </div>
        );
    }

    const chips: { id: Filtro; texto: string; dica: string }[] = [
        { id: 'todas', texto: `Todas (${lista.length})`, dica: 'Mostra todas as invoices emitidas.' },
        { id: 'abertas', texto: `Em aberto (${abertas.length})`, dica: 'Mostra só as que ainda não foram pagas.' },
        ...(vencidas.length > 0 ? [{ id: 'vencidas' as Filtro, texto: `Vencidas (${vencidas.length})`, dica: 'Mostra só as que passaram do vencimento sem pagamento.' }] : []),
        { id: 'pagas', texto: `Pagas (${pagas.length})`, dica: 'Mostra só as que já foram pagas.' },
        { id: 'canceladas', texto: 'Canceladas', dica: 'Mostra só as invoices canceladas.' },
    ];

    return (
        <div className="space-y-3">
            {acoes}

            <div className="grid grid-cols-2 gap-3">
                <div className="bg-white rounded-xl shadow-sm p-3 border-l-4 border-amber-400" data-dica="Soma das invoices enviadas que ainda não foram pagas.">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">A receber</p>
                    <p className="text-lg font-black text-gray-900 leading-tight">{brl(somaFalta(abertas))}</p>
                    <p className="text-[11px] text-gray-500">{abertas.length} invoice{abertas.length !== 1 ? 's' : ''} em aberto</p>
                </div>
                <div className="bg-white rounded-xl shadow-sm p-3 border-l-4 border-green-500" data-dica="Soma das invoices que já foram pagas.">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-gray-500">Recebido</p>
                    <p className="text-lg font-black text-gray-900 leading-tight">{brl(soma(pagas) + abertas.reduce((t, x) => t + x.saldo.recebido, 0))}</p>
                    <p className="text-[11px] text-gray-500">{pagas.length} invoice{pagas.length !== 1 ? 's' : ''} paga{pagas.length !== 1 ? 's' : ''}</p>
                </div>
            </div>
            {vencidas.length > 0 && (
                <button
                    onClick={() => setFiltro('vencidas')}
                    className="w-full text-left bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2"
                    data-dica="Mostra só as invoices vencidas, para você cobrar o contratante."
                >
                    <span className="text-xs font-semibold text-red-800">
                        {vencidas.length} invoice{vencidas.length !== 1 ? 's' : ''} vencida{vencidas.length !== 1 ? 's' : ''}: {brl(somaFalta(vencidas))}
                    </span>
                    <span className="text-xs font-bold text-red-700 flex-shrink-0">Ver</span>
                </button>
            )}

            <div className="bg-white rounded-xl shadow-sm p-3 space-y-2">
                <div className="flex flex-wrap gap-1.5">
                    {chips.map(c => (
                        <button
                            key={c.id}
                            onClick={() => setFiltro(c.id)}
                            aria-pressed={filtro === c.id}
                            className={`text-xs font-semibold px-2.5 py-1.5 rounded-full ${filtro === c.id ? 'bg-purple-600 text-white' : 'bg-gray-100 text-gray-700'}`}
                            data-dica={c.dica}
                        >
                            {c.texto}
                        </button>
                    ))}
                </div>
                <input
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Buscar por contratante ou nº"
                    aria-label="Buscar invoice"
                    data-dica="Digite o nome do contratante ou o número da invoice para achar rápido."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                />
            </div>

            {visiveis.length === 0 ? (
                <p className="text-center text-sm text-gray-500 py-6">Nenhuma invoice neste filtro.</p>
            ) : (
                <div className="space-y-2.5">
                    {visiveis.map(x => (
                        <CartaoInvoice
                            key={x.inv.id}
                            inv={x.inv}
                            situacao={x.situacao}
                            pagaEm={x.pagaEm}
                            freelas={freelas}
                            onde={onde}
                            ops={ops}
                            hoje={hoje}
                            aberto={expandida === x.inv.id}
                            onAlternar={() => setExpandida(expandida === x.inv.id ? null : x.inv.id)}
                        />
                    ))}
                </div>
            )}
            {janelaDeDados}
        </div>
    );
};

const CartaoInvoice: React.FC<{
    inv: InvoiceRegistro;
    situacao: SituacaoInvoice;
    pagaEm: string | null;
    freelas: Freela[];
    onde: Map<string, InvoiceRegistro[]>;
    ops: InvoiceOps;
    hoje: string;
    aberto: boolean;
    onAlternar: () => void;
}> = ({ inv, situacao, pagaEm, freelas, onde, ops, hoje, aberto, onAlternar }) => {
    const [marca] = useLocalStorage<Marca>(CHAVE_MARCA, MARCA_PADRAO);
    const [confirmar, setConfirmar] = useState<'pagar' | 'cancelar' | 'excluir' | null>(null);
    const [dataPagamento, setDataPagamento] = useState(hoje);
    // Baixa: tudo o que falta ou só uma parte (dividida entre os freelas)
    const [quanto, setQuanto] = useState<'tudo' | 'parte'>('tudo');
    const [valorParte, setValorParte] = useState('');
    const saldo = saldoInvoice(inv, freelas);
    const baixas = inv.baixas || [];
    const valorDigitado = Math.round((parseFloat(valorParte.replace(',', '.')) || 0) * 100) / 100;
    const atuaisDaInvoice = inv.itens.map(i => freelas.find(f => f.id === i.id)).filter((f): f is Freela => !!f);
    const previa = quanto === 'parte' && valorDigitado > 0 ? ratear(atuaisDaInvoice, valorDigitado) : {};
    const parteValida = valorDigitado > 0 && valorDigitado <= saldo.falta + 0.004;

    const confirmarBaixa = () => {
        const data = dataPagamento || hoje;
        if (quanto === 'tudo') {
            // Nada recebido antes: baixa integral de sempre. Já havia parte recebida: quita o que falta.
            if (saldo.recebido > 0) ops.pagarParte(inv.id, saldo.falta, data); else ops.pagar(inv.id, data);
        } else {
            if (!parteValida) return;
            ops.pagarParte(inv.id, valorDigitado, data);
        }
        setConfirmar(null);
        setSegundaVia(null);
        setValorParte('');
        setQuanto('tudo');
    };

    // Baixa rápida, ao lado do total: digita quanto entrou e dá Enter (vale a data de hoje)
    const [rapido, setRapido] = useState('');
    const valorRapido = valorDoTexto(rapido);
    const rapidoDemais = valorRapido > saldo.falta + 0.004;
    const baixaRapida = (e: React.FormEvent) => {
        e.preventDefault();
        if (valorRapido <= 0 || rapidoDemais) return;
        ops.pagarParte(inv.id, valorRapido, hoje);
        setRapido('');
        setSegundaVia(null);
    };

    // Freelas desta invoice que também estão em outra: a pessoa escolhe de qual cada um sai
    const repetidos = situacao === 'cancelada' ? [] : inv.itens
        .map(f => ({ freela: f, outras: (onde.get(f.id) || []).filter(i => i.id !== inv.id) }))
        .filter(x => x.outras.length > 0);
    const [resolvendo, setResolvendo] = useState(false);
    const resolver = (sairDe: 'esta' | 'outra', todos: boolean) => {
        const alvo = todos ? repetidos : repetidos.slice(0, 1);
        // Um par de invoices por vez, com todos os freelas em comum
        const outra = alvo[0].outras[0];
        const ids = alvo.filter(x => x.outras.some(o => o.id === outra.id)).map(x => x.freela.id);
        if (sairDe === 'outra') ops.moverFreelas(ids, outra.id, inv.id); else ops.moverFreelas(ids, inv.id, outra.id);
        setSegundaVia(null);
        if (repetidos.length <= ids.length) setResolvendo(false);
    };
    const recebidoPorEla = recebidoPelaInvoice(inv, freelas);
    const [gerando, setGerando] = useState(false);
    const [segundaVia, setSegundaVia] = useState<{ blob: Blob; arquivo: string } | null>(null);
    const [aviso, setAviso] = useState<string | null>(null);

    const estilo = SITUACAO_INVOICE[situacao];
    const n = inv.itens.length;

    // A 2ª via sai com os dados da emissão; paga, vira recibo (sem PIX)
    const gerarSegundaVia = async () => {
        setGerando(true);
        setAviso(null);
        try {
            const dados: InvoiceData = {
                numero: inv.numero,
                emissao: inv.emissao,
                vencimento: inv.vencimento,
                prestador: inv.prestador,
                contratante: inv.contratante,
                cliente: inv.cliente || null,
                itens: inv.itens,
                observacoes: inv.observacoes || undefined,
                pix: inv.pix,
                marca: { ...marca, cor: inv.cor || marca.cor },
                segundaVia: true,
                pagaEm: situacao === 'paga' ? pagaEm : null,
                // Paga em parte: a 2ª via cobra só o saldo
                recebido: situacao === 'paga' ? 0 : saldo.recebido,
                recebimentos: (inv.baixas || []).map(b => ({ data: b.data, valor: b.valor })),
            };
            const blob = await gerarInvoicePdf(dados);
            setSegundaVia({ blob, arquivo: nomeArquivoInvoice(dados).replace('.pdf', '-2a-via.pdf') });
        } catch (e) {
            console.error('Falha ao gerar 2ª via:', e);
            setAviso('Não foi possível gerar a 2ª via. Tente novamente.');
        } finally {
            setGerando(false);
        }
    };

    const baixar = () => {
        if (!segundaVia) return;
        // No app das lojas não existe "download": o PDF sai pelo compartilhar do celular
        if (ehNativo()) { void compartilharArquivo(segundaVia.blob, segundaVia.arquivo); return; }
        const url = URL.createObjectURL(segundaVia.blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = segundaVia.arquivo;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 10000);
    };

    const abrir = () => {
        if (!segundaVia) return;
        if (ehNativo()) { void verPdfNoAparelho(segundaVia.blob, segundaVia.arquivo); return; }
        const url = URL.createObjectURL(segundaVia.blob);
        const janela = window.open(url, '_blank');
        if (!janela) {
            baixar();
            setAviso('O navegador bloqueou a nova aba: o PDF foi baixado. Abra o arquivo para imprimir.');
        }
        setTimeout(() => URL.revokeObjectURL(url), 60000);
    };

    const enviar = async () => {
        if (!segundaVia) return;
        if (await compartilharArquivo(segundaVia.blob, segundaVia.arquivo)) return;
        const arquivo = new File([segundaVia.blob], segundaVia.arquivo, { type: 'application/pdf' });
        const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
        if (nav.canShare && nav.canShare({ files: [arquivo] })) {
            try {
                await nav.share({ files: [arquivo], title: `Invoice ${inv.numero} (2ª via)`, text: saldo.recebido > 0 && saldo.falta > 0
                    ? `Segue a 2ª via da invoice nº ${inv.numero}: total de ${brl(inv.total)}, já recebido ${brl(saldo.recebido)}, saldo de ${brl(saldo.falta)}.`
                    : `Segue a 2ª via da invoice nº ${inv.numero} (${brl(inv.total)}).` });
            } catch (e) {
                if ((e as Error).name !== 'AbortError') setAviso('Não foi possível compartilhar. Use "Baixar".');
            }
        } else {
            baixar();
            setAviso('Este navegador não envia arquivos direto para outros apps. O PDF foi baixado.');
        }
    };

    const prazo = prazoInvoice(inv.vencimento, hoje);
    const quando = situacao === 'paga'
        ? (pagaEm ? `paga em ${dataBR(pagaEm)}` : 'paga')
        : situacao === 'cancelada'
            ? `emitida em ${dataBR(inv.emissao)}`
            : `${prazo.texto} (${dataBR(inv.vencimento)})`;
    const emCobranca = situacao !== 'cancelada' && situacao !== 'paga';
    const botaoMenor = 'py-2.5 rounded-lg text-sm font-semibold';

    return (
        <div className={`bg-white rounded-xl shadow-sm overflow-hidden ${situacao === 'cancelada' ? 'opacity-70' : ''}`}>
            <div className="flex items-stretch">
                <button
                    onClick={onAlternar}
                    className="flex-1 min-w-0 text-left p-3 pr-2 flex items-start"
                    aria-expanded={aberto}
                    data-dica={aberto ? 'Fecha os detalhes desta invoice.' : 'Abre os serviços desta invoice e as ações: dar baixa, 2ª via e cancelar.'}
                >
                    <div className="min-w-0 w-full">
                        <p className="text-sm font-bold text-gray-900 truncate">{inv.contratante}</p>
                        <p className="text-[11px] text-gray-500 mt-0.5">Nº {inv.numero} • {n} serviço{n !== 1 ? 's' : ''}</p>
                        <p className={`text-[11px] mt-0.5 ${emCobranca && prazo.vencida ? 'text-red-600 font-semibold' : 'text-gray-500'}`}>{quando}</p>
                        {repetidos.length > 0 && <p className="text-[11px] mt-0.5 font-semibold text-amber-700">⚠️ {repetidos.length} freela{repetidos.length !== 1 ? 's' : ''} em outra invoice</p>}
                    </div>
                </button>
                <div className="text-right flex-shrink-0 p-3 pl-0">
                    <div onClick={onAlternar} className="cursor-pointer">
                        <p className="text-base font-black text-gray-900 whitespace-nowrap">{brl(inv.total)}</p>
                        {situacao === 'parcial' && saldo.recebido > 0 && <p className="text-[11px] font-semibold text-sky-700 whitespace-nowrap" data-dica="Quanto ainda falta entrar desta invoice.">falta {brl(saldo.falta)}</p>}
                        <span className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${estilo.selo}`} data-dica={DICA_SITUACAO[situacao]}>{estilo.texto}</span>
                    </div>
                    {emCobranca && (
                        <form onSubmit={baixaRapida} className="mt-2" noValidate>
                            <label htmlFor={`parcial-${inv.id}`} className="block text-[10px] font-semibold text-gray-500 mb-0.5">Recebi uma parte</label>
                            <div className="flex items-stretch justify-end">
                                <input
                                    id={`parcial-${inv.id}`}
                                    type="text"
                                    inputMode="decimal"
                                    enterKeyHint="done"
                                    autoComplete="off"
                                    value={rapido}
                                    onChange={(e) => setRapido(mascararValor(e.target.value, rapido))}
                                    placeholder="R$ 0,00"
                                    aria-invalid={rapidoDemais}
                                    aria-describedby={rapidoDemais ? `parcial-erro-${inv.id}` : undefined}
                                    data-dica="Pagamento parcial: digite quanto entrou e dê Enter. O valor abate do que falta nesta invoice, com a data de hoje. Para usar outra data, toque em Recebi."
                                    className={`w-24 px-2 py-1.5 border rounded-l-lg text-sm text-right text-gray-900 bg-white ${rapidoDemais ? 'border-red-500' : 'border-gray-300'}`}
                                />
                                <button type="submit" disabled={valorRapido <= 0 || rapidoDemais} aria-label="Dar baixa neste valor" data-dica="Dá baixa no valor digitado, com a data de hoje. É o mesmo que apertar Enter." className="px-2.5 rounded-r-lg bg-green-600 text-white text-sm font-bold disabled:opacity-40">✓</button>
                            </div>
                            {rapidoDemais && <p id={`parcial-erro-${inv.id}`} role="alert" className="mt-1 text-[11px] font-semibold text-red-700 max-w-[8.5rem] ml-auto">Maior do que falta ({brl(saldo.falta)})</p>}
                        </form>
                    )}
                </div>
            </div>

            {aberto && (
                <div className="px-3 pb-3 space-y-3 border-t border-gray-100 pt-3">
                    {repetidos.length > 0 && (
                        <div className="bg-amber-50 border border-amber-300 rounded-lg p-2.5 flex items-center justify-between gap-2">
                            <p className="text-xs text-amber-900">
                                {repetidos.length === 1 ? <><strong>{repetidos[0].freela.descricao}</strong> também está</> : <><strong>{repetidos.length} freelas</strong> também estão</>} na invoice {[...new Set(repetidos.flatMap(x => x.outras.map(o => o.numero)))].join(' e ')}. Cada freela só pode ficar em uma.
                            </p>
                            <button type="button" onClick={() => setResolvendo(true)} className="flex-shrink-0 text-xs font-bold text-amber-900 border border-amber-500 rounded-lg px-3 py-2" data-dica="Pergunta de qual das duas invoices cada freela repetido deve sair.">Resolver</button>
                        </div>
                    )}
                    {resolvendo && repetidos.length > 0 && (
                        <ConflitoInvoiceModal
                            key={repetidos[0].freela.id}
                            freela={repetidos[0].freela}
                            outras={[repetidos[0].outras[0].numero]}
                            esta={`invoice ${inv.numero}`}
                            restantes={repetidos.filter(x => x.outras.some(o => o.id === repetidos[0].outras[0].id)).length - 1}
                            onEscolher={resolver}
                            onClose={() => setResolvendo(false)}
                        />
                    )}
                    <ul className="space-y-1.5">
                        {inv.itens.map(item => {
                            const atual = freelas.find(f => f.id === item.id);
                            const st = atual ? STATUS_FREELA[atual.status] || STATUS_FREELA.pendente : null;
                            return (
                                <li key={item.id} className="flex items-start justify-between gap-2 text-xs">
                                    <div className="min-w-0">
                                        <p className="text-gray-800 font-semibold truncate">{item.descricao}</p>
                                        <p className="text-gray-500">
                                            {periodoFreelaTexto(item)}
                                            {st ? <span className={`font-semibold ${st.cor}`} data-dica="Situação de hoje deste freela na sua agenda."> • {st.texto}</span> : <span className="text-gray-400" data-dica="Este freela foi apagado da agenda depois da emissão. A invoice guarda os dados dele."> • freela excluído</span>}
                                        </p>
                                    </div>
                                    <span className="text-right flex-shrink-0">
                                        <span className="block font-bold text-gray-900 whitespace-nowrap">{brl(item.valor)}</span>
                                        {atual && temParcial(atual) && <span className="block text-[11px] font-semibold text-sky-700 whitespace-nowrap" data-dica="Parte deste freela que já entrou pelas baixas parciais.">recebido {brl(recebidoDe(atual))}</span>}
                                    </span>
                                </li>
                            );
                        })}
                    </ul>

                    {/* Baixa do pagamento */}
                    {emCobranca && confirmar === 'pagar' && (
                        <div className="bg-green-50 border-2 border-green-300 rounded-lg p-3 space-y-3">
                            <div className="grid grid-cols-2 gap-1 bg-white border border-green-200 p-1 rounded-lg">
                                <button type="button" onClick={() => setQuanto('tudo')} aria-pressed={quanto === 'tudo'} data-dica="O contratante pagou tudo o que faltava desta invoice." className={`py-2 rounded-md text-xs font-bold ${quanto === 'tudo' ? 'bg-green-600 text-white' : 'text-gray-600'}`}>Tudo ({brl(saldo.falta)})</button>
                                <button type="button" onClick={() => setQuanto('parte')} aria-pressed={quanto === 'parte'} data-dica="O contratante pagou só uma parte. Você informa o valor e o app divide entre os freelas, na proporção de cada um." className={`py-2 rounded-md text-xs font-bold ${quanto === 'parte' ? 'bg-green-600 text-white' : 'text-gray-600'}`}>Só uma parte</button>
                            </div>
                            {quanto === 'tudo' ? (
                                <p className="text-xs text-green-900 font-semibold">
                                    {saldo.recebido > 0
                                        ? `Entram os ${brl(saldo.falta)} que faltam e os freelas desta invoice ficam pagos.`
                                        : `Os ${n} freela${n !== 1 ? 's' : ''} desta invoice ${n !== 1 ? 'serão marcados' : 'será marcado'} como pago${n !== 1 ? 's' : ''}.`}
                                </p>
                            ) : (
                                <>
                                    <label className="block text-xs text-green-900" data-dica="Quanto entrou agora. O app divide entre os freelas em aberto desta invoice, na proporção do que falta em cada um.">
                                        Valor recebido agora (falta {brl(saldo.falta)})
                                        <input type="number" inputMode="decimal" min="0" step="0.01" value={valorParte} onChange={(e) => setValorParte(e.target.value)} className="w-full mt-1 p-2 border border-green-300 rounded-lg text-sm" placeholder="0,00" autoFocus />
                                    </label>
                                    {valorDigitado > saldo.falta + 0.004 && <p className="text-xs font-semibold text-red-700">O valor é maior do que falta receber ({brl(saldo.falta)}).</p>}
                                    {parteValida && (
                                        <div className="bg-white border border-green-200 rounded-lg p-2 space-y-1" data-dica="Como o valor será dividido. Cada freela continua pendente até receber o total.">
                                            <p className="text-[11px] font-bold text-gray-700">Divisão proporcional</p>
                                            {atuaisDaInvoice.filter(f => previa[f.id]).map(f => {
                                                const depois = Math.round((recebidoDe(f) + previa[f.id]) * 100) / 100;
                                                return (
                                                    <p key={f.id} className="flex justify-between gap-2 text-[11px] text-gray-700">
                                                        <span className="truncate">{f.descricao}</span>
                                                        <span className="flex-shrink-0 font-semibold">+ {brl(previa[f.id])} <span className="font-normal text-gray-500">({depois >= f.valor - 0.004 ? 'quita' : `fica ${brl(depois)} de ${brl(f.valor)}`})</span></span>
                                                    </p>
                                                );
                                            })}
                                            <p className="text-[11px] text-gray-600 pt-1 border-t border-green-100">Depois desta baixa ainda falta {brl(Math.max(0, saldo.falta - valorDigitado))}.</p>
                                        </div>
                                    )}
                                </>
                            )}
                            <label className="block text-xs text-green-900" data-dica="O dia em que o dinheiro entrou.">
                                Data do pagamento
                                <input type="date" value={dataPagamento} max={hoje} onChange={(e) => setDataPagamento(e.target.value)} className="w-full mt-1 p-2 border border-green-300 rounded-lg text-sm" />
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                                <button onClick={confirmarBaixa} disabled={quanto === 'parte' && !parteValida} className={`bg-green-600 hover:bg-green-700 text-white disabled:opacity-50 ${botaoMenor}`} data-dica={quanto === 'parte' ? 'Registra esta parte e divide entre os freelas. A invoice segue em aberto pelo que falta.' : 'Marca a invoice e os freelas dela como pagos nesta data.'}>
                                    {quanto === 'parte' ? 'Dar baixa parcial' : 'Confirmar'}
                                </button>
                                <button onClick={() => setConfirmar(null)} className={`bg-gray-100 text-gray-700 ${botaoMenor}`} data-dica="Volta sem dar baixa.">Voltar</button>
                            </div>
                        </div>
                    )}
                    {baixas.length > 0 && confirmar !== 'pagar' && (
                        <div className="bg-sky-50 border border-sky-200 rounded-lg p-2.5 space-y-1.5">
                            <p className="text-xs font-bold text-sky-900">Recebido em partes: {brl(saldo.recebido)} de {brl(inv.total)}{saldo.falta > 0 ? ` • falta ${brl(saldo.falta)}` : ''}</p>
                            {baixas.map((b, i) => (
                                <div key={b.id} className="flex items-center justify-between gap-2 text-xs text-sky-900">
                                    <span>{dataBR(b.data)} • {brl(b.valor)}</span>
                                    {i === baixas.length - 1 && !inv.paga_em && (
                                        <button onClick={() => { ops.desfazerBaixa(inv.id, b.id); setSegundaVia(null); }} className="font-semibold underline" data-dica="Desfaz esta baixa: o valor sai dos freelas e volta a constar como a receber.">Desfazer</button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                    {situacao === 'paga' && (
                        <div className="flex items-center justify-between gap-2 bg-green-50 border border-green-200 rounded-lg p-2.5">
                            <p className="text-xs text-green-900 font-semibold">
                                {inv.paga_em ? `Paga em ${dataBR(inv.paga_em)}` : 'Todos os freelas já foram pagos'}
                            </p>
                            {inv.paga_em && (
                                <button onClick={() => { ops.desfazerPagamento(inv.id); setSegundaVia(null); }} className="text-xs font-semibold text-green-800 underline" data-dica="Desfaz a baixa: a invoice volta a ficar em aberto e os freelas que ela marcou voltam a pendentes.">
                                    Desfazer
                                </button>
                            )}
                        </div>
                    )}

                    {/* 2ª via pronta: o que fazer com ela */}
                    {segundaVia && (
                        <div className="bg-gray-50 rounded-lg p-2.5 space-y-2">
                            <p className="text-xs font-bold text-gray-800 text-center">{situacao === 'paga' ? 'Recibo pronto (2ª via com "PAGO")' : '2ª via pronta'}</p>
                            <div className="grid grid-cols-3 gap-2">
                                <button onClick={enviar} className="bg-green-600 hover:bg-green-700 text-white py-2 rounded-lg text-xs font-semibold" data-dica="Abre o WhatsApp, o e-mail ou outro app com o PDF anexado.">📤 Enviar</button>
                                <button onClick={abrir} className="bg-white border border-gray-300 text-gray-800 py-2 rounded-lg text-xs font-semibold" data-dica="Abre o PDF, para ver ou imprimir.">👁️ Ver</button>
                                <button onClick={baixar} className="bg-white border border-gray-300 text-gray-800 py-2 rounded-lg text-xs font-semibold" data-dica="Salva o PDF no aparelho.">⬇️ Baixar</button>
                            </div>
                        </div>
                    )}

                    {/* Ações */}
                    {confirmar !== 'pagar' && !segundaVia && (
                        <div className={`grid gap-2 ${emCobranca ? 'grid-cols-2' : 'grid-cols-1'}`}>
                            {emCobranca && (
                                <button onClick={() => setConfirmar('pagar')} className={`bg-green-600 hover:bg-green-700 text-white ${botaoMenor}`} data-dica="Dá baixa: tudo o que falta ou só uma parte. Na baixa parcial o app divide o valor entre os freelas.">
                                    ✅ Recebi
                                </button>
                            )}
                            <button onClick={gerarSegundaVia} disabled={gerando} className={`bg-white border border-gray-300 text-gray-800 disabled:opacity-60 ${botaoMenor}`} data-dica={situacao === 'paga' ? 'Monta o recibo: o mesmo PDF com o selo de pago, sem o PIX.' : 'Monta de novo o PDF desta invoice, igual ao que foi enviado.'}>
                                {gerando ? 'Montando…' : situacao === 'paga' ? '📄 Recibo' : '📄 2ª via'}
                            </button>
                        </div>
                    )}
                    {aviso && <p className="text-xs text-amber-700 font-semibold" role="status">{aviso}</p>}

                    {/* Cancelar / excluir */}
                    {situacao !== 'cancelada' && (
                        confirmar === 'cancelar' ? (
                            <div className="bg-red-50 border-2 border-red-200 rounded-lg p-3 space-y-2">
                                <p className="text-xs text-red-900 font-semibold">
                                    Cancelar a invoice {inv.numero}? {recebidoPorEla > 0
                                        ? `Os ${brl(recebidoPorEla)} recebidos por ela deixam de contar, e os freelas voltam a ficar em aberto. Depois você pode excluir a invoice.`
                                        : 'Ela continua na lista como cancelada e os freelas não mudam. Depois você pode excluir.'}
                                </p>
                                <div className="grid grid-cols-2 gap-2">
                                    <button onClick={() => { ops.cancelar(inv.id); setConfirmar(null); }} className={`bg-red-600 hover:bg-red-700 text-white ${botaoMenor}`} data-dica="Confirma o cancelamento. Os freelas ficam livres para entrar em outra invoice.">Cancelar invoice</button>
                                    <button onClick={() => setConfirmar(null)} className={`bg-gray-100 text-gray-700 ${botaoMenor}`} data-dica="Volta sem cancelar.">Voltar</button>
                                </div>
                            </div>
                        ) : confirmar !== 'pagar' && (
                            <button onClick={() => setConfirmar('cancelar')} className="w-full text-xs font-semibold text-red-600 py-1" data-dica="Use quando a cobrança não vale mais (erro, serviço desmarcado). O que entrou por ela deixa de contar. Pede confirmação antes.">Cancelar esta invoice</button>
                        )
                    )}
                    {situacao === 'cancelada' && (
                        confirmar === 'excluir' ? (
                            <div className="bg-red-50 border-2 border-red-200 rounded-lg p-3 space-y-2">
                                <p className="text-xs text-red-900 font-semibold">
                                    Excluir de vez a invoice {inv.numero}? {recebidoPorEla > 0 ? `Os ${brl(recebidoPorEla)} que ainda constam como recebidos por ela voltam a ficar a receber. ` : ''}Isso não pode ser desfeito.
                                </p>
                                <div className="grid grid-cols-2 gap-2">
                                    <button onClick={() => ops.excluir(inv.id)} className={`bg-red-600 hover:bg-red-700 text-white ${botaoMenor}`} data-dica="Apaga esta invoice da lista para sempre.">Excluir</button>
                                    <button onClick={() => setConfirmar(null)} className={`bg-gray-100 text-gray-700 ${botaoMenor}`} data-dica="Volta sem excluir.">Voltar</button>
                                </div>
                            </div>
                        ) : (
                            <button onClick={() => setConfirmar('excluir')} className="w-full text-xs font-semibold text-red-600 py-1" data-dica="Tira esta invoice cancelada da lista. Pede confirmação antes.">Excluir invoice cancelada</button>
                        )
                    )}
                </div>
            )}
        </div>
    );
};

export default InvoicesTab;
