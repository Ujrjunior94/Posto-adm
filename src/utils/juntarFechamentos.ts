import {
  FechamentoCaixa,
  ItemEncerranteBico,
  TipoDiferenca,
  ValoresRecolhimentoCaixa,
} from '../types';
import { obterOrdemCronologicaTurno } from './fechamentoBicos';

/**
 * Junção (visão combinada) de dois ou mais fechamentos de caixa já lançados.
 *
 * Não apaga nem altera os fechamentos originais: só soma os valores para
 * descobrir a sobra/falta do conjunto (ex.: T1 + T2 do mesmo dia, com
 * alteração de preço entre eles).
 *
 * Convenção de sinal — a mesma do app (ModalNovoFechamento):
 *   diferenca = totalInformado (recolhido) - totalConferido (esperado)
 *   diferenca < 0 => FALTA | diferenca > 0 => SOBRA | ~0 => SEM_DIFERENCA
 */

export interface TrechoBicoJuntado {
  fechamentoId: string;
  data: string;
  turno: string;
  encerranteInicial: number;
  encerranteFinal: number;
  litrosVendidos: number;
  precoLitro: number;
  valorTotal: number;
}

export interface DivergenciaContinuidadeBico {
  /** Rótulo do fechamento anterior na sequência (data + turno). */
  deRotulo: string;
  /** Rótulo do fechamento seguinte na sequência (data + turno). */
  paraRotulo: string;
  /** Encerrante final registrado no fechamento anterior. */
  encerranteFinalAnterior: number;
  /** Encerrante inicial registrado no fechamento seguinte. */
  encerranteInicialSeguinte: number;
  /** inicialSeguinte - finalAnterior, em litros. */
  diferencaLitros: number;
}

export interface BicoJuntado {
  bicoId: string;
  numeroBico: number;
  bomba: string;
  produto: string;
  lado: string;
  /** Encerrante inicial do primeiro fechamento da sequência em que o bico aparece. */
  encerranteInicial: number;
  /** Encerrante final do último fechamento da sequência em que o bico aparece. */
  encerranteFinal: number;
  litrosVendidos: number;
  valorTotal: number;
  /** Um trecho por fechamento, na ordem da sequência, cada um com seu preço. */
  trechos: TrechoBicoJuntado[];
  /** Preços distintos encontrados nos trechos (ordenados). */
  precos: number[];
  precosDiferentes: boolean;
  divergenciasContinuidade: DivergenciaContinuidadeBico[];
  /** Em quantos dos fechamentos juntados este bico aparece. */
  presenteEm: number;
}

export interface TrechoCombustivel {
  fechamentoId: string;
  data: string;
  turno: string;
  litrosVendidos: number;
  valorTotal: number;
  /** Preços praticados neste fechamento para o combustível. */
  precos: number[];
}

export interface ResumoCombustivel {
  produto: string;
  /** Litragem vendida somada. */
  litrosVendidos: number;
  valorTotal: number;
  /** Números dos bicos deste combustível, em ordem crescente. */
  numerosBicos: number[];
  precos: number[];
  precosDiferentes: boolean;
  trechos: TrechoCombustivel[];
}

export interface FechamentosJuntados {
  /** Fechamentos na ordem da sequência (data, turno, criação). */
  fechamentos: FechamentoCaixa[];
  bicos: BicoJuntado[];
  /** Litragem e valor vendido por combustível, somando os fechamentos. */
  combustiveis: ResumoCombustivel[];
  totalInformado: number;
  totalConferido: number;
  /** totalInformado - totalConferido (mesma convenção do app). */
  diferenca: number;
  tipoDiferenca: TipoDiferenca;
  /** Soma das diferenças já gravadas em cada fechamento, para conferência. */
  somaDiferencas: number;
  totalLitrosBicos: number;
  totalVendasBicos: number;
  outrasVendasPista: number;
  recolhimento: ValoresRecolhimentoCaixa;
  avisos: string[];
}

const TOLERANCIA_LITROS = 0.01;

function arredondar2(valor: number): number {
  return Math.round((Number.isFinite(valor) ? valor : 0) * 100) / 100;
}

function numero(valor: unknown): number {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function rotuloFechamento(f: FechamentoCaixa): string {
  const data = String(f.data || '').split('-').reverse().join('/');
  return `${data} • ${f.turno}`;
}

/** Ordena fechamentos na sequência em que aconteceram (mais antigo primeiro). */
export function ordenarFechamentosSequencia(
  fechamentos: FechamentoCaixa[]
): FechamentoCaixa[] {
  return [...(fechamentos || [])].sort((a, b) => {
    const dataCmp = String(a.data || '').localeCompare(String(b.data || ''));
    if (dataCmp !== 0) return dataCmp;
    const ordemCmp = obterOrdemCronologicaTurno(a.turno) - obterOrdemCronologicaTurno(b.turno);
    if (ordemCmp !== 0) return ordemCmp;
    const criadoCmp = String(a.criadoEm || '').localeCompare(String(b.criadoEm || ''));
    if (criadoCmp !== 0) return criadoCmp;
    return String(a.id || '').localeCompare(String(b.id || ''));
  });
}

function chaveBico(item: ItemEncerranteBico): string {
  if (item.bicoId) return `id:${item.bicoId}`;
  return `num:${item.numeroBico}|${item.produto || ''}|${item.lado || ''}`;
}

/**
 * Litragem e valor vendido por combustível, somando um ou mais fechamentos.
 * Respeita o preço de cada período: o valor é a soma dos trechos, nunca
 * recalculado por um preço só. Serve para o detalhe de um fechamento
 * individual e para a visão de fechamentos juntados.
 */
export function resumirPorCombustivel(
  fechamentos: FechamentoCaixa[]
): ResumoCombustivel[] {
  const ordenados = ordenarFechamentosSequencia(fechamentos);
  const mapa = new Map<string, ResumoCombustivel>();

  ordenados.forEach((fechamento) => {
    const porProdutoNoFechamento = new Map<string, TrechoCombustivel>();

    (fechamento.encerrantesBicos || []).forEach((item) => {
      const produto = (item.produto || '').trim() || 'Sem produto';
      let resumo = mapa.get(produto);
      if (!resumo) {
        resumo = {
          produto,
          litrosVendidos: 0,
          valorTotal: 0,
          numerosBicos: [],
          precos: [],
          precosDiferentes: false,
          trechos: [],
        };
        mapa.set(produto, resumo);
      }

      resumo.litrosVendidos = arredondar2(resumo.litrosVendidos + numero(item.litrosVendidos));
      resumo.valorTotal = arredondar2(resumo.valorTotal + numero(item.valorTotal));
      if (!resumo.numerosBicos.includes(numero(item.numeroBico))) {
        resumo.numerosBicos.push(numero(item.numeroBico));
      }
      if (!resumo.precos.some((p) => Math.abs(p - numero(item.precoLitro)) < 0.0005)) {
        resumo.precos.push(numero(item.precoLitro));
      }

      let trecho = porProdutoNoFechamento.get(produto);
      if (!trecho) {
        trecho = {
          fechamentoId: fechamento.id,
          data: fechamento.data,
          turno: fechamento.turno,
          litrosVendidos: 0,
          valorTotal: 0,
          precos: [],
        };
        porProdutoNoFechamento.set(produto, trecho);
        resumo.trechos.push(trecho);
      }
      trecho.litrosVendidos = arredondar2(trecho.litrosVendidos + numero(item.litrosVendidos));
      trecho.valorTotal = arredondar2(trecho.valorTotal + numero(item.valorTotal));
      if (!trecho.precos.some((p) => Math.abs(p - numero(item.precoLitro)) < 0.0005)) {
        trecho.precos.push(numero(item.precoLitro));
      }
    });
  });

  return [...mapa.values()]
    .map((resumo) => ({
      ...resumo,
      numerosBicos: [...resumo.numerosBicos].sort((a, b) => a - b),
      precos: [...resumo.precos].sort((a, b) => a - b),
      precosDiferentes: resumo.precos.length > 1,
      trechos: resumo.trechos.map((trecho) => ({
        ...trecho,
        precos: [...trecho.precos].sort((a, b) => a - b),
      })),
    }))
    .sort((a, b) => a.produto.localeCompare(b.produto, 'pt-BR'));
}

export function juntarFechamentos(fechamentos: FechamentoCaixa[]): FechamentosJuntados {
  const ordenados = ordenarFechamentosSequencia(fechamentos);
  const avisos: string[] = [];

  if (ordenados.length < 2) {
    avisos.push('Selecione pelo menos 2 fechamentos para juntar.');
  }

  // ---- Bicos: um combinado por bico, trechos na ordem da sequência ----
  const mapaBicos = new Map<string, BicoJuntado>();

  ordenados.forEach((fechamento) => {
    const itens = fechamento.encerrantesBicos || [];
    if (itens.length === 0) {
      avisos.push(
        `Fechamento de ${rotuloFechamento(fechamento)} não tem encerrantes de bicos lançados; entrou só nos totais.`
      );
    }
    if (!fechamento.recolhimento) {
      avisos.push(
        `Fechamento de ${rotuloFechamento(fechamento)} não tem recolhimento detalhado; entrou só nos totais.`
      );
    }

    itens.forEach((item) => {
      const chave = chaveBico(item);
      let bico = mapaBicos.get(chave);
      if (!bico) {
        bico = {
          bicoId: item.bicoId || chave,
          numeroBico: numero(item.numeroBico),
          bomba: item.bomba || '',
          produto: item.produto || '',
          lado: item.lado || '',
          encerranteInicial: numero(item.encerranteInicial),
          encerranteFinal: numero(item.encerranteFinal),
          litrosVendidos: 0,
          valorTotal: 0,
          trechos: [],
          precos: [],
          precosDiferentes: false,
          divergenciasContinuidade: [],
          presenteEm: 0,
        };
        mapaBicos.set(chave, bico);
      }

      const trechoAnterior = bico.trechos[bico.trechos.length - 1];
      if (trechoAnterior) {
        const diferencaLitros = arredondar2(
          numero(item.encerranteInicial) - trechoAnterior.encerranteFinal
        );
        if (Math.abs(diferencaLitros) > TOLERANCIA_LITROS) {
          bico.divergenciasContinuidade.push({
            deRotulo: `${trechoAnterior.data.split('-').reverse().join('/')} • ${trechoAnterior.turno}`,
            paraRotulo: rotuloFechamento(fechamento),
            encerranteFinalAnterior: trechoAnterior.encerranteFinal,
            encerranteInicialSeguinte: numero(item.encerranteInicial),
            diferencaLitros,
          });
        }
      }

      bico.trechos.push({
        fechamentoId: fechamento.id,
        data: fechamento.data,
        turno: fechamento.turno,
        encerranteInicial: numero(item.encerranteInicial),
        encerranteFinal: numero(item.encerranteFinal),
        litrosVendidos: numero(item.litrosVendidos),
        precoLitro: numero(item.precoLitro),
        valorTotal: numero(item.valorTotal),
      });
      // Inicial é o do primeiro trecho; final acompanha o último trecho.
      bico.encerranteFinal = numero(item.encerranteFinal);
      bico.litrosVendidos = arredondar2(bico.litrosVendidos + numero(item.litrosVendidos));
      bico.valorTotal = arredondar2(bico.valorTotal + numero(item.valorTotal));
      bico.presenteEm += 1;
      if (!bico.precos.some((p) => Math.abs(p - numero(item.precoLitro)) < 0.0005)) {
        bico.precos.push(numero(item.precoLitro));
      }
    });
  });

  const bicos = [...mapaBicos.values()]
    .map((bico) => ({
      ...bico,
      precos: [...bico.precos].sort((a, b) => a - b),
      precosDiferentes: bico.precos.length > 1,
    }))
    .sort((a, b) => {
      if (a.numeroBico !== b.numeroBico) return a.numeroBico - b.numeroBico;
      const bombaCmp = a.bomba.localeCompare(b.bomba, 'pt-BR', { numeric: true });
      if (bombaCmp !== 0) return bombaCmp;
      return a.lado.localeCompare(b.lado, 'pt-BR');
    });

  bicos.forEach((bico) => {
    if (ordenados.length >= 2 && bico.presenteEm < ordenados.length) {
      avisos.push(
        `Bico ${bico.numeroBico} aparece em ${bico.presenteEm} de ${ordenados.length} fechamentos juntados.`
      );
    }
  });

  // ---- Totais combinados ----
  const totalInformado = arredondar2(
    ordenados.reduce((acc, f) => acc + numero(f.totalInformado), 0)
  );
  const totalConferido = arredondar2(
    ordenados.reduce((acc, f) => acc + numero(f.totalConferido), 0)
  );
  const diferenca = arredondar2(totalInformado - totalConferido);
  const tipoDiferenca: TipoDiferenca =
    Math.abs(diferenca) < 0.01 ? 'SEM_DIFERENCA' : diferenca < 0 ? 'FALTA' : 'SOBRA';
  const somaDiferencas = arredondar2(
    ordenados.reduce((acc, f) => acc + numero(f.diferenca), 0)
  );

  const recolhimento: ValoresRecolhimentoCaixa = {
    pix: 0,
    cartao: 0,
    nota: 0,
    deposito: 0,
    pixCnpj: 0,
    despesa: 0,
    outros: 0,
    totalRecolhido: 0,
  };
  const descricoesDespesa = new Set<string>();
  const descricoesOutros = new Set<string>();
  ordenados.forEach((f) => {
    const rec = f.recolhimento;
    if (!rec) return;
    recolhimento.pix = arredondar2(recolhimento.pix + numero(rec.pix));
    recolhimento.cartao = arredondar2(recolhimento.cartao + numero(rec.cartao));
    recolhimento.nota = arredondar2(recolhimento.nota + numero(rec.nota));
    recolhimento.deposito = arredondar2(recolhimento.deposito + numero(rec.deposito));
    recolhimento.pixCnpj = arredondar2(recolhimento.pixCnpj + numero(rec.pixCnpj));
    recolhimento.despesa = arredondar2(recolhimento.despesa + numero(rec.despesa));
    recolhimento.outros = arredondar2(recolhimento.outros + numero(rec.outros));
    if (rec.despesaDescricao?.trim()) descricoesDespesa.add(rec.despesaDescricao.trim());
    if (rec.outrosDescricao?.trim()) descricoesOutros.add(rec.outrosDescricao.trim());
  });
  recolhimento.totalRecolhido = arredondar2(
    recolhimento.pix +
      recolhimento.cartao +
      recolhimento.nota +
      recolhimento.deposito +
      recolhimento.pixCnpj +
      recolhimento.despesa +
      recolhimento.outros
  );
  if (descricoesDespesa.size > 0) {
    recolhimento.despesaDescricao = [...descricoesDespesa].join('; ');
  }
  if (descricoesOutros.size > 0) {
    recolhimento.outrosDescricao = [...descricoesOutros].join('; ');
  }

  return {
    fechamentos: ordenados,
    bicos,
    combustiveis: resumirPorCombustivel(ordenados),
    totalInformado,
    totalConferido,
    diferenca,
    tipoDiferenca,
    somaDiferencas,
    totalLitrosBicos: arredondar2(
      ordenados.reduce((acc, f) => acc + numero(f.totalLitrosBicos), 0)
    ),
    totalVendasBicos: arredondar2(
      ordenados.reduce((acc, f) => acc + numero(f.totalVendasBicos), 0)
    ),
    outrasVendasPista: arredondar2(
      ordenados.reduce((acc, f) => acc + numero(f.outrasVendasPista), 0)
    ),
    recolhimento,
    avisos,
  };
}


// ============================================================
// Junção DEFINITIVA: monta o fechamento único salvo e o
// arquivamento dos originais (sem apagar fisicamente).
// A gravação em si é transacional (firestoreRepository), que
// revalida no servidor antes de gravar.
// ============================================================

/** Fechamento original já arquivado por uma junção definitiva. */
export function fechamentoEstaArquivado(f: FechamentoCaixa): boolean {
  return Boolean(f?.juntadoNoId);
}

/** Fechamentos que contam nos totais/listas: exclui originais arquivados. */
export function filtrarFechamentosAtivos(
  fechamentos: FechamentoCaixa[]
): FechamentoCaixa[] {
  return (fechamentos || []).filter((f) => !fechamentoEstaArquivado(f));
}

export function rotuloOrigemJuncao(f: FechamentoCaixa): string {
  const data = String(f.data || '').split('-').reverse().join('/');
  // Turno curto: "Turno 1 - Manhã (06h - 15h24)" -> "Turno 1"
  const turnoCurto = String(f.turno || '').split('-')[0].trim() || f.turno;
  return `${data} ${turnoCurto}`;
}

/**
 * Valida se os fechamentos podem ser juntados definitivamente.
 * Retorna lista de erros (vazia = pode juntar).
 */
export function validarJuncaoDefinitiva(fechamentos: FechamentoCaixa[]): string[] {
  const erros: string[] = [];
  const lista = fechamentos || [];
  if (lista.length < 2) {
    erros.push('Selecione pelo menos 2 fechamentos para juntar.');
  }
  const ids = new Set<string>();
  lista.forEach((f) => {
    if (ids.has(f.id)) {
      erros.push(`Fechamento de ${rotuloOrigemJuncao(f)} foi selecionado duas vezes.`);
    }
    ids.add(f.id);
    if (fechamentoEstaArquivado(f)) {
      erros.push(
        `Fechamento de ${rotuloOrigemJuncao(f)} já foi juntado e está arquivado; não pode ser juntado de novo.`
      );
    }
    if (f.juncaoDefinitiva) {
      erros.push(
        `Fechamento de ${rotuloOrigemJuncao(f)} já é resultado de uma junção definitiva; desfaça essa junção antes de juntar de novo.`
      );
    }
  });
  const postos = new Set(lista.map((f) => f.postoId).filter(Boolean));
  if (postos.size > 1) {
    erros.push('Os fechamentos selecionados são de postos diferentes.');
  }
  return erros;
}

export interface OpcoesMontarJuncaoDefinitiva {
  id: string;
  agora: string;
  conferidoPor: string;
}

/**
 * Monta o fechamento único da junção definitiva a partir dos originais.
 * Data/turno/caixa/funcionário vêm do primeiro da sequência; a observação
 * registra a origem completa. Lança erro se a seleção não puder ser juntada.
 */
export function montarFechamentoJuntadoDefinitivo(
  fechamentos: FechamentoCaixa[],
  opcoes: OpcoesMontarJuncaoDefinitiva
): FechamentoCaixa {
  const erros = validarJuncaoDefinitiva(fechamentos);
  if (erros.length > 0) {
    throw new Error(erros.join(' '));
  }

  const junto = juntarFechamentos(fechamentos);
  const primeiro = junto.fechamentos[0];
  const rotulos = junto.fechamentos.map(rotuloOrigemJuncao);

  // Aferição somada por bico, a partir dos itens originais.
  const afericaoPorBico = new Map<string, number>();
  junto.fechamentos.forEach((f) => {
    (f.encerrantesBicos || []).forEach((item) => {
      const chave = chaveBico(item);
      afericaoPorBico.set(
        chave,
        arredondar2((afericaoPorBico.get(chave) || 0) + numero(item.afericaoLitros))
      );
    });
  });

  const encerrantesBicos: ItemEncerranteBico[] = junto.bicos.map((bico) => {
    const precoEfetivo =
      bico.precos.length === 1
        ? bico.precos[0]
        : bico.litrosVendidos > 0
        ? Math.round((bico.valorTotal / bico.litrosVendidos) * 10000) / 10000
        : 0;
    const item: ItemEncerranteBico = {
      bicoId: bico.bicoId,
      numeroBico: bico.numeroBico,
      bomba: bico.bomba,
      produto: bico.produto,
      lado: (bico.lado === 'B' ? 'B' : 'A') as 'A' | 'B',
      encerranteInicial: bico.encerranteInicial,
      encerranteFinal: bico.encerranteFinal,
      litrosVendidos: bico.litrosVendidos,
      precoLitro: precoEfetivo,
      valorTotal: bico.valorTotal,
    };
    const afericao =
      afericaoPorBico.get(`id:${bico.bicoId}`) ??
      afericaoPorBico.get(`num:${bico.numeroBico}|${bico.produto || ''}|${bico.lado || ''}`);
    if (afericao) item.afericaoLitros = afericao;
    if (bico.precosDiferentes) {
      item.trechosJuncao = bico.trechos.map((trecho) => ({ ...trecho }));
    }
    return item;
  });

  const observacoesOriginais = junto.fechamentos
    .filter((f) => f.observacao?.trim())
    .map((f) => `${rotuloOrigemJuncao(f)}: ${f.observacao!.trim()}`);
  const trechosPrecoAlterado = junto.bicos
    .filter((bico) => bico.precosDiferentes)
    .map(
      (bico) =>
        `Bico ${bico.numeroBico} (${bico.produto}): ` +
        bico.trechos
          .map(
            (t) =>
              `${rotuloOrigemJuncao({ data: t.data, turno: t.turno } as FechamentoCaixa)} ` +
              `${t.litrosVendidos.toLocaleString('pt-BR')} L x R$ ${t.precoLitro
                .toFixed(2)
                .replace('.', ',')}`
          )
          .join(' + ')
    );

  const observacao = [
    `Junção definitiva de ${rotulos.join(' + ')}.`,
    ...trechosPrecoAlterado.map((linha) => `Preço alterado — ${linha}.`),
    ...observacoesOriginais,
  ].join(' ');

  return {
    id: opcoes.id,
    postoId: primeiro.postoId,
    data: primeiro.data,
    turno: primeiro.turno,
    caixaId: primeiro.caixaId,
    funcionarioId: primeiro.funcionarioId,
    funcionarioNome: primeiro.funcionarioNome,
    totalInformado: junto.totalInformado,
    totalConferido: junto.totalConferido,
    diferenca: junto.diferenca,
    tipoDiferenca: junto.tipoDiferenca,
    encerrantesBicos,
    totalLitrosBicos: junto.totalLitrosBicos,
    totalVendasBicos: junto.totalVendasBicos,
    outrasVendasPista: junto.outrasVendasPista,
    recolhimento: junto.recolhimento,
    observacao,
    conferidoPor: opcoes.conferidoPor || primeiro.conferidoPor,
    status: primeiro.status,
    criadoEm: opcoes.agora,
    atualizadoEm: opcoes.agora,
    juncaoDefinitiva: true,
    juncaoOrigemIds: junto.fechamentos.map((f) => f.id),
    juncaoOrigemRotulos: rotulos,
    juntadoEm: null,
    juntadoNoId: null,
  };
}

/** Cópias dos originais marcadas como arquivadas na junção definitiva. */
export function montarOriginaisArquivados(
  fechamentos: FechamentoCaixa[],
  fechamentoJuntadoId: string,
  agora: string
): FechamentoCaixa[] {
  return ordenarFechamentosSequencia(fechamentos).map((f) => ({
    ...f,
    juntadoEm: agora,
    juntadoNoId: fechamentoJuntadoId,
    atualizadoEm: agora,
  }));
}

/** Cópias dos originais restaurados ao desfazer a junção definitiva. */
export function montarOriginaisRestaurados(
  originais: FechamentoCaixa[],
  agora: string
): FechamentoCaixa[] {
  return (originais || []).map((f) => ({
    ...f,
    juntadoEm: null,
    juntadoNoId: null,
    atualizadoEm: agora,
  }));
}

/**
 * Valida o desfazer: o fechamento precisa ser uma junção definitiva e
 * todos os originais precisam existir e estar arquivados nele.
 */
export function validarDesfazerJuncao(
  fechamentoJuntado: FechamentoCaixa,
  originais: FechamentoCaixa[]
): string[] {
  const erros: string[] = [];
  if (!fechamentoJuntado?.juncaoDefinitiva) {
    erros.push('Este fechamento não é resultado de uma junção definitiva.');
    return erros;
  }
  const idsEsperados = fechamentoJuntado.juncaoOrigemIds || [];
  if (idsEsperados.length < 2) {
    erros.push('A junção não registra os fechamentos originais; não dá para desfazer com segurança.');
  }
  idsEsperados.forEach((id) => {
    const original = (originais || []).find((f) => f.id === id);
    if (!original) {
      erros.push('Um dos fechamentos originais da junção não foi encontrado.');
    } else if (original.juntadoNoId !== fechamentoJuntado.id) {
      erros.push(
        `Fechamento original de ${rotuloOrigemJuncao(original)} não está arquivado nesta junção.`
      );
    }
  });
  return erros;
}
