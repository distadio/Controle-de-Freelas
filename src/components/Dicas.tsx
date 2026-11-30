import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';

// Explicação de cada função do app: qualquer elemento com o atributo data-dica="texto"
// mostra o texto ao parar o mouse em cima (computador) ou ao segurar o dedo (celular).
// Fica montado uma vez só, na raiz; as telas só precisam pôr o atributo.

const ESPERA_MOUSE = 550;       // parado em cima, em ms
const ESPERA_TOQUE = 480;       // dedo segurando, em ms
const FICA_APOS_SOLTAR = 2800;  // depois de soltar o dedo, a dica ainda fica este tempo
const FOLGA_DO_DEDO = 10;       // mexeu mais que isso, é rolagem e não "segurar"
const MARGEM = 8;

interface DicaAberta {
    texto: string;
    alvo: DOMRect;
    ponto: { x: number; y: number } | null;
}

const alvoDe = (t: EventTarget | null): HTMLElement | null =>
    t instanceof Element ? t.closest<HTMLElement>('[data-dica]') : null;

// Em campo de digitar, segurar o dedo é do sistema (colar, selecionar): a dica fica no rótulo
const ehCampoDeDigitar = (t: EventTarget | null): boolean =>
    t instanceof HTMLElement && (
        t.isContentEditable
        || t instanceof HTMLTextAreaElement
        || t instanceof HTMLSelectElement
        || (t instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'range', 'color', 'file'].includes(t.type))
    );

export const posicaoDaDica = (
    alvo: { left: number; top: number; right: number; bottom: number; width: number; height: number },
    ponto: { x: number; y: number } | null,
    bolha: { largura: number; altura: number },
    tela: { largura: number; altura: number },
): { x: number; y: number } => {
    // Alvo grande (cartão, faixa): a dica acompanha o dedo ou o mouse, não o meio do bloco
    const largo = alvo.width > 320 && ponto;
    const alto = alvo.height > 140 && ponto;
    const centro = largo ? ponto!.x : alvo.left + alvo.width / 2;
    const topo = alto ? ponto!.y - 18 : alvo.top;
    const base = alto ? ponto!.y + 22 : alvo.bottom;

    const x = Math.max(MARGEM, Math.min(centro - bolha.largura / 2, tela.largura - bolha.largura - MARGEM));
    let y = topo - bolha.altura - 8;                                   // por padrão, acima (o dedo não cobre)
    if (y < MARGEM) y = base + 8;                                      // sem espaço em cima: abaixo
    y = Math.max(MARGEM, Math.min(y, tela.altura - bolha.altura - MARGEM));
    return { x, y };
};

const Dicas: React.FC = () => {
    const [dica, setDica] = useState<DicaAberta | null>(null);
    const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
    const bolha = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let espera: number | undefined;       // contagem para abrir
        let some: number | undefined;         // contagem para fechar depois do toque
        let solta: number | undefined;        // contagem para parar de engolir o clique
        let alvoDoMouse: HTMLElement | null = null;
        let inicio: { x: number; y: number } | null = null;
        let aberta = false;
        let porToque = false;
        let engolirClique = false;
        let ultimoTipo = 'mouse';

        const fechar = () => {
            window.clearTimeout(espera);
            window.clearTimeout(some);
            espera = undefined;
            if (aberta) {
                aberta = false;
                setDica(null);
            }
        };

        const abrir = (el: HTMLElement, ponto: { x: number; y: number } | null) => {
            const texto = (el.getAttribute('data-dica') || '').trim();
            if (!texto || !el.isConnected) return false;
            aberta = true;
            setDica({ texto, alvo: el.getBoundingClientRect(), ponto });
            return true;
        };

        // ---- Mouse: parar em cima ----
        const aoPassar = (e: PointerEvent) => {
            if (e.pointerType !== 'mouse') return;
            ultimoTipo = 'mouse';
            const el = alvoDe(e.target);
            if (el === alvoDoMouse) return;
            fechar();
            alvoDoMouse = el;
            if (!el) return;
            const ponto = { x: e.clientX, y: e.clientY };
            espera = window.setTimeout(() => { porToque = false; abrir(el, ponto); }, ESPERA_MOUSE);
        };
        const aoSairDaJanela = () => { alvoDoMouse = null; fechar(); };

        // ---- Toque: segurar o dedo ----
        const aoApertar = (e: PointerEvent) => {
            ultimoTipo = e.pointerType;
            fechar();
            engolirClique = false;
            window.clearTimeout(solta);
            if (e.pointerType === 'mouse') return; // clicou: a dica deste alvo não volta até sair dele
            const el = alvoDe(e.target);
            if (!el || ehCampoDeDigitar(e.target)) return;
            inicio = { x: e.clientX, y: e.clientY };
            const ponto = { ...inicio };
            espera = window.setTimeout(() => {
                espera = undefined;
                if (!abrir(el, ponto)) return;
                porToque = true;
                engolirClique = true; // segurou para ler: ao soltar, o botão não é acionado
                try { navigator.vibrate?.(8); } catch { /* sem vibração neste aparelho */ }
            }, ESPERA_TOQUE);
        };
        const aoMover = (e: PointerEvent) => {
            if (e.pointerType === 'mouse' || !inicio || espera === undefined) return;
            if (Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > FOLGA_DO_DEDO) {
                window.clearTimeout(espera);
                espera = undefined;
            }
        };
        const aoSoltar = (e: PointerEvent) => {
            if (e.pointerType === 'mouse') return;
            inicio = null;
            window.clearTimeout(espera);
            espera = undefined;
            if (aberta && porToque) {
                window.clearTimeout(some);
                some = window.setTimeout(fechar, FICA_APOS_SOLTAR);
            }
            // Se o clique não vier (o sistema às vezes não manda depois de segurar), para de esperar por ele
            solta = window.setTimeout(() => { engolirClique = false; }, 700);
        };
        const aoClicar = (e: MouseEvent) => {
            if (!engolirClique) return;
            engolirClique = false;
            e.preventDefault();
            e.stopPropagation();
        };
        // No celular, segurar abriria o menu do sistema (copiar, abrir link) por cima da dica
        const aoMenuDoSistema = (e: MouseEvent) => {
            if (ultimoTipo !== 'mouse' && alvoDe(e.target) && !ehCampoDeDigitar(e.target)) e.preventDefault();
        };

        const opcoes = { capture: true } as const;
        const passivo = { capture: true, passive: true } as const;
        document.addEventListener('pointerover', aoPassar, passivo);
        document.addEventListener('pointerdown', aoApertar, passivo);
        document.addEventListener('pointermove', aoMover, passivo);
        document.addEventListener('pointerup', aoSoltar, passivo);
        document.addEventListener('pointercancel', aoSoltar, passivo);
        document.addEventListener('click', aoClicar, opcoes);
        document.addEventListener('contextmenu', aoMenuDoSistema, opcoes);
        document.addEventListener('scroll', fechar, passivo);
        document.addEventListener('wheel', fechar, passivo);
        document.addEventListener('keydown', fechar, passivo);
        document.documentElement.addEventListener('mouseleave', aoSairDaJanela);
        window.addEventListener('blur', aoSairDaJanela);
        window.addEventListener('resize', fechar);

        return () => {
            fechar();
            window.clearTimeout(solta);
            document.removeEventListener('pointerover', aoPassar, opcoes);
            document.removeEventListener('pointerdown', aoApertar, opcoes);
            document.removeEventListener('pointermove', aoMover, opcoes);
            document.removeEventListener('pointerup', aoSoltar, opcoes);
            document.removeEventListener('pointercancel', aoSoltar, opcoes);
            document.removeEventListener('click', aoClicar, opcoes);
            document.removeEventListener('contextmenu', aoMenuDoSistema, opcoes);
            document.removeEventListener('scroll', fechar, opcoes);
            document.removeEventListener('wheel', fechar, opcoes);
            document.removeEventListener('keydown', fechar, opcoes);
            document.documentElement.removeEventListener('mouseleave', aoSairDaJanela);
            window.removeEventListener('blur', aoSairDaJanela);
            window.removeEventListener('resize', fechar);
        };
    }, []);

    // Mede a bolha já com o texto e só então a posiciona (sem piscar no canto)
    useLayoutEffect(() => {
        if (!dica || !bolha.current) {
            setPos(null);
            return;
        }
        setPos(posicaoDaDica(
            dica.alvo,
            dica.ponto,
            { largura: bolha.current.offsetWidth, altura: bolha.current.offsetHeight },
            { largura: window.innerWidth, altura: window.innerHeight },
        ));
    }, [dica]);

    if (!dica) return null;

    return ReactDOM.createPortal(
        <div
            ref={bolha}
            role="tooltip"
            className="dica-bolha"
            style={{ left: pos?.x ?? 0, top: pos?.y ?? 0, visibility: pos ? 'visible' : 'hidden' }}
        >
            {dica.texto}
        </div>,
        document.body,
    );
};

export default Dicas;
