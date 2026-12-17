export type UserRole = 'MASTER' | 'GERENTE' | 'SUPERVISOR' | 'OPERADOR';

export interface UserProfile {
  uid: string;
  nome: string;
  usuario?: string;
  email?: string;
  role: UserRole;
  postoId: string;
  ativo: boolean;
  criadoEm: string;
  atualizadoEm: string;
}

export type FuncionarioStatus = 'ATIVO' | 'INATIVO' | 'FERIAS' | 'AFASTADO';

export type AlaTrabalho = 'GASOLINA' | 'DIESEL';

export type TurmaEscala = 'IMPAR' | 'PAR';

export type ModalidadeEscala = '5x2' | '12x36' | '6x1';

export interface Funcionario {
  id: string;
  postoId: string;
  nome: string;
  cpf: string;
  matricula: string;
  telefone: string;
  email?: string;
  cargo: string;
  funcao: string;
  setor?: string;
  ala?: AlaTrabalho;
  turma?: TurmaEscala;
  modalidadeEscala?: ModalidadeEscala;
  status: FuncionarioStatus;
  dataAdmissao: string;
  turnoPreferencial: string;
  avatarUrl?: string;
  observacoes?: string;
  criadoEm: string;
  atualizadoEm: string;
}

export type EscalaStatus =
  | 'TRABALHO'
  | 'FOLGA'
  | 'FOLGA_COMPENSATORIA' // FOLGA* — compensatória por trabalhar feriado
  | 'PLANTAO'
  | 'FERIAS'
  | 'AFASTADO'
  | 'AUSENTE'
  | 'SUBSTITUIDO';

export type StatusConferenciaEscala =
  | 'CONFIRMADO'
  | 'REVISAO'
  | 'CONFLITO'
  | 'NECESSITA_REVISAO'
  | 'POSSIVEL_CONFLITO';

export interface HistoricoAlteracaoEscala {
  id?: string;
  dataHora: string;
  usuario?: string;
  usuarioNome?: string;
  acao: string;
  campo?: string;
  valorAnterior?: string;
  valorNovo?: string;
  detalhe?: string;
  detalhes?: string;
}

export interface RegiaoImagemEscala {
  xPercent: number;
  yPercent: number;
  larguraPercent: number;
  alturaPercent: number;
  rotulo?: string;
}

export type SiglaTurnoOficial = 'T1' | 'T2' | 'T3' | 'HOR' | 'ADM' | 'FOL' | 'FER';

export interface TurnoOficialConfig {
  id: string;
  sigla: string;
  nome: string;
  nomeCurto: string;
  inicio: string;
  fim: string;
  tipo: 'TRABALHO' | 'FOLGA' | 'FERIAS';
  corBadge: string;
  corTexto: string;
  corBorda: string;
  descricao: string;
}

/**
 * Horários oficiais da escala 5x2 a partir de 16/12/2026 (termo aditivo à CCT
 * 2026/2027 SINPOSBA x Sindicombustíveis Bahia): 42h semanais, 8h24 trabalhadas
 * + 1h de descanso por dia = 9h24 de presença no posto.
 */
export const T1_HORARIO_INICIO = '06:00';
export const T1_HORARIO_FIM = '15:24';
export const T1_FAIXA_HORARIO = '06:00-15:24';
export const T1_TURNO_ID = 'Turno 1 - Manhã (06h - 15h24)';
export const HORISTA_HORARIO_INICIO = '09:00';
export const HORISTA_HORARIO_FIM = '18:24';
export const HORISTA_FAIXA_HORARIO = '09:00-18:24';
export const T2_HORARIO_INICIO = '13:00';
export const T2_HORARIO_FIM = '22:24';
export const T2_FAIXA_HORARIO = '13:00-22:24';
export const T2_TURNO_ID = 'Turno 2 - Tarde (13h - 22h24)';
export const T3_HORARIO_INICIO = '22:00';
export const T3_HORARIO_FIM = '07:24';
export const T3_FAIXA_HORARIO = '22:00-07:24';
export const T3_TURNO_ID = 'Turno 3 - Noite (22h - 07h24)';

/** Horários antigos (registros já salvos, anteriores a 16/12/2026): continuam reconhecidos na leitura, sem migração. */
export const T1_LEGADO_HORARIO_FIM = '14:00';
export const T1_LEGADO_FAIXA_HORARIO = '06:00-14:00';
export const T1_LEGADO_TURNO_ID = 'Turno 1 - Manhã (06h - 14h)';
export const HORISTA_LEGADO_HORARIO_INICIO = '08:00';
export const HORISTA_LEGADO_HORARIO_FIM = '14:00';
export const HORISTA_LEGADO_FAIXA_HORARIO = '08:00-14:00';
/** Horista imediatamente anterior (09–18h, até 15/12/2026): também reconhecido. */
export const HORISTA_ANTERIOR_HORARIO_FIM = '18:00';
export const HORISTA_ANTERIOR_FAIXA_HORARIO = '09:00-18:00';
export const T2_LEGADO_HORARIO_INICIO = '14:00';
export const T2_LEGADO_HORARIO_FIM = '22:00';
export const T2_LEGADO_FAIXA_HORARIO = '14:00-22:00';
export const T2_LEGADO_TURNO_ID = 'Turno 2 - Tarde (14h - 22h)';
export const T3_LEGADO_HORARIO_FIM = '06:00';
export const T3_LEGADO_FAIXA_HORARIO = '22:00-06:00';
export const T3_LEGADO_TURNO_ID = 'Turno 3 - Noite (22h - 06h)';

export function isHorarioHoristaAtual(inicio?: string, fim?: string): boolean {
  return inicio === HORISTA_HORARIO_INICIO && fim === HORISTA_HORARIO_FIM;
}

export function isHorarioHoristaLegado(inicio?: string, fim?: string): boolean {
  return (
    (inicio === HORISTA_LEGADO_HORARIO_INICIO && fim === HORISTA_LEGADO_HORARIO_FIM) ||
    (inicio === HORISTA_HORARIO_INICIO && fim === HORISTA_ANTERIOR_HORARIO_FIM)
  );
}

/** Horista atual (09–18h24), anterior (09–18h) ou legado já salvo (08–14h). */
export function isHorarioHoristaReconhecido(inicio?: string, fim?: string): boolean {
  return isHorarioHoristaAtual(inicio, fim) || isHorarioHoristaLegado(inicio, fim);
}

/** T1 atual (06–15h24) ou legado já salvo (06–14h). */
export function isHorarioT1Reconhecido(inicio?: string, fim?: string): boolean {
  return inicio === T1_HORARIO_INICIO && (fim === T1_HORARIO_FIM || fim === T1_LEGADO_HORARIO_FIM);
}

/** T2 atual (13–22h24) ou legado já salvo (14–22h). */
export function isHorarioT2Reconhecido(inicio?: string, fim?: string): boolean {
  return (
    (inicio === T2_HORARIO_INICIO && fim === T2_HORARIO_FIM) ||
    (inicio === T2_LEGADO_HORARIO_INICIO && fim === T2_LEGADO_HORARIO_FIM)
  );
}

/** T3 atual (22–07h24) ou legado já salvo (22–06h). */
export function isHorarioT3Reconhecido(inicio?: string, fim?: string): boolean {
  return inicio === T3_HORARIO_INICIO && (fim === T3_HORARIO_FIM || fim === T3_LEGADO_HORARIO_FIM);
}

export const TURNOS_OFICIAIS_POSTO: TurnoOficialConfig[] = [
  {
    id: T1_TURNO_ID,
    sigla: 'T1',
    nome: 'Turno 1 — Manhã (06h às 15h24)',
    nomeCurto: 'Turno 1 (Manhã)',
    inicio: T1_HORARIO_INICIO,
    fim: T1_HORARIO_FIM,
    tipo: 'TRABALHO',
    corBadge: 'bg-amber-100 text-amber-900 border-amber-300',
    corTexto: 'text-amber-800',
    corBorda: 'border-amber-200',
    descricao: '06h00 às 15h24 (8h24 + 1h descanso)',
  },
  {
    id: T2_TURNO_ID,
    sigla: 'T2',
    nome: 'Turno 2 — Tarde (13h às 22h24)',
    nomeCurto: 'Turno 2 (Tarde)',
    inicio: T2_HORARIO_INICIO,
    fim: T2_HORARIO_FIM,
    tipo: 'TRABALHO',
    corBadge: 'bg-blue-100 text-blue-900 border-blue-300',
    corTexto: 'text-blue-800',
    corBorda: 'border-blue-200',
    descricao: '13h00 às 22h24 (8h24 + 1h descanso)',
  },
  {
    id: 'Turno Horista',
    sigla: 'HOR',
    nome: 'Turno Horista (09h às 18h24)',
    nomeCurto: 'Turno Horista',
    inicio: HORISTA_HORARIO_INICIO,
    fim: HORISTA_HORARIO_FIM,
    tipo: 'TRABALHO',
    corBadge: 'bg-teal-100 text-teal-900 border-teal-300',
    corTexto: 'text-teal-800',
    corBorda: 'border-teal-200',
    descricao: '09h00 às 18h24 (8h24 + 1h descanso)',
  },
  {
    id: T3_TURNO_ID,
    sigla: 'T3',
    nome: 'Turno 3 — Noite (22h às 07h24)',
    nomeCurto: 'Turno 3 (Noite)',
    inicio: T3_HORARIO_INICIO,
    fim: T3_HORARIO_FIM,
    tipo: 'TRABALHO',
    corBadge: 'bg-violet-100 text-violet-900 border-violet-300',
    corTexto: 'text-violet-800',
    corBorda: 'border-violet-200',
    descricao: '22h00 às 07h24 (8h24 + 1h descanso)',
  },
  {
    id: 'Turno ADM (08h - 17h)',
    sigla: 'ADM',
    nome: 'Turno ADM — Administrativo (08h às 17h)',
    nomeCurto: 'Turno ADM (Administrativo)',
    inicio: '08:00',
    fim: '17:00',
    tipo: 'TRABALHO',
    corBadge: 'bg-indigo-100 text-indigo-900 border-indigo-300',
    corTexto: 'text-indigo-800',
    corBorda: 'border-indigo-200',
    descricao: '08h00 às 17h00',
  },
  {
    id: 'Folga',
    sigla: 'FOL',
    nome: 'Folga / DSR Semanal',
    nomeCurto: 'Folga (DSR)',
    inicio: '00:00',
    fim: '00:00',
    tipo: 'FOLGA',
    corBadge: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    corTexto: 'text-emerald-800',
    corBorda: 'border-emerald-200',
    descricao: 'Descanso Semanal Remunerado',
  },
  {
    id: 'Férias',
    sigla: 'FER',
    nome: 'Férias Regulamentares',
    nomeCurto: 'Férias',
    inicio: '00:00',
    fim: '00:00',
    tipo: 'FERIAS',
    corBadge: 'bg-orange-100 text-orange-900 border-orange-300',
    corTexto: 'text-orange-800',
    corBorda: 'border-orange-200',
    descricao: 'Período Aquisitivo de Férias',
  },
];

export interface Escala {
  id: string;
  postoId: string;
  funcionarioId: string;
  funcionarioNome?: string;
  data: string; // YYYY-MM-DD
  dataFormatada?: string; // DD/MM/AAAA
  diaSemana?: string;
  turno: string; // Turno 1 - Manhã, Turno 2 - Tarde, Turno Horista, Turno ADM, Folga, Férias
  horarioInicio: string; // Entrada HH:MM
  horarioFim: string; // Saída HH:MM
  intervalo?: string | null; // HH:MM — HH:MM ou null
  setor?: string; // Caixa, Pista, Conveniência, Troca de Óleo, Gerência, etc.
  funcao?: string; // Frentista, Operador de Caixa, etc.
  ala?: AlaTrabalho; // GASOLINA | DIESEL
  turma?: TurmaEscala; // IMPAR | PAR
  modalidade?: ModalidadeEscala; // 5x2 | 12x36 | 6x1
  status: EscalaStatus;
  statusConferencia?: StatusConferenciaEscala;
  motivoConferencia?: string;
  origem?: 'IMAGEM' | 'MANUAL';
  escalaImportadaId?: string;
  versaoImportacao?: number;
  codigoOriginal?: string; // Símbolo, código ou abreviação lida na imagem
  interpretacoesPossiveis?: string[];
  possibilidadesDuvida?: string[]; // Alternativas caso haja dúvida no OCR
  motivoAlerta?: string; // Motivo de revisão ou conflito
  posicaoLinhaPercentual?: number; // 0..100 para zoom na região da imagem original
  posicaoColunaPercentual?: number; // 0..100 para zoom na região da imagem original
  regiaoImagem?: RegiaoImagemEscala;
  trocaEscala?: string;
  observacao?: string;
  historicoAlteracoes?: HistoricoAlteracaoEscala[];
  criadoEm: string;
  atualizadoEm: string;
}

export interface ConflitoEscalaDetectado {
  id: string;
  tipo:
    | 'NOME_DUPLICADO'
    | 'HORARIO_IMPOSSIVEL'
    | 'DATA_INVALIDA'
    | 'FUNCIONARIO_SEM_HORARIO'
    | 'HORARIO_SEM_FUNCIONARIO'
    | 'REGISTRO_DUPLICADO'
    | 'CONFLITO_HORARIO'
    | 'TEXTO_ILEGIVEL'
    | 'INFORMACAO_CONFLITANTE'
    | 'TEXTO_PARCIALMENTE_ILEGIVEL';
  severidade: 'CONFLITO' | 'REVISAO';
  funcionarioNome?: string;
  data?: string;
  descricao: string;
  sugestaoOpcoes?: string[];
  regiaoImagem?: RegiaoImagemEscala;
  resolvido?: boolean;
}

export interface AlteracaoEscalaDetectada {
  id: string;
  escalaExistenteId?: string;
  funcionarioId?: string;
  funcionarioNome: string;
  data: string;
  antesHorario?: string;
  depoisHorario?: string;
  antesTurno?: string;
  depoisTurno?: string;
  antesSetor?: string;
  depoisSetor?: string;
  tipoMudanca?: 'NOVO_FUNCIONARIO' | 'FUNCIONARIO_REMOVIDO' | 'ALTERACAO_HORARIO' | 'TROCA_TURNO' | 'MUDANCA_SETOR';
  horarioAnterior?: string;
  turnoAnterior?: string;
  setorAnterior?: string;
  statusAnterior?: EscalaStatus;
  novoHorario?: string;
  novoTurno?: string;
  novoSetor?: string;
  novoStatus?: EscalaStatus;
  confirmadaSubstituicao?: boolean;
}

export interface EscalaImportada {
  id: string;
  postoId: string;
  dataImportacao: string;
  tituloEscala?: string;
  tituloDocumento?: string;
  mesReferencia: string;
  tipoDocumentoIdentificado?: string;
  qualidadeImagem?: string;
  imagemOriginalBase64?: string;
  imagemMelhoradaBase64?: string;
  imagemProcessadaBase64?: string;
  filtroAplicado?: string;
  rotacaoAplicada?: number;
  copiaFielTexto?: string;
  copiaFielReconhecida?: string[] | string;
  simbolosIdentificados?: string[];
  simbolosEAbreviacoes?: string[];
  trocasIdentificadas?: string[];
  trocasDeEscalaIdentificadas?: string[];
  observacoesGerais?: string;
  dadosExtraidos?: Array<Record<string, any>>;
  dadosCorrigidos?: Array<Record<string, any>>;
  dadosExtraidosOriginais?: Array<Record<string, unknown>>;
  dadosCorrigidosConfirmados?: Array<Record<string, unknown>>;
  conflitosDetectados?: ConflitoEscalaDetectado[];
  alteracoesDetectadas?: AlteracaoEscalaDetectada[];
  alteracoesIdentificadas?: AlteracaoEscalaDetectada[];
  totalRegistros?: number;
  usuarioResponsavelId: string;
  usuarioResponsavelNome: string;
  versao?: number;
  modoImportacao?: 'SUBSTITUIR' | 'ATUALIZAR' | 'MESCLAR' | 'NOVA_VERSAO';
  statusImportacao?: 'EM_CONFERENCIA' | 'CONFIRMADA' | 'SUBSTITUIDA' | 'CONFIRMADA_NO_PLANNER';
  historicoAlteracoes: HistoricoAlteracaoEscala[];
  criadoEm?: string;
  atualizadoEm?: string;
}

export interface EscalaPattern {
  id: string;
  postoId: string;
  nome: string;
  ciclo: number; // dias no ciclo
  sequencia: EscalaStatus[];
  turnos: string[];
  funcionarios: string[];
  ativo: boolean;
  criadoEm: string;
}

export type TipoDiferenca = 'SEM_DIFERENCA' | 'SOBRA' | 'FALTA';

/** Trecho de um bico dentro de um fechamento criado por junção definitiva. */
export interface TrechoJuncaoBico {
  fechamentoId: string;
  data: string;
  turno: string;
  encerranteInicial: number;
  encerranteFinal: number;
  litrosVendidos: number;
  precoLitro: number;
  valorTotal: number;
}

export interface ItemEncerranteBico {
  bicoId: string;
  numeroBico: number;
  bomba: string;
  produto: string;
  lado: 'A' | 'B';
  encerranteInicial: number;
  encerranteFinal: number;
  afericaoLitros?: number;
  litrosVendidos: number;
  precoLitro: number;
  valorTotal: number;
  /**
   * Só em fechamento de junção definitiva com preço alterado entre os
   * originais: detalha cada trecho com seu preço, sem perder valor/litros.
   * Nesse caso precoLitro é o preço efetivo (valorTotal / litrosVendidos).
   */
  trechosJuncao?: TrechoJuncaoBico[];
  precoBase?: number;
  temDesconto?: boolean;
  tipoDesconto?: 'VALOR' | 'PERCENTUAL';
  valorDesconto?: number;
  motivoDesconto?: string;
}

export interface ValoresRecolhimentoCaixa {
  pix: number;
  cartao: number;
  nota: number;
  deposito: number;
  pixCnpj: number;
  despesa: number;
  despesaDescricao?: string;
  outros: number;
  outrosDescricao?: string;
  totalRecolhido: number;
}

export interface FechamentoCaixa {
  id: string;
  postoId: string;
  data: string;
  turno: string;
  caixaId: string;
  funcionarioId: string;
  funcionarioNome?: string;
  totalInformado: number;
  totalConferido: number;
  diferenca: number;
  tipoDiferenca: TipoDiferenca;
  // Detalhamento operacional dos encerrantes de bicos
  encerrantesBicos?: ItemEncerranteBico[];
  totalLitrosBicos?: number;
  totalVendasBicos?: number;
  outrasVendasPista?: number;
  // Detalhamento operacional dos recolhimentos
  recolhimento?: ValoresRecolhimentoCaixa;
  observacao?: string;
  conferidoPor: string;
  status: 'ABERTO' | 'CONFERIDO' | 'CONTESTADO';
  criadoEm: string;
  atualizadoEm: string;
  // ---- Junção definitiva de fechamentos ----
  /** true quando este fechamento é o resultado salvo de uma junção definitiva. */
  juncaoDefinitiva?: boolean;
  /** IDs dos fechamentos originais que foram juntados neste. */
  juncaoOrigemIds?: string[];
  /** Rótulos (data • turno) dos originais, na sequência. */
  juncaoOrigemRotulos?: string[];
  /**
   * Preenchidos nos fechamentos ORIGINAIS depois da junção definitiva:
   * eles ficam arquivados (não apagados), fora da lista principal e dos
   * totais, para não contar em dobro. null/ausente = fechamento ativo.
   */
  juntadoEm?: string | null;
  juntadoNoId?: string | null;
}

export type RegraDistribuicao = 'SOMENTE_RESPONSAVEL' | 'PARTICIPANTES_SELECIONADOS' | 'DISTRIBUICAO_PROPORCIONAL' | 'DIVISAO_IGUALITARIA' | 'PERSONALIZADA';

export interface OcorrenciaCaixa {
  id: string;
  fechamentoId: string;
  postoId: string;
  data: string;
  turno: string;
  valorFalta: number;
  funcionarioPrincipalId: string;
  participantes: string[]; // funcionario IDs
  regraDistribuicao: RegraDistribuicao;
  distribuicao: Record<string, number>; // funcionarioId -> valor individual
  observacao?: string;
  status: 'PENDENTE' | 'CONFIRMADO' | 'CANCELADO';
  criadoPor: string;
  confirmadoPor?: string;
  criadoEm: string;
  atualizadoEm: string;
}

export interface PostoPerfil {
  id: string;
  nome: string;
  cnpj?: string;
  cidade?: string;
  uf?: string;
  criadoEm?: string;
  atualizadoEm?: string;
}

export interface AcessoPostoCredencial {
  id: string;
  postoId: string;
  sistema: string;
  login?: string;
  senha: string;
  observacao?: string;
  criadoEm: string;
  atualizadoEm: string;
}

export interface PontoCalibracao {
  altura: number; // cm
  volume: number; // litros
}

export interface Tanque {
  id: string;
  postoId: string;
  codigo: string;
  produto: string;
  capacidadeNominal: number;
  capacidadeOperacional: number;
  nivelAtualLitros?: number;
  unidade: string;
  formato: 'CILINDRICO_HORIZONTAL' | 'CILINDRICO_VERTICAL' | 'ESFERICO' | 'RETANGULAR' | 'OUTRO';
  ativo: boolean;
  tabelaRegua: PontoCalibracao[];
  observacoes?: string;
  criadoEm: string;
  atualizadoEm: string;
}

export interface Bico {
  id: string;
  postoId: string;
  numero: number;
  bomba: string;
  tanqueId: string;
  tanqueCodigo?: string;
  produto: string;
  lado: 'A' | 'B';
  status: 'ATIVO' | 'MANUTENCAO' | 'INATIVO';
  precoLitro?: number; // Preço vigente final programado na bomba (com desconto, se ativo)
  precoBase?: number; // Preço de tabela base sem desconto
  temDesconto?: boolean; // Alternador de desconto (ativo / inativo)
  tipoDesconto?: 'VALOR' | 'PERCENTUAL'; // 'VALOR' (R$/L) ou 'PERCENTUAL' (%)
  valorDesconto?: number; // Valor do desconto (ex: 0.15 para R$ 0,15/L ou 3.0 para 3%)
  motivoDesconto?: string; // Motivo da promoção (ex: 'Pista 1 Fidelidade', 'App Posto', 'Desconto Noturno')
  dataInicioDesconto?: string;
  dataFimDesconto?: string;
  ultimoEncerrante?: number;
  lacreBomba?: string;
  serieMedidor?: string;
  observacoes?: string;
  criadoEm: string;
  atualizadoEm: string;
}

export type AfericaoResultado = 'CONFORME' | 'NAO_CONFORME' | 'PENDENTE';

export interface Afericao {
  id: string;
  postoId: string;
  bicoId: string;
  bicoNumero?: number;
  bombaNome?: string;
  ladoBomba?: 'A' | 'B';
  tanqueId: string;
  tanqueCodigo?: string;
  produto: string;
  funcionarioId: string;
  responsavelNome?: string;
  data: string;
  hora: string;
  volumeNominal: number; // padrão 20.000L
  volumeAferido: number;
  diferenca: number; // volumeAferido - volumeNominal (L)
  toleranciaConfigurada: number; // ex: +-100ml (0.100L)
  resultado: AfericaoResultado;
  equipamento: string;
  encerranteInicial?: number;
  encerranteFinal?: number;
  lacreInmetro?: string;
  certificadoMedidor?: string;
  temperaturaC?: number;
  fotoEvidenciaBase64?: string;
  resumoFotoIA?: string;
  origemRegistro?: 'MANUAL' | 'FOTO_IA';
  observacao?: string;
  criadoEm: string;
}

export type TipoTesteANP =
  | 'DENSIDADE_D20'
  | 'TESTE_PROVETA_GASOLINA'
  | 'TEOR_ALCOOLICO_ETANOL'
  | 'RECEBIMENTO_DESCARGA'
  | 'DIESEL_QUALIDADE';

export interface RegistroDensidade {
  id: string;
  postoId: string;
  produto: string;
  tipoTeste?: TipoTesteANP;
  padraoRegulatorio?: 'ANP_AGOSTO_2026' | 'ANP_TRANSICAO';
  temperatura: number;
  massa?: number;
  volume?: number;
  densidadeObservada: number;
  densidadeCalculada20C: number;
  densidadeReferenciaMin: number;
  densidadeReferenciaMax: number;
  resultado: 'CONFORME' | 'NAO_CONFORME';
  responsavelId: string;
  data: string;
  hora: string;
  // Campos ANP 2026 adicionais
  volumeAquosoFinal?: number; // Para teste da proveta em gasolina (ml)
  teorEtanolAnidro?: number; // % apurado (31% a 33% para E32 / Ago 2026)
  grauINPM?: number; // Teor em massa para etanol hidratado (92,5° a 93,8°)
  grauGL?: number; // Teor em volume para etanol hidratado (94,5° a 96,9°)
  condutividadeEletrica?: number; // máx 350 µS/m a 25°C
  ph?: number; // 6,0 a 8,0 para etanol
  aspecto?: string; // Límpido e isento de impurezas
  cor?: string; // Incolor, amarelada, etc.
  numeroNotaFiscal?: string; // Para recebimento de caminhão tanque
  placaCaminhao?: string;
  distribuidora?: string;
  compartimento?: string;
  lacreConferido?: boolean;
  parecerTecnico?: string;
  parecerGemini?: string;
  motorIaUtilizado?: string;
  densidadeNfKgM3?: number;
  densidadeProvetaKgM3?: number;
  diferencaNfProveta?: number;
  observacao?: string;
  // Campos específicos de conformidade regulatória para produto D32
  metodoEnsaioD32?: string;
  coeficienteCorrecaoUtilizado?: number;
  fatorExpansaoTermica?: number;
  densidadeKgM3?: number;
  temperaturaAmbiente?: number;
  loteD32?: string;
  certificadoInmetro?: string;
  toleranciaD32Texto?: string;
  statusD32?: 'CONFORME' | 'FORA_DA_TOLERANCIA';
  criadoEm: string;
}

export type TipoAnalise = 'DENSIDADE' | 'AFERICAO' | 'TANQUE' | 'BICO' | 'COMBUSTIVEL' | 'CONFORMIDADE' | 'OUTRA';

export interface Analise {
  id: string;
  postoId: string;
  tipo: TipoAnalise;
  produto: string;
  tanqueId?: string;
  bicoId?: string;
  data: string;
  hora: string;
  responsavelId: string;
  resultado: string;
  status: 'APROVADO' | 'REPROVADO' | 'EM_ANALISE';
  observacao?: string;
  evidencias?: string[];
  criadoEm: string;
}

export type ConformidadeStatus = 'CONFORME' | 'NAO_CONFORME' | 'PENDENTE' | 'NAO_APLICAVEL';

export interface Conformidade {
  id: string;
  postoId: string;
  data: string;
  categoria: 'SEGURANCA' | 'MEIO_AMBIENTE' | 'QUALIDADE' | 'FISCAL' | 'EQUIPAMENTOS' | 'UNIFORMES';
  item: string;
  status: ConformidadeStatus;
  responsavelId: string;
  observacao?: string;
  evidencia?: string;
  criadoEm: string;
}

export type AuditAcao = 'CREATE' | 'UPDATE' | 'DELETE' | 'ACTIVATE' | 'DEACTIVATE' | 'CONFIRM' | 'CANCEL' | 'SYNC';

export interface AuditLog {
  id: string;
  postoId: string;
  usuarioId: string;
  usuarioNome: string;
  modulo: string;
  entidade: string;
  entidadeId: string;
  acao: AuditAcao;
  dadosAnteriores?: Record<string, unknown> | null;
  dadosNovos?: Record<string, unknown> | null;
  timestamp: string;
  dispositivo?: string;
}

export interface DailyOperationalBalance {
  data: string;
  funcionariosEscalados: number;
  turnos: string[];
  fechamentosTotal: number;
  fechamentosConferidos: number;
  faltasValorTotal: number;
  sobrasValorTotal: number;
  ocorrenciasPendentes: number;
  afericoesTotal: number;
  afericoesConformes: number;
  afericoesNaoConformes: number;
  densidadesRealizadas: number;
  analisesRealizadas: number;
  conformidadePendencias: number;
}

// 5 Combustíveis Principais solicitados
export type CombustivelPrincipal =
  | 'Gasolina Comum'
  | 'Gasolina Aditivada'
  | 'Etanol'
  | 'Diesel S10'
  | 'Diesel S500';

export const COMBUSTIVEIS_PRINCIPAIS_LIST: CombustivelPrincipal[] = [
  'Gasolina Comum',
  'Gasolina Aditivada',
  'Etanol',
  'Diesel S10',
  'Diesel S500',
];

// Tipos do LMC (Livro de Movimentação de Combustíveis) - ANP
export interface NotaFiscalLMC {
  numeroNF: string;
  serie?: string;
  distribuidora: string;
  dataEmissao?: string;
  volumeLitros: number;
}

export interface LMCRegistro {
  id: string;
  postoId: string;
  data: string; // YYYY-MM-DD
  produto: CombustivelPrincipal | string;
  tanqueId?: string;
  tanqueCodigo?: string;
  estoqueAbertura: number; // Volume de abertura em Litros
  entradas: number; // Compras/Recebimentos em Litros
  notasFiscais?: NotaFiscalLMC[];
  vendas: number; // Vendas apuradas pelos encerrantes dos bicos em Litros
  afericoes: number; // Litros utilizados em aferição
  estoqueEscritural: number; // Abertura + Entradas - Vendas (em Litros)
  estoqueFisico: number; // Medição da régua / arqueação em Litros
  medicaoReguaCm?: number; // Altura da régua em cm
  variacaoLitros: number; // estoqueFisico - estoqueEscritural (+ sobra, - perda)
  variacaoPercentual: number; // % sobre a movimentação ou estoque
  toleranciaANPMaxLitros: number; // 0,6% sobre o volume movimentado (Regulamentação ANP)
  statusANP: 'CONFORME' | 'PERDA_EXCESSIVA' | 'SOBRA_EXCESSIVA';
  fechado: boolean;
  responsavelNome?: string;
  observacoes?: string;
  criadoEm: string;
  atualizadoEm: string;
}

export interface LMCResumoPeriodo {
  periodo: string; // Ex: '1ª Quinzena (01 a 15/09/2026)', 'Mês de Setembro/2026'
  tipo: 'DIARIO' | 'QUINZENAL' | 'MENSAL';
  dataInicio: string;
  dataFim: string;
  produto: string;
  estoqueInicial: number;
  totalEntradas: number;
  totalVendas: number;
  totalAfericoes: number;
  estoqueEscrituralFinal: number;
  estoqueFisicoFinal: number;
  perdaSobraAcumulada: number;
  percentualVariacao: number;
  limiteToleranciaANPLitros: number;
  statusANP: 'CONFORME' | 'FORA_DA_TOLERANCIA';
  registrosCount: number;
}

// Tipos do Planner de Sobras e Faltas (Vinculado à Escala)
export type TipoDiferencaTurno = 'FALTA' | 'SOBRA' | 'SEM_DIFERENCA';

export interface RateioIntegrante {
  funcionarioId: string;
  funcionarioNome: string;
  cargo?: string;
  presente: boolean; // true = trabalhou no turno, false = faltou / ausente ("x faltou")
  motivoAusencia?: string;
  valorIndividual: number; // Parcela calculada do rateio
  pago: boolean;
  dataPagamento?: string;
  formaPagamento?: 'DESCONTO_FOLHA' | 'DINHEIRO' | 'PIX' | 'DISPENSADO' | 'PENDENTE';
  observacao?: string;
}

export interface RateioTurno {
  id: string;
  postoId: string;
  data: string; // YYYY-MM-DD
  turno: string; // 'Turno 1 - Manhã (06h - 15h24)', 'Turno 2 - Tarde (13h - 22h24)', 'Turno Horista' (ids antigos reconhecidos)
  tipo: TipoDiferencaTurno;
  valorTotalDiferenca: number; // Valor total da falta ou sobra do caixa do turno
  totalIntegrantesEscalados: number;
  totalIntegrantesPresentes: number;
  totalIntegrantesAusentes: number;
  valorPorIntegrante: number; // valorTotalDiferenca / totalIntegrantesPresentes
  integrantes: RateioIntegrante[];
  fechamentoCaixaId?: string;
  status: 'PENDENTE' | 'PARCIALMENTE_PAGO' | 'QUITADO' | 'DESCONTADO_FOLHA' | 'DISPENSADO';
  motivo?: string;
  criadoPor: string;
  criadoEm: string;
  atualizadoEm: string;
}

// ============================================================
// Balanço Mensal — medição de estoque na data do balanço da
// empresa. Cada balanço é uma medição (estoque físico por
// combustível); o período de conferência vai de um balanço até
// o próximo (ou até hoje, se for o último). O estoque inicial do
// período fica travado: corrigir exige desbloqueio confirmado.
// ============================================================

export interface EstoqueBalancoMensal {
  /** Combustível canônico (um dos COMBUSTIVEIS_PRINCIPAIS_LIST). */
  produto: CombustivelPrincipal | string;
  /** Litros medidos fisicamente nos tanques na data do balanço. */
  litros: number;
}

export interface BalancoMensal {
  id: string;
  postoId: string;
  /** Data do balanço da empresa, YYYY-MM-DD. */
  data: string;
  /** Estoque medido por combustível nesse balanço. */
  estoques: EstoqueBalancoMensal[];
  responsavelNome?: string;
  observacoes?: string;
  criadoEm: string;
  atualizadoEm: string;
}

/** Compras e vendas manuais de um combustível em um dia do balanço. */
export interface ItemLancamentoDiarioBalanco {
  produto: CombustivelPrincipal | string;
  comprasLitros: number;
  vendasLitros: number;
}

/**
 * Lançamento MANUAL de compras/vendas de um dia, usado no cálculo do
 * Balanço Mensal (pedido do Junior: ele lança todos os dias, em vez de
 * o app puxar automático do LMC/fechamentos). Um registro por dia
 * (id determinístico por data); o período a que pertence é definido
 * pela data, entre um balanço e o próximo.
 */
export interface LancamentoDiarioBalancoMensal {
  id: string;
  postoId: string;
  /** Dia do lançamento, YYYY-MM-DD. */
  data: string;
  itens: ItemLancamentoDiarioBalanco[];
  responsavelNome?: string;
  observacoes?: string;
  criadoEm: string;
  atualizadoEm: string;
}
