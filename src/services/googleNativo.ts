// Login do Google dentro do app das lojas (Android/iPhone).
// O Google não aceita a janela de login do navegador dentro de um app instalado; aqui o pedido
// vai para o próprio aparelho (a conta Google já cadastrada nele), pelo plugin de login nativo.
// Só é carregado dentro do app instalado.
//
// No Android: plugin @capgo/capacitor-social-login. No iPhone: o plugin próprio de
// ios/App/App/LoginNativoPlugin.swift (ver src/services/loginIphone.ts).

import { ehIphone } from './nativoService';
import { LoginNativo } from './loginIphone';

let preparado: Promise<void> | null = null;

const preparar = (clientId: string): Promise<void> => {
    if (!preparado) {
        preparado = import('@capgo/capacitor-social-login')
            .then(({ SocialLogin }) => SocialLogin.initialize({ google: { webClientId: clientId, mode: 'online' } }))
            .catch((erro) => { preparado = null; throw erro; });
    }
    return preparado;
};

export const ehCancelamento = (erro: unknown): boolean => /cancel/i.test(String((erro as any)?.message ?? erro ?? ''));

// silencioso = renovar a chave de quem já entrou: o aparelho responde sem a pessoa escolher a conta.
// Devolve a chave de acesso, ou null se a pessoa fechou a tela. Lança nos demais erros.
export const entrarGoogleNativo = async (clientId: string, escopos: string[], silencioso: boolean): Promise<string | null> => {
    if (ehIphone()) return (await LoginNativo.google({ escopos, silencioso })).token;
    await preparar(clientId);
    const { SocialLogin } = await import('@capgo/capacitor-social-login');
    try {
        const resposta = await SocialLogin.login({
            provider: 'google',
            options: silencioso
                ? { scopes: escopos, style: 'bottom', filterByAuthorizedAccounts: true, autoSelectEnabled: true }
                : { scopes: escopos, style: 'standard' },
        });
        const resultado: any = resposta.result;
        return resultado?.accessToken?.token || null;
    } catch (erro) {
        if (ehCancelamento(erro)) return null;
        throw erro;
    }
};

export const sairGoogleNativo = async (clientId: string): Promise<void> => {
    try {
        if (ehIphone()) return await LoginNativo.sairGoogle();
        await preparar(clientId);
        const { SocialLogin } = await import('@capgo/capacitor-social-login');
        await SocialLogin.logout({ provider: 'google' });
    } catch (erro) {
        console.warn('Sair do Google no aparelho:', erro);
    }
};
