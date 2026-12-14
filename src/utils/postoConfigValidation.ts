import { Bico, Tanque, UserRole } from '../types';

export interface ValidacaoResultado {
  valido: boolean;
  erro?: string;
}

export interface TanqueInputValidacao {
  id?: string;
  codigo: string;
  produto: string;
  capacidadeNominal: number;
  capacidadeOperacional: number;
  nivelAtualLitros?: number;
}

export interface BicoInputValidacao {
  id?: string;
  numero: number;
  bomba: string;
  lado: 'A' | 'B';
  tanqueId: string;
  produto: string;
}

export interface BombaDiagramaGrupo {
  nomeBomba: string;
  ladoA: Bico[];
  ladoB: Bico[];
  totalBicos: number;
  tanquesConectados: Tanque[];
  temPendenciaVinculo: boolean;
}

export interface TanqueDiagramaResumo {
  tanque: Tanque;
  bicosLigados: Bico[];
  bombasLigadas: string[];
  nivelReferenciaLitros: number;
  percentualOcupacao: number;
}

export interface DiagramaPistaDerivado {
  bombas: BombaDiagramaGrupo[];
  tanquesResumo: TanqueDiagramaResumo[];
  bicosSemTanqueValido: Bico[];
  bicosComDivergenciaCombustivel: Bico[];
}

export function normalizarNomeCombustivelComparacao(produto?: string | null): string {
  const raw = String(produto || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
  if (!raw) return '';
  if (raw === 'etanol' || raw === 'etanol hidratado' || raw === 'alcool' || raw === 'alcool hidratado') {
    return 'etanol';
  }
  return raw;
}

export function bicoTemCombustivelDivergenteDoTanque(
  produtoBico?: string | null,
  tanque?: Tanque | null
): boolean {
  if (!tanque) return false;
  const prodBico = normalizarNomeCombustivelComparacao(produtoBico);
  const prodTanque = normalizarNomeCombustivelComparacao(tanque.produto);
  if (!prodBico || !prodTanque) return false;
  return prodBico !== prodTanque;
}

export function isUsuarioGestorPosto(role?: UserRole | string | null): boolean {
  const normalized = String(role || '').trim().toUpperCase();
  return (
    normalized === 'GERENTE' ||
    normalized === 'ADMINISTRADOR' ||
    normalized === 'MASTER' ||
    normalized === 'SUPERVISOR' ||
    normalized === 'OPERADOR'
  );
}

export function mascararSenha(senha?: string | null): string {
  if (!senha) return '—';
  return '••••••••';
}

export function validarPerfilPostoInput(nome: string): ValidacaoResultado {
  const nomeLimpo = nome.trim();
  if (nomeLimpo.length < 2) {
    return { valido: false, erro: 'Informe o nome do posto (mínimo de 2 caracteres).' };
  }
  if (nomeLimpo.length > 150) {
    return { valido: false, erro: 'O nome do posto deve ter no máximo 150 caracteres.' };
  }
  return { valido: true };
}

export function validarTanqueInput(
  input: TanqueInputValidacao,
  tanquesExistentes: Tanque[]
): ValidacaoResultado {
  const codigoLimpo = input.codigo.trim();
  if (!codigoLimpo) {
    return { valido: false, erro: 'Informe o código ou identificação do tanque (ex.: TQ-01).' };
  }
  if (codigoLimpo.length > 30) {
    return { valido: false, erro: 'O código do tanque deve ter no máximo 30 caracteres.' };
  }
  if (!input.produto.trim()) {
    return { valido: false, erro: 'Selecione ou informe o combustível do tanque.' };
  }

  const duplicado = tanquesExistentes.find(
    (t) =>
      t.id !== input.id &&
      t.codigo.trim().toLowerCase() === codigoLimpo.toLowerCase()
  );
  if (duplicado) {
    return {
      valido: false,
      erro: `Já existe um tanque cadastrado com o código "${duplicado.codigo}".`,
    };
  }

  if (!Number.isFinite(input.capacidadeNominal) || input.capacidadeNominal <= 0) {
    return { valido: false, erro: 'A capacidade nominal deve ser maior que zero.' };
  }
  if (!Number.isFinite(input.capacidadeOperacional) || input.capacidadeOperacional <= 0) {
    return { valido: false, erro: 'A capacidade operacional deve ser maior que zero.' };
  }
  if (input.capacidadeOperacional > input.capacidadeNominal) {
    return {
      valido: false,
      erro: 'A capacidade operacional não pode ultrapassar a capacidade nominal.',
    };
  }
  if (input.nivelAtualLitros !== undefined) {
    if (!Number.isFinite(input.nivelAtualLitros) || input.nivelAtualLitros < 0) {
      return { valido: false, erro: 'O nível atual do tanque não pode ser negativo.' };
    }
    if (input.nivelAtualLitros > input.capacidadeNominal) {
      return {
        valido: false,
        erro: 'O nível atual não pode ser maior que a capacidade nominal do tanque.',
      };
    }
  }

  return { valido: true };
}

export function verificarExclusaoTanque(
  tanque: Tanque,
  bicosExistentes: Bico[]
): ValidacaoResultado & { bicosVinculados: Bico[] } {
  const bicosVinculados = bicosExistentes.filter(
    (b) =>
      b.tanqueId === tanque.id ||
      (!b.tanqueId && b.tanqueCodigo && b.tanqueCodigo.trim().toLowerCase() === tanque.codigo.trim().toLowerCase())
  );

  if (bicosVinculados.length > 0) {
    const lista = [...bicosVinculados]
      .sort((a, b) => a.numero - b.numero)
      .map((b) => `Bico #${String(b.numero).padStart(2, '0')}`)
      .join(', ');
    return {
      valido: false,
      bicosVinculados,
      erro: `Não é possível excluir o tanque ${tanque.codigo} porque ${lista} está ligado a ele. Altere ou remova esses bicos antes.`,
    };
  }

  return { valido: true, bicosVinculados: [] };
}

export function validarBicoInput(
  input: BicoInputValidacao,
  bicosExistentes: Bico[],
  tanquesExistentes: Tanque[]
): ValidacaoResultado {
  if (!Number.isInteger(input.numero) || input.numero <= 0) {
    return { valido: false, erro: 'Informe um número de bico válido (maior que zero).' };
  }

  const numeroDuplicado = bicosExistentes.find(
    (b) => b.id !== input.id && b.numero === input.numero
  );
  if (numeroDuplicado) {
    return {
      valido: false,
      erro: `O Bico #${String(input.numero).padStart(2, '0')} já está cadastrado em "${numeroDuplicado.bomba}".`,
    };
  }

  if (!input.bomba.trim()) {
    return { valido: false, erro: 'Informe a identificação da bomba (ex.: Bomba 01).' };
  }

  if (tanquesExistentes.length === 0) {
    return {
      valido: false,
      erro: 'Cadastre pelo menos um tanque antes de criar um bico.',
    };
  }

  const tanqueEncontrado = tanquesExistentes.find((t) => t.id === input.tanqueId);
  if (!tanqueEncontrado) {
    return {
      valido: false,
      erro: 'Selecione um tanque válido cadastrado para vincular ao bico.',
    };
  }

  if (!input.produto.trim()) {
    return { valido: false, erro: 'Informe o combustível do bico.' };
  }

  return { valido: true };
}

export function validarAcessoPostoInput(
  sistema: string,
  senha: string,
  role?: UserRole | string | null
): ValidacaoResultado {
  if (!isUsuarioGestorPosto(role)) {
    return {
      valido: false,
      erro: 'Faça login para salvar credenciais do posto.',
    };
  }
  const sysLimpo = sistema.trim();
  if (!sysLimpo) {
    return { valido: false, erro: 'Informe o nome do sistema ou serviço.' };
  }
  if (sysLimpo.length > 120) {
    return { valido: false, erro: 'O nome do sistema deve ter no máximo 120 caracteres.' };
  }
  if (!senha || senha.trim().length === 0) {
    return { valido: false, erro: 'Informe a senha de acesso.' };
  }
  if (senha.length > 500) {
    return { valido: false, erro: 'A senha excede o tamanho máximo permitido (500 caracteres).' };
  }
  return { valido: true };
}

export function agruparDiagramaPista(
  bicos: Bico[],
  tanques: Tanque[]
): DiagramaPistaDerivado {
  const tanquesPorId = new Map<string, Tanque>();
  tanques.forEach((t) => tanquesPorId.set(t.id, t));

  const gruposMap = new Map<string, { nomeBomba: string; ladoA: Bico[]; ladoB: Bico[] }>();
  const bicosSemTanqueValido: Bico[] = [];
  const bicosComDivergenciaCombustivel: Bico[] = [];

  const bicosOrdenados = [...bicos].sort((a, b) => a.numero - b.numero);

  bicosOrdenados.forEach((b) => {
    const chaveBomba = (b.bomba || 'Bomba 01').trim();
    if (!gruposMap.has(chaveBomba)) {
      gruposMap.set(chaveBomba, { nomeBomba: chaveBomba, ladoA: [], ladoB: [] });
    }
    const grupo = gruposMap.get(chaveBomba)!;
    if (b.lado === 'B') {
      grupo.ladoB.push(b);
    } else {
      grupo.ladoA.push(b);
    }

    const tanqueVinculado = b.tanqueId ? tanquesPorId.get(b.tanqueId) : undefined;
    if (!tanqueVinculado) {
      bicosSemTanqueValido.push(b);
    } else if (bicoTemCombustivelDivergenteDoTanque(b.produto, tanqueVinculado)) {
      bicosComDivergenciaCombustivel.push(b);
    }
  });

  const bombas: BombaDiagramaGrupo[] = Array.from(gruposMap.values())
    .sort((a, b) => a.nomeBomba.localeCompare(b.nomeBomba, 'pt-BR', { numeric: true }))
    .map((g) => {
      const todos = [...g.ladoA, ...g.ladoB];
      const tanquesSet = new Map<string, Tanque>();
      let temPendenciaVinculo = false;

      todos.forEach((b) => {
        const tq = tanquesPorId.get(b.tanqueId);
        if (tq) {
          tanquesSet.set(tq.id, tq);
        } else {
          temPendenciaVinculo = true;
        }
      });

      return {
        nomeBomba: g.nomeBomba,
        ladoA: g.ladoA,
        ladoB: g.ladoB,
        totalBicos: todos.length,
        tanquesConectados: Array.from(tanquesSet.values()),
        temPendenciaVinculo,
      };
    });

  const tanquesResumo: TanqueDiagramaResumo[] = [...tanques]
    .sort((a, b) => a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }))
    .map((tq) => {
      const bicosLigados = bicosOrdenados.filter((b) => b.tanqueId === tq.id);
      const bombasLigadas = Array.from(new Set(bicosLigados.map((b) => b.bomba)));
      const nivelReferenciaLitros =
        typeof tq.nivelAtualLitros === 'number'
          ? tq.nivelAtualLitros
          : tq.capacidadeOperacional || tq.capacidadeNominal || 0;
      const percentualOcupacao =
        tq.capacidadeNominal > 0
          ? Math.min(100, Math.round((nivelReferenciaLitros / tq.capacidadeNominal) * 100))
          : 0;

      return {
        tanque: tq,
        bicosLigados,
        bombasLigadas,
        nivelReferenciaLitros,
        percentualOcupacao,
      };
    });

  return {
    bombas,
    tanquesResumo,
    bicosSemTanqueValido,
    bicosComDivergenciaCombustivel,
  };
}
