import React, { useCallback, useEffect, useMemo, useState } from 'react';
import BaseModal from './BaseModal';
import EntrarNaConta from '../EntrarNaConta';
import { useConta } from '../../contexts/ContaContext';
import { useLocalStorage } from '../../hooks/useLocalStorage';
import { Freela } from '../../types';
import { brl } from '../../services/formatoService';
import { hojeLocal } from '../../services/statusService';
import { addDays, formatDateBR } from '../../services/bloqueioService';
import { PixConfig, gerarPixCopiaECola, normalizarChavePix } from '../../services/pixService';
import { CHAVE_PIX_PADRAO } from './DadosCobrancaModal';
import {
    Trabalho, NovoTrabalho, STATUS_TRABALHO, EVENTO_BLOQUEIO_MUDOU, estrelas, mensagemDoErro,
    buscarTrabalhos, convidarParaTrabalho, responderConvite, cancelarTrabalho, cobrarTrabalho, informarPagamento, confirmarRecebimento, avaliarTrabalho,
} from '../../services/contaService';

interface TrabalhosModalProps {
    isOpen: boolean;
    onClose: () => void;
    convidar?: { id: number; nome: string } | null; // aberto pela Rede para convidar este contato
    freelas: Freela[];
    onAceito: (t: Trabalho) => void; // o trabalho entra na agenda do freela
    onRecebido: (t: Trabalho) => void; // o freela ligado ao trabalho fica pago
    onAbrirRede: () => void;
    onVerPerfil?: (usuarioId: number) => void; // página de perfil da outra pessoa (de lá dá para bloquear ou denunciar)
    onMudou: () => void; // os avisos do sino mudaram
    showToast: (message: string, type?: 'success' | 'error', duracao?: number) => void;
}

const inputClass = 'w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent';
const labelClass = 'block text-sm font-medium text-gray-700 mb-1';
const botao = 'py-2.5 rounded-lg text-sm font-semibold';
const chip = (ativo: boolean) => `flex-shrink-0 px-3 py-1.5 rounded-full border-2 text-xs font-semibold transition-colors ${ativo ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-gray-300 text-gray-700'}`;

const quandoDe = (t: Trabalho): string => {
    const dias = t.data_fim && t.data_fim > t.data ? `${formatDateBR(t.data).slice(0, 5)} a ${formatDateBR(t.data_fim)}` : formatDateBR(t.data);
    return t.hora_inicio ? `${dias} • ${t.hora_inicio}${t.hora_fim ? `–${t.hora_fim}` : ''}` : dias;
};

// O que este trabalho espera de MIM agora (é o que soma no sino)
const pedeAcao = (t: Trabalho): boolean =>
    (t.papel === 'freela' && (t.status === 'convite' || t.status === 'pago_informado')) || (t.papel === 'contratante' && t.status === 'cobrado');

const TrabalhosModal: React.FC<TrabalhosModalProps> = ({ isOpen, onClose, convidar, freelas, onAceito, onRecebido, onAbrirRede, onVerPerfil, onMudou, showToast }) => {
    const { usuario } = useConta();
    const hoje = hojeLocal();
    const [lista, setLista] = useState<Trabalho[] | null>(null);
    const [erro, setErro] = useState<string | null>(null);
    const [aba, setAba] = useState<'recebidos' | 'enviados'>('recebidos');
    const [aberto, setAberto] = useState<string | null>(null);
    const [ocupado, setOcupado] = useState(false);
    const [pixPadrao] = useLocalStorage<PixConfig | null>(CHAVE_PIX_PADRAO, null);

    // Formulário de convite
    const [alvo, setAlvo] = useState<{ id: number; nome: string } | null>(convidar || null);
    const [novo, setNovo] = useState<NovoTrabalho>({ titulo: '', descricao: '', data: '', hora_inicio: '', hora_fim: '', local: '', valor: 0, vencimento: '' });
    const [erroForm, setErroForm] = useState<string | null>(null);

    // Pequenos formulários dentro do cartão
    const [acao, setAcao] = useState<'recusar' | 'cancelar' | 'cobrar' | 'avaliar' | null>(null);
    const [texto, setTexto] = useState('');
    const [comPix, setComPix] = useState(true);
    const [nota, setNota] = useState(5);

    const carregar = useCallback(async () => {
        setErro(null);
        try {
            setLista(await buscarTrabalhos());
        } catch (e) {
            setErro(mensagemDoErro(e, 'Não foi possível carregar os trabalhos.'));
        }
    }, []);

    useEffect(() => { if (isOpen && usuario) carregar(); }, [isOpen, usuario, carregar]);
    useEffect(() => { if (convidar) setAba('enviados'); }, [convidar]);
    // Bloquear alguém encerra os convites sem resposta entre os dois
    useEffect(() => {
        if (!isOpen || !usuario) return;
        window.addEventListener(EVENTO_BLOQUEIO_MUDOU, carregar);
        return () => window.removeEventListener(EVENTO_BLOQUEIO_MUDOU, carregar);
    }, [isOpen, usuario, carregar]);

    const recebidos = useMemo(() => (lista || []).filter(t => t.papel === 'freela'), [lista]);
    const enviados = useMemo(() => (lista || []).filter(t => t.papel === 'contratante'), [lista]);
    const visiveis = aba === 'recebidos' ? recebidos : enviados;
    const pendentes = (l: Trabalho[]) => l.filter(pedeAcao).length;

    const executar = async (fazer: () => Promise<unknown>, ok: string, depois?: () => void) => {
        if (ocupado) return;
        setOcupado(true);
        try {
            await fazer();
            showToast(ok);
            setAcao(null);
            setTexto('');
            depois?.();
            await carregar();
            onMudou();
        } catch (e) {
            showToast(mensagemDoErro(e), 'error', 5000);
        } finally {
            setOcupado(false);
        }
    };

    const enviarConvite = async () => {
        if (!alvo) return;
        setErroForm(null);
        if (novo.titulo.trim().length < 3) return setErroForm('Diga qual é o trabalho.');
        if (!novo.data) return setErroForm('Informe a data do trabalho.');
        if (novo.data < hoje) return setErroForm('Essa data já passou.');
        if (!(novo.valor > 0)) return setErroForm('Informe o cachê combinado.');
        await executar(
            () => convidarParaTrabalho(alvo.id, { ...novo, titulo: novo.titulo.trim(), vencimento: novo.vencimento || null, hora_inicio: novo.hora_inicio || null, hora_fim: novo.hora_fim || null }),
            `Convite enviado para ${alvo.nome}.`,
            () => { setAlvo(null); setNovo({ titulo: '', descricao: '', data: '', hora_inicio: '', hora_fim: '', local: '', valor: 0, vencimento: '' }); },
        );
    };

    // PIX copia e cola com o valor do trabalho, pela chave guardada em "Meus dados de cobrança"
    const pixDe = (t: Trabalho): string => {
        if (!pixPadrao) return '';
        try {
            return gerarPixCopiaECola({ chave: normalizarChavePix(pixPadrao.tipo, pixPadrao.chave), nome: pixPadrao.nome, cidade: pixPadrao.cidade, valor: t.valor, txid: t.id.slice(0, 20) });
        } catch {
            return '';
        }
    };

    const copiar = async (conteudo: string) => {
        try {
            await navigator.clipboard.writeText(conteudo);
            showToast('PIX copiado! Cole no app do seu banco.');
        } catch {
            showToast('Não foi possível copiar. Selecione o código e copie.', 'error');
        }
    };

    const abrirAcao = (qual: typeof acao, t: Trabalho) => {
        setAcao(qual);
        setTexto(qual === 'cobrar' ? `Olá! Segue a cobrança de "${t.titulo}" (${formatDateBR(t.data)}): ${brl(t.valor)}.` : '');
        setNota(5);
        setComPix(true);
    };

    const cartao = (t: Trabalho) => {
        const st = STATUS_TRABALHO[t.status];
        const expandido = aberto === t.id;
        const naAgenda = freelas.some(f => f.job_id === t.id);
        const jaAconteceu = t.data <= hoje;
        const vivo = t.status === 'aceito' || t.status === 'cobrado' || t.status === 'pago_informado' || t.status === 'pago';
        const podeAvaliar = vivo && jaAconteceu;
        return (
            <article key={t.id} className={`bg-white rounded-xl shadow-sm overflow-hidden ${pedeAcao(t) ? 'ring-2 ring-indigo-400' : ''}`}>
                <button type="button" onClick={() => { setAberto(expandido ? null : t.id); setAcao(null); }} aria-expanded={expandido} data-dica={expandido ? 'Fecha os detalhes deste trabalho.' : 'Abre os detalhes e as ações deste trabalho.'} className="w-full text-left p-3">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-sm font-bold text-gray-900 truncate">{t.titulo}</p>
                            <p className="text-xs text-gray-600 truncate">{t.papel === 'freela' ? 'de' : 'para'} {t.outro.nome}</p>
                            <p className="text-xs text-gray-500">{quandoDe(t)}</p>
                        </div>
                        <div className="text-right flex-shrink-0">
                            <p className="text-base font-black text-gray-900 whitespace-nowrap">{brl(t.valor)}</p>
                            <span className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${st.selo}`}>{st.rotulo}</span>
                        </div>
                    </div>
                </button>
                {expandido && (
                    <div className="px-3 pb-3 pt-3 border-t border-gray-100 space-y-3">
                        {onVerPerfil && <button type="button" onClick={() => onVerPerfil(t.outro.id)} data-dica="Abre o perfil da outra pessoa: o que faz, avaliações, e os botões para bloquear ou denunciar." className="text-xs font-semibold text-indigo-700 underline">👤 Ver perfil de {t.outro.nome}</button>}
                        {t.local && <p className="text-sm text-gray-700">📍 {t.local}</p>}
                        {t.descricao && <p className="text-sm text-gray-700 whitespace-pre-line">{t.descricao}</p>}
                        {t.vencimento && <p className="text-xs text-gray-500">Pagamento combinado para {formatDateBR(t.vencimento)}</p>}
                        {t.motivo && <p className="text-xs text-gray-700 bg-gray-100 rounded-lg p-2">{t.motivo}</p>}

                        {/* Cobrança entregue */}
                        {(t.status === 'cobrado' || t.status === 'pago_informado') && (
                            <div className="bg-sky-50 border border-sky-200 rounded-lg p-3 space-y-2">
                                <p className="text-xs font-bold text-sky-900">{t.papel === 'contratante' ? `Cobrança de ${t.outro.nome}` : 'Sua cobrança'}</p>
                                {t.cobranca_msg && <p className="text-sm text-gray-800 whitespace-pre-line">{t.cobranca_msg}</p>}
                                {t.cobranca_pix && (
                                    <>
                                        <p data-dica="Código PIX com o valor deste trabalho. Copie e cole no app do banco." className="text-[10px] font-mono text-gray-600 break-all bg-white rounded p-2 select-all">{t.cobranca_pix}</p>
                                        {t.papel === 'contratante' && <button type="button" onClick={() => copiar(t.cobranca_pix!)} data-dica="Copia o código PIX para você colar no app do seu banco e pagar." className={`w-full bg-sky-600 hover:bg-sky-700 text-white ${botao}`}>📋 Copiar o PIX de {brl(t.valor)}</button>}
                                    </>
                                )}
                            </div>
                        )}

                        {/* Pequenos formulários */}
                        {acao === 'recusar' || acao === 'cancelar' ? (
                            <div className="bg-red-50 border-2 border-red-200 rounded-lg p-3 space-y-2">
                                <label className="block text-xs font-semibold text-red-900">{acao === 'recusar' ? 'Quer dizer o motivo? (opcional)' : 'Motivo do cancelamento (opcional)'}
                                    <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={200} data-dica="O outro lado vê este motivo." className="w-full mt-1 p-2 border border-red-300 rounded-lg text-sm" placeholder="Ex.: já tenho compromisso nesse dia" />
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                    <button type="button" disabled={ocupado} onClick={() => (acao === 'recusar'
                                        ? executar(() => responderConvite(t.id, false, texto.trim()), 'Convite recusado.')
                                        : executar(() => cancelarTrabalho(t.id, texto.trim()), 'Trabalho cancelado.'))} data-dica="Confirma. O outro lado é avisado." className={`bg-red-600 hover:bg-red-700 text-white disabled:opacity-60 ${botao}`}>{acao === 'recusar' ? 'Recusar convite' : 'Cancelar trabalho'}</button>
                                    <button type="button" onClick={() => setAcao(null)} data-dica="Volta sem mudar nada." className={`bg-white border border-gray-300 text-gray-700 ${botao}`}>Voltar</button>
                                </div>
                            </div>
                        ) : acao === 'cobrar' ? (
                            <div className="bg-sky-50 border-2 border-sky-200 rounded-lg p-3 space-y-2">
                                <label className="block text-xs font-semibold text-sky-900">Mensagem da cobrança
                                    <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={3} maxLength={500} data-dica="Texto que o contratante lê junto com a cobrança." className="w-full mt-1 p-2 border border-sky-300 rounded-lg text-sm" />
                                </label>
                                {pixPadrao ? (
                                    <label data-dica="Manda junto o código PIX com o valor do trabalho, pela sua chave guardada em Meus dados de cobrança." className="flex items-center gap-2 text-xs text-gray-800 cursor-pointer">
                                        <input type="checkbox" checked={comPix} onChange={(e) => setComPix(e.target.checked)} className="h-4 w-4 rounded text-sky-600" />
                                        Incluir PIX copia e cola de {brl(t.valor)}
                                    </label>
                                ) : (
                                    <p className="text-xs text-gray-600">Para mandar o PIX junto, cadastre sua chave em Invoices › Meus dados.</p>
                                )}
                                <div className="grid grid-cols-2 gap-2">
                                    <button type="button" disabled={ocupado} onClick={() => executar(() => cobrarTrabalho(t.id, texto.trim(), comPix ? pixDe(t) : ''), `Cobrança entregue a ${t.outro.nome}.`)} data-dica="Entrega a cobrança ao contratante dentro do app." className={`bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-60 ${botao}`}>Enviar cobrança</button>
                                    <button type="button" onClick={() => setAcao(null)} data-dica="Volta sem enviar." className={`bg-white border border-gray-300 text-gray-700 ${botao}`}>Voltar</button>
                                </div>
                            </div>
                        ) : acao === 'avaliar' ? (
                            <div className="bg-amber-50 border-2 border-amber-200 rounded-lg p-3 space-y-2">
                                <p className="text-xs font-semibold text-amber-900">Como foi trabalhar com {t.outro.nome}?</p>
                                <div className="flex justify-center gap-1" role="radiogroup" aria-label="Nota de 1 a 5">
                                    {[1, 2, 3, 4, 5].map(n => (
                                        <button key={n} type="button" role="radio" aria-checked={nota === n} onClick={() => setNota(n)} data-dica={`Dá nota ${n} de 5.`} className={`text-3xl leading-none ${n <= nota ? 'text-amber-500' : 'text-gray-300'}`}>★</button>
                                    ))}
                                </div>
                                <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={300} data-dica="Comentário curto que aparece no perfil da pessoa na Rede, com o seu nome." className="w-full p-2 border border-amber-300 rounded-lg text-sm" placeholder="Comentário (opcional): pontual, pagou em dia..." />
                                <p className="text-[11px] text-gray-600">A nota e o comentário aparecem no perfil de {t.outro.nome} na Rede, com o seu nome.</p>
                                <div className="grid grid-cols-2 gap-2">
                                    <button type="button" disabled={ocupado} onClick={() => executar(() => avaliarTrabalho(t.id, nota, texto.trim()), 'Avaliação enviada. Obrigado!')} data-dica="Publica a sua avaliação." className={`bg-amber-500 hover:bg-amber-600 text-black disabled:opacity-60 ${botao}`}>Enviar avaliação</button>
                                    <button type="button" onClick={() => setAcao(null)} data-dica="Volta sem avaliar." className={`bg-white border border-gray-300 text-gray-700 ${botao}`}>Voltar</button>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {/* Freela */}
                                {t.papel === 'freela' && t.status === 'convite' && (
                                    <div className="grid grid-cols-2 gap-2">
                                        <button type="button" disabled={ocupado} onClick={() => executar(() => responderConvite(t.id, true), 'Convite aceito! O trabalho entrou na sua agenda.', () => onAceito(t))} data-dica="Aceita o convite. O trabalho entra na sua agenda como um freela, com data, valor e contratante." className={`bg-green-600 hover:bg-green-700 text-white disabled:opacity-60 ${botao}`}>✅ Aceitar</button>
                                        <button type="button" onClick={() => abrirAcao('recusar', t)} data-dica="Recusa o convite. Você pode dizer o motivo." className={`bg-gray-100 text-gray-800 ${botao}`}>Recusar</button>
                                    </div>
                                )}
                                {t.papel === 'freela' && vivo && !naAgenda && (
                                    <button type="button" onClick={() => { onAceito(t); showToast('Trabalho adicionado à sua agenda.'); }} data-dica="Põe este trabalho na sua agenda como um freela." className={`w-full bg-white border border-gray-300 text-gray-800 ${botao}`}>📅 Pôr na minha agenda</button>
                                )}
                                {t.papel === 'freela' && (t.status === 'aceito' || t.status === 'cobrado') && (
                                    <div className="grid grid-cols-2 gap-2">
                                        <button type="button" onClick={() => abrirAcao('cobrar', t)} data-dica="Entrega a cobrança ao contratante dentro do app, com mensagem e PIX." className={`bg-sky-600 hover:bg-sky-700 text-white ${botao}`}>{t.status === 'cobrado' ? 'Cobrar de novo' : '🧾 Enviar cobrança'}</button>
                                        <button type="button" disabled={ocupado} onClick={() => executar(() => confirmarRecebimento(t.id, true), 'Recebimento confirmado!', () => onRecebido(t))} data-dica="O dinheiro já entrou? Marca o trabalho e o freela da sua agenda como pagos." className={`bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 ${botao}`}>💰 Já recebi</button>
                                    </div>
                                )}
                                {t.papel === 'freela' && t.status === 'pago_informado' && (
                                    <>
                                        <p className="text-sm font-semibold text-indigo-900 bg-indigo-50 rounded-lg p-2">{t.outro.nome} avisou que pagou. O dinheiro entrou?</p>
                                        <div className="grid grid-cols-2 gap-2">
                                            <button type="button" disabled={ocupado} onClick={() => executar(() => confirmarRecebimento(t.id, true), 'Recebimento confirmado!', () => onRecebido(t))} data-dica="Confirma que o dinheiro entrou. O freela da sua agenda fica pago." className={`bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 ${botao}`}>✅ Recebi</button>
                                            <button type="button" disabled={ocupado} onClick={() => executar(() => confirmarRecebimento(t.id, false), 'Avisamos que ainda não entrou.')} data-dica="O dinheiro ainda não entrou: o trabalho volta a constar como cobrado." className={`bg-gray-100 text-gray-800 disabled:opacity-60 ${botao}`}>Ainda não entrou</button>
                                        </div>
                                    </>
                                )}
                                {/* Contratante */}
                                {t.papel === 'contratante' && (t.status === 'aceito' || t.status === 'cobrado') && (
                                    <button type="button" disabled={ocupado} onClick={() => executar(() => informarPagamento(t.id), `Avisamos ${t.outro.nome} de que você pagou.`)} data-dica="Avisa o freela de que você fez o pagamento. Ele confirma quando o dinheiro entrar." className={`w-full bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-60 ${botao}`}>💸 Já paguei</button>
                                )}
                                {t.papel === 'contratante' && t.status === 'pago_informado' && <p className="text-sm text-indigo-900 bg-indigo-50 rounded-lg p-2">Você avisou que pagou. Aguardando {t.outro.nome} confirmar o recebimento.</p>}
                                {t.papel === 'contratante' && t.status === 'convite' && <p className="text-sm text-amber-900 bg-amber-50 rounded-lg p-2">Aguardando {t.outro.nome} responder.</p>}
                                {/* Os dois */}
                                {podeAvaliar && (
                                    <button type="button" onClick={() => abrirAcao('avaliar', t)} data-dica="Dá uma nota de 1 a 5 para quem trabalhou com você. Aparece no perfil dele na Rede." className={`w-full bg-amber-100 text-amber-900 ${botao}`}>
                                        {t.minha_nota ? `Sua nota: ${estrelas(t.minha_nota)} (mudar)` : '⭐ Avaliar'}
                                    </button>
                                )}
                                {t.nota_recebida && <p className="text-xs text-gray-600 text-center">{t.outro.nome} avaliou você: <span className="text-amber-500">{estrelas(t.nota_recebida)}</span></p>}
                                {(t.status === 'convite' || t.status === 'aceito' || t.status === 'cobrado') && !(t.papel === 'freela' && t.status === 'convite') && (
                                    <button type="button" onClick={() => abrirAcao('cancelar', t)} data-dica="Desiste deste trabalho. O outro lado é avisado e vê o motivo." className="w-full text-xs font-semibold text-red-600 py-1">Cancelar este trabalho</button>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </article>
        );
    };

    if (alvo && usuario) {
        return (
            <BaseModal isOpen={isOpen} onClose={() => setAlvo(null)} title="Convidar para um trabalho" titleIcon="📨" headerGradient="from-indigo-600 to-blue-600" applyPhoneAspectRatio={false}>
                <div className="p-5 space-y-4">
                    <p className="text-sm text-gray-700 bg-indigo-50 border border-indigo-200 rounded-lg p-3">Convite para <strong>{alvo.nome}</strong>. Se aceitar, o trabalho entra na agenda dele com estes dados, e a cobrança e o pagamento ficam registrados aqui.</p>
                    <div data-dica="Nome curto do trabalho, como ele vai aparecer na agenda do freela.">
                        <label htmlFor="tbTitulo" className={labelClass}>Qual é o trabalho? *</label>
                        <input id="tbTitulo" value={novo.titulo} onChange={(e) => setNovo({ ...novo, titulo: e.target.value })} maxLength={90} className={inputClass} placeholder="Ex.: Técnico de PA no Festival de Inverno" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <div data-dica="Dia do trabalho.">
                            <label htmlFor="tbData" className={labelClass}>Data *</label>
                            <input id="tbData" type="date" value={novo.data} min={hoje} onChange={(e) => setNovo({ ...novo, data: e.target.value, vencimento: novo.vencimento || (e.target.value ? addDays(e.target.value, 7) : '') })} className={inputClass} />
                        </div>
                        <div data-dica="Cachê combinado, em reais.">
                            <label htmlFor="tbValor" className={labelClass}>Cachê (R$) *</label>
                            <input id="tbValor" type="number" inputMode="decimal" min="0" step="0.01" value={novo.valor || ''} onChange={(e) => setNovo({ ...novo, valor: e.target.value === '' ? 0 : parseFloat(e.target.value) })} className={inputClass} placeholder="0,00" />
                        </div>
                        <div data-dica="Hora em que o trabalho começa.">
                            <label htmlFor="tbIni" className={labelClass}>Início</label>
                            <input id="tbIni" type="time" value={novo.hora_inicio || ''} onChange={(e) => setNovo({ ...novo, hora_inicio: e.target.value })} className={inputClass} />
                        </div>
                        <div data-dica="Hora em que o trabalho termina.">
                            <label htmlFor="tbFim" className={labelClass}>Fim</label>
                            <input id="tbFim" type="time" value={novo.hora_fim || ''} onChange={(e) => setNovo({ ...novo, hora_fim: e.target.value })} className={inputClass} />
                        </div>
                    </div>
                    <div data-dica="Nome do lugar ou endereço.">
                        <label htmlFor="tbLocal" className={labelClass}>Local</label>
                        <input id="tbLocal" value={novo.local || ''} onChange={(e) => setNovo({ ...novo, local: e.target.value })} maxLength={100} className={inputClass} placeholder="Nome do lugar ou endereço" />
                    </div>
                    <div data-dica="Dia combinado para você pagar o freela.">
                        <label htmlFor="tbVenc" className={labelClass}>Pagamento até</label>
                        <input id="tbVenc" type="date" value={novo.vencimento || ''} min={novo.data || hoje} onChange={(e) => setNovo({ ...novo, vencimento: e.target.value })} className={inputClass} />
                    </div>
                    <div data-dica="Detalhes que o freela precisa saber: horário de montagem, equipamento, traje.">
                        <label htmlFor="tbDesc" className={labelClass}>Detalhes</label>
                        <textarea id="tbDesc" rows={3} value={novo.descricao || ''} onChange={(e) => setNovo({ ...novo, descricao: e.target.value })} maxLength={800} className={inputClass} placeholder="Horário de montagem, equipamento, traje..." />
                    </div>
                    {erroForm && <div className="bg-red-50 border-2 border-red-300 text-red-800 rounded-lg p-3 text-sm font-medium" role="alert">🚫 {erroForm}</div>}
                    <button type="button" onClick={enviarConvite} disabled={ocupado} data-dica="Envia o convite. O freela é avisado no sino do app." className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white py-3 rounded-lg font-semibold">{ocupado ? 'Enviando...' : 'Enviar convite'}</button>
                </div>
            </BaseModal>
        );
    }

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title="Trabalhos" titleIcon="💼" headerGradient="from-indigo-600 to-blue-600" applyPhoneAspectRatio={false}>
            <div className="p-4 space-y-3 bg-gray-50 min-h-full">
                {!usuario ? (
                    <EntrarNaConta motivo="Entre para receber convites de trabalho, enviar a cobrança e avaliar quem trabalhou com você." />
                ) : (
                    <>
                        <div className="flex gap-2 overflow-x-auto">
                            <button type="button" onClick={() => setAba('recebidos')} data-dica="Convites que você recebeu como freela." className={chip(aba === 'recebidos')}>📥 Recebi{pendentes(recebidos) > 0 ? ` (${pendentes(recebidos)})` : ''}</button>
                            <button type="button" onClick={() => setAba('enviados')} data-dica="Convites que você enviou como contratante." className={chip(aba === 'enviados')}>📤 Enviei{pendentes(enviados) > 0 ? ` (${pendentes(enviados)})` : ''}</button>
                        </div>
                        {aba === 'enviados' && (
                            <button type="button" onClick={onAbrirRede} data-dica="Abre os seus contatos da Rede para escolher quem convidar." className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-lg font-semibold">📨 Convidar um contato</button>
                        )}
                        {erro && <div className="bg-red-50 border-2 border-red-300 text-red-800 rounded-lg p-3 text-sm" role="alert">🚫 {erro} <button type="button" onClick={carregar} data-dica="Tenta carregar de novo." className="underline font-semibold">Tentar de novo</button></div>}
                        {lista === null && !erro && <p className="text-sm text-gray-500 text-center py-6">Carregando...</p>}
                        {lista !== null && visiveis.length === 0 && (
                            <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                                <p className="text-4xl">{aba === 'recebidos' ? '📥' : '📤'}</p>
                                <p className="text-sm font-bold text-gray-900 mt-2">{aba === 'recebidos' ? 'Nenhum convite ainda' : 'Você ainda não convidou ninguém'}</p>
                                <p className="text-xs text-gray-600 mt-1">
                                    {aba === 'recebidos'
                                        ? 'Quando um contato da Rede convidar você para um trabalho, ele aparece aqui para aceitar ou recusar.'
                                        : 'Convide um contato da Rede: se ele aceitar, o trabalho entra na agenda dele e a cobrança chega aqui.'}
                                </p>
                            </div>
                        )}
                        {visiveis.map(cartao)}
                        <p className="text-[11px] text-gray-500 text-center">O pagamento é feito por fora (PIX ou transferência). O app registra a cobrança, o aviso de pagamento e a confirmação de quem recebeu.</p>
                    </>
                )}
            </div>
        </BaseModal>
    );
};

export default TrabalhosModal;
