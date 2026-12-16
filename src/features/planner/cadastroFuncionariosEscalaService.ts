import {
  AlaTrabalho,
  Funcionario,
  ModalidadeEscala,
  TurmaEscala,
} from '../../types';
import {
  PostoSubcollectionRepository,
  registrarAuditoria,
} from '../../repositories/firestoreRepository';
import {
  normalizeName,
  RegistroImportadoReconhecido,
  resolveEmployee,
} from './importadorEscalaImagemService';
import { normalizarTurnoPreferencialCadastro } from '../../services/geminiOcrService';

export interface CandidatoCadastroEscala {
  chaveNormalizada: string;
  rawEmployeeTexts: string[];
  nome: string;
  cargo: string;
  funcao: string;
  setor: string;
  turnoPreferencial: string;
  turma: TurmaEscala | '';
  ala: AlaTrabalho | '';
  modalidadeEscala: ModalidadeEscala | '';
  telefone: string;
  cpf: string;
  matricula: string;
  totalRegistros: number;
  diasTrabalho: number;
  diasFolga: number;
  selecionado: boolean;
  ambiguidadesExistentes: Funcionario[];
  vincularAExistenteId: string;
}

const PREPOSICOES_MINUSCULAS = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);

export function formatarNomeTitleCase(raw: string): string {
  const limpo = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!limpo) return '';
  return limpo
    .split(' ')
    .map((palavra, idx) => {
      const lower = palavra.toLowerCase();
      if (idx > 0 && PREPOSICOES_MINUSCULAS.has(lower)) {
        return lower;
      }
      if (/^[a-z]\.?$/i.test(palavra)) {
        return palavra.toUpperCase();
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

function calcularDuracaoHoras(inicio: string, fim: string): number {
  const m1 = /^(\d{2}):(\d{2})$/.exec(inicio || '');
  const m2 = /^(\d{2}):(\d{2})$/.exec(fim || '');
  if (!m1 || !m2) return 0;
  const min1 = parseInt(m1[1], 10) * 60 + parseInt(m1[2], 10);
  let min2 = parseInt(m2[1], 10) * 60 + parseInt(m2[2], 10);
  if (min2 <= min1) min2 += 24 * 60;
  return (min2 - min1) / 60;
}

function elementoMaisFrequente<T extends string>(valores: T[]): T | '' {
  if (valores.length === 0) return '';
  const contagem = new Map<T, number>();
  for (const v of valores) {
    contagem.set(v, (contagem.get(v) || 0) + 1);
  }
  let melhor: T | '' = '';
  let max = 0;
  for (const [k, qtd] of contagem.entries()) {
    if (qtd > max) {
      max = qtd;
      melhor = k;
    }
  }
  return melhor;
}

export function inferirTurnoPreferencialPorRegistro(
  horarioInicio: string,
  horarioFim: string,
  shiftName?: string
): string {
  const dur = calcularDuracaoHoras(horarioInicio, horarioFim);
  if (dur >= 11 && dur <= 13) {
    if (horarioInicio.startsWith('10:')) return '12x36 Reforço (10h - 22h)';
    if (horarioInicio.startsWith('18:') || horarioInicio.startsWith('19:')) {
      return '12x36 Noite (18h - 06h)';
    }
    return '12x36 Manhã/Dia (06h - 18h)';
  }
  return normalizarTurnoPreferencialCadastro(shiftName || '', horarioInicio);
}

/**
 * Analisa os registros reconhecidos na revisão e extrai funcionários ainda não vinculados/cadastrados,
 * pré-preenchendo cargo, setor, turno preferencial, turma, ala e modalidade a partir das linhas lidas na foto.
 */
export function extrairCandidatosCadastroEscala(
  registros: RegistroImportadoReconhecido[],
  funcionariosExistentes: Funcionario[],
  modalidadeHint?: ModalidadeEscala | null
): CandidatoCadastroEscala[] {
  const grupos = new Map<string, RegistroImportadoReconhecido[]>();

  for (const rec of registros) {
    if (rec.employeeId) continue;
    const textoBruto = String(rec.rawEmployeeText || rec.employeeName || '').trim();
    const norm = normalizeName(textoBruto);
    if (!norm || norm === 'nao identificado' || norm === 'null' || norm.length < 2) {
      continue;
    }
    const lista = grupos.get(norm) || [];
    lista.push(rec);
    grupos.set(norm, lista);
  }

  const candidatos: CandidatoCadastroEscala[] = [];
  let seq = 1;

  for (const [chaveNormalizada, itens] of grupos.entries()) {
    const rawNames = Array.from(
      new Set(
        itens
          .map((i) => String(i.rawEmployeeText || i.employeeName || '').trim())
          .filter(Boolean)
      )
    );
    const nomePrincipalRaw = rawNames[0] || '';
    const empRes = resolveEmployee(nomePrincipalRaw, funcionariosExistentes);

    // Se por acaso já existe match exato (ex: acabou de cadastrar), não sugere duplicado
    if (empRes.status === 'MATCH' && empRes.employee) {
      continue;
    }

    const itensTrabalho = itens.filter((i) => !i.isFolga && i.horarioInicio && i.horarioFim && i.horarioInicio !== '00:00');
    const turnosInferidos = itensTrabalho.map((i) =>
      inferirTurnoPreferencialPorRegistro(i.horarioInicio, i.horarioFim, i.shiftName || i.rawShiftText)
    );
    const turnoPreferencial =
      elementoMaisFrequente(turnosInferidos) || 'Turno 1 - Manhã (06h - 15h24)';

    const turmas = itens.map((i) => i.turma).filter((t): t is TurmaEscala => t === 'IMPAR' || t === 'PAR');
    const alas = itens.map((i) => i.ala).filter((a): a is AlaTrabalho => a === 'GASOLINA' || a === 'DIESEL');
    const cargos = itens.map((i) => i.cargoSugerido).filter((c): c is string => Boolean(c && c.trim()));
    const setores = itens.map((i) => i.setorSugerido).filter((s): s is string => Boolean(s && s.trim()));

    const tem12x36 = itensTrabalho.some((i) => {
      const dur = calcularDuracaoHoras(i.horarioInicio, i.horarioFim);
      return dur >= 11 && dur <= 13;
    });
    const modalidadeInferida: ModalidadeEscala | '' = tem12x36
      ? '12x36'
      : modalidadeHint || (itens.length > 0 ? '6x1' : '');

    const cargo = elementoMaisFrequente(cargos) || 'Frentista';
    const setor = elementoMaisFrequente(setores) || (cargo.toLowerCase().includes('caixa') ? 'Caixa' : 'Pista');

    candidatos.push({
      chaveNormalizada,
      rawEmployeeTexts: rawNames,
      nome: formatarNomeTitleCase(nomePrincipalRaw),
      cargo,
      funcao: cargo === 'Frentista' ? 'Abastecimento de Pista' : cargo,
      setor,
      turnoPreferencial,
      turma: elementoMaisFrequente(turmas),
      ala: elementoMaisFrequente(alas),
      modalidadeEscala: modalidadeInferida,
      telefone: '',
      cpf: '',
      matricula: `MAT-${String(1000 + ((Date.now() + seq * 37) % 8900))}`,
      totalRegistros: itens.length,
      diasTrabalho: itensTrabalho.length,
      diasFolga: itens.filter((i) => i.isFolga).length,
      selecionado: empRes.candidates.length === 0,
      ambiguidadesExistentes: empRes.candidates,
      vincularAExistenteId: '',
    });
    seq += 1;
  }

  return candidatos.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}

export interface PreparoCadastroResult {
  novosFuncionarios: Funcionario[];
  vinculosPorChave: Record<string, Funcionario>;
  ignoradosDuplicados: string[];
  errosValidacao: string[];
}

/**
 * Prepara o lote de novos funcionários evitando duplicidades e sem inventar dados falsos.
 */
export function prepararFuncionariosParaCadastroEmLote(params: {
  postoId: string;
  candidatos: CandidatoCadastroEscala[];
  funcionariosExistentes: Funcionario[];
  agoraIso?: string;
}): PreparoCadastroResult {
  const { postoId, candidatos, funcionariosExistentes, agoraIso = new Date().toISOString() } = params;

  const existentesPorNorm = new Map<string, Funcionario>();
  for (const f of funcionariosExistentes) {
    const n = normalizeName(f.nome);
    if (n) existentesPorNorm.set(n, f);
  }

  const novosFuncionarios: Funcionario[] = [];
  const vinculosPorChave: Record<string, Funcionario> = {};
  const ignoradosDuplicados: string[] = [];
  const errosValidacao: string[] = [];

  candidatos.forEach((cand, idx) => {
    // Caso o usuário tenha escolhido vincular este nome a um funcionário já existente
    if (cand.vincularAExistenteId) {
      const existente = funcionariosExistentes.find((f) => f.id === cand.vincularAExistenteId);
      if (existente) {
        vinculosPorChave[cand.chaveNormalizada] = existente;
        return;
      }
    }

    const nomeLimpo = String(cand.nome || '').trim().replace(/\s+/g, ' ');
    if (nomeLimpo.length < 2) {
      errosValidacao.push('Informe um nome válido (mínimo 2 caracteres) para cada funcionário selecionado.');
      return;
    }

    const normNovo = normalizeName(nomeLimpo);
    const jaExiste = existentesPorNorm.get(normNovo);
    if (jaExiste) {
      ignoradosDuplicados.push(jaExiste.nome);
      vinculosPorChave[cand.chaveNormalizada] = jaExiste;
      return;
    }

    const cargoLimpo = String(cand.cargo || '').trim() || 'Frentista';
    const funcaoLimpa = String(cand.funcao || '').trim() || cargoLimpo;
    const id = `func-${Date.now()}-${idx}-${Math.floor(100 + Math.random() * 899)}`;

    const novoFunc: Funcionario = {
      id,
      postoId,
      nome: nomeLimpo,
      cpf: cand.cpf.trim() || '—',
      matricula: cand.matricula.trim() || `MAT-${Math.floor(1000 + Math.random() * 8999)}`,
      telefone: cand.telefone.trim() || '—',
      cargo: cargoLimpo,
      funcao: funcaoLimpa,
      setor: cand.setor.trim() || 'Pista',
      ...(cand.ala ? { ala: cand.ala } : {}),
      ...(cand.turma ? { turma: cand.turma } : {}),
      ...(cand.modalidadeEscala ? { modalidadeEscala: cand.modalidadeEscala } : {}),
      status: 'ATIVO',
      dataAdmissao: agoraIso.slice(0, 10),
      turnoPreferencial: cand.turnoPreferencial || 'Turno 1 - Manhã (06h - 15h24)',
      observacoes: 'Cadastrado a partir da leitura de escala por foto',
      criadoEm: agoraIso,
      atualizadoEm: agoraIso,
    };

    existentesPorNorm.set(normNovo, novoFunc);
    novosFuncionarios.push(novoFunc);
    vinculosPorChave[cand.chaveNormalizada] = novoFunc;
  });

  return {
    novosFuncionarios,
    vinculosPorChave,
    ignoradosDuplicados,
    errosValidacao,
  };
}

/**
 * Grava em lote no Firestore os funcionários reconhecidos da escala e registra auditoria.
 */
export async function cadastrarFuncionariosReconhecidosNoPosto(params: {
  postoId: string;
  candidatos: CandidatoCadastroEscala[];
  funcionariosExistentes: Funcionario[];
  usuarioUid: string;
  usuarioNome: string;
  repo?: PostoSubcollectionRepository<Funcionario>;
}): Promise<PreparoCadastroResult> {
  const {
    postoId,
    candidatos,
    funcionariosExistentes,
    usuarioUid,
    usuarioNome,
    repo = new PostoSubcollectionRepository<Funcionario>('funcionarios'),
  } = params;

  const preparo = prepararFuncionariosParaCadastroEmLote({
    postoId,
    candidatos,
    funcionariosExistentes,
  });

  if (preparo.errosValidacao.length > 0) {
    return preparo;
  }

  if (preparo.novosFuncionarios.length > 0) {
    await repo.saveBatch(postoId, preparo.novosFuncionarios);

    for (const func of preparo.novosFuncionarios) {
      try {
        await registrarAuditoria(
          postoId,
          usuarioUid || 'anon',
          usuarioNome || 'Gestor',
          'FUNCIONARIOS',
          'Funcionario',
          func.id,
          'CREATE',
          null,
          func as unknown as Record<string, unknown>
        );
      } catch (err) {
        console.warn('[Auditoria] Falha não bloqueante ao auditar cadastro por escala:', err);
      }
    }
  }

  return preparo;
}
