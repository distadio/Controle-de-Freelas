import React, { useEffect, useMemo, useRef, useState } from 'react';
import { areaPorId } from '../services/perfilService';
import {
    EXEMPLOS, GUIA_PATROCINIO, Patrocinador, carregarPatrocinadores, ehGlobal, escolherApoios, escolherOferecimento, imagemDoPatrocinador,
    linkDoPatrocinador, patrocinadoresDoUsuario, patrocinadoresEmCache, proximaRodada, registrarEvento,
} from '../services/patrocinioService';

interface SplashScreenProps {
    onStart: () => void;
}

// Tela de abertura: a arte do app e os espaços dos patrocinadores.
//  - OFERECIMENTO: um cartão grande por abertura (global para todos, de nicho para a área do perfil).
//  - APOIO: faixa com até quatro marcas.
// Sem patrocinador no ar, o cartão vira o convite "sua marca aqui". Nada aqui segura o usuário:
// um toque em qualquer lugar entra no app.

const BASE = import.meta.env.BASE_URL;
const hoje = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Área e estado do perfil guardado no aparelho (é o que decide o patrocinador de nicho)
const perfilDoAparelho = (): { areas: string[]; uf: string } | null => {
    try {
        const p = JSON.parse(localStorage.getItem('controle_freelas_perfil') || 'null');
        return p && Array.isArray(p.areas) ? { areas: p.areas.filter((a: unknown) => typeof a === 'string'), uf: typeof p.uf === 'string' ? p.uf : '' } : null;
    } catch {
        return null;
    }
};

// Endereço com ?demo-patrocinio mostra marcas de exemplo, para apresentar o espaço a um interessado
const modoDemo = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('demo-patrocinio');

const publico = (p: Patrocinador): string => {
    if (ehGlobal(p)) return 'Oferecimento';
    const nomes = (p.areas as string[]).map(a => areaPorId(a)?.nome).filter(Boolean);
    return nomes.length ? `Oferecimento • ${nomes.slice(0, 2).join(' e ')}` : 'Oferecimento';
};

// Feixes de luz do palco: cor, posição no alto (%), abertura e balanço
const FEIXES = [
    { cor: '#f472b6', x: 12, largura: 30, giro: -9, tempo: 11 },
    { cor: '#60a5fa', x: 36, largura: 26, giro: 6, tempo: 14 },
    { cor: '#fbbf24', x: 64, largura: 26, giro: -6, tempo: 12 },
    { cor: '#a78bfa', x: 88, largura: 30, giro: 9, tempo: 15 },
];

const Arte: React.FC = () => (
    <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, #070b1f 0%, #15113d 38%, #2c1553 72%, #4a1d5f 100%)' }} />
        <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
                {FEIXES.map((f, i) => (
                    <linearGradient key={i} id={`feixe${i}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor={f.cor} stopOpacity="0.55" />
                        <stop offset="0.55" stopColor={f.cor} stopOpacity="0.14" />
                        <stop offset="1" stopColor={f.cor} stopOpacity="0" />
                    </linearGradient>
                ))}
                <radialGradient id="chao" cx="0.5" cy="1" r="0.75">
                    <stop offset="0" stopColor="#f0abfc" stopOpacity="0.34" />
                    <stop offset="1" stopColor="#f0abfc" stopOpacity="0" />
                </radialGradient>
            </defs>
            <rect x="0" y="55" width="100" height="45" fill="url(#chao)" />
            {FEIXES.map((f, i) => (
                <polygon
                    key={i}
                    className="abertura-feixe"
                    points={`${f.x - 1.2},5 ${f.x + 1.2},5 ${f.x + f.largura / 2},100 ${f.x - f.largura / 2},100`}
                    fill={`url(#feixe${i})`}
                    style={{ ['--giro' as string]: `${f.giro}deg`, animationDuration: `${f.tempo}s` }}
                />
            ))}
            {/* Treliça com os refletores */}
            <g stroke="#0b0f24" strokeWidth="0.5" fill="none" opacity="0.95">
                <line x1="0" y1="2.4" x2="100" y2="2.4" />
                <line x1="0" y1="4.6" x2="100" y2="4.6" />
                {Array.from({ length: 25 }, (_, i) => <line key={i} x1={i * 4} y1={i % 2 ? 2.4 : 4.6} x2={i * 4 + 4} y2={i % 2 ? 4.6 : 2.4} />)}
            </g>
            {FEIXES.map((f, i) => (
                <g key={i}>
                    <rect x={f.x - 2} y="4.4" width="4" height="1.5" rx="0.4" fill="#0b0f24" />
                    <ellipse cx={f.x} cy="5.9" rx="1.5" ry="0.35" fill={f.cor} opacity="0.95" />
                </g>
            ))}
        </svg>
        {/* Poeira de luz */}
        {[[14, 30, 5], [78, 22, 7], [88, 58, 4], [8, 66, 6], [56, 44, 3], [34, 76, 5]].map(([x, y, t], i) => (
            <span key={i} className="abertura-poeira absolute rounded-full bg-white" style={{ left: `${x}%`, top: `${y}%`, width: t, height: t, animationDelay: `${i * 0.9}s` }} />
        ))}
        <div className="absolute inset-x-0 bottom-0 h-1/3" style={{ background: 'linear-gradient(180deg, rgba(7,11,31,0) 0%, rgba(7,11,31,0.55) 100%)' }} />
    </div>
);

const SplashScreen: React.FC<SplashScreenProps> = ({ onStart }) => {
    const demo = useMemo(modoDemo, []);
    const [lista, setLista] = useState<Patrocinador[]>(() => (demo ? EXEMPLOS : patrocinadoresEmCache()));
    const [rodada] = useState(proximaRodada);
    const contados = useRef(new Set<string>());

    useEffect(() => {
        if (demo) return;
        let ativo = true;
        carregarPatrocinadores().then(l => { if (ativo) setLista(l); });
        return () => { ativo = false; };
    }, [demo]);

    const { oferecimento, apoios } = useMemo(() => {
        const perfil = demo ? { areas: ['audio', 'iluminacao'], uf: '' } : perfilDoAparelho();
        const meus = patrocinadoresDoUsuario(lista, perfil, hoje());
        return { oferecimento: escolherOferecimento(meus, rodada), apoios: escolherApoios(meus, rodada) };
    }, [lista, rodada, demo]);

    // Cada marca mostrada conta uma exibição por abertura
    useEffect(() => {
        [oferecimento, ...apoios].forEach(p => {
            if (!p || contados.current.has(p.id)) return;
            contados.current.add(p.id);
            registrarEvento(p, 'v');
        });
    }, [oferecimento, apoios]);

    const abrir = (e: React.MouseEvent, p: Patrocinador, lugar: 'abertura' | 'apoio') => {
        e.stopPropagation();
        // Marca de exemplo (?demo-patrocinio): abre o passo a passo da página Anuncie, sem marcar o link nem contar o toque
        if (p.exemplo) {
            window.open(GUIA_PATROCINIO, '_blank', 'noopener');
            return;
        }
        const link = linkDoPatrocinador(p, lugar);
        if (!link) return;
        registrarEvento(p, 'c');
        window.open(link, '_blank', 'noopener');
    };

    const arte = imagemDoPatrocinador(oferecimento?.arte);
    const logo = imagemDoPatrocinador(oferecimento?.logo);
    const corMarca = oferecimento?.cor || '#ffffff';

    return (
        <div
            className="fixed inset-0 z-50 cursor-pointer text-white"
            onClick={onStart}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onStart(); }}
        >
            <Arte />

            <div
                className="relative h-full max-w-md mx-auto flex flex-col items-center px-6"
                style={{ paddingTop: 'max(3.25rem, calc(env(safe-area-inset-top) + 2.5rem))', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
            >
                {/* Marca do app */}
                <div className="flex flex-col items-center text-center">
                    <img
                        src={`${BASE}icons/icon-192.png`}
                        alt=""
                        className="w-20 h-20 rounded-3xl shadow-2xl ring-2 ring-white/25"
                        style={{ boxShadow: '0 0 60px rgba(240,171,252,0.45), 0 18px 40px rgba(0,0,0,0.5)' }}
                    />
                    <h1 className="mt-4 text-4xl font-black tracking-tight leading-none drop-shadow-2xl">Controle de Freelas</h1>
                    <p className="mt-2.5 text-sm text-white/85 font-medium leading-snug max-w-[18rem]">
                        Sua vida de freelancer, agora 100% automatizada e organizada na nuvem!
                    </p>
                </div>

                {/* Espaço de oferecimento */}
                <div className="flex-1 w-full flex flex-col items-stretch justify-center py-5 min-h-0">
                    {oferecimento ? (
                        <button
                            type="button"
                            onClick={(e) => abrir(e, oferecimento, 'abertura')}
                            className="abertura-cartao relative w-full overflow-hidden rounded-3xl text-left border border-white/25 shadow-2xl"
                            style={{ background: arte ? '#0b0f24' : 'rgba(255,255,255,0.10)', backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' }}
                            data-dica={`Patrocinador desta abertura. Toque para conhecer ${oferecimento.nome}; o app continua aberto.`}
                        >
                            {arte && (
                                <>
                                    <img src={arte} alt="" className="absolute inset-0 w-full h-full object-cover" />
                                    <span className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(7,11,31,0.15) 0%, rgba(7,11,31,0.82) 100%)' }} />
                                </>
                            )}
                            {!arte && <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: corMarca }} />}
                            <span className="relative block p-5">
                                <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-white/75">{publico(oferecimento)}</span>
                                <span className="mt-3 flex items-center gap-3 min-h-[3.5rem]">
                                    {logo ? (
                                        <img src={logo} alt={oferecimento.nome} className="max-h-14 max-w-[70%] object-contain" />
                                    ) : (
                                        <span className="text-2xl font-black leading-tight">{oferecimento.nome}</span>
                                    )}
                                </span>
                                {oferecimento.frase && <span className="mt-2 block text-sm text-white/90 leading-snug">{oferecimento.frase}</span>}
                                {oferecimento.link && (
                                    <span className="mt-4 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold text-gray-900" style={{ background: oferecimento.cor || '#ffffff' }}>
                                        {oferecimento.botao || 'Conhecer'} <span aria-hidden="true">›</span>
                                    </span>
                                )}
                            </span>
                        </button>
                    ) : (
                        <a
                            href={`${BASE}anuncie.html`}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="block w-full rounded-3xl border border-dashed border-white/35 p-5 text-center"
                            style={{ background: 'rgba(255,255,255,0.06)' }}
                            data-dica="Espaço reservado para a marca que patrocina o app. Abre a página com as opções para anunciar."
                        >
                            <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-white/65">Espaço do patrocinador</span>
                            <span className="mt-2 block text-lg font-black leading-tight">Sua marca aqui</span>
                            <span className="mt-1.5 block text-xs text-white/75 leading-snug">Vista por profissionais de eventos toda vez que o app abre.</span>
                            <span className="mt-3 inline-block text-xs font-bold underline underline-offset-4">Saiba como anunciar</span>
                        </a>
                    )}

                    {apoios.length > 0 && (
                        <div className="mt-4 text-center">
                            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/60 mb-2">Apoio</p>
                            <div className="flex flex-wrap items-center justify-center gap-2">
                                {apoios.map(p => {
                                    const img = imagemDoPatrocinador(p.logo);
                                    return (
                                        <button
                                            key={p.id}
                                            type="button"
                                            onClick={(e) => abrir(e, p, 'apoio')}
                                            className="h-9 px-3 rounded-full bg-white/95 text-gray-900 text-xs font-bold flex items-center shadow"
                                            data-dica={`${p.nome} apoia o app.${p.link ? ' Toque para conhecer.' : ''}`}
                                        >
                                            {img ? <img src={img} alt={p.nome} className="max-h-6 max-w-[5.5rem] object-contain" /> : p.nome}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>

                {/* Entrar */}
                <button
                    type="button"
                    autoFocus
                    onClick={(e) => { e.stopPropagation(); onStart(); }}
                    className="w-full bg-white text-gray-900 py-3.5 rounded-2xl font-black text-base shadow-2xl active:scale-[0.99] transition-transform"
                    data-dica="Entra no app. Tocar em qualquer outro ponto da tela também entra."
                >
                    Entrar
                </button>
                <p className="mt-2 text-[11px] text-white/60">ou toque em qualquer lugar</p>

                <div className="mt-3 text-center text-[11px] text-white/65">
                    <div className="space-x-2">
                        <a href={`${BASE}politica-privacidade.html`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="underline hover:text-white" data-dica="Abre a política de privacidade: o que o app guarda e como usa os seus dados.">Privacidade</a>
                        <span>•</span>
                        <a href={`${BASE}termos-servico.html`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="underline hover:text-white" data-dica="Abre os termos de uso do app.">Termos</a>
                        <span>•</span>
                        <a href={`${BASE}anuncie.html`} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="underline hover:text-white" data-dica="Abre a página para empresas que querem patrocinar o app.">Anuncie</a>
                    </div>
                    <p className="mt-1.5">este app foi desenvolvido por pulodogatoead</p>
                </div>
            </div>
        </div>
    );
};

export default SplashScreen;
