import { processarEscalaOcrComGeminiServer } from '../../src/services/geminiEscalaServer.js';

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Método não permitido. Use POST.' });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const imageInput = body?.imageBase64 || body?.image;
    if (!imageInput || typeof imageInput !== 'string' || !imageInput.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Nenhuma imagem selecionada. Envie uma foto em JPG, PNG ou WEBP para leitura.',
      });
    }

    const apiKey = process.env.GEMINI_API_KEY || '';

    if (!apiKey) {
      return res.status(503).json({
        success: false,
        error:
          'A leitura por foto da escala com Gemini ainda não está configurada no servidor (variável GEMINI_API_KEY ausente). Configure a chave de API nas configurações do ambiente e tente novamente.',
      });
    }

    const result = await processarEscalaOcrComGeminiServer(body, apiKey);
    return res.status(200).json({
      success: true,
      ...result,
      data: result,
    });
  } catch (err: any) {
    const msg = err?.message || 'Erro ao processar imagem da escala com o serviço Gemini.';
    const status =
      msg.includes('Nenhuma imagem') || msg.includes('Imagem inválida') || msg.includes('vazia')
        ? 400
        : 500;
    return res.status(status).json({
      success: false,
      error: msg,
    });
  }
}
