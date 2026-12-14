import { Escala, Funcionario } from '../../types';

export interface DadosEnvioEscalaIndividual {
  funcionario: Funcionario;
  escalasMes: Escala[];
  anoMes: string;
  nomePosto?: string;
}

export function formatarMesAnoPT(anoMes: string): string {
  const [anoStr, mesStr] = anoMes.split('-');
  const ano = parseInt(anoStr, 10) || new Date().getFullYear();
  const mes = (parseInt(mesStr, 10) || 1) - 1;
  const dataRef = new Date(ano, mes, 1);
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(dataRef);
}

/**
 * Normaliza telefone brasileiro para padrão DDI + DDD + número (ex: 5548999999999).
 */
export function normalizarTelefoneWhatsApp(telefone?: string): string | null {
  const digits = String(telefone || '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    return digits;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

/**
 * Monta mensagem legível em português com toda a escala do colaborador no mês selecionado.
 */
export function montarMensagemEscalaIndividual(params: DadosEnvioEscalaIndividual): string {
  const { funcionario, escalasMes, anoMes, nomePosto = 'MEU POSTO 2.0' } = params;
  const mesTexto = formatarMesAnoPT(anoMes);

  const registrosOrdenados = [...escalasMes]
    .filter(
      (e) =>
        e.data?.startsWith(anoMes) &&
        (e.funcionarioId === funcionario.id ||
          (e.funcionarioNome || '').trim().toLowerCase() === funcionario.nome.trim().toLowerCase())
    )
    .sort((a, b) => a.data.localeCompare(b.data));

  const alaLabel =
    funcionario.ala === 'GASOLINA'
      ? 'Gasolina'
      : funcionario.ala === 'DIESEL'
      ? 'Diesel'
      : registrosOrdenados.find((r) => r.ala)?.ala === 'GASOLINA'
      ? 'Gasolina'
      : registrosOrdenados.find((r) => r.ala)?.ala === 'DIESEL'
      ? 'Diesel'
      : 'Não definida';

  const turmaLabel =
    funcionario.turma === 'IMPAR'
      ? 'Ímpar'
      : funcionario.turma === 'PAR'
      ? 'Par'
      : registrosOrdenados.find((r) => r.turma)?.turma === 'IMPAR'
      ? 'Ímpar'
      : registrosOrdenados.find((r) => r.turma)?.turma === 'PAR'
      ? 'Par'
      : 'Não definida';

  const linhas: string[] = [
    `*ESCALA DE TRABALHO — ${nomePosto.toUpperCase()}*`,
    `Referência: *${mesTexto.toUpperCase()}*`,
    `Colaborador(a): *${funcionario.nome}*`,
    `Turma: ${turmaLabel} | Ala: ${alaLabel}`,
    '',
  ];

  if (registrosOrdenados.length === 0) {
    linhas.push('Nenhum dia lançado para este período no momento.');
  } else {
    registrosOrdenados.forEach((reg) => {
      const [ano, mes, dia] = reg.data.split('-');
      const dataBr = `${dia}/${mes}/${ano}`;
      const dow = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(
        new Date(Number(ano), Number(mes) - 1, Number(dia))
      );

      if (reg.status === 'FOLGA_COMPENSATORIA') {
        linhas.push(`• ${dataBr} (${dow}): *FOLGA COMPENSATÓRIA (feriado)*`);
      } else if (reg.status === 'FOLGA') {
        linhas.push(`• ${dataBr} (${dow}): *FOLGA*`);
      } else if (reg.status === 'FERIAS') {
        linhas.push(`• ${dataBr} (${dow}): *FÉRIAS*`);
      } else if (reg.status === 'AFASTADO') {
        linhas.push(`• ${dataBr} (${dow}): *ATESTADO / AFASTADO*`);
      } else if (reg.status === 'AUSENTE') {
        linhas.push(`• ${dataBr} (${dow}): *AUSÊNCIA*`);
      } else {
        const horario =
          reg.horarioInicio && reg.horarioFim && reg.horarioInicio !== '00:00'
            ? `${reg.horarioInicio} às ${reg.horarioFim}`
            : reg.turno || 'Turno definido';
        linhas.push(`• ${dataBr} (${dow}): *${horario}*`);
      }
    });
  }

  linhas.push('');
  linhas.push('Em caso de dúvida ou solicitação de troca, procure a gerência do posto.');

  return linhas.join('\n');
}

export function construirLinkWhatsApp(telefone: string | undefined, mensagem: string): string | null {
  const digits = normalizarTelefoneWhatsApp(telefone);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(mensagem)}`;
}

export function construirLinkEmail(params: {
  email?: string;
  funcionarioNome: string;
  anoMes: string;
  mensagem: string;
}): string {
  const destinatario = (params.email || '').trim();
  const assunto = `Escala de Trabalho — ${formatarMesAnoPT(params.anoMes)} (${params.funcionarioNome})`;
  const corpoLimpo = params.mensagem.replace(/\*/g, '');
  return `mailto:${encodeURIComponent(destinatario)}?subject=${encodeURIComponent(
    assunto
  )}&body=${encodeURIComponent(corpoLimpo)}`;
}
