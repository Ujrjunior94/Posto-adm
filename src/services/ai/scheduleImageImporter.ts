import { AIProvider, openRouterProvider } from './aiProvider';
import { defaultDeepSeekProvider } from './deepseekProvider';
import { defaultGeminiVisionProvider } from './geminiVisionProvider';
import {
  processarLeituraBrutaParaValidacao,
  ResultadoImportacaoEscala,
  TurnoCadastrado,
  TURNOS_PADRAO_POSTO,
} from '../../features/planner/importadorEscalaImagemService';
import { Funcionario } from '../../types';

export interface ScheduleProcessOptions {
  mimeType?: string;
  motor?: 'deepseek' | 'openrouter' | 'gemini';
  provider?: AIProvider;
  signal?: AbortSignal;
}

/**
 * ScheduleImageImporter — Atua como ponte entre o provedor de IA (Gemini Vision / DeepSeek / OpenRouter)
 * e o motor determinístico de validação de negócios do Posto ADM.
 */
export class ScheduleImageImporter {
  private defaultProvider: AIProvider;

  constructor(provider: AIProvider = defaultGeminiVisionProvider) {
    this.defaultProvider = provider;
  }

  async processImage(
    imageBase64: string,
    employees: Funcionario[],
    shifts: TurnoCadastrado[] = TURNOS_PADRAO_POSTO,
    month: number,
    year: number,
    options?: ScheduleProcessOptions
  ): Promise<ResultadoImportacaoEscala> {
    const mesAnoStr = `${year}-${String(month).padStart(2, '0')}`;

    // Escolhe o provedor baseado na opção informada (priorizando Gemini Vision server-side)
    let activeProvider = options?.provider || this.defaultProvider;
    if (options?.motor === 'gemini') {
      activeProvider = defaultGeminiVisionProvider;
    } else if (options?.motor === 'deepseek') {
      activeProvider = defaultDeepSeekProvider;
    } else if (options?.motor === 'openrouter') {
      activeProvider = openRouterProvider;
    }

    // 1. Chama a camada de IA para extração óptica e estruturação bruta
    const aiResponse = await activeProvider.analyzeScheduleImage(imageBase64, {
      mimeType: options?.mimeType || 'image/jpeg',
      mesAnoReferencia: mesAnoStr,
      signal: options?.signal,
    });

    if (!aiResponse || !aiResponse.success) {
      throw new Error(aiResponse?.error || 'A imagem não pôde ser analisada pelo serviço de visão.');
    }

    // 2. Extrai os dados crus (registrosExtraidos/cells/grid) retornados pelo modelo
    const rawData = aiResponse.data || aiResponse;

    // 3. Executa a validação rigorosa determinística do Posto ADM (resolveEmployee, resolveShift, horários, turma, ala)
    const resultadoValidado = processarLeituraBrutaParaValidacao(
      rawData,
      employees,
      shifts,
      month,
      year
    );

    resultadoValidado.motorUtilizado =
      aiResponse.motorUtilizado || rawData?.motorUtilizado || 'Gemini Vision';

    return resultadoValidado;
  }
}

export const scheduleImageImporter = new ScheduleImageImporter(defaultGeminiVisionProvider);
