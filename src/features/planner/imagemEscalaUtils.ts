export const MAX_IMAGE_FILE_SIZE_BYTES = 12 * 1024 * 1024; // 12 MB

export const ALLOWED_IMAGE_MIMES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;

export interface ValidacaoImagemResult {
  valid: boolean;
  mimeType?: string;
  error?: string;
}

export interface DiagnosticoQualidadeLocal {
  brilhoMedio: number; // 0..255
  contrasteDesvio: number; // 0..128
  avisoQualidade?: string;
}

/**
 * Valida tipo (JPG, PNG, WEBP) e tamanho de arquivo antes de prosseguir com prévia ou leitura OCR.
 */
export function validarArquivoImagemEscala(
  file: Pick<File, 'name' | 'type' | 'size'> | null | undefined
): ValidacaoImagemResult {
  if (!file) {
    return {
      valid: false,
      error: 'Nenhuma imagem selecionada. Escolha uma foto da galeria ou tire pela câmera.',
    };
  }

  if (typeof file.size !== 'number' || file.size <= 0) {
    return {
      valid: false,
      error: 'O arquivo selecionado está vazio ou não pôde ser lido.',
    };
  }

  if (file.size > MAX_IMAGE_FILE_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1).replace('.', ',');
    return {
      valid: false,
      error: `Arquivo muito grande (${sizeMb} MB). O limite máximo aceito é 12 MB.`,
    };
  }

  const rawType = String(file.type || '').toLowerCase().trim();
  const rawName = String(file.name || '').toLowerCase().trim();
  const hasValidMime = ALLOWED_IMAGE_MIMES.includes(rawType as any);
  const hasValidExtension = ALLOWED_IMAGE_EXTENSIONS.some((ext) => rawName.endsWith(ext));

  // Alguns navegadores móveis não preenchem file.type na captura da câmera; valida pela extensão quando type vier vazio.
  if (!hasValidMime && !(rawType === '' && hasValidExtension)) {
    return {
      valid: false,
      error:
        'Formato não aceito. Selecione uma foto válida nos formatos JPG, PNG ou WEBP.',
    };
  }

  const normalizedMime =
    rawType === 'image/jpg'
      ? 'image/jpeg'
      : hasValidMime
      ? rawType
      : rawName.endsWith('.png')
      ? 'image/png'
      : rawName.endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg';

  return {
    valid: true,
    mimeType: normalizedMime,
  };
}

/**
 * Lê um File do navegador como DataURL base64.
 */
export function lerArquivoComoDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === 'string' && result.startsWith('data:image/')) {
        resolve(result);
      } else {
        reject(new Error('Não foi possível decodificar a imagem selecionada.'));
      }
    };
    reader.onerror = () => {
      reject(new Error('Falha ao ler o arquivo de imagem no dispositivo.'));
    };
    reader.readAsDataURL(file);
  });
}

export type FiltroPreprocessamentoImagem = 'original' | 'auto-contrast' | 'sharp';

/**
 * Aplica rotação, redimensionamento seguro para leitura OCR e melhoria opcional de contraste/nitidez no canvas.
 */
export function processarImagemNoCanvas(
  sourceDataUrl: string,
  options: {
    rotationDeg?: number;
    filterMode?: FiltroPreprocessamentoImagem;
    maxDimension?: number;
  } = {}
): Promise<{
  dataUrl: string;
  mimeType: string;
  width: number;
  height: number;
  qualidadeLocal: DiagnosticoQualidadeLocal;
}> {
  const {
    rotationDeg = 0,
    filterMode = 'auto-contrast',
    maxDimension = 2200,
  } = options;

  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined' || typeof Image === 'undefined') {
      reject(new Error('Pré-processamento de imagem disponível apenas no navegador.'));
      return;
    }

    const img = new Image();
    img.onload = () => {
      try {
        const normalizedRot = ((rotationDeg % 360) + 360) % 360;
        const swapAxes = normalizedRot === 90 || normalizedRot === 270;

        let targetW = img.width;
        let targetH = img.height;
        const maxSide = Math.max(targetW, targetH);
        if (maxSide > maxDimension) {
          const scale = maxDimension / maxSide;
          targetW = Math.round(targetW * scale);
          targetH = Math.round(targetH * scale);
        }

        const canvasW = swapAxes ? targetH : targetW;
        const canvasH = swapAxes ? targetW : targetH;

        const canvas = document.createElement('canvas');
        canvas.width = canvasW;
        canvas.height = canvasH;
        const ctx = canvas.getContext('2d');

        if (!ctx) {
          reject(new Error('Não foi possível inicializar o editor de imagem no navegador.'));
          return;
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvasW, canvasH);

        ctx.save();
        ctx.translate(canvasW / 2, canvasH / 2);
        ctx.rotate((normalizedRot * Math.PI) / 180);

        if (filterMode === 'auto-contrast') {
          ctx.filter = 'contrast(122%) brightness(106%) saturate(90%)';
        } else if (filterMode === 'sharp') {
          ctx.filter = 'contrast(138%) brightness(108%) grayscale(100%)';
        } else {
          ctx.filter = 'none';
        }

        ctx.drawImage(img, -targetW / 2, -targetH / 2, targetW, targetH);
        ctx.restore();

        // Amostragem leve de brilho/contraste local para orientar o usuário
        let brilhoMedio = 128;
        let contrasteDesvio = 45;
        try {
          const sampleSize = 64;
          const sampleCanvas = document.createElement('canvas');
          sampleCanvas.width = sampleSize;
          sampleCanvas.height = sampleSize;
          const sCtx = sampleCanvas.getContext('2d');
          if (sCtx) {
            sCtx.drawImage(canvas, 0, 0, sampleSize, sampleSize);
            const pixels = sCtx.getImageData(0, 0, sampleSize, sampleSize).data;
            let soma = 0;
            let somaSq = 0;
            const totalPixels = sampleSize * sampleSize;
            for (let i = 0; i < pixels.length; i += 4) {
              const lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
              soma += lum;
              somaSq += lum * lum;
            }
            brilhoMedio = soma / totalPixels;
            const variancia = Math.max(0, somaSq / totalPixels - brilhoMedio * brilhoMedio);
            contrasteDesvio = Math.sqrt(variancia);
          }
        } catch {
          // Mantém valores padrão se amostragem não estiver disponível
        }

        let avisoQualidade: string | undefined;
        if (brilhoMedio < 52) {
          avisoQualidade =
            'A imagem parece muito escura. Se a leitura falhar, tire outra foto em ambiente bem iluminado e sem sombras.';
        } else if (contrasteDesvio < 16) {
          avisoQualidade =
            'A imagem tem baixo contraste ou está muito clara. Aproxime a câmera e garanta foco nítido no texto da escala.';
        }

        const outDataUrl = canvas.toDataURL('image/jpeg', 0.92);
        resolve({
          dataUrl: outDataUrl,
          mimeType: 'image/jpeg',
          width: canvasW,
          height: canvasH,
          qualidadeLocal: {
            brilhoMedio: Math.round(brilhoMedio),
            contrasteDesvio: Math.round(contrasteDesvio),
            avisoQualidade,
          },
        });
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Erro ao processar prévia da imagem.'));
      }
    };

    img.onerror = () => {
      reject(new Error('Não foi possível abrir a imagem selecionada. Verifique se o arquivo é uma foto válida.'));
    };

    img.src = sourceDataUrl;
  });
}
