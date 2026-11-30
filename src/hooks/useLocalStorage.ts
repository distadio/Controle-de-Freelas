
import { useState, useEffect, Dispatch, SetStateAction } from 'react';

// Disparado quando o aparelho recusa a gravação (armazenamento cheio ou bloqueado).
// O App escuta e avisa o usuário: sem isso o dado ficaria só na memória e sumiria ao fechar.
export const EVENTO_ERRO_ARMAZENAMENTO = 'controle-freelas:erro-armazenamento';

export function useLocalStorage<T,>(key: string, initialValue: T): [T, Dispatch<SetStateAction<T>>] {
    const [storedValue, setStoredValue] = useState<T>(() => {
        if (typeof window === 'undefined') {
            return initialValue;
        }
        try {
            const item = window.localStorage.getItem(key);
            return item ? JSON.parse(item) : initialValue;
        } catch (error) {
            console.error(error);
            return initialValue;
        }
    });

    useEffect(() => {
        try {
            const valueToStore =
                typeof storedValue === 'function'
                    ? (storedValue as Function)(storedValue)
                    : storedValue;
            window.localStorage.setItem(key, JSON.stringify(valueToStore));
        } catch (error) {
            console.error(`Falha ao gravar "${key}" no aparelho:`, error);
            window.dispatchEvent(new CustomEvent(EVENTO_ERRO_ARMAZENAMENTO, { detail: { key } }));
        }
    }, [key, storedValue]);

    return [storedValue, setStoredValue];
}