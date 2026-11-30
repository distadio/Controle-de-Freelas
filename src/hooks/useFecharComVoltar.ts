import { useEffect, useRef } from 'react';

// Fecha a janela de cima (modal, menu) com o botão VOLTAR do celular e com a tecla Esc.
//
// Enquanto houver alguma janela aberta, mantemos UMA entrada nossa no histórico do navegador.
// O "voltar" consome essa entrada e fecha a janela de cima; se ainda sobrar outra aberta
// (ex.: invoice por cima do relatório), a entrada é recolocada. Fechando pelo X, a entrada
// é retirada. Sem isso, o voltar do Android sairia do app com a janela aberta.

type Janela = { fechar: () => void };

const pilha: Janela[] = [];
let temEntrada = false; // há uma entrada nossa no histórico
let popsNossos = 0; // "voltar" disparados por nós mesmos (history.back), a ignorar
let agendado = false;

const sincronizar = () => {
    agendado = false;
    if (pilha.length > 0 && !temEntrada) {
        window.history.pushState({ controleFreelasJanela: true }, '');
        temEntrada = true;
    } else if (pilha.length === 0 && temEntrada) {
        temEntrada = false;
        popsNossos++;
        window.history.back();
    }
};

// No fim do tique: trocar de uma janela para outra (fecha uma, abre outra) não mexe no histórico
const agendar = () => {
    if (agendado) return;
    agendado = true;
    setTimeout(sincronizar, 0);
};

if (typeof window !== 'undefined') {
    window.addEventListener('popstate', () => {
        if (popsNossos > 0) { popsNossos--; return; }
        if (!temEntrada) return;
        temEntrada = false; // o voltar do usuário consumiu a nossa entrada
        pilha[pilha.length - 1]?.fechar();
        agendar();
    });
    window.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || pilha.length === 0) return;
        e.preventDefault();
        pilha[pilha.length - 1].fechar();
    });
}

export function useFecharComVoltar(aberto: boolean, fechar: () => void) {
    const fecharRef = useRef(fechar);
    fecharRef.current = fechar;

    useEffect(() => {
        if (!aberto) return;
        const janela: Janela = { fechar: () => fecharRef.current() };
        pilha.push(janela);
        agendar();
        return () => {
            const i = pilha.indexOf(janela);
            if (i >= 0) pilha.splice(i, 1);
            agendar();
        };
    }, [aberto]);
}
