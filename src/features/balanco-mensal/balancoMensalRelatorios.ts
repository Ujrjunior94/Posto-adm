import jsPDF from 'jspdf';
import { formatarDataBR, formatarLitros } from '../../utils/pdfGenerator';
import {
  LinhaBalanco,
  LinhaDiaBalanco,
  PeriodoBalanco,
  ResultadoDiaBalanco,
  ResultadoPeriodoBalanco,
} from './balancoMensalCalculos';

/**
 * Relatórios do Balanço Mensal:
 * - Imagem PNG do dia (canvas manual, 1080px de largura, pronta para
 *   baixar ou compartilhar no WhatsApp pelo compartilhamento nativo).
 * - PDF do período em formato mobile 9:16 (108 x 192 mm), mesmo padrão
 *   do gerarRelatorioMobilePDF.
 * O nome do posto vem sempre por parâmetro (nome real do cadastro);
 * nenhum dado fictício de posto é usado.
 */

const COR_POR_COMBUSTIVEL: Record<string, string> = {
  'Gasolina Comum': '#e11d48',
  'Gasolina Aditivada': '#0284c7',
  Etanol: '#059669',
  'Diesel S10': '#d97706',
  'Diesel S500': '#4f46e5',
  Total: '#0f172a',
};

function formatarDiferenca(diferenca: number | null): string {
  if (diferenca === null) return 'sem medição';
  const sinal = diferenca > 0 ? '+' : '';
  return `${sinal}${formatarLitros(diferenca)}`;
}

function formatarPercentual(percentual: number | null): string {
  if (percentual === null) return '';
  const sinal = percentual > 0 ? '+' : '';
  return ` (${sinal}${percentual.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}% das vendas)`;
}

function rotuloSituacao(linha: { diferenca: number | null; situacao: string }): string {
  if (linha.diferenca === null) return '';
  if (linha.situacao === 'SOBRA') return 'SOBRA';
  if (linha.situacao === 'FALTA') return 'FALTA';
  return 'SEM DIFERENÇA';
}

export interface ParamsImagemDiaBalanco {
  postoNome: string;
  periodo: PeriodoBalanco;
  resultadoDia: ResultadoDiaBalanco;
}

/**
 * Desenha o relatório diário em canvas 1080px e devolve o PNG em Blob.
 * Por combustível: compras/vendas do dia e o acumulado do período até o
 * dia (inicial + compras − vendas = esperado), com a diferença quando
 * há estoque atual medido.
 */
export function gerarImagemRelatorioDiarioBalanco(
  params: ParamsImagemDiaBalanco
): Promise<Blob> {
  const { postoNome, periodo, resultadoDia } = params;
  const LARGURA = 1080;
  const MARGEM = 48;
  const linhas = [...resultadoDia.linhas, resultadoDia.total];
  const ALTURA_CABECALHO = 252;
  const ALTURA_LINHA = 168;
  const ALTURA_RODAPE = 132;
  const ALTURA =
    ALTURA_CABECALHO + linhas.length * ALTURA_LINHA + ALTURA_RODAPE;

  const canvas = document.createElement('canvas');
  canvas.width = LARGURA;
  canvas.height = ALTURA;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return Promise.reject(new Error('Não foi possível gerar a imagem neste aparelho.'));
  }

  const fonte = (peso: string, tamanho: number) =>
    `${peso} ${tamanho}px 'Plus Jakarta Sans', Arial, sans-serif`;

  // Fundo
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  // Cabeçalho escuro
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, LARGURA, ALTURA_CABECALHO);
  ctx.fillStyle = '#0d9488';
  ctx.fillRect(0, ALTURA_CABECALHO - 8, LARGURA, 8);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = fonte('700', 44);
  ctx.fillText(postoNome || 'Meu Posto', MARGEM, 72, LARGURA - MARGEM * 2);

  ctx.font = fonte('700', 34);
  ctx.fillStyle = '#5eead4';
  ctx.fillText('BALANÇO MENSAL — RELATÓRIO DO DIA', MARGEM, 128);

  ctx.font = fonte('400', 32);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(
    `Dia: ${formatarDataBR(resultadoDia.data)}   ·   Período desde o balanço de ${formatarDataBR(periodo.inicio)}`,
    MARGEM,
    180
  );
  ctx.font = fonte('400', 27);
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(
    periodo.fechado
      ? `Período fechado no balanço de ${formatarDataBR(periodo.fim)}`
      : 'Período em aberto (aguardando o próximo balanço)',
    MARGEM,
    222
  );

  // Linhas por combustível + total
  let y = ALTURA_CABECALHO;
  linhas.forEach((linha: LinhaDiaBalanco, indice) => {
    const ehTotal = indice === linhas.length - 1;
    const topo = y;
    ctx.fillStyle = ehTotal ? '#e2e8f0' : indice % 2 === 0 ? '#ffffff' : '#f1f5f9';
    ctx.fillRect(0, topo, LARGURA, ALTURA_LINHA);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, topo + ALTURA_LINHA);
    ctx.lineTo(LARGURA, topo + ALTURA_LINHA);
    ctx.stroke();

    // Bolinha da cor do combustível
    ctx.fillStyle = COR_POR_COMBUSTIVEL[linha.produto] || '#64748b';
    ctx.beginPath();
    ctx.arc(MARGEM + 14, topo + 44, 14, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = fonte('700', 36);
    ctx.fillText(linha.produto.toUpperCase(), MARGEM + 44, topo + 56);

    // Diferença à direita, quando há medição
    if (linha.diferenca !== null) {
      const cor =
        linha.situacao === 'SOBRA'
          ? '#15803d'
          : linha.situacao === 'FALTA'
          ? '#dc2626'
          : '#334155';
      ctx.fillStyle = cor;
      ctx.font = fonte('700', 34);
      ctx.textAlign = 'right';
      ctx.fillText(
        `${rotuloSituacao(linha)} ${formatarDiferenca(linha.diferenca)}`,
        LARGURA - MARGEM,
        topo + 56
      );
      ctx.textAlign = 'left';
    }

    ctx.fillStyle = '#334155';
    ctx.font = fonte('400', 30);
    ctx.fillText(
      `No dia:  compras ${formatarLitros(linha.comprasDia)}   ·   vendas ${formatarLitros(linha.vendasDia)}`,
      MARGEM,
      topo + 104
    );

    const inicial =
      linha.estoqueInicial === null ? '—' : formatarLitros(linha.estoqueInicial);
    const esperado =
      linha.estoqueEsperado === null ? '—' : formatarLitros(linha.estoqueEsperado);
    ctx.fillStyle = '#475569';
    ctx.font = fonte('400', 28);
    let acumulado =
      `Acumulado: inicial ${inicial} + compras ${formatarLitros(linha.comprasAcumuladas)}` +
      ` − vendas ${formatarLitros(linha.vendasAcumuladas)} = esperado ${esperado}`;
    if (linha.estoqueAtual !== null) {
      acumulado += `  ·  atual ${formatarLitros(linha.estoqueAtual)}`;
    }
    ctx.fillText(acumulado, MARGEM, topo + 144, LARGURA - MARGEM * 2);

    y += ALTURA_LINHA;
  });

  // Rodapé com a fonte dos números
  ctx.fillStyle = '#64748b';
  ctx.font = fonte('400', 25);
  ctx.fillText(
    'Compras: entradas lançadas no LMC. Vendas: fechamentos (encerrantes, já sem aferição).',
    MARGEM,
    y + 52,
    LARGURA - MARGEM * 2
  );
  ctx.fillText(
    `Gerado em ${new Date().toLocaleString('pt-BR')} · MEU POSTO 2.0`,
    MARGEM,
    y + 92
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Não foi possível gerar a imagem neste aparelho.'));
    }, 'image/png');
  });
}

export interface ParamsPdfPeriodoBalanco {
  postoNome: string;
  resultado: ResultadoPeriodoBalanco;
}

/**
 * PDF mobile (9:16) com a tabela completa do período: por combustível e
 * total — inicial, compras, vendas, esperado, atual, diferença e %.
 */
export function gerarPdfPeriodoBalanco(params: ParamsPdfPeriodoBalanco): void {
  const { postoNome, resultado } = params;
  const { periodo } = resultado;
  const LARGURA = 108;
  const ALTURA = 192;
  const MARGEM = 6;
  const LARGURA_UTIL = LARGURA - MARGEM * 2;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [LARGURA, ALTURA],
  });

  let y = MARGEM;

  const cabecalhoPrincipal = () => {
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(MARGEM, y, LARGURA_UTIL, 26, 2, 2, 'F');
    doc.setFillColor(13, 148, 136);
    doc.rect(MARGEM, y + 25.2, LARGURA_UTIL, 1.2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text(postoNome || 'Meu Posto', MARGEM + 4, y + 7, {
      maxWidth: LARGURA_UTIL - 8,
    });
    doc.setFontSize(8.5);
    doc.setTextColor(94, 234, 212);
    doc.text('BALANÇO MENSAL — RELATÓRIO DO PERÍODO', MARGEM + 4, y + 13);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(203, 213, 225);
    const rotuloPeriodo = periodo.fechado
      ? `Balanço de ${formatarDataBR(periodo.inicio)} até o balanço de ${formatarDataBR(periodo.fim)} (fechado)`
      : `Balanço de ${formatarDataBR(periodo.inicio)} até hoje, ${formatarDataBR(periodo.fim)} (em aberto)`;
    doc.text(rotuloPeriodo, MARGEM + 4, y + 18.5, { maxWidth: LARGURA_UTIL - 8 });
    doc.setFontSize(6);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Emissão: ${new Date().toLocaleString('pt-BR')}`,
      MARGEM + 4,
      y + 22.5
    );
    y += 30;
  };

  const cabecalhoContinuacao = () => {
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(MARGEM, y, LARGURA_UTIL, 11, 1.5, 1.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('BALANÇO MENSAL — CONTINUAÇÃO', MARGEM + 4, y + 7);
    y += 14;
  };

  const garantirEspaco = (alturaNecessaria: number) => {
    if (y + alturaNecessaria > ALTURA - 12) {
      doc.addPage([LARGURA, ALTURA], 'portrait');
      y = MARGEM;
      cabecalhoContinuacao();
    }
  };

  const linhaValor = (rotulo: string, valor: string, destaque = false) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(rotulo, MARGEM + 4, y);
    doc.setFont('helvetica', destaque ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(valor, LARGURA - MARGEM - 4, y, { align: 'right' });
    y += 4.2;
  };

  const cartaoCombustivel = (linha: LinhaBalanco, ehTotal: boolean) => {
    garantirEspaco(38);
    const topo = y;
    doc.setFillColor(ehTotal ? 226 : 248, ehTotal ? 232 : 250, ehTotal ? 240 : 252);
    doc.roundedRect(MARGEM, topo, LARGURA_UTIL, 35, 2, 2, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(MARGEM, topo, LARGURA_UTIL, 35, 2, 2, 'S');

    y = topo + 5.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(linha.produto.toUpperCase(), MARGEM + 4, y);
    if (linha.diferenca !== null) {
      const cor: [number, number, number] =
        linha.situacao === 'SOBRA'
          ? [21, 128, 61]
          : linha.situacao === 'FALTA'
          ? [220, 38, 38]
          : [51, 65, 85];
      doc.setTextColor(cor[0], cor[1], cor[2]);
      doc.setFontSize(8);
      doc.text(
        `${rotuloSituacao(linha)} ${formatarDiferenca(linha.diferenca)}`,
        LARGURA - MARGEM - 4,
        y,
        { align: 'right' }
      );
    }
    y += 5;

    linhaValor(
      'Estoque inicial (balanço)',
      linha.estoqueInicial === null ? 'sem medição' : formatarLitros(linha.estoqueInicial)
    );
    linhaValor('(+) Compras (entradas do LMC)', formatarLitros(linha.compras));
    linhaValor('(-) Vendas (fechamentos)', formatarLitros(linha.vendas));
    linhaValor(
      '(=) Estoque esperado',
      linha.estoqueEsperado === null ? '—' : formatarLitros(linha.estoqueEsperado),
      true
    );
    linhaValor(
      periodo.fechado ? 'Estoque atual (balanço seguinte)' : 'Estoque atual medido',
      linha.estoqueAtual === null ? 'sem medição' : formatarLitros(linha.estoqueAtual)
    );
    linhaValor(
      'Diferença (atual - esperado)',
      linha.diferenca === null
        ? 'sem medição'
        : `${formatarDiferenca(linha.diferenca)}${formatarPercentual(linha.percentualSobreVendas)}`,
      true
    );
    y = topo + 38;
  };

  cabecalhoPrincipal();

  // Regra do intervalo, em linguagem simples
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(71, 85, 105);
  const regra =
    `Compras e vendas contam depois de ${formatarDataBR(periodo.inicio)} ` +
    `até ${formatarDataBR(periodo.fim)}, inclusive. Compras vêm das entradas ` +
    'lançadas no LMC; vendas vêm dos fechamentos (encerrantes, já líquidos ' +
    'de aferição). Esperado = inicial + compras - vendas.';
  const regraLinhas = doc.splitTextToSize(regra, LARGURA_UTIL) as string[];
  doc.text(regraLinhas, MARGEM, y);
  y += regraLinhas.length * 3.4 + 4;

  resultado.linhas.forEach((linha) => cartaoCombustivel(linha, false));
  cartaoCombustivel(resultado.total, true);

  if (resultado.avisos.length > 0) {
    garantirEspaco(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(146, 64, 14);
    doc.text('AVISOS DE CONFERÊNCIA', MARGEM, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(120, 53, 15);
    resultado.avisos.forEach((aviso) => {
      const linhasAviso = doc.splitTextToSize(`• ${aviso}`, LARGURA_UTIL) as string[];
      garantirEspaco(linhasAviso.length * 3.6 + 2);
      doc.text(linhasAviso, MARGEM, y);
      y += linhasAviso.length * 3.6 + 1.5;
    });
  }

  // Rodapé com paginação em todas as páginas
  const totalPaginas = doc.getNumberOfPages();
  for (let pagina = 1; pagina <= totalPaginas; pagina += 1) {
    doc.setPage(pagina);
    doc.setDrawColor(226, 232, 240);
    doc.line(MARGEM, ALTURA - 9, LARGURA - MARGEM, ALTURA - 9);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Balanço Mensal · MEU POSTO 2.0', MARGEM, ALTURA - 5);
    doc.text(`Pág. ${pagina} de ${totalPaginas}`, LARGURA - MARGEM, ALTURA - 5, {
      align: 'right',
    });
  }

  doc.save(
    `balanco-mensal-${periodo.inicio}-a-${periodo.fim}.pdf`
  );
}
