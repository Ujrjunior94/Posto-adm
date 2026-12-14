import { AIProvider } from './aiProvider';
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
  motor?: 'gemini';
  provider?: AIProvider;
  signal?: AbortSignal;
}

/**
 * ScheduleImageImporter — Atua como ponte entre o provedor Gemini Vision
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
    const activeProvider = options?.provider || this.defaultProvider;

    // 1. Chama o Gemini Vision para extração óptica e estruturação bruta
    const funcionariosHints = Array.isArray(employees)
      ? employees
          .filter((e) => e && e.status !== 'INATIVO' && e.nome)
          .slice(0, 60)
          .map((e) => ({
            id: e.id,
            nome: e.nome,
            cargo: e.cargo,
            funcao: e.funcao,
            setor: e.setor,
            turma: e.turma,
            ala: e.ala,
            turnoPreferencial: e.turnoPreferencial,
          }))
      : [];

    const aiResponse = await activeProvider.analyzeScheduleImage(imageBase64, {
      mimeType: options?.mimeType || 'image/jpeg',
      mesAnoReferencia: mesAnoStr,
      signal: options?.signal,
      funcionariosCadastrados: funcionariosHints,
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
      aiResponse.motorUtilizado || rawData?.motorUtilizado || 'Google Gemini Vision';

    return resultadoValidado;
  }
}

export const scheduleImageImporter = new ScheduleImageImporter(defaultGeminiVisionProvider);
