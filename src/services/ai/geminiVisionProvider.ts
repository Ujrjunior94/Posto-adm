import {
  AIProvider,
  RawScheduleCell,
  RawScheduleData,
  ScheduleAnalysisOptions,
  ScheduleAnalysisResult,
  normalizarDataUrl,
} from '../AIProvider';

export class GeminiVisionProvider implements AIProvider {
  async analyzeScheduleImage(
    image: string,
    options?: ScheduleAnalysisOptions
  ): Promise<ScheduleAnalysisResult> {
    if (!image) {
      throw new Error('Nenhuma imagem selecionada para leitura.');
    }

    const { dataUrl, mimeType } = normalizarDataUrl(image, options?.mimeType || 'image/jpeg');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);

    try {
      const response = await fetch('/api/gemini/escala-ocr', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image: dataUrl,
          imageBase64: dataUrl,
          mimeType,
          mesAnoReferencia: options?.mesAnoReferencia,
          funcionariosCadastrados: options?.funcionariosCadastrados,
          engine: 'gemini',
          provider: 'gemini',
        }),
        signal: options?.signal || controller.signal,
      });

      const json = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          json?.error ||
            `Não foi possível ler a foto da escala (erro HTTP ${response.status}).`
        );
      }

      if (!json || json.success === false) {
        throw new Error(json?.error || 'Falha ao processar a foto da escala no servidor.');
      }

      const rawData: RawScheduleData = {
        ...(json.data || json),
        qualidade: json.qualidade || json.data?.qualidade,
        registrosExtraidos: json.registrosExtraidos || json.data?.registrosExtraidos,
        cells: json.cells || json.data?.cells || [],
        colaboradoresEscala: json.colaboradoresEscala || json.data?.colaboradoresEscala || [],
        document: json.document || json.data?.document,
        motorUtilizado: json.motorUtilizado || 'Gemini Vision',
      };

      const cells: RawScheduleCell[] = Array.isArray(rawData.cells) ? rawData.cells : [];

      return {
        success: true,
        data: rawData,
        cells,
        motorUtilizado: json.motorUtilizado || 'Gemini Vision',
      };
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        throw new Error(
          'A leitura da foto demorou mais que o esperado ou foi cancelada. Tente novamente com uma imagem mais nítida.'
        );
      }
      throw new Error(err?.message || 'Falha ao comunicar com o serviço de visão Gemini.');
    } finally {
      clearTimeout(timeoutId);
    }
  }
}

export const defaultGeminiVisionProvider = new GeminiVisionProvider();
