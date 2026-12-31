import React, { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import type { Perfil } from '../services/perfilService';
import { pedirTokenCompleto, tokenGoogleValido, EVENTO_GOOGLE_CONECTADO } from '../services/googleService';
import {
    UsuarioConta, AvisosConta, ErroApi, EVENTO_SESSAO_ENCERRADA,
    estadoServidor, entrarComGoogle, entrarComApple, entrarTeste, sairDaConta, buscarEu, excluirConta, tokenConta, esquecerToken,
} from '../services/contaService';
import { ehIphone } from '../services/nativoService';
import { appleFoiDesligada, esquecerApple, pedirLoginApple } from '../services/loginIphone';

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
    appleDisponivel: boolean; // iPhone, com o servidor pronto para o login da Apple
    entrarApple: () => Promise<ResultadoEntrar>;
    avisoApple: boolean; // acabou de entrar pela Apple: mostrar o que muda (backup e agenda são do Google)
    setAvisoApple: (mostrar: boolean) => void;
    entrarComoTeste: (email: string, nome: string) => Promise<ResultadoEntrar>;
    sair: () => Promise<void>;
    excluir: () => Promise<{ ok: boolean; faltaApple?: boolean }>;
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
    const [appleDisponivel, setAppleDisponivel] = useState(false);
    const [avisoApple, setAvisoApple] = useState(false);
    const ativo = useRef(true);
    const ocupado = useRef(false); // um login em andamento: não começa outro por cima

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
                setAppleDisponivel(ehIphone() && e.apple === true);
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

    // Um login só: a mesma janela do Google conecta a conta do app, o backup e a agenda
    const entrar = useCallback(async (dicaEmail?: string): Promise<ResultadoEntrar> => {
        setEntrando(true);
        ocupado.current = true;
        try {
            const token = await pedirTokenCompleto(dicaEmail);
            if (!token) {
                setEntrando(false);
                return { ok: false, cancelado: true, mensagem: 'O login do Google não foi concluído. Tente de novo.' };
            }
            return await concluir(() => entrarComGoogle(token));
        } finally {
            ocupado.current = false;
        }
    }, [concluir]);

    // iPhone: Entrar com a Apple. Serve só para a conta; o backup e a agenda continuam sendo do Google.
    const entrarApple = useCallback(async (): Promise<ResultadoEntrar> => {
        setEntrando(true);
        ocupado.current = true;
        try {
            const r = await pedirLoginApple();
            if (!r.token) {
                setEntrando(false);
                return { ok: false, cancelado: true, mensagem: 'O login da Apple não foi concluído. Tente de novo.' };
            }
            const resultado = await concluir(() => entrarComApple({ ...r, token: r.token! }));
            // Com o Google já conectado neste aparelho, não há nada a explicar
            if (resultado.ok && !tokenGoogleValido()) setAvisoApple(true);
            return resultado;
        } catch (erro) {
            console.warn('Entrar com a Apple:', erro);
            setEntrando(false);
            return { ok: false, mensagem: 'Não foi possível abrir o login da Apple. Confira em Ajustes se há uma Conta Apple neste iPhone e tente de novo.' };
        } finally {
            ocupado.current = false;
        }
    }, [concluir]);

    // Conectou o Google por outro caminho (foto no topo, backup) ou o aparelho lembrou o login:
    // quem já tem conta no app entra nela junto. Quem nunca criou conta continua sem.
    const entrarJunto = useCallback(async (tokenGoogle: string) => {
        if (ocupado.current || tokenConta()) return;
        ocupado.current = true;
        try {
            const r = await entrarComGoogle(tokenGoogle, true);
            if (!ativo.current) return;
            setUsuario(r.usuario);
            setPerfilDoServidor(r.perfil);
            setCarregada(true);
            atualizar();
        } catch { /* sem conta ainda, ou sem rede: fica como está */ } finally {
            ocupado.current = false;
        }
    }, [atualizar, setUsuario]);

    useEffect(() => {
        if (!disponivel) return;
        const guardado = tokenGoogleValido();
        if (guardado && window.gapi?.client?.getToken?.()) entrarJunto(guardado);
        const aoConectar = (e: Event) => { const t = (e as CustomEvent<string>).detail; if (t) entrarJunto(t); };
        window.addEventListener(EVENTO_GOOGLE_CONECTADO, aoConectar);
        return () => window.removeEventListener(EVENTO_GOOGLE_CONECTADO, aoConectar);
    }, [disponivel, entrarJunto]);

    const entrarComoTeste = useCallback((email: string, nome: string) => {
        setEntrando(true);
        return concluir(() => entrarTeste(email, nome));
    }, [concluir]);

    const sair = useCallback(async () => {
        await sairDaConta();
        esquecerApple();
        setUsuario(null);
        setAvisos(null);
        setPerfilDoServidor(null);
        setCarregada(false);
    }, [setUsuario]);

    const excluir = useCallback(async () => {
        let faltaApple = false;
        try {
            faltaApple = (await excluirConta()).faltaApple;
        } catch {
            return { ok: false };
        }
        esquecerToken();
        esquecerApple();
        setUsuario(null);
        setAvisos(null);
        setPerfilDoServidor(null);
        setCarregada(false);
        return { ok: true, faltaApple };
    }, [setUsuario]);

    // Quem tira a permissão do app em Ajustes › Conta Apple sai da conta aqui também
    const usaApple = !!usuario?.apple;
    useEffect(() => {
        if (!usaApple || !ehIphone()) return;
        const conferir = () => { if (document.visibilityState === 'visible') void appleFoiDesligada().then(desligada => { if (desligada && ativo.current) void sair(); }); };
        conferir();
        document.addEventListener('visibilitychange', conferir);
        return () => document.removeEventListener('visibilitychange', conferir);
    }, [usaApple, sair]);

    return (
        <ContaContext.Provider value={{ disponivel, teste, usuario, avisos, perfilDoServidor, carregada, entrando, entrar, appleDisponivel, entrarApple, avisoApple, setAvisoApple, entrarComoTeste, sair, excluir, atualizar }}>
            {children}
        </ContaContext.Provider>
    );
};

export const useConta = (): ContaContextType => {
    const contexto = useContext(ContaContext);
    if (contexto === undefined) throw new Error('useConta precisa estar dentro de ContaProvider');
    return contexto;
};
