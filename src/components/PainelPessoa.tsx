import React, { useState } from 'react';
import { bloquearPessoa, denunciarPessoa, mensagemDoErro } from '../services/contaService';

interface PainelPessoaProps {
    pessoa: { id: number; nome: string };
    onFechar: () => void;
    onBloqueou?: () => void; // depois de bloquear (ex.: fechar a página de perfil)
    showToast: (message: string, type?: 'success' | 'error', duration?: number) => void;
}

const MOTIVOS = ['Golpe ou cobrança falsa', 'Mensagem ofensiva ou assédio', 'Perfil falso', 'Não apareceu ou não pagou'];

const nomeOuPessoa = (nome: string) => nome.trim() || 'esta pessoa';

const bloquearEAvisar = async (pessoa: PainelPessoaProps['pessoa'], showToast: PainelPessoaProps['showToast'], antes = '') => {
    const { trabalhos_abertos: n } = await bloquearPessoa(pessoa.id);
    showToast(`${antes}Você bloqueou ${nomeOuPessoa(pessoa.nome)}.${n > 0
        ? ` ${n === 1 ? 'O trabalho já combinado continua' : `Os ${n} trabalhos já combinados continuam`} em Trabalhos.` : ''}`, 'success', n > 0 ? 6000 : 4000);
};

// Confirmação de bloqueio, aberta no lugar (perfil, post ou comentário)
export const PainelBloquear: React.FC<PainelPessoaProps> = ({ pessoa, onFechar, onBloqueou, showToast }) => {
    const [enviando, setEnviando] = useState(false);

    const confirmar = async () => {
        if (enviando) return;
        setEnviando(true);
        try {
            await bloquearEAvisar(pessoa, showToast);
            onFechar();
            onBloqueou?.();
        } catch (e) {
            showToast(mensagemDoErro(e, 'Não foi possível bloquear. Tente de novo.'), 'error');
            setEnviando(false);
        }
    };

    return (
        <div className="bg-red-50 border-2 border-red-200 rounded-lg p-3 space-y-2 text-left">
            <p className="text-sm font-bold text-red-900 break-words">Bloquear {nomeOuPessoa(pessoa.nome)}?</p>
            <ul className="text-xs text-red-900 space-y-1 list-disc pl-4">
                <li>Vocês deixam de se ver no Mural, nos comentários e na Rede.</li>
                <li>Convites sem resposta entre vocês são encerrados. Trabalhos já combinados continuam em Trabalhos.</li>
                <li>A pessoa não é avisada. Para desfazer: Rede de contatos › Bloqueados.</li>
            </ul>
            <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={confirmar} disabled={enviando} data-dica="Confirma o bloqueio. A pessoa não é avisada e você pode desfazer depois." className="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white py-2 rounded-lg text-sm font-semibold">{enviando ? 'Bloqueando...' : 'Bloquear'}</button>
                <button type="button" onClick={onFechar} data-dica="Fecha sem bloquear ninguém." className="bg-white border border-gray-300 text-gray-700 py-2 rounded-lg text-sm font-semibold">Voltar</button>
            </div>
        </div>
    );
};

// Denúncia de uma pessoa para a administração, com a opção de já bloquear
export const PainelDenunciarPessoa: React.FC<PainelPessoaProps> = ({ pessoa, onFechar, onBloqueou, showToast }) => {
    const [motivo, setMotivo] = useState('');
    const [bloquear, setBloquear] = useState(false);
    const [enviando, setEnviando] = useState(false);

    const enviar = async () => {
        if (enviando || motivo.trim().length < 3) return;
        setEnviando(true);
        try {
            await denunciarPessoa(pessoa.id, motivo.trim());
        } catch (e) {
            showToast(mensagemDoErro(e, 'Não foi possível enviar a denúncia. Tente de novo.'), 'error');
            setEnviando(false);
            return;
        }
        if (!bloquear) {
            showToast('Denúncia enviada. A administração vai olhar.');
            onFechar();
            return;
        }
        try {
            await bloquearEAvisar(pessoa, showToast, 'Denúncia enviada. ');
            onFechar();
            onBloqueou?.();
        } catch (e) {
            showToast(`A denúncia foi enviada, mas o bloqueio não. ${mensagemDoErro(e)}`, 'error', 6000);
            onFechar();
        }
    };

    return (
        <div className="bg-red-50 border-2 border-red-200 rounded-lg p-3 space-y-2 text-left">
            <p className="text-sm font-bold text-red-900 break-words">O que houve com {nomeOuPessoa(pessoa.nome)}?</p>
            <div className="flex flex-wrap gap-1.5">
                {MOTIVOS.map(m => (
                    <button key={m} type="button" onClick={() => setMotivo(m)} aria-pressed={motivo === m} data-dica={`Escolhe este motivo para a denúncia: ${m.toLowerCase()}.`} className={`px-3 py-1.5 rounded-full border-2 text-xs font-semibold transition-colors ${motivo === m ? 'bg-red-600 border-red-600 text-white' : 'bg-white border-gray-300 text-gray-700'}`}>{m}</button>
                ))}
            </div>
            <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={2} maxLength={300} aria-label="Motivo da denúncia" data-dica="Conte com suas palavras o que aconteceu. Só a administração do app lê." placeholder="Ou conte o que aconteceu" className="w-full p-2 border border-red-300 rounded-lg text-sm" />
            <label data-dica="Marcado, além de denunciar você bloqueia esta pessoa: vocês deixam de se ver no app." className="flex items-center gap-2 text-xs text-gray-800 cursor-pointer">
                <input type="checkbox" checked={bloquear} onChange={(e) => setBloquear(e.target.checked)} className="h-4 w-4 rounded text-red-600" />
                Bloquear também esta pessoa
            </label>
            <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={enviar} disabled={enviando || motivo.trim().length < 3} data-dica="Envia a denúncia para a administração analisar esta pessoa." className="bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white py-2 rounded-lg text-sm font-semibold">{enviando ? 'Enviando...' : 'Denunciar'}</button>
                <button type="button" onClick={onFechar} data-dica="Fecha a denúncia sem enviar." className="bg-white border border-gray-300 text-gray-700 py-2 rounded-lg text-sm font-semibold">Voltar</button>
            </div>
            <p className="text-[11px] text-red-900">Só a administração vê quem denunciou e o motivo.</p>
        </div>
    );
};
