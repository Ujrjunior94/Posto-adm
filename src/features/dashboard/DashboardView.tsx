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
  Users,
  Calendar,
  DollarSign,
  AlertTriangle,
  Fuel,
  Gauge,
  ChevronDown,
  ChevronUp,
  Plus,
  Settings,
  Sunrise,
  Sun,
  ArrowRight,
  BarChart3,
  Scale,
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
      {/* 1. Cabeçalho Enxuto com 1 Ação Principal */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-slate-700 truncate">{postoNome}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 font-medium text-slate-600">
              <TurnoIcone className="w-3.5 h-3.5 text-blue-600" />
              {turnoAtual.nome}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mt-1">
            Início do Posto
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => (onIniciarAfericao ? onIniciarAfericao() : onNavigate('afericoes'))}
            className="flex-1 sm:flex-none min-h-[48px] px-4 py-2 text-sm font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Gauge className="w-4 h-4" />
            <span>Iniciar Aferição</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('balanco-mensal')}
            className="flex-1 sm:flex-none min-h-[48px] px-4 py-2 text-sm font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Scale className="w-4 h-4" />
            <span>Balanço Mensal</span>
          </button>
          {podeGerir && (
            <button
              type="button"
              onClick={() => onNavigate('configuracao')}
              className="min-h-[44px] px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 rounded-xl transition inline-flex items-center gap-2 cursor-pointer"
            >
              <Settings className="w-4 h-4 text-slate-600" />
              <span>Configuração do Posto</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('fechamento')}
            className="min-h-[44px] px-4 py-2 text-xs sm:text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Fechamento</span>
          </button>
        </div>
      </section>

      {/* 2. Resumo Curto do Dia (3 números essenciais) */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('fechamento')}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-4 text-left transition cursor-pointer"
        >
          <div className="text-xs font-semibold text-slate-500">Caixa hoje</div>
          <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {carregandoDados ? 'Carregando...' : formatarMoeda(totalConferidoHoje)}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {fechamentosHoje.length} turno(s) fechado(s)
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('planner')}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-4 text-left transition cursor-pointer"
        >
          <div className="text-xs font-semibold text-slate-500">Equipe hoje</div>
          <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {carregandoDados ? 'Carregando...' : `${escaladosHoje.length} em pista`}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {frentistasAtivos.length} ativos · {folgasHoje.length} folga(s)
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(podeGerir ? 'configuracao' : 'afericoes')}
          className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-4 text-left transition cursor-pointer"
        >
          <div className="text-xs font-semibold text-slate-500">Pista configurada</div>
          <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {carregandoDados ? 'Carregando...' : `${tanques.length} tanques · ${bicos.length} bicos`}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {divergenciasCombustivel > 0 ? (
              <span className="text-amber-700 font-semibold">
                {divergenciasCombustivel} alerta(s) de combustível
              </span>
            ) : (
              `${afericoesHoje.length} aferição(ões) 20L hoje`
            )}
          </div>
        </button>
      </section>

      {/* 3. Atalhos Grandes e Diretos */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('afericoes')}
          className="min-h-[72px] bg-white border border-slate-200 hover:border-blue-300 rounded-2xl p-4 flex items-center justify-between gap-3 text-left transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <Gauge className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate">Pista e Bicos</div>
              <div className="text-xs text-slate-500 truncate">Aferição 20L</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('planner')}
          className="min-h-[72px] bg-white border border-slate-200 hover:border-blue-300 rounded-2xl p-4 flex items-center justify-between gap-3 text-left transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate">Escala</div>
              <div className="text-xs text-slate-500 truncate">Planner e foto</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('fechamento')}
          className="min-h-[72px] bg-white border border-slate-200 hover:border-blue-300 rounded-2xl p-4 flex items-center justify-between gap-3 text-left transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <DollarSign className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate">Caixa</div>
              <div className="text-xs text-slate-500 truncate">Fechamento</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate(podeGerir ? 'configuracao' : 'funcionarios')}
          className="min-h-[72px] bg-white border border-slate-200 hover:border-blue-300 rounded-2xl p-4 flex items-center justify-between gap-3 text-left transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              {podeGerir ? <Settings className="w-5 h-5" /> : <Users className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate">
                {podeGerir ? 'Configurar' : 'Equipe'}
              </div>
              <div className="text-xs text-slate-500 truncate">
                {podeGerir ? 'Posto e senhas' : 'Funcionários'}
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />
        </button>
      </section>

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
                  <button
                    type="button"
                    onClick={() => onNavigate('tanques')}
                    className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    Abrir Régua
                  </button>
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
                    <button
                      type="button"
                      onClick={() => onNavigate('planner')}
                      className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      Abrir Planner
                    </button>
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
                onNavigateToLMC={() => onNavigate('lmc')}
              />
              <VendasPorBicoChart fechamentos={fechamentos} bicos={bicos} />
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
