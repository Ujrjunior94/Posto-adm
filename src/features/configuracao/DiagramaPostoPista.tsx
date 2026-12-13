import React, { useMemo, useState } from 'react';
import { Bico, Tanque, Afericao } from '../../types';
import { obterCoresCombustivel } from '../../utils/fuelColors';
import {
  agruparDiagramaPista,
  bicoTemCombustivelDivergenteDoTanque,
} from '../../utils/postoConfigValidation';
import {
  Fuel,
  AlertTriangle,
  Plus,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface DiagramaPostoPistaProps {
  postoNome?: string;
  tanques: Tanque[];
  bicos: Bico[];
  afericoes?: Afericao[];
  carregando?: boolean;
  selectedBicoId?: string;
  onSelectBico?: (bico: Bico) => void;
  onNovoTanque?: () => void;
  onNovoBico?: () => void;
}

export const DiagramaPostoPista: React.FC<DiagramaPostoPistaProps> = ({
  postoNome,
  tanques,
  bicos,
  afericoes = [],
  carregando = false,
  selectedBicoId,
  onSelectBico,
  onNovoTanque,
  onNovoBico,
}) => {
  const [mostrarTanques, setMostrarTanques] = useState(false);

  const diagrama = useMemo(() => agruparDiagramaPista(bicos, tanques), [bicos, tanques]);

  const ultimaAfericaoPorBico = useMemo(() => {
    const mapa = new Map<string, Afericao>();
    const ordenadas = [...afericoes].sort((a, b) =>
      `${b.data}T${b.hora || '00:00'}`.localeCompare(`${a.data}T${a.hora || '00:00'}`)
    );
    ordenadas.forEach((af) => {
      if (af.bicoId && !mapa.has(af.bicoId)) {
        mapa.set(af.bicoId, af);
      }
    });
    return mapa;
  }, [afericoes]);

  const tanquesMap = useMemo(() => {
    const map = new Map<string, Tanque>();
    tanques.forEach((t) => map.set(t.id, t));
    return map;
  }, [tanques]);

  if (carregando && tanques.length === 0 && bicos.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
        Carregando diagrama do posto...
      </div>
    );
  }

  if (tanques.length === 0 && bicos.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3">
        <Fuel className="w-7 h-7 text-slate-400 mx-auto" />
        <div className="space-y-1">
          <h3 className="text-base font-bold text-slate-900">Diagrama aguardando cadastro</h3>
          <p className="text-xs sm:text-sm text-slate-500">
            Cadastre primeiro os tanques e depois os bicos de cada bomba.
          </p>
        </div>
        {onNovoTanque && (
          <button
            type="button"
            onClick={onNovoTanque}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Adicionar 1º Tanque
          </button>
        )}
      </div>
    );
  }

  if (bicos.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3">
        <Fuel className="w-7 h-7 text-slate-400 mx-auto" />
        <div className="space-y-1">
          <h3 className="text-base font-bold text-slate-900">
            {tanques.length} tanque(s) cadastrado(s) — falta cadastrar os bicos
          </h3>
          <p className="text-xs sm:text-sm text-slate-500">
            Adicione os bicos das bombas e vincule ao tanque correspondente.
          </p>
        </div>
        {onNovoBico && (
          <button
            type="button"
            onClick={onNovoBico}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Adicionar 1º Bico
          </button>
        )}
      </div>
    );
  }

  const renderLinhaBico = (bico: Bico) => {
    const cores = obterCoresCombustivel(bico.produto);
    const tanqueLigado = tanquesMap.get(bico.tanqueId);
    const combustivelDivergente = bicoTemCombustivelDivergenteDoTanque(
      bico.produto,
      tanqueLigado
    );
    const ultimaAf = ultimaAfericaoPorBico.get(bico.id);
    const desvioMl = ultimaAf ? Math.round(ultimaAf.diferenca * 1000) : null;
    const isSelected = selectedBicoId === bico.id;
    const numFormatado = String(bico.numero).padStart(2, '0');
    const destinoTanque = tanqueLigado
      ? tanqueLigado.codigo
      : bico.tanqueCodigo || 'Sem tanque';

    return (
      <button
        key={bico.id}
        type="button"
        onClick={() => onSelectBico?.(bico)}
        className={`w-full min-h-[52px] text-left rounded-xl border px-3.5 py-2.5 transition cursor-pointer bg-white space-y-1.5 ${
          isSelected
            ? 'border-blue-600 ring-2 ring-blue-600/20'
            : combustivelDivergente || !tanqueLigado
            ? 'border-amber-300 bg-amber-50/30 hover:border-amber-400'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-3 h-7 rounded-full shrink-0 ${cores.bgHeader}`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate">
                Bico {numFormatado} · {bico.produto} →{' '}
                <span className="font-mono">{destinoTanque}</span>
              </div>
              <div className="text-xs text-slate-500 flex items-center gap-2">
                <span>Lado {bico.lado}</span>
                {tanqueLigado && combustivelDivergente && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-amber-800 font-semibold">
                      Tanque é {tanqueLigado.produto}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {desvioMl !== null && (
            <span
              className={`font-mono text-xs font-bold shrink-0 tabular-nums ${
                Math.abs(desvioMl) > 100
                  ? 'text-red-700'
                  : Math.abs(desvioMl) >= 65
                  ? 'text-amber-700'
                  : 'text-emerald-700'
              }`}
            >
              {desvioMl > 0 ? `+${desvioMl}` : desvioMl} ml
            </span>
          )}
        </div>

        {(combustivelDivergente || !tanqueLigado) && (
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 pt-0.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>
              {!tanqueLigado
                ? 'Sem tanque vinculado'
                : 'Combustível diferente do tanque'}
            </span>
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Diagrama da Pista{postoNome ? ` · ${postoNome}` : ''}
          </h3>
          <p className="text-xs text-slate-500">
            {diagrama.bombas.length} bomba(s) · {bicos.length} bico(s) · {tanques.length} tanque(s)
          </p>
        </div>

        {diagrama.bicosComDivergenciaCombustivel.length > 0 && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              {diagrama.bicosComDivergenciaCombustivel.length} divergência(s) combustível/tanque
            </span>
          </div>
        )}
      </div>

      {/* Uma bomba por bloco, bicos em grade simples */}
      <div className="space-y-4">
        {diagrama.bombas.map((bomba) => {
          const bicosOrdenados = [...bomba.ladoA, ...bomba.ladoB].sort(
            (a, b) => a.numero - b.numero
          );

          return (
            <section
              key={bomba.nomeBomba}
              className="bg-white rounded-2xl border border-slate-200 overflow-hidden"
            >
              <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Fuel className="w-4 h-4 text-blue-400 shrink-0" />
                  <h4 className="font-bold text-sm sm:text-base truncate">
                    {bomba.nomeBomba}
                  </h4>
                </div>
                <span className="text-xs text-slate-300 font-mono shrink-0">
                  {bomba.totalBicos} bico(s)
                </span>
              </div>

              <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-2.5 bg-slate-50/60">
                {bicosOrdenados.map(renderLinhaBico)}
              </div>
            </section>
          );
        })}
      </div>

      {/* Resumo simples dos tanques recolhível */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <button
          type="button"
          onClick={() => setMostrarTanques((v) => !v)}
          className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between text-left text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <span>Tanques conectados ({diagrama.tanquesResumo.length})</span>
          {mostrarTanques ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {mostrarTanques && (
          <div className="border-t border-slate-100 divide-y divide-slate-100">
            {diagrama.tanquesResumo.map(({ tanque, bicosLigados, nivelReferenciaLitros }) => {
              const cores = obterCoresCombustivel(tanque.produto);
              return (
                <div
                  key={tanque.id}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${cores.dot}`} />
                    <span className="font-mono font-bold text-slate-900">{tanque.codigo}</span>
                    <span className={`font-semibold ${cores.text}`}>{tanque.produto}</span>
                  </div>
                  <div className="text-slate-500 font-mono">
                    {nivelReferenciaLitros.toLocaleString('pt-BR')} /{' '}
                    {tanque.capacidadeNominal.toLocaleString('pt-BR')} L ·{' '}
                    {bicosLigados.length} bico(s)
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
