import React, { useMemo, useState } from 'react';
import { FechamentoCaixa } from '../../types';
import { formatarMoeda } from '../../utils/calculations';
import { formatarPrecoLitro } from '../../utils/pricing';
import {
  juntarFechamentos,
  rotuloOrigemJuncao,
  validarJuncaoDefinitiva,
} from '../../utils/juntarFechamentos';
import { ResumoCombustiveis } from './ResumoCombustiveis';
import {
  X,
  Layers,
  Fuel,
  Banknote,
  AlertTriangle,
  CheckCircle2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

interface ModalFechamentosJuntadosProps {
  isOpen: boolean;
  fechamentos: FechamentoCaixa[];
  onClose: () => void;
  /** Salva a junção definitiva (transação no servidor). Sem isto, só visão provisória. */
  onSalvarDefinitiva?: (fechamentos: FechamentoCaixa[]) => Promise<void>;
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

export const ModalFechamentosJuntados: React.FC<ModalFechamentosJuntadosProps> = ({
  isOpen,
  fechamentos,
  onClose,
  onSalvarDefinitiva,
}) => {
  const junto = useMemo(
    () => (isOpen ? juntarFechamentos(fechamentos) : null),
    [isOpen, fechamentos]
  );
  const [confirmandoDefinitiva, setConfirmandoDefinitiva] = useState(false);
  const [salvandoDefinitiva, setSalvandoDefinitiva] = useState(false);
  const [erroDefinitiva, setErroDefinitiva] = useState<string | null>(null);

  if (!isOpen || !junto) return null;

  const errosJuncaoDefinitiva = validarJuncaoDefinitiva(junto.fechamentos);
  const rotulosOrigem = junto.fechamentos.map(rotuloOrigemJuncao);

  const handleSalvarDefinitiva = async () => {
    if (!onSalvarDefinitiva || salvandoDefinitiva) return;
    setSalvandoDefinitiva(true);
    setErroDefinitiva(null);
    try {
      await onSalvarDefinitiva(junto.fechamentos);
      setConfirmandoDefinitiva(false);
      onClose();
    } catch (err) {
      setErroDefinitiva(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar a junção definitiva. Nada foi alterado; tente novamente.'
      );
    } finally {
      setSalvandoDefinitiva(false);
    }
  };

  const rec = junto.recolhimento;
  const linhasRecolhimento: Array<{ rotulo: string; valor: number; descricao?: string }> = [
    { rotulo: 'Pix', valor: rec.pix },
    { rotulo: 'Cartão', valor: rec.cartao },
    { rotulo: 'Nota / Espécie', valor: rec.nota },
    { rotulo: 'Depósito', valor: rec.deposito },
    { rotulo: 'Pix CNPJ', valor: rec.pixCnpj },
    { rotulo: 'Despesa', valor: rec.despesa, descricao: rec.despesaDescricao },
    { rotulo: 'Outros', valor: rec.outros, descricao: rec.outrosDescricao },
  ].filter((linha) => linha.valor !== 0 || linha.descricao);

  const corResultado =
    junto.tipoDiferenca === 'FALTA'
      ? 'bg-red-50 border-red-200 text-red-800'
      : junto.tipoDiferenca === 'SOBRA'
      ? 'bg-amber-50 border-amber-200 text-amber-900'
      : 'bg-emerald-50 border-emerald-200 text-emerald-800';

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 print:hidden">
      <div className="bg-white rounded-t-2xl sm:rounded-2xl max-w-3xl w-full max-h-[94vh] overflow-y-auto shadow-2xl border border-slate-200">
        <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-4 flex items-start justify-between gap-3 rounded-t-2xl">
          <div>
            <h3 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
              <Layers className="w-5 h-5 text-emerald-600" />
              Fechamentos juntados
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Visão combinada de {junto.fechamentos.length} fechamentos. Nesta tela nada foi
              alterado ainda; a junção definitiva só grava se você confirmar abaixo.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
            aria-label="Fechar fechamentos juntados"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-5">
          {/* Resultado final em destaque */}
          <div className={`p-4 rounded-2xl border ${corResultado}`}>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide">
              {junto.tipoDiferenca === 'FALTA' && <TrendingDown className="w-4 h-4" />}
              {junto.tipoDiferenca === 'SOBRA' && <TrendingUp className="w-4 h-4" />}
              {junto.tipoDiferenca === 'SEM_DIFERENCA' && <CheckCircle2 className="w-4 h-4" />}
              {junto.tipoDiferenca === 'FALTA' && 'Falta no conjunto'}
              {junto.tipoDiferenca === 'SOBRA' && 'Sobra no conjunto'}
              {junto.tipoDiferenca === 'SEM_DIFERENCA' && 'Sem diferença no conjunto'}
            </div>
            <div className="text-3xl font-black font-mono mt-1">
              {formatarMoeda(junto.diferenca)}
            </div>
            <p className="text-xs mt-1 opacity-90">
              Diferença combinada = recolhido {formatarMoeda(junto.totalInformado)} − esperado{' '}
              {formatarMoeda(junto.totalConferido)} (mesma conta de cada fechamento; soma das
              diferenças individuais: {formatarMoeda(junto.somaDiferencas)}).
            </p>
          </div>

          {/* Fechamentos que entraram */}
          <div>
            <h4 className="text-xs font-bold text-slate-800 uppercase mb-2">
              Fechamentos juntados, na sequência
            </h4>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {junto.fechamentos.map((f) => (
                <div
                  key={f.id}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-white"
                >
                  <div className="text-xs">
                    <span className="font-bold text-slate-900">
                      {formatarData(f.data)} • {f.turno}
                    </span>
                    <span className="text-slate-500">
                      {' '}
                      — {f.funcionarioNome || f.caixaId}
                    </span>
                  </div>
                  <div className="text-xs font-mono flex items-center gap-3">
                    <span className="text-slate-500">
                      Esperado {formatarMoeda(f.totalConferido)}
                    </span>
                    <span className="text-blue-700">
                      Recolhido {formatarMoeda(f.totalInformado)}
                    </span>
                    <span
                      className={`font-bold ${
                        f.diferenca < -0.01
                          ? 'text-red-600'
                          : f.diferenca > 0.01
                          ? 'text-amber-600'
                          : 'text-emerald-600'
                      }`}
                    >
                      {f.tipoDiferenca === 'SEM_DIFERENCA' ? 'BATIDO' : f.tipoDiferenca}{' '}
                      {formatarMoeda(f.diferenca)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Totais e recolhimento */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-slate-200 rounded-xl p-4 space-y-2">
              <h4 className="text-xs font-bold text-slate-800 uppercase flex items-center gap-2">
                <Fuel className="w-4 h-4 text-emerald-600" />
                Vendas esperadas
              </h4>
              <div className="text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Bicos ({formatarLitros(junto.totalLitrosBicos)})</span>
                  <span className="font-mono font-bold">{formatarMoeda(junto.totalVendasBicos)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Outras vendas de pista</span>
                  <span className="font-mono font-bold">{formatarMoeda(junto.outrasVendasPista)}</span>
                </div>
                <div className="flex justify-between pt-1.5 border-t border-slate-100">
                  <span className="font-bold text-slate-800">Total esperado</span>
                  <span className="font-mono font-black">{formatarMoeda(junto.totalConferido)}</span>
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 space-y-2">
              <h4 className="text-xs font-bold text-slate-800 uppercase flex items-center gap-2">
                <Banknote className="w-4 h-4 text-blue-600" />
                Recolhimento somado
              </h4>
              <div className="text-xs space-y-1.5">
                {linhasRecolhimento.length === 0 ? (
                  <div className="text-slate-400 italic">Sem recolhimento detalhado lançado.</div>
                ) : (
                  linhasRecolhimento.map((linha) => (
                    <div key={linha.rotulo} className="flex justify-between gap-2">
                      <span className="text-slate-500">
                        {linha.rotulo}
                        {linha.descricao ? (
                          <span className="text-slate-400"> ({linha.descricao})</span>
                        ) : null}
                      </span>
                      <span className="font-mono font-bold">{formatarMoeda(linha.valor)}</span>
                    </div>
                  ))
                )}
                <div className="flex justify-between pt-1.5 border-t border-slate-100">
                  <span className="font-bold text-slate-800">Total recolhido</span>
                  <span className="font-mono font-black text-blue-700">
                    {formatarMoeda(junto.totalInformado)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Litragem e valor por combustível */}
          <ResumoCombustiveis combustiveis={junto.combustiveis} mostrarTrechos />

          {/* Bicos combinados */}
          <div>
            <h4 className="text-xs font-bold text-slate-800 uppercase mb-2 flex items-center gap-2">
              <Fuel className="w-4 h-4 text-emerald-600" />
              Bicos combinados, em ordem crescente
            </h4>
            {junto.bicos.length === 0 ? (
              <div className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-200 rounded-lg p-3">
                Nenhum encerrante de bico lançado nos fechamentos selecionados.
              </div>
            ) : (
              <div className="space-y-2.5">
                {junto.bicos.map((bico) => (
                  <div
                    key={bico.bicoId}
                    className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-sm font-bold text-slate-900">
                        Bico {String(bico.numeroBico).padStart(2, '0')}
                        <span className="text-xs font-medium text-slate-500">
                          {' '}
                          • {bico.produto}
                          {bico.bomba ? ` • ${bico.bomba}` : ''}
                          {bico.lado ? ` • Lado ${bico.lado}` : ''}
                        </span>
                      </div>
                      <div className="text-xs font-mono font-bold text-slate-900">
                        {formatarLitros(bico.litrosVendidos)} • {formatarMoeda(bico.valorTotal)}
                      </div>
                    </div>

                    <div className="text-xs text-slate-600 font-mono">
                      Encerrante {bico.encerranteInicial.toLocaleString('pt-BR')} →{' '}
                      {bico.encerranteFinal.toLocaleString('pt-BR')}
                      {bico.precosDiferentes && (
                        <span className="ml-2 inline-flex px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-sans font-bold text-[10px] uppercase">
                          Preço alterado: {bico.precos.map((p) => formatarPrecoLitro(p, 2)).join(' → ')}
                        </span>
                      )}
                    </div>

                    <div className="divide-y divide-slate-100 text-xs">
                      {bico.trechos.map((trecho) => (
                        <div
                          key={`${trecho.fechamentoId}-${bico.bicoId}`}
                          className="py-1.5 flex flex-wrap items-center justify-between gap-2"
                        >
                          <span className="text-slate-600">
                            {formatarData(trecho.data)} • {trecho.turno}
                          </span>
                          <span className="font-mono text-slate-600">
                            {trecho.encerranteInicial.toLocaleString('pt-BR')} →{' '}
                            {trecho.encerranteFinal.toLocaleString('pt-BR')} •{' '}
                            {formatarLitros(trecho.litrosVendidos)} x{' '}
                            {formatarPrecoLitro(trecho.precoLitro, 2)}/L ={' '}
                            <strong className="text-slate-900">
                              {formatarMoeda(trecho.valorTotal)}
                            </strong>
                          </span>
                        </div>
                      ))}
                    </div>

                    {bico.divergenciasContinuidade.map((div, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>
                          <strong>Continuidade divergente:</strong> final de {div.deRotulo} foi{' '}
                          {div.encerranteFinalAnterior.toLocaleString('pt-BR')}, mas o inicial de{' '}
                          {div.paraRotulo} está{' '}
                          {div.encerranteInicialSeguinte.toLocaleString('pt-BR')} (
                          {div.diferencaLitros > 0 ? '+' : ''}
                          {formatarLitros(div.diferencaLitros)}). Confira se faltou lançar
                          abastecimento ou se algum encerrante foi digitado errado.
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>

          {junto.avisos.length > 0 && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1">
              {junto.avisos.map((aviso, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{aviso}</span>
                </div>
              ))}
            </div>
          )}

          {onSalvarDefinitiva && !confirmandoDefinitiva && (
            <div className="space-y-2">
              <button
                type="button"
                disabled={errosJuncaoDefinitiva.length > 0}
                onClick={() => {
                  setErroDefinitiva(null);
                  setConfirmandoDefinitiva(true);
                }}
                className="w-full min-h-[44px] py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm rounded-xl transition"
              >
                Salvar junção definitiva
              </button>
              {errosJuncaoDefinitiva.length > 0 && (
                <p className="text-xs text-red-700">{errosJuncaoDefinitiva.join(' ')}</p>
              )}
              <p className="text-[11px] text-slate-500 text-center">
                Até aqui é só conferência provisória. A junção definitiva cria um fechamento
                único salvo e arquiva os originais.
              </p>
            </div>
          )}

          {onSalvarDefinitiva && confirmandoDefinitiva && (
            <div className="p-4 rounded-2xl border border-emerald-200 bg-emerald-50 space-y-3">
              <h4 className="text-sm font-black text-emerald-900">
                Confirmar junção definitiva?
              </h4>
              <ul className="text-xs text-emerald-900 space-y-1.5 list-disc pl-4">
                <li>
                  Cria <strong>um fechamento único</strong> de {rotulosOrigem.join(' + ')},
                  com diferença combinada de{' '}
                  <strong>
                    {junto.tipoDiferenca === 'SEM_DIFERENCA' ? 'SEM DIFERENÇA' : junto.tipoDiferenca}{' '}
                    {formatarMoeda(junto.diferenca)}
                  </strong>
                  .
                </li>
                <li>
                  Os {junto.fechamentos.length} fechamentos originais são{' '}
                  <strong>arquivados, não apagados</strong>: saem da lista principal e dos
                  totais para não contar em dobro.
                </li>
                <li>
                  Dá para desfazer depois pelo botão “Desfazer junção” no fechamento juntado,
                  restaurando os originais.
                </li>
              </ul>
              {erroDefinitiva && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
                  {erroDefinitiva}
                </div>
              )}
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  disabled={salvandoDefinitiva}
                  onClick={() => setConfirmandoDefinitiva(false)}
                  className="flex-1 min-h-[44px] py-2.5 border border-slate-300 bg-white text-slate-700 font-bold text-sm rounded-xl disabled:opacity-50"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  disabled={salvandoDefinitiva}
                  onClick={handleSalvarDefinitiva}
                  className="flex-1 min-h-[44px] py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-sm rounded-xl"
                >
                  {salvandoDefinitiva ? 'Salvando junção...' : 'Confirmar e salvar junção'}
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-sm rounded-xl transition"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
