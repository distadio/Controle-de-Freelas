import { registerPlugin } from '@capacitor/core';
import { ehIphone } from './nativoService';

// Login no app de iPhone (ios/App/App/LoginNativoPlugin.swift): Entrar com a Apple e Google.
// A App Store exige a opção da Apple em app que oferece o login do Google (regra 4.8).

export interface RespostaApple {
    token: string | null; // comprovante assinado pela Apple; null = a pessoa fechou a tela
    codigo?: string; // o servidor troca pela chave que desfaz a ligação ao excluir a conta
    nonce?: string; // número sorteado: amarra o comprovante a este pedido
    usuario?: string; // identificador da pessoa neste app
    nome?: string; // a Apple só entrega o nome na primeira vez
}

export const LoginNativo = registerPlugin<{
    estado(): Promise<{ google: boolean }>;
    google(opcoes: { escopos: string[]; silencioso: boolean }): Promise<{ token: string | null }>;
    sairGoogle(): Promise<void>;
    apple(): Promise<RespostaApple>;
    appleAutorizado(opcoes: { usuario: string }): Promise<{ autorizado: boolean }>;
}>('LoginNativo');

// O login do Google está pronto neste app? No iPhone depende do ID posto em ios/google.xcconfig.
export const googleDisponivelAqui = async (): Promise<boolean> => {
    if (!ehIphone()) return true;
    try { return (await LoginNativo.estado()).google; } catch { return false; }
};

const APPLE_KEY = 'controle_freelas_apple'; // { usuario, nome }: fica só no aparelho

const lerApple = (): { usuario?: string; nome?: string } => {
    try { return JSON.parse(localStorage.getItem(APPLE_KEY) || '{}') || {}; } catch { return {}; }
};
const gravarApple = (dados: { usuario?: string; nome?: string }) => {
    try { localStorage.setItem(APPLE_KEY, JSON.stringify(dados)); } catch { /* sem espaço: segue sem guardar */ }
};
export const esquecerApple = () => { try { localStorage.removeItem(APPLE_KEY); } catch { /* nada a fazer */ } };

// O nome vem só na primeira vez: se a internet cair antes de chegar ao servidor, a próxima tentativa ainda o tem
export const pedirLoginApple = async (): Promise<RespostaApple> => {
    const r = await LoginNativo.apple();
    if (!r.token) return r;
    const guardado = lerApple();
    const nome = r.nome || (guardado.usuario === r.usuario ? guardado.nome : '') || '';
    gravarApple({ usuario: r.usuario, nome });
    return { ...r, nome };
};

// A pessoa tirou a permissão do app em Ajustes: a conta sai deste aparelho
export const appleFoiDesligada = async (): Promise<boolean> => {
    const { usuario } = lerApple();
    if (!ehIphone() || !usuario) return false;
    try { return !(await LoginNativo.appleAutorizado({ usuario })).autorizado; } catch { return false; }
};
