import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  EscalaOcrRequestPayload,
  estruturarRespostaEscalaOcr,
  parseAndRepairJson,
  prepararImagemMultimodal,
} from './geminiOcrService.js';

export interface GeminiVisionScheduleCell {
  rowIndex: number;
  columnIndex: number;
  rawText: string;
  confidence?: number;
  role?: 'HEADER' | 'EMPLOYEE' | 'DAY_NUMBER' | 'SHIFT_VALUE';
}

export interface GeminiVisionRegistroExtraido {
  nomeOriginal: string | null;
  dia: number | string | null;
  data?: string | null;
  horarioInicio: string | null;
  horarioFim: string | null;
  isFolga: boolean;
  status?: 'TRABALHO' | 'FOLGA' | 'FERIAS' | null;
  diaSemana?: string | null;
  folgaComAsterisco?: boolean;
  turma: 'IMPAR' | 'PAR' | null;
  ala: 'GASOLINA' | 'DIESEL' | null;
  rawShiftText?: string | null;
  confiancaNome: number;
  confiancaDia: number;
  confiancaHorario: number;
  confiancaTurma: number;
  confiancaAla: number;
  confiancaGeral: number;
  observacao?: string | null;
}

export interface GeminiVisionQualityMeta {
  qualidadeImagem: 'BOA' | 'MEDIA' | 'BAIXA' | 'ILEGIVEL';
  orientacaoDetectada: 0 | 90 | 180 | 270;
  ilegivel: boolean;
  motivoIlegibilidade?: string | null;
  dicasMelhoriaFoto?: string[];
  modalidadeDetectada?: '5x2' | '12x36' | '6x1' | null;
}

function createServerGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function clampConfidence(val: any, fallback = 0.5): number {
  const num = typeof val === 'number' ? val : parseFloat(String(val ?? ''));
  if (isNaN(num)) return fallback;
  return Math.max(0, Math.min(1, num));
}

function normalizeTurmaHint(val: any): 'IMPAR' | 'PAR' | null {
  const s = String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
  if (!s) return null;
  if (s.includes('IMPAR') || s === 'I' || s === 'IMP') return 'IMPAR';
  if (s.includes('PAR') || s === 'P') return 'PAR';
  return null;
}

function normalizeAlaHint(val: any): 'GASOLINA' | 'DIESEL' | null {
  const s = String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
  if (!s) return null;
  if (s.includes('GAS')) return 'GASOLINA';
  if (s.includes('DIE')) return 'DIESEL';
  return null;
}

/**
 * Executa a leitura e estruturação fiel da foto de escala usando @google/genai exclusivamente no servidor.
 * Nunca inventa dados quando a imagem estiver borrada/ilegível: retorna sinalização clara para o usuário.
 */
export async function processarEscalaOcrComGeminiServer(
  payload: EscalaOcrRequestPayload,
  apiKey: string
): Promise<any> {
  if (!apiKey || !apiKey.trim()) {
    throw new Error(
      'A leitura por visão Gemini não está configurada no servidor (chave GEMINI_API_KEY ausente). Configure a chave nas configurações de ambiente e tente novamente.'
    );
  }

  const {
    imageBase64,
    mimeType = 'image/jpeg',
    mesAnoReferencia,
  } = payload;

  const { cleanBase64, mimeType: normalizedMimeType } = prepararImagemMultimodal(imageBase64, mimeType);
  if (!cleanBase64 || cleanBase64.length < 50) {
    throw new Error('Imagem inválida ou vazia enviada para leitura.');
  }

  const ai = createServerGeminiClient(apiKey);

  const anoMesAtual =
    mesAnoReferencia && /^\d{4}-\d{2}$/.test(mesAnoReferencia)
      ? mesAnoReferencia
      : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
  const [anoStr, mesStr] = anoMesAtual.split('-');
  const anoNum = parseInt(anoStr, 10) || new Date().getFullYear();
  const mesNum = parseInt(mesStr, 10) || new Date().getMonth() + 1;

  const prompt = `Você é um leitor óptico (Visão/OCR) rigoroso de fotos de escalas de trabalho de postos de combustíveis no Brasil.

SUA MISSÃO:
1. Avalie primeiro a legibilidade da imagem (pode estar girada, torta, com sombra, reflexo ou baixa resolução).
2. Se a imagem estiver completamente ilegível, borrada demais, escura ou cortada a ponto de não dar para ler nomes e horários com segurança, NUNCA INVENTE NADA: retorne "ilegivel": true, "qualidadeImagem": "ILEGIVEL", "registros": [], "colaboradoresEscala": [] e preencha "motivoIlegibilidade" e "dicasMelhoriaFoto" em português claro.
3. Caso consiga ler (total ou parcialmente), extraia APENAS o que estiver realmente visível na imagem:
   - nomeOriginal (texto do nome do funcionário exatamente como escrito, mesmo com grafia diferente; use null se ilegível)
   - dia (número do dia do mês 1..31; ou null se não houver dia visível)
   - diaSemana (abreviatura visível na linha/coluna, ex: "TER", "SÁB", "DOM"; null se não houver)
   - data (YYYY-MM-DD somente se mês/ano estiverem visíveis no título da foto; NÃO assuma o mês selecionado — se o título mostrar outro mês/ano, use o do título)
   - horarioInicio / horarioFim (HH:MM; turnos oficiais atuais: T1 06:00-15:24, HORISTA/HOR. 09:00-18:24, T2 13:00-22:24, T3 22:00-07:24; se a legenda da foto mostrar horários antigos (T1 06-14, HOR. 09-18, T2 14-22, T3 22-06), transcreva os horários como estão na foto; null se folga, férias ou ilegível)
   - status ("TRABALHO", "FOLGA" ou "FERIAS" — férias é estado distinto de folga)
   - isFolga (true somente para Folga/FOL/DSR/S/F/OFF/Descanso; false para férias)
   - folgaComAsterisco (true se a célula for "FOLGA*"; preserve o asterisco em rawShiftText e não interprete o significado)
   - A grade pode estar transposta: linhas podem ser os dias (ex: "TER 01") e colunas os funcionários. Detecte a orientação pelo cabeçalho e extraia um registro por célula funcionário×dia, sem trocar linha por coluna.
   - turma ("IMPAR" ou "PAR" se visível na tabela/cabeçalho/coluna; caso contrário null)
   - ala ("GASOLINA" ou "DIESEL" se visível na tabela/seção/coluna; caso contrário null)
   - rawShiftText (texto bruto exato da célula de horário/turno, ex: "06-18", "10-22", "18-06", "T1", "S")
   - Confiança numérica de 0.0 a 1.0 para CADA campo:
     confiancaNome, confiancaDia, confiancaHorario, confiancaTurma, confiancaAla, confiancaGeral.
     Use < 0.70 sempre que o texto estiver parcialmente borrado, sombreado, ambíguo ou manuscrito difícil.

REGRAS CRÍTICAS ANTI-ALUCINAÇÃO:
- NUNCA invente nomes, horários, turmas, alas ou dias que não estão na foto.
- Se apenas uma parte de uma linha estiver legível, extraia o que for legível e marque o restante como null com confiança baixa (0.0 a 0.4).
- Retorne EXCLUSIVAMENTE JSON válido no formato abaixo:
{
  "qualidade": {
    "qualidadeImagem": "BOA" | "MEDIA" | "BAIXA" | "ILEGIVEL",
    "orientacaoDetectada": 0 | 90 | 180 | 270,
    "ilegivel": false,
    "motivoIlegibilidade": null,
    "dicasMelhoriaFoto": ["Boa iluminação sem sombras", "Enquadrar toda a tabela de frente"],
    "modalidadeDetectada": "12x36" | "5x2" | "6x1" | null
  },
  "document": {
    "month": "mês lido no título da foto (1-12) ou null se não visível — não copie o mês de referência",
    "year": "ano lido no título da foto ou null se não visível",
    "title": "Título visível ou null"
  },
  "registros": [
    {
      "nomeOriginal": "JOAO SILVA",
      "dia": 1,
      "data": "${anoNum}-${String(mesNum).padStart(2, '0')}-01",
      "horarioInicio": "06:00",
      "horarioFim": "18:00",
      "isFolga": false,
      "status": "TRABALHO",
      "diaSemana": "TER",
      "folgaComAsterisco": false,
      "turma": "IMPAR",
      "ala": "GASOLINA",
      "rawShiftText": "06h-18h",
      "confiancaNome": 0.94,
      "confiancaDia": 0.96,
      "confiancaHorario": 0.92,
      "confiancaTurma": 0.9,
      "confiancaAla": 0.9,
      "confiancaGeral": 0.92,
      "observacao": null
    }
  ],
  "grid": {
    "headers": [],
    "rows": []
  },
  "cells": [],
  "colaboradoresEscala": []
}`;

  const contents = {
    parts: [
      {
        inlineData: {
          data: cleanBase64,
          mimeType: normalizedMimeType,
        },
      },
      {
        text: prompt,
      },
    ],
  };

  const modelAttempts: Array<{ model: string; useThinkingLow: boolean }> = [
    { model: 'gemini-4-hydrogen', useThinkingLow: true },
    { model: 'gemini-3.1-flash-lite', useThinkingLow: false },
  ];

  let parsed: any = null;
  let modelUsed = 'gemini-4-hydrogen';
  let ultimoErro: any = null;

  for (const attempt of modelAttempts) {
    try {
      const config: any = {
        systemInstruction:
          'Você é um motor de OCR/Visão computacional para escalas de postos de combustíveis. Responda exclusivamente em JSON válido e nunca invente dados ilegíveis.',
        responseMimeType: 'application/json',
      };
      if (attempt.useThinkingLow) {
        config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      }

      const response = await ai.models.generateContent({
        model: attempt.model,
        contents,
        config,
      });

      if (response && response.text) {
        const candidateParsed = parseAndRepairJson(response.text);
        if (candidateParsed && typeof candidateParsed === 'object') {
          parsed = candidateParsed;
          modelUsed = attempt.model;
          break;
        }
      }
    } catch (err: any) {
      ultimoErro = err;
    }
  }

  if (!parsed) {
    const errMsg = ultimoErro instanceof Error ? ultimoErro.message : String(ultimoErro || '');
    if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('PERMISSION_DENIED') || errMsg.includes('403')) {
      throw new Error(
        'A chave da API Gemini configurada no servidor é inválida ou não tem permissão. Verifique a chave nas configurações de Secrets.'
      );
    }
    if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
      throw new Error(
        'Limite temporário de uso da API Gemini atingido. Aguarde alguns instantes e tente novamente.'
      );
    }
    throw new Error(
      errMsg || 'Não foi possível ler a imagem com o serviço de visão Gemini.'
    );
  }

  // Normaliza metadados de qualidade e registros detalhados com confiança por campo
  const qRaw = parsed.qualidade || {};
  const qualidade: GeminiVisionQualityMeta = {
    qualidadeImagem: (['BOA', 'MEDIA', 'BAIXA', 'ILEGIVEL'].includes(String(qRaw.qualidadeImagem || '').toUpperCase())
      ? String(qRaw.qualidadeImagem).toUpperCase()
      : 'MEDIA') as GeminiVisionQualityMeta['qualidadeImagem'],
    orientacaoDetectada: ([0, 90, 180, 270].includes(Number(qRaw.orientacaoDetectada))
      ? Number(qRaw.orientacaoDetectada)
      : 0) as 0 | 90 | 180 | 270,
    ilegivel: Boolean(qRaw.ilegivel),
    motivoIlegibilidade: qRaw.motivoIlegibilidade ? String(qRaw.motivoIlegibilidade) : null,
    dicasMelhoriaFoto: Array.isArray(qRaw.dicasMelhoriaFoto)
      ? qRaw.dicasMelhoriaFoto.map((d: any) => String(d)).filter(Boolean)
      : [
          'Fotografe em local bem iluminado, evitando sombras sobre a folha ou tela.',
          'Mantenha o celular paralelo e alinhado com a tabela para evitar cortes.',
        ],
    modalidadeDetectada: ['5x2', '12x36', '6x1'].includes(String(qRaw.modalidadeDetectada))
      ? (String(qRaw.modalidadeDetectada) as '5x2' | '12x36' | '6x1')
      : null,
  };

  const registrosBrutos: GeminiVisionRegistroExtraido[] = Array.isArray(parsed.registros)
    ? parsed.registros.map((r: any) => ({
        nomeOriginal: r?.nomeOriginal ? String(r.nomeOriginal).trim() : null,
        dia: r?.dia ?? null,
        data: r?.data ? String(r.data).trim() : null,
        horarioInicio: r?.horarioInicio ? String(r.horarioInicio).trim() : null,
        horarioFim: r?.horarioFim ? String(r.horarioFim).trim() : null,
        isFolga: String(r?.status || '').toUpperCase() === 'FERIAS' ? false : Boolean(r?.isFolga),
        status: (['TRABALHO', 'FOLGA', 'FERIAS'].includes(String(r?.status || '').toUpperCase())
          ? String(r.status).toUpperCase()
          : null) as GeminiVisionRegistroExtraido['status'],
        diaSemana: r?.diaSemana ? String(r.diaSemana).trim() : null,
        folgaComAsterisco: Boolean(r?.folgaComAsterisco || String(r?.rawShiftText || '').includes('*')),
        turma: normalizeTurmaHint(r?.turma),
        ala: normalizeAlaHint(r?.ala),
        rawShiftText: r?.rawShiftText ? String(r.rawShiftText).trim() : null,
        confiancaNome: clampConfidence(r?.confiancaNome, r?.nomeOriginal ? 0.85 : 0.2),
        confiancaDia: clampConfidence(r?.confiancaDia, r?.dia ? 0.85 : 0.2),
        confiancaHorario: clampConfidence(r?.confiancaHorario, r?.isFolga || (r?.horarioInicio && r?.horarioFim) ? 0.85 : 0.2),
        confiancaTurma: clampConfidence(r?.confiancaTurma, r?.turma ? 0.8 : 0.3),
        confiancaAla: clampConfidence(r?.confiancaAla, r?.ala ? 0.8 : 0.3),
        confiancaGeral: clampConfidence(r?.confiancaGeral, 0.75),
        observacao: r?.observacao ? String(r.observacao).trim() : null,
      }))
    : [];

  // Preenche grid/colaboradoresEscala caso o modelo tenha retornado só `registros`, mantendo compatibilidade retroativa
  if ((!Array.isArray(parsed.cells) || parsed.cells.length === 0) && registrosBrutos.length > 0) {
    parsed.cells = registrosBrutos.flatMap((reg, idx) => [
      {
        rowIndex: idx,
        columnIndex: 0,
        rawText: reg.nomeOriginal || '',
        confidence: reg.confiancaNome,
        role: 'EMPLOYEE',
      },
      {
        rowIndex: idx,
        columnIndex: typeof reg.dia === 'number' ? reg.dia : 1,
        rawText:
          reg.rawShiftText ||
          (reg.isFolga
            ? 'FOLGA'
            : reg.horarioInicio && reg.horarioFim
            ? `${reg.horarioInicio}-${reg.horarioFim}`
            : ''),
        confidence: reg.confiancaHorario,
        role: 'SHIFT_VALUE',
      },
    ]);
  }

  if (
    (!Array.isArray(parsed.colaboradoresEscala) || parsed.colaboradoresEscala.length === 0) &&
    registrosBrutos.length > 0
  ) {
    const porNome = new Map<string, any>();
    registrosBrutos.forEach((reg) => {
      const chave = reg.nomeOriginal || 'Não identificado';
      if (!porNome.has(chave)) {
        porNome.set(chave, {
          nomeOriginal: chave,
          turma: reg.turma,
          ala: reg.ala,
          confianca: reg.confiancaNome >= 0.8 ? 'ALTA' : reg.confiancaNome >= 0.55 ? 'MEDIA' : 'BAIXA',
          dias: [],
        });
      }
      porNome.get(chave).dias.push({
        dia: reg.dia != null ? String(reg.dia).padStart(2, '0') : '01',
        data: reg.data || undefined,
        codigoOriginal:
          reg.rawShiftText ||
          (reg.isFolga
            ? 'S'
            : reg.horarioInicio && reg.horarioFim
            ? `${reg.horarioInicio}-${reg.horarioFim}`
            : ''),
        horarioInicio: reg.horarioInicio || '',
        horarioFim: reg.horarioFim || '',
        status: reg.status || (reg.isFolga ? 'FOLGA' : 'TRABALHO'),
        turma: reg.turma,
        ala: reg.ala,
      });
    });
    parsed.colaboradoresEscala = Array.from(porNome.values());
  }

  const structured =
    qualidade.ilegivel && registrosBrutos.length === 0
      ? {
          tituloEscala: parsed?.document?.title || 'Foto Ilegível',
          mesReferencia: anoMesAtual,
          qualidadeImagem: 'ILEGIVEL',
          itensEscala: [],
          colaboradoresIdentificados: [],
          conflitosDetectados: [],
          motorUtilizado: `Gemini Vision (${modelUsed})`,
        }
      : estruturarRespostaEscalaOcr(parsed, payload, `Gemini Vision (${modelUsed})`);

  return {
    ...structured,
    qualidade,
    registrosExtraidos: registrosBrutos,
    cells: Array.isArray(parsed.cells) ? parsed.cells : [],
    grid: parsed.grid,
    document: parsed.document || { month: mesNum, year: anoNum },
    motorUtilizado: `Gemini Vision (${modelUsed})`,
  };
}
