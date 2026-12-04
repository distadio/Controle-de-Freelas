import React, { useState } from 'react';
import BaseModal from './BaseModal';
import { useConta } from '../../contexts/ContaContext';
import { Perfil, AREAS, UFS, lugarDe } from '../../services/perfilService';
import { TipoPost, TIPOS_POST } from '../../services/muralService';
import { whatsappNumero } from '../../services/subService';
import { hojeLocal } from '../../services/statusService';
import { NovoPost, StatusPost, PostDoDono, criarPost, editarPost, mensagemDoErro } from '../../services/contaService';

interface PublicarModalProps {
    isOpen: boolean;
    onClose: () => void;
    perfil: Perfil | null;
    onPublicado: (status: StatusPost, editado: boolean) => void;
    postParaEditar?: PostDoDono | null; // preenchido: a tela corrige esse post em vez de criar outro
}

// "São Paulo, SP" volta a ser cidade e estado para o formulário de edição
const lerRegiao = (regiao?: string | null): { onde: 'cidade' | 'brasil' | 'online'; cidade: string; uf: string } => {
    const r = (regiao || '').trim();
    if (r === 'Todo o Brasil') return { onde: 'brasil', cidade: '', uf: '' };
    if (r === 'Online') return { onde: 'online', cidade: '', uf: '' };
    const partes = r.split(',').map(p => p.trim()).filter(Boolean);
    const ultima = partes[partes.length - 1] || '';
    if (UFS.includes(ultima)) return { onde: 'cidade', cidade: partes.slice(0, -1).join(', '), uf: ultima };
    return { onde: 'cidade', cidade: r, uf: '' };
};

const inputClass = 'w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent';
const labelClass = 'block text-sm font-medium text-gray-700 mb-1';
const opcional = <span className="text-gray-400 font-normal">(opcional)</span>;
const chip = (ativo: boolean) =>
    `px-3 py-2 rounded-full border-2 text-sm font-semibold transition-colors ${ativo ? 'bg-purple-600 border-purple-600 text-white' : 'bg-white border-gray-300 text-gray-700'}`;

const DICAS: Record<TipoPost, string> = {
    freela: 'Ex.: Preciso de técnico de monitor para sábado',
    vaga: 'Ex.: Vaga fixa de operador de luz',
    curso: 'Ex.: Curso de RF para shows',
    workshop: 'Ex.: Workshop de console de luz',
    novidade: 'Ex.: Chegou a nova linha de microfones',
    comunicado: 'Ex.: Aviso para toda a rede',
};

const PublicarModal: React.FC<PublicarModalProps> = ({ isOpen, onClose, perfil, onPublicado, postParaEditar }) => {
    const ed = postParaEditar || null;
    const regiaoEd = ed ? lerRegiao(ed.regiao) : null;
    const { usuario } = useConta();
    const confiavel = usuario?.papel === 'admin' || usuario?.papel === 'verificado';
    const tipos = (Object.keys(TIPOS_POST) as TipoPost[]).filter(t => t !== 'comunicado' || usuario?.admin);

    const [tipo, setTipo] = useState<TipoPost>(ed?.tipo || 'freela');
    const [titulo, setTitulo] = useState(ed?.titulo || '');
    const [texto, setTexto] = useState(ed?.texto || '');
    const [autor, setAutor] = useState(ed?.autor.nome || perfil?.nome || usuario?.nome || '');
    const [todas, setTodas] = useState(ed?.areas === 'todas');
    const [areas, setAreas] = useState<string[]>(() => (ed ? (Array.isArray(ed.areas) ? ed.areas : []) : (perfil?.areas || []).slice(0, 2)));
    const [ondeTipo, setOndeTipo] = useState<'cidade' | 'brasil' | 'online'>(regiaoEd?.onde || 'cidade');
    const [cidade, setCidade] = useState(regiaoEd ? regiaoEd.cidade : perfil?.cidade || '');
    const [uf, setUf] = useState(regiaoEd ? regiaoEd.uf : perfil?.uf || '');
    const [data, setData] = useState(ed?.data || '');
    const [dataFim, setDataFim] = useState(ed?.data_fim || '');
    const [hora, setHora] = useState(ed?.hora || '');
    const [local, setLocal] = useState(ed?.local || '');
    const [valor, setValor] = useState(ed?.valor || '');
    const [whatsapp, setWhatsapp] = useState(ed ? ed.contato?.whatsapp || '' : perfil?.whatsapp || '');
    const [email, setEmail] = useState(ed?.contato?.email || '');
    const [link, setLink] = useState(ed?.link || '');
    const [instagram, setInstagram] = useState(ed?.instagram || '');
    const [exigeDrt, setExigeDrt] = useState(!!ed?.exige_drt);
    const [erro, setErro] = useState<string | null>(null);
    const [enviando, setEnviando] = useState(false);

    const limiteAreas = confiavel ? AREAS.length : 4;

    const alternarArea = (id: string) => {
        setErro(null);
        setAreas(prev => {
            if (prev.includes(id)) return prev.filter(a => a !== id);
            if (prev.length >= limiteAreas) {
                setErro(`Escolha até ${limiteAreas} áreas. Assim o post chega em quem interessa.`);
                return prev;
            }
            return [...prev, id];
        });
    };

    const comHttps = (v: string) => {
        const t = v.trim();
        return t && !/^https?:\/\//i.test(t) ? `https://${t}` : t.replace(/^http:\/\//i, 'https://');
    };

    const publicar = async () => {
        setErro(null);
        if (titulo.trim().length < 4) return setErro('Escreva um título.');
        if (texto.trim().length < 10) return setErro('Escreva o texto do post, com os detalhes.');
        if (!autor.trim()) return setErro('Diga quem está publicando (seu nome ou o da empresa).');
        if (!todas && areas.length === 0) return setErro('Escolha ao menos uma área para o post.');
        if (dataFim && !data) return setErro('Preencha a data de início.');
        if (data && dataFim && dataFim < data) return setErro('A data final é antes da data de início.');
        if (whatsapp.trim() && !whatsappNumero(whatsapp)) return setErro('WhatsApp inválido. Use o número com DDD, ex.: 11 99999-0000.');
        if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErro('E-mail de contato inválido.');

        const regiao = ondeTipo === 'brasil' ? 'Todo o Brasil' : ondeTipo === 'online' ? 'Online' : lugarDe({ cidade: cidade.trim(), uf });
        const post: NovoPost = {
            tipo,
            titulo: titulo.trim(),
            texto: texto.trim(),
            autor_nome: autor.trim(),
            areas: todas ? 'todas' : areas,
            regiao,
            data: data || null,
            data_fim: dataFim || null,
            hora: data && hora ? hora : null,
            local: local.trim(),
            valor: valor.trim(),
            link: comHttps(link),
            link_rotulo: ed?.link_rotulo || undefined,
            instagram: comHttps(instagram),
            contato: { whatsapp: whatsapp.trim(), email: email.trim() },
            exige_drt: pedeDrt && exigeDrt,
        };
        setEnviando(true);
        try {
            const r = ed ? await editarPost(ed.id, post) : await criarPost(post);
            onPublicado(r.status, !!ed);
        } catch (e) {
            setErro(mensagemDoErro(e, ed ? 'Não foi possível salvar as alterações. Tente de novo.' : 'Não foi possível publicar. Tente de novo.'));
        } finally {
            setEnviando(false);
        }
    };

    const temData = tipo !== 'novidade' && tipo !== 'comunicado';
    const pedeDrt = tipo === 'vaga' || tipo === 'freela';

    return (
        <BaseModal isOpen={isOpen} onClose={onClose} title={ed ? 'Editar post' : 'Publicar no Mural'} titleIcon="✍️" headerGradient="from-purple-600 to-indigo-600" applyPhoneAspectRatio={false}>
            <div className="p-5 space-y-5">
                <div data-dica={confiavel ? 'Como seu perfil é confiável, o post vai ao ar na hora.' : 'Todo post novo é conferido pelo administrador antes de aparecer no Mural.'} className="bg-blue-50 border-2 border-blue-200 rounded-lg p-3 text-xs text-gray-700">
                    {ed
                        ? (confiavel
                            ? 'As alterações valem na hora. Quem já registrou interesse continua na sua lista, e quem pôs na agenda é avisado se a data mudar.'
                            : 'Depois de alterado, o post passa de novo pela revisão antes de voltar ao ar. Quem já registrou interesse continua na sua lista.')
                        : confiavel
                            ? 'Seu post vai ao ar na hora, só para as áreas que você escolher.'
                            : 'Seu post passa por uma revisão rápida antes de ir ao ar. Ele aparece só para as áreas que você escolher.'}
                </div>

                <div data-dica="Escolha o tipo do post: freela, vaga, curso e assim por diante. Isso muda como ele aparece.">
                    <span className={labelClass}>O que você vai publicar?</span>
                    <div className="flex flex-wrap gap-2">
                        {tipos.map(t => (
                            <button key={t} type="button" onClick={() => setTipo(t)} data-dica={`Publica este post como ${TIPOS_POST[t].rotulo.toLowerCase()}.`} aria-pressed={tipo === t} className={chip(tipo === t)}>
                                {TIPOS_POST[t].icone} {TIPOS_POST[t].rotulo}
                            </button>
                        ))}
                    </div>
                </div>

                {pedeDrt && (
                    <label data-dica="Marcado, só quem cadastrou o registro profissional (DRT/SRTE) no perfil consegue registrar interesse. O post ganha o selo Exige DRT no Mural." className="flex items-start gap-3 cursor-pointer bg-emerald-50 border-2 border-emerald-200 rounded-lg p-3">
                        <input type="checkbox" checked={exigeDrt} onChange={(e) => setExigeDrt(e.target.checked)} className="mt-1 h-5 w-5 rounded text-emerald-600 focus:ring-emerald-500" />
                        <span>
                            <span className="block text-sm font-semibold text-gray-900">🪪 Exige registro profissional (DRT / SRTE)</span>
                            <span className="block text-xs text-gray-600">Para funções de artista, técnico em espetáculos de diversões ou radialista. Só quem tem o registro no perfil consegue se candidatar.</span>
                        </span>
                    </label>
                )}

                <div data-dica="Frase curta que aparece em destaque no post. Mínimo de 4 letras.">
                    <label htmlFor="pubTitulo" className={labelClass}>Título *</label>
                    <input id="pubTitulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={90} className={inputClass} placeholder={DICAS[tipo]} />
                </div>

                <div data-dica="Os detalhes do post: o que é, para quem e como participar.">
                    <label htmlFor="pubTexto" className={labelClass}>Texto *</label>
                    <textarea id="pubTexto" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1500} rows={5} className={inputClass} placeholder="Conte os detalhes: o que é, para quem, como participar." />
                    <p className="text-xs text-gray-400 text-right">{texto.length}/1500</p>
                </div>

                <div data-dica="Nome que aparece como autor do post: o seu ou o da empresa.">
                    <label htmlFor="pubAutor" className={labelClass}>Quem publica *</label>
                    <input id="pubAutor" value={autor} onChange={(e) => setAutor(e.target.value)} maxLength={60} className={inputClass} placeholder="Seu nome ou o da empresa" />
                </div>

                <div data-dica="O post só aparece para quem trabalha nas áreas marcadas aqui.">
                    <span className={labelClass}>Para quais áreas? *</span>
                    {confiavel && (
                        <label data-dica="Marcado, o post aparece para todas as áreas, sem filtro." className="flex items-center gap-2 mb-2 cursor-pointer">
                            <input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} className="h-5 w-5 rounded text-purple-600 focus:ring-purple-500" />
                            <span className="text-sm text-gray-700">Todas as áreas</span>
                        </label>
                    )}
                    {!todas && (
                        <div className="flex flex-wrap gap-2">
                            {AREAS.map(a => (
                                <button key={a.id} type="button" onClick={() => alternarArea(a.id)} data-dica={areas.includes(a.id) ? `Tira ${a.nome} das áreas que recebem este post.` : `Faz o post chegar a quem atua em ${a.nome}.`} aria-pressed={areas.includes(a.id)} className={chip(areas.includes(a.id))}>
                                    {a.icone} {a.nome}
                                </button>
                            ))}
                        </div>
                    )}
                    <p className="text-xs text-gray-500 mt-1">Só quem atua nessas áreas recebe o post. Técnico de som não recebe curso de bartender.</p>
                </div>

                <div data-dica="Diz onde o post vale, para ele aparecer a quem mora por perto ou a todos.">
                    <span className={labelClass}>Onde vale?</span>
                    <div className="flex flex-wrap gap-2 mb-2">
                        <button type="button" onClick={() => setOndeTipo('cidade')} data-dica="O post vale para uma cidade ou um estado. Preencha os campos ao lado." aria-pressed={ondeTipo === 'cidade'} className={chip(ondeTipo === 'cidade')}>Cidade ou estado</button>
                        <button type="button" onClick={() => setOndeTipo('brasil')} data-dica="O post vale para qualquer pessoa do Brasil." aria-pressed={ondeTipo === 'brasil'} className={chip(ondeTipo === 'brasil')}>Todo o Brasil</button>
                        <button type="button" onClick={() => setOndeTipo('online')} data-dica="O post é de algo feito pela internet, sem lugar fixo." aria-pressed={ondeTipo === 'online'} className={chip(ondeTipo === 'online')}>Online</button>
                    </div>
                    {ondeTipo === 'cidade' && (
                        <div className="grid grid-cols-[1fr_6rem] gap-3">
                            <input value={cidade} onChange={(e) => setCidade(e.target.value)} maxLength={50} aria-label="Cidade" data-dica="Cidade onde vale o post. Pode deixar em branco se valer o estado todo." className={inputClass} placeholder="Cidade" />
                            <select value={uf} onChange={(e) => setUf(e.target.value)} aria-label="Estado" data-dica="Estado onde vale o post." className={inputClass}>
                                <option value="">--</option>
                                {UFS.map(u => <option key={u} value={u}>{u}</option>)}
                            </select>
                        </div>
                    )}
                </div>

                {temData && (
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-3">
                        <span data-dica="Com a data, quem vê o post pode pôr na agenda e ele sai do Mural depois que passar." className="block text-sm font-bold text-gray-900">Quando acontece {opcional}</span>
                        <div className="grid grid-cols-2 gap-3">
                            <div data-dica="Dia em que acontece. Com ela, quem vê o post pode pôr na própria agenda.">
                                <label htmlFor="pubData" className={labelClass}>Data</label>
                                <input id="pubData" type="date" value={data} min={hojeLocal()} onChange={(e) => setData(e.target.value)} className={inputClass} />
                            </div>
                            <div data-dica="Último dia, se durar mais de um dia. Deixe em branco para um dia só.">
                                <label htmlFor="pubDataFim" className={labelClass}>Até {opcional}</label>
                                <input id="pubDataFim" type="date" value={dataFim} min={data || hojeLocal()} onChange={(e) => setDataFim(e.target.value)} className={inputClass} />
                            </div>
                            <div data-dica="Hora de início. Só vale se você marcou a data.">
                                <label htmlFor="pubHora" className={labelClass}>Horário</label>
                                <input id="pubHora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} className={inputClass} />
                            </div>
                            <div data-dica="Quanto custa ou quanto paga, em texto livre. Ex.: R$ 380 ou Gratuito.">
                                <label htmlFor="pubValor" className={labelClass}>Valor</label>
                                <input id="pubValor" value={valor} onChange={(e) => setValor(e.target.value)} maxLength={40} className={inputClass} placeholder="R$ 380, Gratuito..." />
                            </div>
                        </div>
                        <div data-dica="Nome do lugar ou endereço onde acontece.">
                            <label htmlFor="pubLocal" className={labelClass}>Local</label>
                            <input id="pubLocal" value={local} onChange={(e) => setLocal(e.target.value)} maxLength={100} className={inputClass} placeholder="Nome do lugar ou endereço" />
                        </div>
                        <p className="text-xs text-gray-500">Com data, quem vê o post pode pôr na própria agenda. Depois da data, o post sai do Mural sozinho. Sem data, fica 30 dias.</p>
                    </div>
                )}

                <div className="bg-gray-50 border border-gray-200 rounded-xl p-3 space-y-3">
                    <span data-dica="Contatos que aparecem no post para quem tiver interesse falar com você." className="block text-sm font-bold text-gray-900">Como falam com você</span>
                    <div data-dica="Número com DDD que aparece no post para a pessoa chamar você no WhatsApp.">
                        <label htmlFor="pubWhats" className={labelClass}>WhatsApp {opcional}</label>
                        <input id="pubWhats" type="tel" inputMode="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} maxLength={20} className={inputClass} placeholder="11 99999-0000" />
                    </div>
                    <div data-dica="E-mail que aparece no post para a pessoa escrever para você.">
                        <label htmlFor="pubEmail" className={labelClass}>E-mail {opcional}</label>
                        <input id="pubEmail" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={120} className={inputClass} placeholder="contato@empresa.com" />
                    </div>
                    <div data-dica="Endereço de um site ou página com mais informações. Aparece como link no post.">
                        <label htmlFor="pubLink" className={labelClass}>Link {opcional}</label>
                        <input id="pubLink" type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} maxLength={300} className={inputClass} placeholder="https://..." />
                    </div>
                    <div data-dica="Link de um post do Instagram, que quem vê pode abrir dentro do Mural.">
                        <label htmlFor="pubInsta" className={labelClass}>Post do Instagram {opcional}</label>
                        <input id="pubInsta" type="url" inputMode="url" value={instagram} onChange={(e) => setInstagram(e.target.value)} maxLength={300} className={inputClass} placeholder="https://www.instagram.com/p/..." />
                        <p className="text-xs text-gray-500 mt-1">No Instagram: toque em Compartilhar, copie o link do post e cole aqui.</p>
                    </div>
                    <p className="text-xs text-gray-600">
                        O WhatsApp, o e-mail e o link aparecem no post para quem o recebe. Quem tocar em "Tenho interesse" também entra na sua lista, em Meus posts.
                    </p>
                </div>

                {erro && (
                    <div className="bg-red-50 border-2 border-red-300 text-red-800 rounded-lg p-3 text-sm font-medium" role="alert">🚫 {erro}</div>
                )}

                <button type="button" onClick={publicar} disabled={enviando} data-dica={confiavel ? 'Coloca o post no Mural agora mesmo.' : 'Manda o post para o administrador revisar. Ele aparece depois de aprovado.'} className="w-full bg-purple-600 hover:bg-purple-700 text-white py-3 rounded-lg transition-colors font-semibold disabled:opacity-60">
                    {enviando ? 'Enviando...' : ed ? (confiavel ? 'Salvar alterações' : 'Salvar e enviar para revisão') : confiavel ? 'Publicar agora' : 'Enviar para revisão'}
                </button>
            </div>
        </BaseModal>
    );
};

export default PublicarModal;
