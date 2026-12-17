import React, { useState } from 'react';
import { CheckCircle2, Fuel, ListOrdered, Pencil, Trash2, XCircle } from 'lucide-react';
import type { Afericao, Bico } from '../../types';
import {
  desvioAfericao,
  resumoAfericoes,
  type VisaoRelatorioAfericao,
} from '../../utils/afericaoFluxo';

const CHAVE_VISAO = 'meu-posto:visao-relatorio-afericao';

/** Lembra a visão escolhida (combustível ou bico crescente) neste aparelho. */
export function useVisaoRelatorioAfericao(): [
  VisaoRelatorioAfericao,
  (v: VisaoRelatorioAfericao) => void,
] {
  const [visao, setVisao] = useState<VisaoRelatorioAfericao>(() => {
    try {
      return window.localStorage.getItem(CHAVE_VISAO) === 'BICO_CRESCENTE'
        ? 'BICO_CRESCENTE'
        : 'COMBUSTIVEL';
    } catch {
      return 'COMBUSTIVEL';
    }
  });
  const escolher = (v: VisaoRelatorioAfericao) => {
    setVisao(v);
    try {
      window.localStorage.setItem(CHAVE_VISAO, v);
    } catch {
      // sem armazenamento disponível, vale só nesta sessão
    }
  };
  return [visao, escolher];
}

export const SeletorVisaoRelatorioAfericao: React.FC<{
  visao: VisaoRelatorioAfericao;
  onChange: (v: VisaoRelatorioAfericao) => void;
}> = ({ visao, onChange }) => (
  <div
    className="flex items-center gap-1 bg-white p-1 rounded-lg border border-slate-200 text-xs print:hidden"
    role="group"
    aria-label="Visão do relatório de aferição"
  >
    <button
      type="button"
      onClick={() => onChange('COMBUSTIVEL')}
      className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md font-bold transition cursor-pointer ${
        visao === 'COMBUSTIVEL' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
      }`}
    >
      <Fuel className="w-3.5 h-3.5" />
      Por combustível
    </button>
    <button
      type="button"
      onClick={() => onChange('BICO_CRESCENTE')}
      className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md font-bold transition cursor-pointer ${
        visao === 'BICO_CRESCENTE' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'
      }`}
    >
      <ListOrdered className="w-3.5 h-3.5" />
      Bico crescente
    </button>
  </div>
);

/** Resumo enxuto: total, conformes, fora do limite e desvio médio. */
export const ResumoAfericoesSimples: React.FC<{
  lista: Afericao[];
  rotulo: string;
}> = ({ lista, rotulo }) => {
  const r = resumoAfericoes(lista);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-700">
      <span>
        <strong className="text-slate-900">{r.total}</strong> {rotulo}
      </span>
      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
        <CheckCircle2 className="w-4 h-4" /> {r.conformes} conforme{r.conformes === 1 ? '' : 's'}
      </span>
      {r.foraDoLimite > 0 && (
        <span className="inline-flex items-center gap-1 text-red-700 font-semibold">
          <XCircle className="w-4 h-4" /> {r.foraDoLimite} fora do limite
        </span>
      )}
      {r.total > 0 && (
        <span className="text-slate-500">
          Desvio médio{' '}
          <strong className="text-slate-800 font-mono">
            {r.desvioMedioMl > 0 ? '+' : ''}
            {r.desvioMedioMl} ml
          </strong>
        </span>
      )}
    </div>
  );
};

function formatarData(iso: string): string {
  const [ano, mes, dia] = String(iso || '').split('-');
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : iso || '—';
}

interface CardAfericaoSimplesProps {
  afericao: Afericao;
  bico?: Bico;
  responsavelNome?: string;
  onEditar?: (a: Afericao) => void;
  onExcluir?: (a: Afericao) => void;
  onVerFoto?: (foto: string) => void;
}

/**
 * Linha essencial da aferição: bico, combustível, data/hora, volume lido,
 * desvio (ml e %) e situação. O resto fica em "Ver detalhes".
 */
export const CardAfericaoSimples: React.FC<CardAfericaoSimplesProps> = ({
  afericao: a,
  bico,
  responsavelNome,
  onEditar,
  onExcluir,
  onVerFoto,
}) => {
  const desvio = desvioAfericao(a);
  const numero = bico?.numero || a.bicoNumero;
  const tolMl = Math.round((a.toleranciaConfigurada || 0.1) * 1000);
  const percentual = `${desvio.percentual > 0 ? '+' : ''}${desvio.percentual.toFixed(2).replace('.', ',')}%`;

  const detalhes: Array<[string, string]> = [
    ['Bomba / lado', `${a.bombaNome || bico?.bomba || '—'}${a.ladoBomba || bico?.lado ? ` • Lado ${a.ladoBomba || bico?.lado}` : ''}`],
    ['Tanque', a.tanqueCodigo || bico?.tanqueCodigo || '—'],
    ['Responsável', responsavelNome || a.responsavelNome || '—'],
    ['Tolerância', `± ${tolMl} ml`],
    [
      'Encerrante',
      a.encerranteFinal !== undefined
        ? a.encerranteFinal.toLocaleString('pt-BR')
        : bico?.ultimoEncerrante
          ? bico.ultimoEncerrante.toLocaleString('pt-BR')
          : '—',
    ],
    ['Lacre', a.lacreInmetro || bico?.lacreBomba || '—'],
    ['Equipamento', a.equipamento || '—'],
  ];
  if (a.certificadoMedidor) detalhes.push(['Certificado do medidor', a.certificadoMedidor]);
  if (a.temperaturaC !== undefined) detalhes.push(['Temperatura', `${a.temperaturaC} °C`]);
  detalhes.push([
    'Origem',
    a.origemRegistro === 'FOTO_IA' || a.fotoEvidenciaBase64 ? 'Foto (IA)' : 'Manual',
  ]);
  const observacao = a.resumoFotoIA || a.observacao;
  if (observacao) detalhes.push(['Observações', observacao]);

  return (
    <article className="bg-white border border-slate-200 rounded-xl px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-bold text-slate-900">
            Bico {numero ?? '—'} <span className="font-semibold text-slate-600">• {a.produto}</span>
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {formatarData(a.data)}
            {a.hora ? ` às ${a.hora}` : ''}
          </div>
        </div>
        {desvio.conforme ? (
          <span className="shrink-0 inline-flex items-center gap-1 text-emerald-800 bg-emerald-50 px-2 py-1 rounded-full text-xs font-bold border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> OK
          </span>
        ) : (
          <span className="shrink-0 inline-flex items-center gap-1 text-red-800 bg-red-50 px-2 py-1 rounded-full text-xs font-bold border border-red-200">
            <XCircle className="w-3.5 h-3.5 text-red-600" /> Fora do limite
          </span>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm">
        <span className="text-slate-500">
          Lido{' '}
          <strong className="text-slate-900 font-mono">{a.volumeAferido.toFixed(3)} L</strong>
        </span>
        <span className="text-slate-500">
          Desvio{' '}
          <strong
            className={`font-mono ${
              desvio.ml === 0
                ? 'text-slate-800'
                : desvio.conforme
                  ? 'text-emerald-700'
                  : 'text-red-700'
            }`}
          >
            {desvio.ml > 0 ? `+${desvio.ml}` : desvio.ml} ml ({percentual})
          </strong>
        </span>
      </div>

      <details className="mt-2">
        <summary className="text-xs font-semibold text-blue-700 cursor-pointer select-none print:hidden">
          Ver detalhes
        </summary>
        <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs">
          {detalhes.map(([rotulo, valor]) => (
            <div key={rotulo} className="flex gap-2">
              <dt className="text-slate-400 shrink-0">{rotulo}:</dt>
              <dd className="text-slate-700 break-words">{valor}</dd>
            </div>
          ))}
        </dl>
        {(a.fotoEvidenciaBase64 || onEditar || onExcluir) && (
          <div className="mt-3 flex flex-wrap items-center gap-2 print:hidden">
            {a.fotoEvidenciaBase64 && onVerFoto && (
              <button
                type="button"
                onClick={() => onVerFoto(a.fotoEvidenciaBase64!)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition cursor-pointer"
              >
                Ver foto
              </button>
            )}
            {onEditar && (
              <button
                type="button"
                onClick={() => onEditar(a)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" /> Editar
              </button>
            )}
            {onExcluir && (
              <button
                type="button"
                onClick={() => onExcluir(a)}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Excluir
              </button>
            )}
          </div>
        )}
      </details>
    </article>
  );
};
