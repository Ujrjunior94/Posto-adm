import React, { useState } from 'react';
import {
  Funcionario,
  Escala,
  FechamentoCaixa,
  OcorrenciaCaixa,
  Tanque,
  Bico,
  Afericao,
  RegistroDensidade,
  Conformidade,
  EscalaImportada,
  LMCRegistro,
} from '../../types';
import {
  Calendar,
  DollarSign,
  Fuel,
  Gauge,
  ChevronDown,
  ChevronUp,
  Sunrise,
  Sun,
  BarChart3,
  Scale,
  BookOpen,
  Menu,
} from 'lucide-react';
import { formatarMoeda } from '../../utils/calculations';
import { obterCoresCombustivel } from '../../utils/fuelColors';
import { bicoTemCombustivelDivergenteDoTanque } from '../../utils/postoConfigValidation';
import { VendasPorBicoChart } from './VendasPorBicoChart';
import { VendasDiariasCombustivelChart } from './VendasDiariasCombustivelChart';

interface DashboardProps {
  postoNome?: string;
  podeGerir?: boolean;
  carregandoDados?: boolean;
  funcionarios: Funcionario[];
  escalas: Escala[];
  fechamentos: FechamentoCaixa[];
  ocorrencias: OcorrenciaCaixa[];
  tanques: Tanque[];
  bicos?: Bico[];
  afericoes: Afericao[];
  densidades: RegistroDensidade[];
  conformidades: Conformidade[];
  escalasImportadas?: EscalaImportada[];
  registrosLMC?: LMCRegistro[];
  onNavigate: (aba: string) => void;
  onIniciarAfericao?: () => void;
  onAbrirMaisOpcoes?: () => void;
}

export const DashboardView: React.FC<DashboardProps> = ({
  postoNome = 'Meu Posto',
  podeGerir = false,
  carregandoDados = false,
  funcionarios,
  escalas,
  fechamentos,
  tanques,
  bicos = [],
  afericoes,
  densidades,
  registrosLMC = [],
  onNavigate,
  onIniciarAfericao,
  onAbrirMaisOpcoes,
}) => {
  const [mostrarDetalhesHoje, setMostrarDetalhesHoje] = useState(false);
  const [mostrarGraficos, setMostrarGraficos] = useState(false);

  const hoje = new Date().toISOString().slice(0, 10);
  const horaAtual = new Date().getHours();

  const turnoAtual =
    horaAtual < 13
      ? { nome: 'Turno 1 — Manhã', icone: Sunrise }
      : { nome: 'Turno 2 — Tarde', icone: Sun };
  const TurnoIcone = turnoAtual.icone;

  const frentistasAtivos = funcionarios.filter((f) => f.status === 'ATIVO');
  const escaladosHoje = escalas.filter((e) => e.data === hoje && e.status === 'TRABALHO');
  const folgasHoje = escalas.filter((e) => e.data === hoje && (e.status === 'FOLGA' || e.status === 'FOLGA_COMPENSATORIA'));

  const fechamentosHoje = fechamentos.filter((f) => f.data === hoje);
  const totalConferidoHoje = fechamentosHoje.reduce(
    (acc, curr) => acc + (curr.totalConferido || 0),
    0
  );

  const afericoesHoje = afericoes.filter((a) => a.data === hoje);
  const densidadesHoje = densidades.filter((d) => d.data === hoje);

  const divergenciasCombustivel = bicos.filter((b) => {
    const tq = tanques.find((t) => t.id === b.tanqueId);
    return bicoTemCombustivelDivergenteDoTanque(b.produto, tq);
  }).length;

  return (
    <div className="space-y-5 max-w-5xl mx-auto">
      {/* Modelo B: cabeçalho simples, sem botões duplicados */}
      <section className="px-1 pt-1">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span className="font-semibold text-slate-700 truncate">{postoNome}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 font-medium text-slate-600">
            <TurnoIcone className="w-3.5 h-3.5 text-blue-600" />
            {turnoAtual.nome}
          </span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 mt-1">Início do Posto</h1>
        <p className="text-sm text-slate-500 mt-0.5">Tudo que usa no dia, em botões grandes.</p>
      </section>

      {/* Grade de atalhos grandes do dia a dia */}
      <section aria-label="Atalhos do dia a dia" className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        {[
          { id: 'fechamento', titulo: 'Fechamento', subtitulo: 'de Caixa', icone: DollarSign, cor: 'bg-blue-600' },
          { id: 'afericoes', titulo: 'Aferição', subtitulo: '20 litros', icone: Gauge, cor: 'bg-amber-600' },
          { id: 'planner', titulo: 'Escala', subtitulo: 'da equipe', icone: Calendar, cor: 'bg-violet-600' },
          { id: 'tanques', titulo: 'Tanques', subtitulo: 'e régua', icone: Fuel, cor: 'bg-teal-600' },
          { id: 'balanco-mensal', titulo: 'Balanço', subtitulo: 'Mensal', icone: Scale, cor: 'bg-emerald-600' },
          { id: 'lmc', titulo: 'LMC', subtitulo: 'movimentação', icone: BookOpen, cor: 'bg-slate-900' },
        ].map((item) => {
          const Icone = item.icone;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                item.id === 'afericoes' && onIniciarAfericao
                  ? onIniciarAfericao()
                  : onNavigate(item.id)
              }
              className="min-h-[128px] bg-white border border-slate-200 hover:border-blue-300 active:bg-slate-50 rounded-3xl p-4 text-left transition cursor-pointer"
            >
              <span className={`w-12 h-12 rounded-2xl ${item.cor} text-white flex items-center justify-center`}>
                <Icone className="w-6 h-6" />
              </span>
              <span className="block text-lg font-bold text-slate-900 mt-3 leading-tight">{item.titulo}</span>
              <span className="block text-sm text-slate-500">{item.subtitulo}</span>
            </button>
          );
        })}
      </section>

      {/* Resumo de hoje (só leitura, sem levar para tela repetida) */}
      <section aria-label="Resumo de hoje" className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-5">
        <div className="text-xs font-bold uppercase tracking-wide text-slate-500">Resumo de hoje</div>
        {carregandoDados ? (
          <p className="text-sm text-slate-500 mt-2">Carregando...</p>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mt-2">
              <span className="text-lg font-bold text-slate-900">
                Caixa {formatarMoeda(totalConferidoHoje)}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className="text-lg font-bold text-slate-900">
                {afericoesHoje.length} aferição(ões) hoje
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-1">
              {escaladosHoje.length} na pista agora · {fechamentosHoje.length} turno(s) fechado(s) ·{' '}
              {tanques.length} tanques · {bicos.length} bicos
              {divergenciasCombustivel > 0 && (
                <span className="text-amber-700 font-semibold">
                  {' '}· {divergenciasCombustivel} alerta(s) de combustível
                </span>
              )}
            </p>
          </>
        )}
      </section>

      {/* Mais opções: todo o resto, sem duplicar a grade */}
      <button
        type="button"
        onClick={() => onAbrirMaisOpcoes?.()}
        className="md:hidden w-full min-h-[64px] bg-slate-900 hover:bg-slate-800 text-white rounded-3xl px-5 py-3 text-left transition cursor-pointer"
      >
        <span className="flex items-center justify-center gap-2 text-base font-bold">
          <Menu className="w-5 h-5" />
          Mais opções
        </span>
        <span className="block text-center text-xs text-slate-400 mt-0.5">
          Equipe · Relatórios · Configuração
        </span>
      </button>

      {/* 4. Seções Secundárias Recolhíveis */}
      <section className="space-y-3">
        {/* Acordeão 1: Tanques e Equipe de Hoje */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setMostrarDetalhesHoje((v) => !v)}
            className="w-full min-h-[48px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Fuel className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="text-sm font-bold text-slate-900 truncate">
                Detalhes de hoje (tanques e escalados)
              </span>
            </div>
            {mostrarDetalhesHoje ? (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>

          {mostrarDetalhesHoje && (
            <div className="border-t border-slate-100 p-4 sm:p-5 space-y-5">
              {/* Tanques */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Tanques ({tanques.length})
                  </h2>
                </div>

                {carregandoDados && tanques.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">Carregando tanques...</p>
                ) : tanques.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">Nenhum tanque cadastrado.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {tanques.map((t) => {
                      const cores = obterCoresCombustivel(t.produto);
                      const volumeAtual =
                        typeof t.nivelAtualLitros === 'number'
                          ? t.nivelAtualLitros
                          : t.capacidadeOperacional || t.capacidadeNominal || 0;
                      const pct =
                        t.capacidadeNominal > 0
                          ? Math.min(100, Math.round((volumeAtual / t.capacidadeNominal) * 100))
                          : 0;
                      return (
                        <div
                          key={t.id}
                          className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-mono font-bold text-slate-900">
                              {t.codigo} · <span className={cores.text}>{t.produto}</span>
                            </span>
                            <span className="font-mono font-bold text-slate-700 tabular-nums">
                              {pct}%
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${cores.bar}`}
                              style={{ width: `${Math.max(pct, 4)}%` }}
                            />
                          </div>
                          <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {volumeAtual.toLocaleString('pt-BR')} /{' '}
                            {t.capacidadeNominal.toLocaleString('pt-BR')} L
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Equipe escalada hoje + resumo rápido */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Escalados hoje ({escaladosHoje.length})
                    </h2>
                  </div>
                  {escaladosHoje.length === 0 ? (
                    <p className="text-xs text-slate-500">Sem colaboradores escalados hoje.</p>
                  ) : (
                    <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-slate-50/50">
                      {escaladosHoje.slice(0, 6).map((esc) => {
                        const func = funcionarios.find((f) => f.id === esc.funcionarioId);
                        const nome = esc.funcionarioNome || func?.nome || 'Colaborador';
                        return (
                          <li
                            key={esc.id}
                            className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="font-semibold text-slate-800 truncate">{nome}</span>
                            <span className="font-mono text-slate-500 shrink-0">
                              {esc.horarioInicio && esc.horarioFim
                                ? `${esc.horarioInicio}-${esc.horarioFim}`
                                : esc.turno}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Conferências do dia
                  </h2>
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs bg-slate-50/50">
                    <div className="px-3 py-2.5 flex items-center justify-between">
                      <span className="text-slate-700">Fechamentos de caixa</span>
                      <span className="font-mono font-bold text-slate-900">
                        {fechamentosHoje.length}
                      </span>
                    </div>
                    <div className="px-3 py-2.5 flex items-center justify-between">
                      <span className="text-slate-700">Aferições 20L</span>
                      <span className="font-mono font-bold text-slate-900">
                        {afericoesHoje.length}
                      </span>
                    </div>
                    <div className="px-3 py-2.5 flex items-center justify-between">
                      <span className="text-slate-700">Testes ANP (densidade)</span>
                      <span className="font-mono font-bold text-slate-900">
                        {densidadesHoje.length}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Acordeão 2: Gráficos de Vendas */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <button
            type="button"
            onClick={() => setMostrarGraficos((v) => !v)}
            className="w-full min-h-[48px] px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <BarChart3 className="w-4 h-4 text-blue-600 shrink-0" />
              <span className="text-sm font-bold text-slate-900 truncate">
                Gráficos de vendas (LMC diário e bicos)
              </span>
            </div>
            {mostrarGraficos ? (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>

          {mostrarGraficos && (
            <div className="border-t border-slate-100 p-4 sm:p-5 space-y-6">
              <VendasDiariasCombustivelChart
                fechamentos={fechamentos}
                registrosLMC={registrosLMC}
                bicos={bicos}
              />
              <VendasPorBicoChart fechamentos={fechamentos} bicos={bicos} />
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
