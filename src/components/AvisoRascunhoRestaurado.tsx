import React from 'react';
import { History, Trash2 } from 'lucide-react';
import { formatarHoraRascunho } from '../utils/rascunhoFormulario';

interface AvisoRascunhoRestauradoProps {
  salvoEm: number;
  onDescartar: () => void;
}

/** Aviso discreto de rascunho restaurado, com opção de descartar. */
export const AvisoRascunhoRestaurado: React.FC<AvisoRascunhoRestauradoProps> = ({
  salvoEm,
  onDescartar,
}) => (
  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-xs text-sky-900">
    <span className="flex items-center gap-1.5 font-semibold">
      <History className="h-4 w-4 shrink-0 text-sky-600" />
      Rascunho restaurado de {formatarHoraRascunho(salvoEm)}
    </span>
    <span className="text-sky-700">
      Salvo automaticamente neste aparelho. Confira antes de salvar.
    </span>
    <button
      type="button"
      onClick={onDescartar}
      className="ml-auto flex min-h-[36px] items-center gap-1 rounded-lg px-2 py-1 font-bold text-sky-800 underline decoration-sky-300 underline-offset-2 hover:text-sky-950 cursor-pointer"
    >
      <Trash2 className="h-3.5 w-3.5" />
      Descartar rascunho
    </button>
  </div>
);
