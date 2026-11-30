import React, { useEffect, useRef, useState } from 'react';
import { Marca, CORES_PADRAO, processarLogo, reprocessarLogo, alternarFundo, textoSobre, fundoDoLogo, rgbParaHex } from '../services/marcaService';

interface MarcaEditorProps {
    marca: Marca;
    onChange: (marca: Marca) => void;
    numero?: string; // nº exibido na prévia
    nome?: string;   // sem logo, o cabeçalho mostra o nome de quem emite
}

const mesmaCor = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const MarcaEditor: React.FC<MarcaEditorProps> = ({ marca, onChange, numero, nome }) => {
    const inputRef = useRef<HTMLInputElement>(null);
    const [processando, setProcessando] = useState(false);
    const [erro, setErro] = useState<string | null>(null);

    // Logo salvo antes da remoção automática de fundo: trata uma vez, ao abrir
    const marcaRef = useRef(marca);
    marcaRef.current = marca;
    useEffect(() => {
        if (!marca.logo || marca.semFundo !== undefined) return;
        let ativo = true;
        reprocessarLogo(marca.logo)
            .then(novo => { if (ativo) onChange({ ...marcaRef.current, ...novo }); })
            .catch(() => { if (ativo) onChange({ ...marcaRef.current, semFundo: false }); });
        return () => { ativo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [marca.logo, marca.semFundo]);

    const trocarFundo = async () => {
        setProcessando(true);
        try {
            onChange(await alternarFundo(marca));
        } finally {
            setProcessando(false);
        }
    };

    const enviarLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const arquivo = e.target.files?.[0];
        e.target.value = ''; // permite enviar o mesmo arquivo de novo
        if (!arquivo) return;
        setErro(null);
        setProcessando(true);
        try {
            const logo = await processarLogo(arquivo);
            // Já sugere a cor principal do logo; o usuário pode trocar abaixo
            onChange({ ...marca, ...logo, cor: logo.coresLogo?.[0] || marca.cor });
        } catch (err) {
            setErro((err as Error).message);
        } finally {
            setProcessando(false);
        }
    };

    const removerLogo = () => onChange({ cor: marca.cor, logo: null, logoAlternativo: null });

    const texto = rgbParaHex(textoSobre(marca.cor));
    const fundo = fundoDoLogo(marca);
    const coresLogo = marca.coresLogo || [];
    const personalizada = ![...coresLogo, ...CORES_PADRAO.map(c => c.cor)].some(c => mesmaCor(c, marca.cor));

    const Amostra: React.FC<{ cor: string; nome: string }> = ({ cor, nome }) => (
        <button
            type="button"
            onClick={() => onChange({ ...marca, cor })}
            data-dica={`Usa a cor ${nome} no cabeçalho e nos destaques da invoice.`}
            aria-label={`Cor ${nome}`}
            aria-pressed={mesmaCor(cor, marca.cor)}
            className={`w-9 h-9 rounded-full border-2 transition-transform ${mesmaCor(cor, marca.cor) ? 'border-white ring-2 ring-gray-800 scale-110' : 'border-white shadow'}`}
            style={{ background: cor }}
        />
    );

    return (
        <div className="space-y-4">
            {/* Prévia do cabeçalho da invoice (fundo branco como no PDF) */}
            <div className="rounded-lg overflow-hidden border border-gray-200 shadow-sm" style={{ background: '#ffffff' }} data-dica="Prévia do topo do PDF: seu logo (ou nome) à esquerda e o número da invoice à direita.">
                <div className="flex items-center justify-between gap-3 px-3 py-3 min-h-[64px]" style={{ background: marca.cor, color: texto }}>
                    <div className="min-w-0 flex-1">
                        {marca.logo ? (
                            <img
                                src={marca.logo}
                                alt="Logo da empresa"
                                className="max-h-10 max-w-[70%] object-contain"
                                style={fundo ? { background: rgbParaHex(fundo), padding: 4, borderRadius: 4 } : undefined}
                            />
                        ) : (
                            <p className="font-bold text-sm truncate">{(nome || '').trim() || 'Seu nome ou logo'}</p>
                        )}
                    </div>
                    <div className="text-right flex-shrink-0 leading-tight">
                        <p className="font-black text-base tracking-wider">INVOICE</p>
                        <p className="text-[10px] opacity-90 whitespace-nowrap">Nº {numero || '2026-0001'}</p>
                    </div>
                </div>
                <div className="p-2 space-y-1">
                    <div className="h-2.5 rounded-sm" style={{ background: marca.cor, opacity: 0.14 }} />
                    <div className="h-1.5 rounded-sm" style={{ background: '#e5e7eb' }} />
                    <div className="h-1.5 w-2/3 rounded-sm" style={{ background: '#e5e7eb' }} />
                </div>
            </div>

            {/* Logo */}
            <div>
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => inputRef.current?.click()}
                        disabled={processando}
                        className="flex-1 bg-purple-600 hover:bg-purple-700 text-white py-2.5 rounded-lg text-sm font-semibold disabled:opacity-60"
                        data-dica={marca.logo ? 'Escolhe outra imagem para ser o logo das suas invoices.' : 'Escolhe a imagem do seu logo (PNG ou JPG). Ela sai no topo de toda invoice.'}
                    >
                        {processando ? 'Processando logo...' : marca.logo ? '🔄 Trocar logo' : '📤 Enviar logo'}
                    </button>
                    {marca.logo && (
                        <button type="button" onClick={removerLogo} data-dica="Tira o logo. O cabeçalho da invoice volta a mostrar o seu nome." className="px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-sm font-semibold">
                            Remover
                        </button>
                    )}
                    <input
                        ref={inputRef}
                        type="file"
                        accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                        className="hidden"
                        onChange={enviarLogo}
                    />
                </div>
                {marca.logo && marca.logoAlternativo && (
                    <div className="mt-2 flex items-center justify-between gap-2 bg-gray-50 rounded-lg px-3 py-2">
                        <p className="text-[11px] text-gray-600">
                            {marca.semFundo ? '✂️ O fundo da imagem foi removido: fica só o logo.' : 'Usando a imagem original, com fundo.'}
                        </p>
                        <button type="button" onClick={trocarFundo} disabled={processando} data-dica={marca.semFundo ? 'Volta a usar a imagem como você enviou, com o fundo.' : 'Recorta o fundo da imagem e deixa só o logo.'} className="flex-shrink-0 text-xs font-semibold text-purple-700 underline disabled:opacity-60">
                            {marca.semFundo ? 'Usar original' : 'Remover fundo'}
                        </button>
                    </div>
                )}
                <p className="text-[11px] text-gray-500 mt-1.5">PNG ou JPG/JPEG. Se a imagem tiver fundo (cor lisa ou degradê), o app remove e deixa só o logo, no topo da invoice.</p>
                {erro && <p className="text-xs text-red-600 font-semibold mt-1.5" role="alert">🚫 {erro}</p>}
            </div>

            {/* Cor do cabeçalho */}
            {coresLogo.length > 0 && (
                <div>
                    <p className="text-xs font-semibold text-gray-700 mb-2">Cores do seu logo</p>
                    <div className="flex flex-wrap gap-2.5">
                        {coresLogo.map((c, i) => <Amostra key={c} cor={c} nome={`do logo ${i + 1}`} />)}
                    </div>
                </div>
            )}
            <div>
                <p className="text-xs font-semibold text-gray-700 mb-2">{coresLogo.length > 0 ? 'Outras cores' : 'Cor da invoice'}</p>
                <div className="flex flex-wrap gap-2.5 items-center">
                    {CORES_PADRAO.map(c => <Amostra key={c.cor} cor={c.cor} nome={c.nome} />)}
                    <label
                        data-dica="Abre o seletor para escolher qualquer outra cor."
                        className={`relative w-9 h-9 rounded-full border-2 flex items-center justify-center cursor-pointer overflow-hidden ${personalizada ? 'border-white ring-2 ring-gray-800 scale-110' : 'border-dashed border-gray-400'}`}
                        style={personalizada ? { background: marca.cor } : undefined}
                    >
                        {!personalizada && <span className="text-base">🎨</span>}
                        <input
                            type="color"
                            value={marca.cor}
                            onChange={(e) => onChange({ ...marca, cor: e.target.value })}
                            className="absolute inset-0 opacity-0 cursor-pointer"
                            aria-label="Escolher qualquer cor"
                        />
                    </label>
                </div>
            </div>
        </div>
    );
};

export default MarcaEditor;
