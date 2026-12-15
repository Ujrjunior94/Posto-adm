import React from 'react';
import { formatarMoeda } from '../../utils/calculations';
import { formatarPrecoLitro } from '../../utils/pricing';
import { ResumoCombustivel } from '../../utils/juntarFechamentos';
import { Fuel } from 'lucide-react';

interface ResumoCombustiveisProps {
  combustiveis: ResumoCombustivel[];
  /** Mostra os trechos por fechamento (preço de cada período). */
  mostrarTrechos?: boolean;
}

function formatarData(data: string): string {
  return String(data || '').split('-').reverse().join('/');
}

function formatarLitros(valor: number): string {
  return `${valor.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} L`;
}

/** Litragem e valor vendido por combustível, no batimento de caixa manual. */
export const ResumoCombustiveis: React.FC<ResumoCombustiveisProps> = ({
  combustiveis,
  mostrarTrechos = false,
}) => {
  if (combustiveis.length === 0) return null;

  const totalLitros = combustiveis.reduce((acc, c) => acc + c.litrosVendidos, 0);
  const totalValor = combustiveis.reduce((acc, c) => acc + c.valorTotal, 0);

  return (
    <div>
      <h4 className="text-xs font-bold text-slate-800 uppercase mb-2 flex items-center gap-2">
        <Fuel className="w-4 h-4 text-emerald-600" />
        Litragem e valor por combustível
      </h4>
      <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
        {combustiveis.map((combustivel) => (
          <div key={combustivel.produto} className="px-3.5 py-3 bg-white space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-slate-900">
                {combustivel.produto}
                <span className="text-xs font-medium text-slate-500">
                  {' '}
                  • Bicos {combustivel.numerosBicos.join(', ')}
                </span>
                {combustivel.precosDiferentes && (
                  <span className="ml-2 inline-flex px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px] uppercase">
                    Preço alterado: {combustivel.precos.map((p) => formatarPrecoLitro(p, 2)).join(' → ')}
                  </span>
                )}
              </div>
              <div className="text-xs font-mono font-bold text-slate-900">
                {formatarLitros(combustivel.litrosVendidos)} • {formatarMoeda(combustivel.valorTotal)}
              </div>
            </div>

            {mostrarTrechos && combustivel.trechos.length > 1 && (
              <div className="divide-y divide-slate-50 text-xs">
                {combustivel.trechos.map((trecho) => (
                  <div
                    key={`${trecho.fechamentoId}-${combustivel.produto}`}
                    className="py-1.5 flex flex-wrap items-center justify-between gap-2"
                  >
                    <span className="text-slate-600">
                      {formatarData(trecho.data)} • {trecho.turno}
                    </span>
                    <span className="font-mono text-slate-600">
                      {formatarLitros(trecho.litrosVendidos)} x{' '}
                      {trecho.precos.map((p) => formatarPrecoLitro(p, 2)).join(' / ')}/L ={' '}
                      <strong className="text-slate-900">{formatarMoeda(trecho.valorTotal)}</strong>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        <div className="px-3.5 py-3 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-800 uppercase">Total combustíveis</span>
          <span className="text-xs font-mono font-black text-slate-900">
            {formatarLitros(totalLitros)} • {formatarMoeda(totalValor)}
          </span>
        </div>
      </div>
    </div>
  );
};
