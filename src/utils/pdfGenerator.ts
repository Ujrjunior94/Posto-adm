import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  LMCRegistro,
  LMCResumoPeriodo,
  FechamentoCaixa,
  RateioTurno,
  Escala,
  Funcionario,
} from '../types';
import { formatarMoeda } from './calculations';
import { ordenarEncerrantesBicosCrescente } from './fechamentoBicos';

export interface DadosPostoEmissao {
  nomePosto?: string;
  cnpj?: string;
  inscricaoEstadual?: string;
  endereco?: string;
  cidadeUf?: string;
  responsavelTecnico?: string;
}

const DADOS_POSTO_PADRAO: DadosPostoEmissao = {
  nomePosto: 'AUTO POSTO MEU POSTO 2.0 LTDA',
  cnpj: '12.345.678/0001-90',
  inscricaoEstadual: '123.456.789.000',
  endereco: 'Rodovia BR-101, Km 205 - Distrito Industrial',
  cidadeUf: 'Florianópolis / SC',
  responsavelTecnico: 'Gerência Operacional & Fiscal',
};

// Formata data YYYY-MM-DD para DD/MM/YYYY
export const formatarDataBR = (dataIso?: string): string => {
  if (!dataIso) return '-';
  const partes = dataIso.split('-');
  if (partes.length === 3) {
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
  }
  return dataIso;
};

// Formata número de litros com 2 casas
export const formatarLitros = (litros?: number): string => {
  if (litros === undefined || litros === null || isNaN(litros)) return '0,00 L';
  return `${litros.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`;
};

// Adiciona cabeçalho padrão de documento fiscal / gerencial
const adicionarCabecalhoDocumento = (
  doc: jsPDF,
  titulo: string,
  subtitulo: string,
  dadosPosto: DadosPostoEmissao = DADOS_POSTO_PADRAO
) => {
  const pageWidth = doc.internal.pageSize.getWidth();

  // Barra de topo decorativa
  doc.setFillColor(15, 23, 42); // slate-900
  doc.rect(0, 0, pageWidth, 24, 'F');

  // Faixa de destaque teal
  doc.setFillColor(13, 148, 136); // teal-600
  doc.rect(0, 24, pageWidth, 2.5, 'F');

  // Título e logo texto
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(dadosPosto.nomePosto || 'AUTO POSTO MEU POSTO 2.0', 14, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225); // slate-300
  if (dadosPosto.cidadeUf) doc.text(dadosPosto.cidadeUf, 14, 18);

  // Box com o Título do Relatório
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(titulo, 14, 35);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139); // slate-500
  doc.text(subtitulo, 14, 41);

  // Linha separadora
  doc.setDrawColor(226, 232, 240); // slate-200
  doc.setLineWidth(0.5);
  doc.line(14, 44, pageWidth - 14, 44);
};

// Adiciona rodapé padrão com paginação e carimbo de emissão
const adicionarRodapeDocumento = (doc: jsPDF, paginaAtual: number, totalPaginas: number) => {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const now = new Date();
  const dataHoraEmissao = `${now.toLocaleDateString('pt-BR')} às ${now.toLocaleTimeString('pt-BR').slice(0, 5)}`;

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.5);
  doc.line(14, pageHeight - 12, pageWidth - 14, pageHeight - 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184); // slate-400
  doc.text('MEU POSTO 2.0', 14, pageHeight - 7);
  doc.text(`Emissão: ${dataHoraEmissao} | Pág. ${paginaAtual} de ${totalPaginas}`, pageWidth - 14, pageHeight - 7, { align: 'right' });
};

// ==========================================
// 1. EXPORTAÇÃO: LMC DIÁRIO (FOLHA OFICIAL ANP)
// ==========================================
export const exportarLmcDiarioPDF = (
  registro: LMCRegistro,
  dadosPosto: DadosPostoEmissao = DADOS_POSTO_PADRAO
): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  adicionarCabecalhoDocumento(
    doc,
    'LMC — LIVRO DE MOVIMENTAÇÃO DE COMBUSTÍVEIS',
    `Folha Diária Oficial | Data: ${formatarDataBR(registro.data)} | Produto: ${registro.produto.toUpperCase()}`,
    dadosPosto
  );

  let currentY = 48;

  // Box de Identificação do Combustível e Tanque
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(14, currentY, pageWidth - 28, 16, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text('PRODUTO / COMBUSTÍVEL:', 18, currentY + 6);
  doc.text('STATUS ANP (±0,6%):', 120, currentY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(String(registro.produto).toUpperCase(), 18, currentY + 11.5);

  const statusLabel =
    registro.statusANP === 'CONFORME'
      ? 'CONFORME (Regular)'
      : registro.statusANP === 'PERDA_EXCESSIVA'
      ? 'PERDA EXCESSIVA (> 0,6%)'
      : 'SOBRA EXCESSIVA (> 0,6%)';

  doc.setFont('helvetica', 'bold');
  if (registro.statusANP === 'CONFORME') {
    doc.setTextColor(22, 101, 52); // green-800
  } else {
    doc.setTextColor(185, 28, 28); // red-700
  }
  doc.text(statusLabel, 140, currentY + 11.5);

  currentY += 21;

  // Tabela Principal de Movimentação Volumétrica
  autoTable(doc, {
    startY: currentY,
    theme: 'grid',
    head: [['Item', 'Descrição', 'Volume (Litros)']],
    body: [
      ['(1)', 'Estoque de abertura', formatarLitros(registro.estoqueAbertura)],
      ['(2)', '(+) Entradas (NF)', formatarLitros(registro.entradas)],
      ['(3)', '(-) Vendas pelos bicos', formatarLitros(registro.vendas)],
      ['(4)', '(-) Aferições retornadas', formatarLitros(registro.afericoes)],
      ['(5)', '(=) Estoque escritural (1+2-3)', formatarLitros(registro.estoqueEscritural)],
      ['(6)', 'Estoque físico (régua)', formatarLitros(registro.estoqueFisico)],
      ['(7)', 'Diferença (6 - 5)', `${registro.variacaoLitros > 0 ? '+' : ''}${formatarLitros(registro.variacaoLitros)} (${registro.variacaoPercentual.toFixed(2)}%)`],
      ['(8)', 'Tolerância ANP (±0,6%)', `± ${formatarLitros(registro.toleranciaANPMaxLitros)}`],
    ],
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'left',
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 2.8,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 110, fontStyle: 'bold' },
      2: { halign: 'right', fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.row.index === 6) {
        // Linha de Variação
        data.cell.styles.fillColor = registro.statusANP === 'CONFORME' ? [240, 253, 244] : [254, 242, 242];
        if (data.column.index === 2) {
          data.cell.styles.textColor = registro.statusANP === 'CONFORME' ? [22, 101, 52] : [185, 28, 28];
        }
      }
    },
  });

  const finalY = (doc as any).lastAutoTable.finalY + 8;

  // Tabela de Notas Fiscais Recebidas (se houver)
  if (registro.notasFiscais && registro.notasFiscais.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Notas Fiscais de Entrada / Descarga Recebidas no Dia:', 14, finalY);

    autoTable(doc, {
      startY: finalY + 2,
      theme: 'grid',
      head: [['Número NF', 'Distribuidora', 'Volume (L)']],
      body: registro.notasFiscais.map((nf) => [
        nf.numeroNF || '-',
        nf.distribuidora || 'Distribuidora Autorizada',
        formatarLitros(nf.volumeLitros),
      ]),
      headStyles: { fillColor: [51, 65, 85], fontSize: 8 },
      styles: { fontSize: 8, cellPadding: 2 },
      columnStyles: { 2: { halign: 'right', fontStyle: 'bold' } },
    });
  }

  const obsY = ((doc as any).lastAutoTable ? (doc as any).lastAutoTable.finalY : finalY) + 8;
  if (registro.observacoes) {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(71, 85, 105);
    doc.text('OBSERVAÇÕES:', 14, obsY);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(15, 23, 42);
    doc.text(registro.observacoes, 14, obsY + 4, { maxWidth: pageWidth - 28 });
  }
  const signY = obsY + (registro.observacoes ? 18 : 8);
  doc.setDrawColor(148, 163, 184); doc.setLineWidth(0.5);
  doc.line(14, signY, 94, signY);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8); doc.setTextColor(30, 41, 59);
  doc.text(registro.responsavelNome || dadosPosto.responsavelTecnico || 'Responsável do posto', 14, signY + 4);

  adicionarRodapeDocumento(doc, 1, 1);

  // Baixar PDF no navegador
  doc.save(`LMC_${registro.produto.replace(/\s+/g, '_')}_${registro.data}.pdf`);
};

// ==========================================
// 2. EXPORTAÇÃO: BALANÇO LMC DE PERÍODO (QUINZENAL / MENSAL)
// ==========================================
export const exportarLmcPeriodoPDF = (
  resumo: LMCResumoPeriodo,
  registros: LMCRegistro[],
  dadosPosto: DadosPostoEmissao = DADOS_POSTO_PADRAO
): void => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  adicionarCabecalhoDocumento(
    doc,
    `LMC — BALANÇO ${resumo.tipo === 'QUINZENAL' ? 'QUINZENAL' : 'MENSAL'} OFICIAL`,
    `Período: ${formatarDataBR(resumo.dataInicio)} até ${formatarDataBR(resumo.dataFim)} | Produto: ${resumo.produto.toUpperCase()}`,
    dadosPosto
  );

  let currentY = 48;

  // Tabela Diária Detalhada do Período
  autoTable(doc, {
    startY: currentY,
    theme: 'grid',
    head: [
      [
        'Data',
        'Estoque Inicial',
        'Recebimentos (NF)',
        'Vendas (Bicos)',
        'Aferições',
        'Estoque Escritural',
        'Estoque Físico (Régua)',
        'Diferença (L)',
        'Var (%)',
        'Status ANP',
      ],
    ],
    body: registros.map((r) => [
      formatarDataBR(r.data),
      formatarLitros(r.estoqueAbertura),
      formatarLitros(r.entradas),
      formatarLitros(r.vendas),
      formatarLitros(r.afericoes),
      formatarLitros(r.estoqueEscritural),
      formatarLitros(r.estoqueFisico),
      `${r.variacaoLitros > 0 ? '+' : ''}${formatarLitros(r.variacaoLitros)}`,
      `${r.variacaoPercentual > 0 ? '+' : ''}${r.variacaoPercentual.toFixed(2)}%`,
      r.statusANP === 'CONFORME' ? 'CONFORME' : r.statusANP === 'PERDA_EXCESSIVA' ? 'PERDA' : 'SOBRA',
    ]),
    foot: [
      [
        'TOTAL / SALDO',
        formatarLitros(resumo.estoqueInicial),
        formatarLitros(resumo.totalEntradas),
        formatarLitros(resumo.totalVendas),
        formatarLitros(resumo.totalAfericoes),
        formatarLitros(resumo.estoqueEscrituralFinal),
        formatarLitros(resumo.estoqueFisicoFinal),
        `${resumo.perdaSobraAcumulada > 0 ? '+' : ''}${formatarLitros(resumo.perdaSobraAcumulada)}`,
        `${resumo.percentualVariacao.toFixed(2)}%`,
        resumo.statusANP === 'CONFORME' ? 'CONFORME' : 'FORA TOLERÂNCIA',
      ],
    ],
    headStyles: {
      fillColor: [15, 23, 42],
      fontSize: 8,
      fontStyle: 'bold',
      halign: 'center',
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'right',
    },
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 20, halign: 'center' },
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold' },
      6: { halign: 'right', fontStyle: 'bold' },
      7: { halign: 'right', fontStyle: 'bold' },
      8: { halign: 'center' },
      9: { halign: 'center', fontStyle: 'bold' },
    },
  });

  const totalPaginas = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPaginas; i++) {
    doc.setPage(i);
    adicionarRodapeDocumento(doc, i, totalPaginas);
  }

  doc.save(`LMC_${resumo.tipo}_${resumo.produto.replace(/\s+/g, '_')}_${resumo.dataInicio}_a_${resumo.dataFim}.pdf`);
};

// ==========================================
// 3. EXPORTAÇÃO: FECHAMENTO DE CAIXA OFICIAL
// ==========================================
export const exportarFechamentoCaixaPDF = (
  fechamento: FechamentoCaixa,
  dadosPosto: DadosPostoEmissao = DADOS_POSTO_PADRAO
): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  adicionarCabecalhoDocumento(
    doc,
    'FECHAMENTO DE CAIXA E TURNO OPERACIONAL',
    `Data: ${formatarDataBR(fechamento.data)} | Turno: ${fechamento.turno} | Caixa: ${fechamento.caixaId || 'Pista Principal'}`,
    dadosPosto
  );

  let currentY = 48;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(51, 65, 85);
  doc.text(`Operador: ${fechamento.funcionarioNome || '-'}  |  Conferido por: ${fechamento.conferidoPor || '-'}`, 14, currentY);
  currentY += 6;

  // Tabela de Encerrantes e Vendas por Bico (se existirem)
  if (fechamento.encerrantesBicos && fechamento.encerrantesBicos.length > 0) {
    const encerrantesOrdenados = ordenarEncerrantesBicosCrescente(fechamento.encerrantesBicos);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Vendas por bico', 14, currentY);

    autoTable(doc, {
      startY: currentY + 2,
      theme: 'grid',
      head: [['Bico', 'Combustível', 'Inicial', 'Final', 'Litros', 'Total (R$)']],
      body: encerrantesOrdenados.map((b) => [
        `Bico ${String(b.numeroBico).padStart(2, '0')}`,
        b.produto,
        b.encerranteInicial.toFixed(2),
        b.encerranteFinal.toFixed(2),
        b.litrosVendidos.toFixed(2),
        formatarMoeda(b.valorTotal),
      ]),
      foot: [
        [
          'TOTAL',
          '',
          '',
          '',
          formatarLitros(fechamento.totalLitrosBicos || encerrantesOrdenados.reduce((s, x) => s + x.litrosVendidos, 0)),
          formatarMoeda(fechamento.totalVendasBicos || encerrantesOrdenados.reduce((s, x) => s + x.valorTotal, 0)),
        ],
      ],
      headStyles: { fillColor: [15, 23, 42], fontSize: 7.5, fontStyle: 'bold', halign: 'center' },
      footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8, halign: 'right' },
      styles: { fontSize: 7.5, cellPadding: 2 },
      columnStyles: { 0: { cellWidth: 24 }, 1: { cellWidth: 42 }, 2: { halign: 'right' }, 3: { halign: 'right' }, 4: { halign: 'right', fontStyle: 'bold' }, 5: { halign: 'right', fontStyle: 'bold' } },
    });

    currentY = (doc as any).lastAutoTable.finalY + 8;
  }

  // Tabela de Recolhimentos e Formas de Pagamento
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Recolhimento', 14, currentY);

  const rec = fechamento.recolhimento;
  const formasPagamento = [
    ['Dinheiro', formatarMoeda(rec?.nota || 0)],
    ['Cartões', formatarMoeda(rec?.cartao || 0)],
    ['PIX', formatarMoeda((rec?.pix || 0) + (rec?.pixCnpj || 0))],
    ['A prazo / depósito', formatarMoeda(rec?.deposito || 0)],
    ['Despesas', `- ${formatarMoeda(rec?.despesa || 0)} ${rec?.despesaDescricao ? `(${rec.despesaDescricao})` : ''}`],
    ['Outros', formatarMoeda(rec?.outros || 0)],
  ];

  autoTable(doc, {
    startY: currentY + 2,
    theme: 'grid',
    head: [['Forma de Pagamento / Movimentação', 'Valor Apurado (R$)']],
    body: formasPagamento.filter((_, i) => [rec?.nota, rec?.cartao, (rec?.pix || 0) + (rec?.pixCnpj || 0), rec?.deposito, rec?.despesa, rec?.outros][i]),
    foot: [
      ['Total recolhido', formatarMoeda(fechamento.totalConferido)],
      ['Total do sistema', formatarMoeda(fechamento.totalInformado)],
      [
        `DIFERENÇA APURADA (${fechamento.tipoDiferenca === 'SOBRA' ? 'SOBRA DE CAIXA' : fechamento.tipoDiferenca === 'FALTA' ? 'FALTA DE CAIXA' : 'SEM DIFERENÇA'})`,
        `${fechamento.diferenca > 0 ? '+' : ''}${formatarMoeda(fechamento.diferenca)}`,
      ],
    ],
    headStyles: { fillColor: [51, 65, 85], fontSize: 8, fontStyle: 'bold' },
    footStyles: { fillColor: [248, 250, 252], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 2.2 },
    columnStyles: { 0: { cellWidth: 120 }, 1: { halign: 'right', fontStyle: 'bold' } },
    didParseCell: (data) => {
      if (data.row.section === 'foot' && data.row.index === 2) {
        if (fechamento.tipoDiferenca === 'FALTA') {
          data.cell.styles.textColor = [185, 28, 28];
          data.cell.styles.fillColor = [254, 242, 242];
        } else if (fechamento.tipoDiferenca === 'SOBRA') {
          data.cell.styles.textColor = [22, 101, 52];
          data.cell.styles.fillColor = [240, 253, 244];
        }
      }
    },
  });

  const nextY = (doc as any).lastAutoTable.finalY + 8;

  // Observações do Caixa
  if (fechamento.observacao) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text('OBSERVAÇÕES DO TURNO:', 14, nextY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(fechamento.observacao, 14, nextY + 4, { maxWidth: pageWidth - 28 });
  }

  adicionarRodapeDocumento(doc, 1, 1);

  doc.save(`Fechamento_${fechamento.data}_${fechamento.turno.replace(/\s+/g, '_')}.pdf`);
};

// ==========================================
// 4. EXPORTAÇÃO: RATEIO DE SOBRAS E FALTAS POR TURNO
// ==========================================
export const exportarRateioTurnoPDF = (
  rateio: RateioTurno,
  dadosPosto: DadosPostoEmissao = DADOS_POSTO_PADRAO
): void => {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  adicionarCabecalhoDocumento(
    doc,
    'RATEIO DE SOBRA / FALTA',
    `Data: ${formatarDataBR(rateio.data)} | Turno: ${rateio.turno} | Status: ${rateio.status}`,
    dadosPosto
  );

  let currentY = 48;

  // Box Resumo do Rateio
  doc.setFillColor(rateio.tipo === 'FALTA' ? 254 : 240, rateio.tipo === 'FALTA' ? 242 : 253, rateio.tipo === 'FALTA' ? 242 : 244);
  doc.setDrawColor(rateio.tipo === 'FALTA' ? 252 : 187, rateio.tipo === 'FALTA' ? 165 : 247, rateio.tipo === 'FALTA' ? 165 : 208);
  doc.roundedRect(14, currentY, pageWidth - 28, 18, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(rateio.tipo === 'FALTA' ? 153 : 20, rateio.tipo === 'FALTA' ? 27 : 83, rateio.tipo === 'FALTA' ? 27 : 45);
  doc.text('TIPO DE DIFERENÇA:', 18, currentY + 5.5);
  doc.text('VALOR TOTAL DO TURNO:', 75, currentY + 5.5);
  doc.text('EQUIPE PRESENTE:', 130, currentY + 5.5);
  doc.text('VALOR INDIVIDUAL:', 170, currentY + 5.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(rateio.tipo === 'FALTA' ? 185 : 22, rateio.tipo === 'FALTA' ? 28 : 101, rateio.tipo === 'FALTA' ? 28 : 52);
  doc.text(rateio.tipo === 'FALTA' ? 'FALTA DE CAIXA' : rateio.tipo === 'SOBRA' ? 'SOBRA DE CAIXA' : 'SEM DIFERENÇA', 18, currentY + 13);
  doc.text(formatarMoeda(rateio.valorTotalDiferenca), 75, currentY + 13);
  doc.text(`${rateio.totalIntegrantesPresentes} colaborador(es)`, 130, currentY + 13);
  doc.text(formatarMoeda(rateio.valorPorIntegrante), 170, currentY + 13);

  currentY += 24;

  // Tabela de Integrantes do Turno e Rateio
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Rateio por colaborador', 14, currentY);

  autoTable(doc, {
    startY: currentY + 2,
    theme: 'grid',
    head: [['Colaborador', 'Presença', 'Valor (R$)']],
    body: rateio.integrantes.map((i) => [
      i.funcionarioNome,
      i.presente ? 'PRESENTE NO TURNO' : `AUSENTE ("X Faltou" - ${i.motivoAusencia || 'Falta'})`,
      i.presente ? formatarMoeda(i.valorIndividual) : 'R$ 0,00 (Isento)',
    ]),
    foot: [
      [
        'TOTAL',
        `${rateio.totalIntegrantesPresentes} presentes / ${rateio.totalIntegrantesAusentes} ausentes`,
        formatarMoeda(rateio.valorTotalDiferenca),
      ],
    ],
    headStyles: { fillColor: [15, 23, 42], fontSize: 8, fontStyle: 'bold', halign: 'center' },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8.5 },
    styles: { fontSize: 8, cellPadding: 2.5 },
    columnStyles: { 0: { cellWidth: 80, fontStyle: 'bold' }, 1: { cellWidth: 55, halign: 'center' }, 2: { halign: 'right', fontStyle: 'bold' } },
    didParseCell: (data) => {
      if (data.row.section === 'body') {
        const item = rateio.integrantes[data.row.index];
        if (!item?.presente) {
          data.cell.styles.textColor = [148, 163, 184]; // slate-400
        }
      }
    },
  });

  const nextY = (doc as any).lastAutoTable.finalY + 8;

  // Motivo ou Justificativa
  if (rateio.motivo) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.text('JUSTIFICATIVA / OCORRÊNCIA REGISTRADA:', 14, nextY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(rateio.motivo, 14, nextY + 4, { maxWidth: pageWidth - 28 });
  }

  // Linhas de Assinatura dos Integrantes Presentes
  const signStartY = (rateio.motivo ? nextY + 14 : nextY) + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Ciente dos Integrantes Presentes no Turno:', 14, signStartY);

  let currentSignY = signStartY + 10;
  const presentes = rateio.integrantes.filter((i) => i.presente);

  presentes.forEach((p, idx) => {
    const isOdd = idx % 2 !== 0;
    const colX = isOdd ? pageWidth / 2 + 5 : 14;
    const colWidth = pageWidth / 2 - 20;

    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.4);
    doc.line(colX, currentSignY, colX + colWidth, currentSignY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(30, 41, 59);
    doc.text(p.funcionarioNome, colX, currentSignY + 3.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`Valor de ${formatarMoeda(p.valorIndividual)}`, colX, currentSignY + 6.5);

    if (isOdd || idx === presentes.length - 1) {
      currentSignY += 12;
    }
  });

  adicionarRodapeDocumento(doc, 1, 1);

  doc.save(`Rateio_${rateio.data}_${rateio.turno.replace(/\s+/g, '_')}.pdf`);
};

// ==========================================
// 5. EXPORTAÇÃO: RELATÓRIO GERAL CONSOLIDADO DE FECHAMENTOS
// ==========================================
export const exportarRelatorioFechamentosPDF = (
  fechamentos: FechamentoCaixa[],
  periodo = 'Geral',
  dadosPosto: DadosPostoEmissao = DADOS_POSTO_PADRAO
): void => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  adicionarCabecalhoDocumento(
    doc,
    'FECHAMENTOS DE CAIXA',
    `Período: ${periodo} | Total de Fechamentos Emitidos: ${fechamentos.length}`,
    dadosPosto
  );

  const totalInformado = fechamentos.reduce((s, f) => s + (f.totalInformado || 0), 0);
  const totalConferido = fechamentos.reduce((s, f) => s + (f.totalConferido || 0), 0);
  const totalDiferenca = fechamentos.reduce((s, f) => s + (f.diferenca || 0), 0);

  autoTable(doc, {
    startY: 48,
    theme: 'grid',
    head: [['Data', 'Turno', 'Operador', 'Sistema (R$)', 'Recolhido (R$)', 'Diferença (R$)']],
    body: fechamentos.map((f) => [
      formatarDataBR(f.data),
      f.turno,
      f.funcionarioNome || 'Operador',
      formatarMoeda(f.totalInformado),
      formatarMoeda(f.totalConferido),
      `${f.diferenca > 0 ? '+' : ''}${formatarMoeda(f.diferenca)}`,
    ]),
    foot: [
      [
        'TOTAL',
        '',
        '',
        formatarMoeda(totalInformado),
        formatarMoeda(totalConferido),
        `${totalDiferenca > 0 ? '+' : ''}${formatarMoeda(totalDiferenca)}`,
      ],
    ],
    headStyles: { fillColor: [15, 23, 42], fontSize: 8, fontStyle: 'bold', halign: 'center' },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold', fontSize: 8 },
    styles: { fontSize: 7.5, cellPadding: 2 },
    columnStyles: { 0: { cellWidth: 24, halign: 'center' }, 1: { cellWidth: 42 }, 2: { cellWidth: 52 }, 3: { halign: 'right' }, 4: { halign: 'right' }, 5: { halign: 'right', fontStyle: 'bold' } },
  });

  const totalPaginas = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPaginas; i++) {
    doc.setPage(i);
    adicionarRodapeDocumento(doc, i, totalPaginas);
  }

  doc.save(`Relatorio_Fechamentos_${periodo.replace(/\s+/g, '_')}.pdf`);
};

// ==========================================
// 6. EXPORTAÇÃO ESPECIAL: RELATÓRIO PDF MOBILE (SMARTPHONE & WHATSAPP)
// ==========================================
export interface RelatorioMobileParams {
  titulo?: string;
  subtitulo?: string;
  periodo?: string;
  dadosPosto?: DadosPostoEmissao;
  kpis?: {
    totalFaturado?: number;
    totalConferido?: number;
    totalDiferenca?: number;
    totalFechamentos?: number;
    volumeTotalLitros?: number;
    totalAfericoes?: number;
    afericoesConformes?: number;
    desvioMedioMl?: number;
    totalAnalises?: number;
    analisesConformes?: number;
  };
  meiosPagamento?: {
    dinheiro?: number;
    cartaoCredito?: number;
    cartaoDebito?: number;
    pix?: number;
    outros?: number;
    prazo?: number;
  };
  fechamentos?: Array<{
    data: string;
    turno: string;
    funcionarioNome: string;
    totalInformado: number;
    totalConferido: number;
    diferenca: number;
    status: string;
    conferidoPor?: string;
    pagamentos?: {
      dinheiro?: number;
      cartaoCredito?: number;
      cartaoDebito?: number;
      pix?: number;
      outros?: number;
    };
  }>;
  combustiveis?: Array<{
    produto: string; // 1. COMBUSTÍVEL
    volumeLitros: number; // 2. QUANTIDADE (Litros)
    valorUnitario?: number; // 3. VALOR UNITÁRIO (R$/L)
    valorTotal: number; // 4. VALOR TOTAL (R$)
    desvioTexto?: string; // 5. DESVIO formatado (ex: "+0,25 L", "0,00 L (Regular)")
    desvioLitros?: number;
    desvioMl?: number;
    statusDesvio?: 'REGULAR' | 'SOBRA' | 'FALTA';
    precoMedio?: number;
    totalAfericoes?: number;
    desvioMedioMl?: number;
  }>;
  afericoes?: Array<{
    data: string;
    bicoNome: string;
    produto: string;
    volumeNominal: number;
    volumeAferido: number;
    diferencaMl: number;
    status: string;
    responsavel?: string;
  }>;
  escalas?: Array<{
    data: string;
    funcionarioNome: string;
    turno: string;
    horarioInicio?: string;
    horarioFim?: string;
    status: string;
  }>;
  nomeArquivo?: string;
}

/**
 * Gera um documento PDF em proporção vertical (108mm x 192mm - 9:16)
 * especificamente otimizado para abertura em smartphones, visualizadores do WhatsApp,
 * e-mails e telas móveis sem necessidade de pinça/zoom ou rolagem horizontal.
 */
export const gerarRelatorioMobilePDF = (params: RelatorioMobileParams): void => {
  const PAGE_WIDTH = 108;
  const PAGE_HEIGHT = 192;
  const MARGIN = 6;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2; // 96mm

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [PAGE_WIDTH, PAGE_HEIGHT],
  });

  const dadosPosto = params.dadosPosto || DADOS_POSTO_PADRAO;
  const dataHoraEmissao = new Date().toLocaleString('pt-BR');
  const periodo = params.periodo || 'Período Atual';

  let curY = MARGIN;

  // Função interna para desenhar o rodapé mobile
  const desenharRodapeMobile = (pagAtual: number, totalPags: number) => {
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, PAGE_HEIGHT - 9, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 9);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text('MEU POSTO 2.0', MARGIN, PAGE_HEIGHT - 5);
    doc.text(`Pág. ${pagAtual} de ${totalPags}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 5, { align: 'right' });
  };

  // Função para desenhar cabeçalho da página 1
  const desenharCabecalhoPrincipal = () => {
    // Banner superior escuro
    doc.setFillColor(15, 23, 42); // slate-900
    doc.roundedRect(MARGIN, curY, CONTENT_WIDTH, 24, 2, 2, 'F');

    // Faixa teal de destaque
    doc.setFillColor(13, 148, 136); // teal-600
    doc.rect(MARGIN, curY + 23.5, CONTENT_WIDTH, 1.2, 'F');

    // Nome do Posto
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(dadosPosto.nomePosto || 'AUTO POSTO MEU POSTO', MARGIN + 4, curY + 6.5);

    // CNPJ e Município
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
      dadosPosto.cidadeUf || '',
      MARGIN + 4,
      curY + 11.5
    );

    // Título do Relatório
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text(params.titulo || 'RELATÓRIO', MARGIN + 4, curY + 17);

    // Período e Data de Emissão
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(148, 163, 184);
    doc.text(`Período: ${periodo} · Emissão: ${dataHoraEmissao}`, MARGIN + 4, curY + 21.5);

    curY += 28;
  };

  // Função para cabeçalho secundário em páginas subsequentes
  const desenharCabecalhoSecundario = (subtituloSecao: string) => {
    doc.setFillColor(15, 23, 42);
    doc.roundedRect(MARGIN, curY, CONTENT_WIDTH, 12, 1.5, 1.5, 'F');

    doc.setFillColor(13, 148, 136);
    doc.rect(MARGIN, curY + 11.5, CONTENT_WIDTH, 0.8, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(subtituloSecao, MARGIN + 4, curY + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(203, 213, 225);
    doc.text(`${dadosPosto.nomePosto || 'MEU POSTO 2.0'} · ${periodo}`, MARGIN + 4, curY + 9.5);

    curY += 15;
  };

  // Helper para quebra de página segura
  const verificarEspaco = (alturaNecessaria: number, subtituloNovaPagina = 'CONTINUAÇÃO DO RELATÓRIO') => {
    if (curY + alturaNecessaria > PAGE_HEIGHT - 12) {
      doc.addPage([PAGE_WIDTH, PAGE_HEIGHT], 'portrait');
      curY = MARGIN;
      desenharCabecalhoSecundario(subtituloNovaPagina);
    }
  };

  // 1. PÁGINA 1: CABEÇALHO PRINCIPAL
  desenharCabecalhoPrincipal();

  // 2. CARDS DE KPIS EXECUTIVOS (2 colunas)
  if (params.kpis) {
    const kpis = params.kpis;
    const cardW = (CONTENT_WIDTH - 3) / 2; // ~46.5mm
    const cardH = 14;

    const kpiCards = [
      {
        label: 'TOTAL EM CAIXA',
        valor: formatarMoeda(kpis.totalConferido ?? kpis.totalFaturado ?? 0),
        sub: `${kpis.totalFechamentos ?? 0} turnos registrados`,
        cor: [13, 148, 136], // teal-600
        bg: [240, 253, 250],
      },
      {
        label: 'SALDO DIFERENÇA',
        valor: `${(kpis.totalDiferenca || 0) > 0 ? '+' : ''}${formatarMoeda(kpis.totalDiferenca ?? 0)}`,
        sub: (kpis.totalDiferenca || 0) === 0 ? 'Conferência exata' : (kpis.totalDiferenca || 0) > 0 ? 'Sobra de caixa' : 'Falta de caixa',
        cor: (kpis.totalDiferenca || 0) === 0 ? [15, 23, 42] : (kpis.totalDiferenca || 0) > 0 ? [22, 163, 74] : [220, 38, 38],
        bg: (kpis.totalDiferenca || 0) < 0 ? [254, 242, 242] : [248, 250, 252],
      },
      {
        label: 'VOLUME COMBUSTÍVEL',
        valor: formatarLitros(kpis.volumeTotalLitros ?? 0),
        sub: 'Movimentação do período',
        cor: [37, 99, 235], // blue-600
        bg: [239, 246, 255],
      },
      {
        label: 'AFERIÇÕES 20L',
        valor: `${kpis.afericoesConformes ?? 0}/${kpis.totalAfericoes ?? 0} conf.`,
        sub: `Desvio médio: ${(kpis.desvioMedioMl || 0) > 0 ? '+' : ''}${kpis.desvioMedioMl ?? 0} ml`,
        cor: (kpis.desvioMedioMl || 0) === 0 ? [22, 163, 74] : [217, 119, 6],
        bg: [248, 250, 252],
      },
    ];

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text('RESUMO', MARGIN, curY + 2);
    curY += 4.5;

    for (let i = 0; i < kpiCards.length; i += 2) {
      const c1 = kpiCards[i];
      const c2 = kpiCards[i + 1];

      // Card 1
      doc.setFillColor(c1.bg[0], c1.bg[1], c1.bg[2]);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGIN, curY, cardW, cardH, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.5);
      doc.setTextColor(100, 116, 139);
      doc.text(c1.label, MARGIN + 2.5, curY + 3.8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(c1.cor[0], c1.cor[1], c1.cor[2]);
      doc.text(c1.valor, MARGIN + 2.5, curY + 8.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.5);
      doc.setTextColor(100, 116, 139);
      doc.text(c1.sub, MARGIN + 2.5, curY + 12);

      // Card 2
      if (c2) {
        const x2 = MARGIN + cardW + 3;
        doc.setFillColor(c2.bg[0], c2.bg[1], c2.bg[2]);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x2, curY, cardW, cardH, 1.5, 1.5, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.5);
        doc.setTextColor(100, 116, 139);
        doc.text(c2.label, x2 + 2.5, curY + 3.8);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(c2.cor[0], c2.cor[1], c2.cor[2]);
        doc.text(c2.valor, x2 + 2.5, curY + 8.5);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.5);
        doc.setTextColor(100, 116, 139);
        doc.text(c2.sub, x2 + 2.5, curY + 12);
      }

      curY += cardH + 2.5;
    }

    curY += 2;
  }

  // 3. MEIOS DE PAGAMENTO (Se disponível)
  if (params.meiosPagamento) {
    const mp = params.meiosPagamento;
    const totalPgto =
      (mp.dinheiro || 0) +
      (mp.cartaoCredito || 0) +
      (mp.cartaoDebito || 0) +
      (mp.pix || 0) +
      (mp.outros || 0) +
      (mp.prazo || 0);

    if (totalPgto > 0) {
      verificarEspaco(28, 'MEIOS DE PAGAMENTO');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text('PAGAMENTOS', MARGIN, curY + 2);
      curY += 4.5;

      const boxH = 22;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGIN, curY, CONTENT_WIDTH, boxH, 1.5, 1.5, 'FD');

      const colW = CONTENT_WIDTH / 3;
      const itens = [
        { label: 'Dinheiro', val: mp.dinheiro || 0 },
        { label: 'PIX', val: mp.pix || 0 },
        { label: 'Débito', val: mp.cartaoDebito || 0 },
        { label: 'Crédito', val: mp.cartaoCredito || 0 },
        { label: 'A Prazo', val: mp.prazo || 0 },
        { label: 'Outros', val: mp.outros || 0 },
      ];

      itens.forEach((it, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const itemX = MARGIN + col * colW + 2.5;
        const itemY = curY + 4 + row * 8.5;

        const perc = totalPgto > 0 ? ((it.val / totalPgto) * 100).toFixed(0) : '0';

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6);
        doc.setTextColor(100, 116, 139);
        doc.text(`${it.label} (${perc}%)`, itemX, itemY);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(15, 23, 42);
        doc.text(formatarMoeda(it.val), itemX, itemY + 4);
      });

      curY += boxH + 4;
    }
  }

  // 4. CARTÕES DE FECHAMENTO DE CAIXA (Formato vertical scannable)
  if (params.fechamentos && params.fechamentos.length > 0) {
    verificarEspaco(30, 'FECHAMENTOS DE CAIXA');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`FECHAMENTOS (${params.fechamentos.length})`, MARGIN, curY + 2);
    curY += 4.5;

    params.fechamentos.forEach((f) => {
      const cardHeight = 14;
      verificarEspaco(cardHeight + 2, 'FECHAMENTOS DE CAIXA');

      // Fundo do card com borda sutil
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGIN, curY, CONTENT_WIDTH, cardHeight, 1.5, 1.5, 'FD');

      // Faixa lateral de status
      const dif = f.diferenca || 0;
      const statusColor = dif === 0 ? [22, 163, 74] : dif > 0 ? [59, 130, 246] : [220, 38, 38];
      doc.setFillColor(statusColor[0], statusColor[1], statusColor[2]);
      doc.roundedRect(MARGIN, curY, 2, cardHeight, 1, 1, 'F');

      // Linha 1: Operador e Turno
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${f.funcionarioNome || 'Operador'} · ${f.turno}`, MARGIN + 4.5, curY + 5);

      // Linha 1 direita: Data
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(formatarDataBR(f.data), PAGE_WIDTH - MARGIN - 3, curY + 5, { align: 'right' });

      // Linha 2: Valores
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(71, 85, 105);
      doc.text(`Físico: ${formatarMoeda(f.totalConferido)}`, MARGIN + 4.5, curY + 10);
      doc.text(`Sistema: ${formatarMoeda(f.totalInformado)}`, MARGIN + 46, curY + 10);

      // Badge de diferença
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(statusColor[0], statusColor[1], statusColor[2]);
      const rotuloDif = dif === 0 ? 'DIF: R$ 0,00' : `${dif > 0 ? 'SOBRA: +' : 'FALTA: '}${formatarMoeda(dif)}`;
      doc.text(rotuloDif, PAGE_WIDTH - MARGIN - 3, curY + 10, { align: 'right' });

      curY += cardHeight + 2.5;
    });

    curY += 2;
  }

  // 5. RESUMO POR COMBUSTÍVEL — 5 COLUNAS ESPECÍFICAS (COMBUSTÍVEL | QUANTIDADE | VALOR UNITÁRIO | VALOR TOTAL | DESVIO)
  if (params.combustiveis && params.combustiveis.length > 0) {
    verificarEspaco(30, 'RELATÓRIO POR COMBUSTÍVEL');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text('POR COMBUSTÍVEL', MARGIN, curY + 2);
    curY += 4;

    const totalLitros = params.combustiveis.reduce((s, c) => s + (c.volumeLitros || 0), 0);
    const totalValor = params.combustiveis.reduce((s, c) => s + (c.valorTotal || 0), 0);
    const precoMedioGeral = totalLitros > 0 ? totalValor / totalLitros : 5.89;
    const totalDesvioLitros = params.combustiveis.reduce((s, c) => s + (c.desvioLitros || 0), 0);

    const formatarDesvioCell = (c: (typeof params.combustiveis)[0]) => {
      if (c.desvioTexto) return c.desvioTexto;
      if (c.desvioLitros !== undefined) {
        const sinal = c.desvioLitros > 0 ? '+' : '';
        return `${sinal}${c.desvioLitros.toFixed(2)} L`;
      }
      if (c.desvioMedioMl !== undefined && c.desvioMedioMl !== 0) {
        const sinal = c.desvioMedioMl > 0 ? '+' : '';
        return `${sinal}${c.desvioMedioMl} ml`;
      }
      return '0,00 L (Reg.)';
    };

    autoTable(doc, {
      startY: curY,
      margin: { left: MARGIN, right: MARGIN },
      theme: 'grid',
      head: [['COMBUSTÍVEL', 'QUANTIDADE', 'VALOR UNIT.', 'VALOR TOTAL', 'DESVIO']],
      body: params.combustiveis.map((c) => {
        const vlUnit = c.valorUnitario ?? c.precoMedio ?? (c.volumeLitros > 0 ? c.valorTotal / c.volumeLitros : 5.89);
        return [
          c.produto,
          `${c.volumeLitros.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`,
          `R$ ${vlUnit.toFixed(2)}`,
          formatarMoeda(c.valorTotal),
          formatarDesvioCell(c),
        ];
      }),
      foot: [
        [
          'TOTAL GERAL',
          `${totalLitros.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`,
          `R$ ${precoMedioGeral.toFixed(2)}`,
          formatarMoeda(totalValor),
          `${totalDesvioLitros > 0 ? '+' : ''}${totalDesvioLitros.toFixed(2)} L`,
        ],
      ],
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontSize: 6,
        fontStyle: 'bold',
        halign: 'center',
        cellPadding: 1.6,
      },
      footStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
        fontSize: 6,
        halign: 'right',
        cellPadding: 1.8,
      },
      styles: {
        fontSize: 5.8,
        cellPadding: 1.6,
        textColor: [30, 41, 59],
        overflow: 'ellipsize',
      },
      columnStyles: {
        0: { cellWidth: 26, fontStyle: 'bold', halign: 'left' },
        1: { cellWidth: 18, halign: 'right' },
        2: { cellWidth: 16, halign: 'right' },
        3: { cellWidth: 18, halign: 'right', fontStyle: 'bold' },
        4: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.row.section === 'body' && data.column.index === 4) {
          const item = params.combustiveis?.[data.row.index];
          if (item?.statusDesvio === 'FALTA' || (item?.desvioLitros !== undefined && item.desvioLitros < 0)) {
            data.cell.styles.textColor = [185, 28, 28]; // red
          } else if (item?.statusDesvio === 'SOBRA' || (item?.desvioLitros !== undefined && item.desvioLitros > 0)) {
            data.cell.styles.textColor = [22, 101, 52]; // green
          }
        }
      },
    });

    curY = (doc as any).lastAutoTable.finalY + 4;
  }

  // 6. AFERIÇÕES METROLÓGICAS (20L)
  if (params.afericoes && params.afericoes.length > 0) {
    verificarEspaco(24, 'AUDITORIA DE AFERIÇÕES 20L');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`AFERIÇÕES METROLÓGICAS 20L (${params.afericoes.length})`, MARGIN, curY + 2);
    curY += 4.5;

    params.afericoes.slice(0, 10).forEach((af) => {
      const itemH = 11;
      verificarEspaco(itemH + 1.5, 'AUDITORIA DE AFERIÇÕES 20L');

      const conforme = af.status === 'CONFORME';
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGIN, curY, CONTENT_WIDTH, itemH, 1, 1, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(15, 23, 42);
      doc.text(`${af.bicoNome} · ${af.produto}`, MARGIN + 3, curY + 4);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(conforme ? 22 : 220, conforme ? 163 : 38, conforme ? 74 : 38);
      doc.text(conforme ? '✓ CONFORME' : '⚠ FORA LIMITE', PAGE_WIDTH - MARGIN - 3, curY + 4, { align: 'right' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Vol. 20L | Diferença: ${af.diferencaMl > 0 ? '+' : ''}${af.diferencaMl} ml | Data: ${formatarDataBR(af.data)}`,
        MARGIN + 3,
        curY + 8.5
      );

      curY += itemH + 1.5;
    });

    curY += 2;
  }

  // 7. ESCALAS DA EQUIPE (Se fornecido)
  if (params.escalas && params.escalas.length > 0) {
    verificarEspaco(24, 'ESCALA DE FUNCIONÁRIOS');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`QUADRO DA ESCALA (${params.escalas.length} registros)`, MARGIN, curY + 2);
    curY += 4.5;

    params.escalas.slice(0, 12).forEach((esc) => {
      const itemH = 9.5;
      verificarEspaco(itemH + 1.5, 'ESCALA DE FUNCIONÁRIOS');

      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGIN, curY, CONTENT_WIDTH, itemH, 1, 1, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(15, 23, 42);
      doc.text(esc.funcionarioNome, MARGIN + 3, curY + 4);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6);
      doc.setTextColor(13, 148, 136);
      doc.text(esc.turno, PAGE_WIDTH - MARGIN - 3, curY + 4, { align: 'right' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`Data: ${formatarDataBR(esc.data)} · Horário: ${esc.horarioInicio || '06:00'} às ${esc.horarioFim || '15:24'}`, MARGIN + 3, curY + 7.5);

      curY += itemH + 1.5;
    });

    curY += 2;
  }

  // Numeração de páginas final em todos os sheets gerados
  const totalPaginas = (doc as any).internal.getNumberOfPages();
  for (let p = 1; p <= totalPaginas; p++) {
    doc.setPage(p);
    desenharRodapeMobile(p, totalPaginas);
  }

  const nomeFinal =
    params.nomeArquivo ||
    `Relatorio_Mobile_${(params.titulo || 'Geral').replace(/\s+/g, '_')}_${periodo.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
  doc.save(nomeFinal);
};

// ==========================================
// 7. EXPORTAÇÃO ESPECÍFICA: RELATÓRIO DE COMBUSTÍVEIS EM 5 COLUNAS
// (COMBUSTÍVEL | QUANTIDADE | VALOR UNITÁRIO | VALOR TOTAL | DESVIO)
// Otimizado para visualização simples e ágil no Mobile e WhatsApp
// ==========================================
export interface ItemRelatorioCombustivel5Colunas {
  produto: string; // 1. COMBUSTÍVEL
  quantidade: number; // 2. QUANTIDADE (Litros)
  valorUnitario: number; // 3. VALOR UNITÁRIO (R$/L)
  valorTotal: number; // 4. VALOR TOTAL (R$)
  desvioTexto: string; // 5. DESVIO (ex: "+0,25 L", "0,00 L (Regular)", "-0,30 L")
  desvioLitros?: number;
  desvioMl?: number;
  statusDesvio?: 'REGULAR' | 'SOBRA' | 'FALTA';
}

export interface ExportarCombustivel5ColunasOptions {
  dados: ItemRelatorioCombustivel5Colunas[];
  periodo: string;
  dadosPosto?: DadosPostoEmissao;
  formato?: 'MOBILE' | 'A4';
  nomeArquivo?: string;
}

export const exportarRelatorioCombustivel5ColunasPDF = ({
  dados,
  periodo,
  dadosPosto = DADOS_POSTO_PADRAO,
  formato = 'MOBILE',
  nomeArquivo,
}: ExportarCombustivel5ColunasOptions): void => {
  const isMobile = formato === 'MOBILE';
  const PAGE_WIDTH = isMobile ? 108 : 210;
  const PAGE_HEIGHT = isMobile ? 192 : 297;
  const MARGIN = isMobile ? 6 : 14;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: isMobile ? [PAGE_WIDTH, PAGE_HEIGHT] : 'a4',
  });

  const dataHoraEmissao = new Date().toLocaleString('pt-BR');

  // Cabeçalho
  if (isMobile) {
    doc.setFillColor(15, 23, 42); // slate-900
    doc.roundedRect(MARGIN, MARGIN, CONTENT_WIDTH, 24, 2, 2, 'F');

    doc.setFillColor(13, 148, 136); // teal-600
    doc.rect(MARGIN, MARGIN + 23.5, CONTENT_WIDTH, 1.2, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(dadosPosto.nomePosto || 'AUTO POSTO MEU POSTO', MARGIN + 4, MARGIN + 6.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(203, 213, 225);
    doc.text(dadosPosto.cidadeUf || '', MARGIN + 4, MARGIN + 11.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    doc.text('POR COMBUSTÍVEL', MARGIN + 4, MARGIN + 17);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6);
    doc.setTextColor(148, 163, 184);
    doc.text(`Período: ${periodo} · Emissão: ${dataHoraEmissao}`, MARGIN + 4, MARGIN + 21.5);
  } else {
    adicionarCabecalhoDocumento(
      doc,
      'RELATÓRIO SIMPLIFICADO POR COMBUSTÍVEL (5 COLUNAS)',
      `Período: ${periodo} | Visualização consolidada de litragem, preço, faturamento e desvio`,
      dadosPosto
    );
  }

  let curY = isMobile ? MARGIN + 28 : 48;

  // Cálculos Consolidados
  const totalLitros = dados.reduce((s, c) => s + (c.quantidade || 0), 0);
  const totalValor = dados.reduce((s, c) => s + (c.valorTotal || 0), 0);
  const precoMedioPond = totalLitros > 0 ? totalValor / totalLitros : 5.89;
  const totalDesvio = dados.reduce((s, c) => s + (c.desvioLitros || 0), 0);

  // Tabela Exata das 5 Colunas Requisitadas:
  // 1. COMBUSTÍVEL | 2. QUANTIDADE | 3. VALOR UNITÁRIO | 4. VALOR TOTAL | 5. DESVIO
  const colStyles = isMobile
    ? {
        0: { cellWidth: 26, fontStyle: 'bold' as const, halign: 'left' as const },
        1: { cellWidth: 18, halign: 'right' as const },
        2: { cellWidth: 16, halign: 'right' as const },
        3: { cellWidth: 18, halign: 'right' as const, fontStyle: 'bold' as const },
        4: { cellWidth: 18, halign: 'center' as const, fontStyle: 'bold' as const },
      }
    : {
        0: { cellWidth: 46, fontStyle: 'bold' as const, halign: 'left' as const },
        1: { cellWidth: 34, halign: 'right' as const },
        2: { cellWidth: 32, halign: 'right' as const },
        3: { cellWidth: 36, halign: 'right' as const, fontStyle: 'bold' as const },
        4: { cellWidth: 34, halign: 'center' as const, fontStyle: 'bold' as const },
      };

  autoTable(doc, {
    startY: curY,
    margin: { left: MARGIN, right: MARGIN },
    theme: 'grid',
    head: [['COMBUSTÍVEL', 'QUANTIDADE', 'VALOR UNITÁRIO', 'VALOR TOTAL', 'DESVIO']],
    body: dados.map((c) => [
      c.produto,
      `${c.quantidade.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`,
      `R$ ${c.valorUnitario.toFixed(2)}`,
      formatarMoeda(c.valorTotal),
      c.desvioTexto || (c.desvioLitros !== undefined ? `${c.desvioLitros > 0 ? '+' : ''}${c.desvioLitros.toFixed(2)} L` : '0,00 L (Reg.)'),
    ]),
    foot: [
      [
        'TOTAL GERAL',
        `${totalLitros.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`,
        `R$ ${precoMedioPond.toFixed(2)}`,
        formatarMoeda(totalValor),
        `${totalDesvio > 0 ? '+' : ''}${totalDesvio.toFixed(2)} L`,
      ],
    ],
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontSize: isMobile ? 6 : 8.5,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: isMobile ? 1.8 : 3,
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: isMobile ? 6 : 8.5,
      halign: 'right',
      cellPadding: isMobile ? 2 : 3,
    },
    styles: {
      fontSize: isMobile ? 6 : 8,
      cellPadding: isMobile ? 1.8 : 2.8,
      textColor: [30, 41, 59],
    },
    columnStyles: colStyles,
    didParseCell: (cellData) => {
      if (cellData.row.section === 'body' && cellData.column.index === 4) {
        const item = dados[cellData.row.index];
        if (item?.statusDesvio === 'FALTA' || (item?.desvioLitros !== undefined && item.desvioLitros < 0)) {
          cellData.cell.styles.textColor = [185, 28, 28]; // red
        } else if (item?.statusDesvio === 'SOBRA' || (item?.desvioLitros !== undefined && item.desvioLitros > 0)) {
          cellData.cell.styles.textColor = [22, 101, 52]; // green
        }
      }
    },
  });

  const nextY = (doc as any).lastAutoTable.finalY + (isMobile ? 6 : 14);

  // Rodapé com Paginação
  const totalPaginas = (doc as any).internal.getNumberOfPages();
  for (let p = 1; p <= totalPaginas; p++) {
    doc.setPage(p);
    if (isMobile) {
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.line(MARGIN, PAGE_HEIGHT - 9, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 9);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6);
      doc.setTextColor(100, 116, 139);
      doc.text('MEU POSTO 2.0', MARGIN, PAGE_HEIGHT - 5);
      doc.text(`Pág. ${p} de ${totalPaginas}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 5, { align: 'right' });
    } else {
      adicionarRodapeDocumento(doc, p, totalPaginas);
    }
  }

  const arquivoFinal =
    nomeArquivo ||
    `Relatorio_Combustiveis_${isMobile ? 'Mobile_' : ''}${periodo.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`;
  doc.save(arquivoFinal);
};

// ==========================================
// 8. EXPORTAÇÃO: ESCALA MENSAL DO PLANNER (A4 PAISAGEM LEGÍVEL)
// ==========================================
export const exportarEscalaPlannerPDF = (params: {
  funcionarios: Funcionario[];
  escalas: Escala[];
  anoMes: string; // YYYY-MM
  mesLabel: string;
  dadosPosto?: DadosPostoEmissao;
}): void => {
  const { funcionarios, escalas, anoMes, mesLabel, dadosPosto = DADOS_POSTO_PADRAO } = params;
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const [anoStr, mesStr] = anoMes.split('-');
  const ano = parseInt(anoStr, 10) || new Date().getFullYear();
  const mes = parseInt(mesStr, 10) || new Date().getMonth() + 1;
  const diasNoMes = new Date(ano, mes, 0).getDate();

  adicionarCabecalhoDocumento(
    doc,
    `ESCALA OPERACIONAL DE PISTA — ${mesLabel.toUpperCase()}`,
    `Colaboradores: ${funcionarios.length}`,
    dadosPosto
  );

  // Indexa escalas do mês por funcionarioId + data e fallback por nome + data
  const escalaMap = new Map<string, Escala>();
  escalas
    .filter((e) => e.data?.startsWith(anoMes))
    .forEach((e) => {
      if (e.funcionarioId) {
        escalaMap.set(`${e.funcionarioId}_${e.data}`, e);
      }
      if (e.funcionarioNome) {
        escalaMap.set(`nome:${e.funcionarioNome.trim().toLowerCase()}_${e.data}`, e);
      }
    });

  const abreviarCelulaEscala = (esc?: Escala): string => {
    if (!esc) return '—';
    if (esc.status === 'FOLGA_COMPENSATORIA') return 'FOL*';
    if (esc.status === 'FOLGA') return 'FOL';
    if (esc.status === 'FERIAS') return 'FER';
    if (esc.status === 'AFASTADO') return 'AT';
    if (esc.status === 'AUSENTE') return 'FA';
    const ini = (esc.horarioInicio || '').slice(0, 2);
    const fim = (esc.horarioFim || '').slice(0, 2);
    if (ini && fim && esc.horarioInicio !== '00:00') {
      return `${ini}-${fim}`;
    }
    return (esc.turno || 'T').slice(0, 5);
  };

  const diasCols = Array.from({ length: diasNoMes }, (_, idx) => String(idx + 1).padStart(2, '0'));
  const head = [['Colaborador', 'Ala / Turma', ...diasCols]];

  const body = funcionarios.map((f) => {
    const ala = f.ala === 'GASOLINA' ? 'GAS' : f.ala === 'DIESEL' ? 'DIE' : '—';
    const turma = f.turma === 'IMPAR' ? 'IMP' : f.turma === 'PAR' ? 'PAR' : '—';
    const nomeCurto = f.nome.length > 22 ? `${f.nome.slice(0, 21)}.` : f.nome;

    const celulasDias = diasCols.map((dStr) => {
      const dataIso = `${anoMes}-${dStr}`;
      const esc =
        escalaMap.get(`${f.id}_${dataIso}`) ||
        escalaMap.get(`nome:${f.nome.trim().toLowerCase()}_${dataIso}`);
      return abreviarCelulaEscala(esc);
    });

    return [nomeCurto, `${ala}/${turma}`, ...celulasDias];
  });

  const colStyles: Record<number, any> = {
    0: { cellWidth: 34, fontStyle: 'bold', halign: 'left' },
    1: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
  };
  for (let i = 0; i < diasNoMes; i++) {
    colStyles[i + 2] = { cellWidth: 7.2, halign: 'center' };
  }

  autoTable(doc, {
    startY: 48,
    margin: { left: 8, right: 8 },
    theme: 'grid',
    head,
    body,
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontSize: 6,
      fontStyle: 'bold',
      halign: 'center',
      cellPadding: 1.2,
    },
    styles: {
      fontSize: 5.5,
      cellPadding: 1,
      textColor: [30, 41, 59],
      overflow: 'linebreak',
    },
    columnStyles: colStyles,
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index >= 2) {
        const val = String(data.cell.raw || '');
        if (val === 'FOL') {
          data.cell.styles.fillColor = [236, 253, 245];
          data.cell.styles.textColor = [6, 95, 70];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === '18-06' || val === '22-06') {
          data.cell.styles.fillColor = [226, 232, 240];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === '10-22') {
          data.cell.styles.fillColor = [237, 233, 254];
          data.cell.styles.textColor = [76, 29, 149];
        }
      }
    },
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 140) + 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    'FOL = Folga · FOL* = Folga compensatória · FER = Férias · GAS/DIE = ala · IMP/PAR = turma',
    8,
    Math.min(finalY, 192)
  );

  const totalPaginas = (doc as any).internal.getNumberOfPages();
  for (let i = 1; i <= totalPaginas; i++) {
    doc.setPage(i);
    adicionarRodapeDocumento(doc, i, totalPaginas);
  }

  doc.save(`Escala_${anoMes}_${mesLabel.replace(/[^a-zA-Z0-9]/g, '_')}.pdf`);
};

