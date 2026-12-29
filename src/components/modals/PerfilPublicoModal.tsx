import React, { useCallback, useEffect, useState } from 'react';
import BaseModal from './BaseModal';
import LinksDoPerfil from '../LinksDoPerfil';
import SeloDrt from '../SeloDrt';
import { PainelBloquear, PainelDenunciarPessoa } from '../PainelPessoa';
import { areaPorId, lugarDe } from '../../services/perfilService';
import { ErroApi, PerfilPublico, TipoOcorrencia, TIPOS_OCORRENCIA, buscarPerfilPublico, desbloquearPessoa, estrelas, mensagemDoErro, quandoFoi } from '../../services/contaService';

interface PerfilPublicoModalProps {
    usuarioId: number;
    onClose: () => void;
    onEditar?: () => void; // quando é o meu próprio perfil
    onConvidar?: (membro: { id: number; nome: string }) => void;
    showToast: (message: string, type?: 'success' | 'error', duration?: number) => void;
}

const Numero: React.FC<{ valor: string; rotulo: string; dica: string }> = ({ valor, rotulo, dica }) => (
    <div data-dica={dica} className="flex-1 min-w-0 text-center">
        <p className="text-xl font-black text-gray-900 leading-tight">{valor}</p>
        <p className="text-[11px] text-gray-500 leading-tight">{rotulo}</p>
    </div>
);

// Página de perfil de uma pessoa da Rede: o que ela faz, o que já fez pelo app e o que dizem dela.
const PerfilPublicoModal: React.FC<PerfilPublicoModalProps> = ({ usuarioId, onClose, onEditar, onConvidar, showToast }) => {
    const [dados, setDados] = useState<PerfilPublico | null>(null);
    const [erro, setErro] = useState<string | null>(null);
    const [bloqueada, setBloqueada] = useState(false); // eu bloqueei esta pessoa
    const [painel, setPainel] = useState<'bloquear' | 'denunciar' | null>(null);

    const carregar = useCallback(() => {
        let vivo = true;
        setDados(null);
        setErro(null);
        setBloqueada(false);
        setPainel(null);
        buscarPerfilPublico(usuarioId)
            .then(d => { if (vivo) setDados(d); })
            .catch(e => {
                if (!vivo) return;
                if (e instanceof ErroApi && e.codigo === 'voce_bloqueou') setBloqueada(true);
                else setErro(mensagemDoErro(e, 'Não foi possível abrir este perfil.'));
            });
        return () => { vivo = false; };
    }, [usuarioId]);

    useEffect(() => carregar(), [carregar]);

    const desbloquear = async () => {
        try {
            await desbloquearPessoa(usuarioId);
            showToast('Pessoa desbloqueada.');
            carregar();
        } catch (e) {
            showToast(mensagemDoErro(e), 'error');
        }
    };

    const m = dados?.perfil;
    const parceiro = !!m?.tipos.includes('parceiro');
    const freela = !!m?.tipos.includes('freela') || !parceiro;
    const hist = dados?.meu_historico;

    return (
        <BaseModal isOpen={true} onClose={onClose} title="Perfil" titleIcon="👤" maxWidth="sm:max-w-2xl" applyPhoneAspectRatio={false}>
            <div className="bg-gray-50 min-h-full">
                {erro && <div className="p-4"><p className="bg-red-50 border-2 border-red-300 text-red-800 rounded-lg p-3 text-sm" role="alert">🚫 {erro}</p></div>}
                {bloqueada && (
                    <div className="p-4"><div className="bg-white rounded-xl shadow-sm p-6 text-center space-y-2">
                        <p className="text-4xl">🚫</p>
                        <p className="text-sm font-bold text-gray-900">Você bloqueou esta pessoa</p>
                        <p className="text-xs text-gray-600">Vocês não se veem no Mural nem na Rede. Desbloqueie para abrir o perfil de novo.</p>
                        <button type="button" onClick={desbloquear} data-dica="Desfaz o bloqueio. Vocês voltam a se ver no app e o contato, se havia, volta também." className="bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm font-semibold px-4 py-2 rounded-lg">Desbloquear</button>
                    </div></div>
                )}
                {!dados && !erro && !bloqueada && <p className="text-sm text-gray-500 text-center py-10">Carregando...</p>}
                {dados && m && (
                    <>
                        {/* Capa da marca e foto, como um cartão de visita */}
                        <div className="h-20" style={{ background: 'linear-gradient(135deg, #0d0d0d 0%, #2a2005 70%, #ffbf05 160%)' }} />
                        <div className="px-4 -mt-10 pb-4 space-y-3">
                            <div className="bg-white rounded-xl shadow-sm p-4">
                                <div className="flex items-end gap-3 -mt-12">
                                    {m.foto
                                        ? <img src={m.foto} alt="" referrerPolicy="no-referrer" className="w-24 h-24 rounded-full border-4 border-white bg-white flex-shrink-0" />
                                        : <span className="w-24 h-24 rounded-full border-4 border-white bg-[#ffbf05] flex items-center justify-center text-4xl flex-shrink-0">{parceiro && !m.tipos.includes('freela') ? '🏢' : '👤'}</span>}
                                    {dados.eu && onEditar && <button type="button" onClick={onEditar} data-dica="Abre o seu perfil para mudar nome, áreas, funções, texto e links." className="ml-auto mb-1 text-xs font-semibold border border-gray-300 text-gray-800 rounded-full px-3 py-1.5">✏️ Editar perfil</button>}
                                </div>
                                <h2 className="mt-2 text-xl font-black text-gray-900 leading-tight">{m.nome}{m.verificado && <span data-dica="O administrador confirmou esta pessoa ou empresa." className="ml-1.5 text-sm text-sky-600">✓ verificado</span>}</h2>
                                <p className="text-sm text-gray-700">{m.areas.flatMap(a => m.funcoes[a] || []).slice(0, 4).join(' · ') || (parceiro ? 'Parceiro do setor' : 'Freela')}</p>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    {parceiro ? (m.tipos.includes('freela') ? 'Freela e parceiro' : 'Parceiro') : 'Freela'}{lugarDe(m) ? ` • 📍 ${lugarDe(m)}` : ''} • no app desde {dados.desde}
                                </p>
                                {m.drt && <p className="mt-1.5"><SeloDrt drt={m.drt} completo /></p>}
                                <div className="mt-3 pt-3 border-t border-gray-100 flex divide-x divide-gray-100">
                                    <Numero valor={m.reputacao ? `★ ${m.reputacao.media.toFixed(1).replace('.', ',')}` : '—'} rotulo={m.reputacao ? `${m.reputacao.n} avaliaç${m.reputacao.n > 1 ? 'ões' : 'ão'}` : 'sem avaliações'} dica="Média das notas recebidas em trabalhos combinados pelo app." />
                                    {freela && <Numero valor={String(dados.trabalhos_como_freela)} rotulo="trabalhos feitos pelo app" dica="Trabalhos aceitos pelo app que já aconteceram." />}
                                    {(parceiro || dados.trabalhos_como_contratante > 0) && <Numero valor={String(dados.trabalhos_como_contratante)} rotulo="contratações pelo app" dica="Vezes em que esta pessoa contratou alguém pelo app." />}
                                    {dados.posts_no_ar > 0 && <Numero valor={String(dados.posts_no_ar)} rotulo={dados.posts_no_ar > 1 ? 'posts no Mural' : 'post no Mural'} dica="Posts desta pessoa que estão no ar no Mural." />}
                                </div>
                            </div>

                            {dados.eu && <p className="text-xs text-gray-600 bg-amber-50 border border-amber-200 rounded-lg p-2.5">É assim que os outros veem você na Rede. O perfil só aparece para quem você deixar: marque "aparecer na Rede" em Meu perfil. WhatsApp e e-mail nunca ficam aqui.</p>}

                            {!dados.eu && onConvidar && dados.pode_convidar && (
                                <button type="button" onClick={() => onConvidar({ id: m.id, nome: m.nome })} data-dica="Envia um convite de trabalho a esta pessoa, com data e cachê." className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-lg font-semibold">📨 Convidar para um trabalho</button>
                            )}

                            {hist && (
                                <section data-dica="Só você vê: quantas vezes contratou esta pessoa e as ocorrências que anotou nos seus eventos." className="bg-white rounded-xl shadow-sm p-4 border-l-4 border-indigo-400">
                                    <h3 className="text-sm font-black text-gray-900">🔒 Seu histórico com {m.nome.split(' ')[0]}</h3>
                                    <p className="text-sm text-gray-700 mt-1">{hist.trabalhos > 0 ? `Você já contratou ${hist.trabalhos} ${hist.trabalhos > 1 ? 'vezes' : 'vez'} pelo app.` : 'Ainda sem trabalhos aceitos com você.'}</p>
                                    {Object.keys(hist.ocorrencias).length > 0 && (
                                        <p className="mt-2 flex flex-wrap gap-1.5">
                                            {(Object.keys(hist.ocorrencias) as TipoOcorrencia[]).map(t => (
                                                <span key={t} className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${TIPOS_OCORRENCIA[t].selo}`}>{TIPOS_OCORRENCIA[t].icone} {hist.ocorrencias[t]} {TIPOS_OCORRENCIA[t].rotulo.toLowerCase()}</span>
                                            ))}
                                        </p>
                                    )}
                                    <p className="text-[11px] text-gray-500 mt-2">Só você vê este quadro.</p>
                                </section>
                            )}

                            {m.sobre && (
                                <section className="bg-white rounded-xl shadow-sm p-4">
                                    <h3 className="text-sm font-black text-gray-900">Sobre</h3>
                                    <p className="text-sm text-gray-700 whitespace-pre-line mt-1">{m.sobre}</p>
                                </section>
                            )}

                            {m.areas.length > 0 && (
                                <section className="bg-white rounded-xl shadow-sm p-4 space-y-3">
                                    <h3 className="text-sm font-black text-gray-900">Áreas e funções</h3>
                                    {m.areas.map(id => {
                                        const a = areaPorId(id);
                                        if (!a) return null;
                                        const funcoes = m.funcoes[id] || [];
                                        return (
                                            <div key={id}>
                                                <p className="text-sm font-semibold text-gray-900">{a.icone} {a.nome}</p>
                                                {funcoes.length > 0 && <p className="mt-1 flex flex-wrap gap-1.5">{funcoes.map(f => <span key={f} className="text-xs bg-gray-100 text-gray-800 rounded-full px-2.5 py-1">{f}</span>)}</p>}
                                            </div>
                                        );
                                    })}
                                </section>
                            )}

                            {(m.linkedin || m.instagram) && (
                                <section className="bg-white rounded-xl shadow-sm p-4 space-y-2">
                                    <h3 className="text-sm font-black text-gray-900">Currículo e portfólio</h3>
                                    <p className="text-xs text-gray-600">Experiência, formação e trabalhos anteriores estão nas páginas da própria pessoa:</p>
                                    <LinksDoPerfil linkedin={m.linkedin} instagram={m.instagram} nome={m.nome} />
                                </section>
                            )}
                            {dados.eu && !m.linkedin && (
                                <p className="text-xs text-gray-600 bg-white rounded-xl shadow-sm p-3">💡 Ponha o endereço do seu LinkedIn em Meu perfil: quem pensa em contratar você abre o seu currículo com um toque.</p>
                            )}

                            <section className="bg-white rounded-xl shadow-sm p-4">
                                <h3 className="text-sm font-black text-gray-900">Avaliações{dados.avaliacoes.length > 0 ? ` (${m.reputacao?.n ?? dados.avaliacoes.length})` : ''}</h3>
                                {dados.avaliacoes.length === 0 ? (
                                    <p className="text-sm text-gray-500 mt-1">Ainda sem avaliações. Elas vêm de trabalhos combinados e pagos pelo app, um de cada lado.</p>
                                ) : (
                                    <ul className="mt-2 divide-y divide-gray-100">
                                        {dados.avaliacoes.map((a, i) => (
                                            <li key={i} className="py-2">
                                                <p className="text-sm"><span className="text-amber-500">{estrelas(a.nota)}</span> <span className="font-semibold text-gray-900">{a.quem}</span> <span className="text-[11px] text-gray-500">• {a.como === 'contratante' ? 'contratou' : 'trabalhou para'} • {quandoFoi(a.quando)}</span></p>
                                                {a.comentario && <p className="text-sm text-gray-700 mt-0.5">{a.comentario}</p>}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </section>

                            {!dados.eu && (painel === 'bloquear' ? (
                                <PainelBloquear pessoa={{ id: m.id, nome: m.nome }} onFechar={() => setPainel(null)} onBloqueou={onClose} showToast={showToast} />
                            ) : painel === 'denunciar' ? (
                                <PainelDenunciarPessoa pessoa={{ id: m.id, nome: m.nome }} onFechar={() => setPainel(null)} onBloqueou={onClose} showToast={showToast} />
                            ) : (
                                <div className="grid grid-cols-2 gap-2">
                                    <button type="button" onClick={() => setPainel('bloquear')} data-dica="Abre a confirmação para bloquear: vocês deixam de se ver no app. A pessoa não é avisada." className="bg-white border border-red-200 text-red-700 py-2.5 rounded-lg text-sm font-semibold">🚫 Bloquear</button>
                                    <button type="button" onClick={() => setPainel('denunciar')} data-dica="Avisa a administração do app de que esta pessoa fez algo errado." className="bg-white border border-red-200 text-red-700 py-2.5 rounded-lg text-sm font-semibold">🚩 Denunciar</button>
                                </div>
                            ))}
                        </div>
                    </>
                )}
            </div>
        </BaseModal>
    );
};

export default PerfilPublicoModal;
