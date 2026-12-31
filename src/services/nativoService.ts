import { Capacitor, registerPlugin } from '@capacitor/core';

// Ponte com o app das lojas (Capacitor). No navegador, tudo aqui devolve "não é comigo" e o
// app segue pelos caminhos de sempre. Os plugins nativos só são carregados dentro do app instalado.

export const ehNativo = (): boolean => Capacitor.isNativePlatform();
// Só o app de iPhone: o que a App Store pede diferente (login da Apple, sem convite para anunciar) e o que o iOS faz diferente
export const ehIphone = (): boolean => Capacitor.getPlatform() === 'ios';

// No app das lojas os arquivos ficam no aparelho; o que muda sempre (Mural, patrocinadores,
// servidor das contas, páginas de termos) continua vindo do site.
const SITE = 'https://pulodogatoead.com.br/app/';
export const urlDoSite = (caminho: string): string => (ehNativo() ? SITE : import.meta.env.BASE_URL) + caminho;

const paraBase64 = (blob: Blob): Promise<string> => new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result).split(',')[1] || '');
    leitor.onerror = () => reject(leitor.error);
    leitor.readAsDataURL(blob);
});

// Envia um arquivo (PDF, planilha, backup) pelo "compartilhar" do celular e diz o que aconteceu:
// 'fora' = não é o app das lojas; 'fechou' = a pessoa fechou sem escolher para onde enviar.
export const enviarArquivoNativo = async (blob: Blob, nome: string, texto?: string): Promise<'enviou' | 'fechou' | 'fora'> => {
    if (!ehNativo()) return 'fora';
    try {
        const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
        const gravado = await Filesystem.writeFile({ path: nome, data: await paraBase64(blob), directory: Directory.Cache });
        await Share.share({ title: nome, text: texto, files: [gravado.uri] });
        return 'enviou';
    } catch (erro) {
        // Fechar a tela de compartilhar sem escolher nada também cai aqui: não é erro para o usuário
        console.warn('Compartilhar arquivo:', erro);
        return 'fechou';
    }
};

// Para quem só quer compartilhar. false = não é o app das lojas.
export const compartilharArquivo = async (blob: Blob, nome: string, texto?: string): Promise<boolean> =>
    (await enviarArquivoNativo(blob, nome, texto)) !== 'fora';

// Plugin próprio (android/.../AbrirArquivoPlugin.java e ios/App/App/AbrirArquivoPlugin.swift)
const AbrirArquivo = registerPlugin<{
    abrir(opcoes: { uri: string; tipo: string }): Promise<void>;
    htmlParaPdf(opcoes: { html: string; nome: string }): Promise<void>;
}>('AbrirArquivo');

// Mostra uma página pronta (o relatório) em PDF. Dentro do app a tela de imprimir do navegador não existe,
// então quem monta é o aparelho. false = não é o app das lojas.
export const verHtmlComoPdf = async (html: string, nome: string): Promise<boolean> => {
    if (!ehNativo()) return false;
    try {
        await AbrirArquivo.htmlParaPdf({ html, nome });
    } catch (erro) {
        console.warn('Montar o PDF no aparelho:', erro);
        window.alert('Não foi possível montar o PDF neste aparelho. Use "Exportar Excel".');
    }
    return true;
};

// Mostra o PDF no leitor do celular. Sem leitor instalado, cai no compartilhar.
// false = não é o app das lojas.
export const verPdfNoAparelho = async (blob: Blob, nome: string): Promise<boolean> => {
    if (!ehNativo()) return false;
    try {
        const { Filesystem, Directory } = await import('@capacitor/filesystem');
        const gravado = await Filesystem.writeFile({ path: nome, data: await paraBase64(blob), directory: Directory.Cache });
        await AbrirArquivo.abrir({ uri: gravado.uri, tipo: 'application/pdf' });
    } catch (erro) {
        console.warn('Abrir o PDF no aparelho:', erro);
        await compartilharArquivo(blob, nome);
    }
    return true;
};

export const compartilharTexto = async (titulo: string, texto: string): Promise<boolean> => {
    if (!ehNativo()) return false;
    try {
        const { Share } = await import('@capacitor/share');
        await Share.share({ title: titulo, text: texto });
    } catch (erro) {
        console.warn('Compartilhar texto:', erro);
    }
    return true;
};

export interface AvisoAgendado { id: number; quando: Date; titulo: string; corpo: string }

export const permissaoNativaDeAvisos = async (pedir: boolean): Promise<boolean> => {
    if (!ehNativo()) return false;
    try {
        const { LocalNotifications } = await import('@capacitor/local-notifications');
        let estado = (await LocalNotifications.checkPermissions()).display;
        if (estado !== 'granted' && pedir) estado = (await LocalNotifications.requestPermissions()).display;
        return estado === 'granted';
    } catch {
        return false;
    }
};

// Troca os lembretes agendados no aparelho pelos da lista (eles tocam com o app fechado)
export const agendarNoAparelho = async (avisos: AvisoAgendado[]): Promise<boolean> => {
    if (!ehNativo()) return false;
    try {
        const { LocalNotifications } = await import('@capacitor/local-notifications');
        const pendentes = await LocalNotifications.getPending();
        if (pendentes.notifications.length > 0) await LocalNotifications.cancel({ notifications: pendentes.notifications.map(n => ({ id: n.id })) });
        if (!(await permissaoNativaDeAvisos(false)) || avisos.length === 0) return true;
        await LocalNotifications.schedule({
            notifications: avisos.map(a => ({ id: a.id, title: a.titulo, body: a.corpo, schedule: { at: a.quando, allowWhileIdle: true } })),
        });
        return true;
    } catch (erro) {
        console.warn('Agendar lembretes:', erro);
        return false;
    }
};
