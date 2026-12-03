
import { useState, useEffect, useCallback, Dispatch, SetStateAction } from 'react';
import { guardarNoCofre, valorRestaurado } from '../services/cofreService';

// Disparado quando o aparelho recusa a gravação (armazenamento cheio ou bloqueado).
// O App escuta e avisa o usuário: sem isso o dado ficaria só na memória e sumiria ao fechar.
export const EVENTO_ERRO_ARMAZENAMENTO = 'controle-freelas:erro-armazenamento';

// Disparado quando um valor muda: as outras telas que usam a mesma chave se atualizam na hora
// (ex.: os dados de cobrança alterados numa janela valem na invoice aberta por baixo).
const EVENTO_MUDOU = 'controle-freelas:armazenamento-mudou';

// Grava e avisa as outras telas. Só escreve quando o valor mudou de verdade.
const gravar = (key: string, valor: unknown) => {
    let texto: string;
    try {
        texto = JSON.stringify(valor);
    } catch (error) {
        console.error(`Valor de "${key}" não pôde ser gravado:`, error);
        return;
    }
    try {
        if (window.localStorage.getItem(key) === texto) return;
        window.localStorage.setItem(key, texto);
        guardarNoCofre(key, texto, false); // segunda cópia (IndexedDB)
        window.dispatchEvent(new CustomEvent(EVENTO_MUDOU, { detail: { key } }));
    } catch (error) {
        console.error(`Falha ao gravar "${key}" no aparelho:`, error);
        // O dado fica no cofre e volta na próxima abertura; o aviso pede para liberar espaço
        guardarNoCofre(key, texto, true).then(noCofre => {
            window.dispatchEvent(new CustomEvent(EVENTO_ERRO_ARMAZENAMENTO, { detail: { key, noCofre } }));
        });
    }
};

export function useLocalStorage<T,>(key: string, initialValue: T): [T, Dispatch<SetStateAction<T>>] {
    const [storedValue, setStoredValue] = useState<T>(() => {
        if (typeof window === 'undefined') {
            return initialValue;
        }
        try {
            const item = valorRestaurado(key) ?? window.localStorage.getItem(key);
            return item ? JSON.parse(item) : initialValue;
        } catch (error) {
            console.error(error);
            return initialValue;
        }
    });

    useEffect(() => {
        gravar(key, storedValue);
    }, [key, storedValue]);

    // Valor direto (não uma função de atualização) é gravado na hora: se a tela fechar logo em
    // seguida ("salvar e fechar"), o efeito acima não chega a rodar e o dado se perderia.
    const definir = useCallback<Dispatch<SetStateAction<T>>>((valor) => {
        if (typeof valor !== 'function') gravar(key, valor);
        setStoredValue(valor);
    }, [key]);

    // Outra tela gravou esta mesma chave: adota o valor novo (se for diferente do que já está aqui)
    useEffect(() => {
        const aoMudar = (e: Event) => {
            if ((e as CustomEvent).detail?.key !== key) return;
            try {
                const item = window.localStorage.getItem(key);
                if (item === null) return;
                setStoredValue(atual => (JSON.stringify(atual) === item ? atual : JSON.parse(item)));
            } catch (error) {
                console.error(error);
            }
        };
        window.addEventListener(EVENTO_MUDOU, aoMudar);
        return () => window.removeEventListener(EVENTO_MUDOU, aoMudar);
    }, [key]);

    return [storedValue, definir];
}
