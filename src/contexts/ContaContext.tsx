import React, { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import type { Perfil } from '../services/perfilService';
import { pedirTokenIdentidade } from '../services/googleService';
import {
    UsuarioConta, AvisosConta, ErroApi, EVENTO_SESSAO_ENCERRADA,
    estadoServidor, entrarComGoogle, entrarTeste, sairDaConta, buscarEu, excluirConta, tokenConta, esquecerToken,
} from '../services/contaService';

// A conta do Mural (opcional). Quem não entra continua usando o app inteiro como sempre:
// agenda, freelas, relatórios e o Mural para ler. A conta serve para publicar, ver quem se
// interessou e fazer contatos.

const USUARIO_KEY = 'controle_freelas_conta_usuario';

export type ResultadoEntrar =
    | { ok: true; usuario: UsuarioConta; perfil: Perfil | null; novo: boolean }
    | { ok: false; mensagem: string; cancelado?: boolean };

interface ContaContextType {
    disponivel: boolean; // o servidor das contas está no ar
    teste: boolean; // servidor de desenvolvimento: libera o login de teste
    usuario: UsuarioConta | null;
    avisos: AvisosConta | null;
    perfilDoServidor: Perfil | null; // o que o servidor tinha na última consulta
    carregada: boolean; // já sabemos o que o servidor tem desta conta
    entrando: boolean;
    entrar: (dicaEmail?: string) => Promise<ResultadoEntrar>;
    entrarComoTeste: (email: string, nome: string) => Promise<ResultadoEntrar>;
    sair: () => Promise<void>;
    excluir: () => Promise<boolean>;
    atualizar: () => Promise<void>;
}

const ContaContext = createContext<ContaContextType | undefined>(undefined);

const lerUsuario = (): UsuarioConta | null => {
    try {
        if (!tokenConta()) return null;
        const bruto = localStorage.getItem(USUARIO_KEY);
        return bruto ? JSON.parse(bruto) as UsuarioConta : null;
    } catch {
        return null;
    }
};

export const ContaProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [disponivel, setDisponivel] = useState(false);
    const [teste, setTeste] = useState(false);
    const [usuario, setUsuarioState] = useState<UsuarioConta | null>(lerUsuario);
    const [avisos, setAvisos] = useState<AvisosConta | null>(null);
    const [perfilDoServidor, setPerfilDoServidor] = useState<Perfil | null>(null);
    const [entrando, setEntrando] = useState(false);
    const [carregada, setCarregada] = useState(false);
    const ativo = useRef(true);

    const setUsuario = useCallback((u: UsuarioConta | null) => {
        setUsuarioState(u);
        try {
            if (u) localStorage.setItem(USUARIO_KEY, JSON.stringify(u));
            else localStorage.removeItem(USUARIO_KEY);
        } catch { /* sem espaço: vale só nesta sessão */ }
    }, []);

    const atualizar = useCallback(async () => {
        if (!tokenConta()) return;
        try {
            const r = await buscarEu();
            if (!ativo.current) return;
            setUsuario(r.usuario);
            setAvisos(r.avisos);
            setPerfilDoServidor(r.perfil);
            setCarregada(true);
        } catch (e) {
            // Sem rede: fica com o que está guardado. Sessão inválida: o evento abaixo limpa.
            if (!(e instanceof ErroApi)) console.warn('Conta: não foi possível atualizar', e);
        }
    }, [setUsuario]);

    // Confere se o servidor das contas existe; se não existir, o app esconde tudo que depende dele
    useEffect(() => {
        ativo.current = true;
        const conferir = async () => {
            try {
                const e = await estadoServidor();
                if (!ativo.current) return;
                setDisponivel(!!e.ativo);
                setTeste(!!e.dev && import.meta.env.DEV);
                if (e.ativo) atualizar();
            } catch {
                if (ativo.current) setDisponivel(false);
            }
        };
        conferir();
        window.addEventListener('online', conferir);
        const aoVoltar = () => { if (document.visibilityState === 'visible') atualizar(); };
        document.addEventListener('visibilitychange', aoVoltar);
        const aoEncerrar = () => { setUsuario(null); setAvisos(null); setPerfilDoServidor(null); setCarregada(false); };
        window.addEventListener(EVENTO_SESSAO_ENCERRADA, aoEncerrar);
        return () => {
            ativo.current = false;
            window.removeEventListener('online', conferir);
            document.removeEventListener('visibilitychange', aoVoltar);
            window.removeEventListener(EVENTO_SESSAO_ENCERRADA, aoEncerrar);
        };
    }, [atualizar, setUsuario]);

    const concluir = useCallback(async (pedido: () => Promise<{ usuario: UsuarioConta; perfil: Perfil | null; novo: boolean }>): Promise<ResultadoEntrar> => {
        try {
            const r = await pedido();
            setUsuario(r.usuario);
            setPerfilDoServidor(r.perfil);
            setCarregada(true);
            atualizar();
            return { ok: true, usuario: r.usuario, perfil: r.perfil, novo: r.novo };
        } catch (e) {
            return { ok: false, mensagem: e instanceof ErroApi ? e.message : 'Não foi possível entrar. Tente de novo.' };
        } finally {
            setEntrando(false);
        }
    }, [atualizar, setUsuario]);

    const entrar = useCallback(async (dicaEmail?: string): Promise<ResultadoEntrar> => {
        setEntrando(true);
        const token = await pedirTokenIdentidade(dicaEmail);
        if (!token) {
            setEntrando(false);
            return { ok: false, cancelado: true, mensagem: 'O login do Google não foi concluído. Tente de novo.' };
        }
        return concluir(() => entrarComGoogle(token));
    }, [concluir]);

    const entrarComoTeste = useCallback((email: string, nome: string) => {
        setEntrando(true);
        return concluir(() => entrarTeste(email, nome));
    }, [concluir]);

    const sair = useCallback(async () => {
        await sairDaConta();
        setUsuario(null);
        setAvisos(null);
        setPerfilDoServidor(null);
        setCarregada(false);
    }, [setUsuario]);

    const excluir = useCallback(async () => {
        try {
            await excluirConta();
        } catch {
            return false;
        }
        esquecerToken();
        setUsuario(null);
        setAvisos(null);
        setPerfilDoServidor(null);
        setCarregada(false);
        return true;
    }, [setUsuario]);

    return (
        <ContaContext.Provider value={{ disponivel, teste, usuario, avisos, perfilDoServidor, carregada, entrando, entrar, entrarComoTeste, sair, excluir, atualizar }}>
            {children}
        </ContaContext.Provider>
    );
};

export const useConta = (): ContaContextType => {
    const contexto = useContext(ContaContext);
    if (contexto === undefined) throw new Error('useConta precisa estar dentro de ContaProvider');
    return contexto;
};
