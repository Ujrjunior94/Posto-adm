export interface FuelColorTheme {
  nomeCurto: string;
  sigla: string;
  bgHeader: string;
  bgSoft: string;
  bar: string;
  border: string;
  text: string;
  badge: string;
  hoseColor: string;
  nozzleFill: string;
  dot: string;
}

export const COMBUSTIVEIS_OPCOES_PADRAO = [
  'Gasolina Comum',
  'Gasolina Aditivada',
  'Etanol Hidratado',
  'Diesel S10',
  'Diesel S500',
  'GNV',
] as const;

export function obterCoresCombustivel(produto: string): FuelColorTheme {
  const p = (produto || '').toLowerCase();

  if (p.includes('aditivada')) {
    return {
      nomeCurto: 'GAS. ADITIVADA',
      sigla: 'GA',
      bgHeader: 'bg-sky-600',
      bgSoft: 'bg-sky-50',
      bar: 'bg-sky-600',
      border: 'border-sky-200',
      text: 'text-sky-800',
      badge: 'bg-sky-100 text-sky-900 border-sky-300',
      hoseColor: '#0284c7',
      nozzleFill: '#0369a1',
      dot: 'bg-sky-600',
    };
  }

  if (p.includes('etanol') || p.includes('álcool') || p.includes('alcool')) {
    return {
      nomeCurto: 'ETANOL HIDR.',
      sigla: 'ET',
      bgHeader: 'bg-emerald-600',
      bgSoft: 'bg-emerald-50',
      bar: 'bg-emerald-600',
      border: 'border-emerald-200',
      text: 'text-emerald-800',
      badge: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      hoseColor: '#059669',
      nozzleFill: '#047857',
      dot: 'bg-emerald-600',
    };
  }

  if (p.includes('s10') || p.includes('s-10')) {
    return {
      nomeCurto: 'DIESEL S10',
      sigla: 'S10',
      bgHeader: 'bg-amber-600',
      bgSoft: 'bg-amber-50',
      bar: 'bg-amber-500',
      border: 'border-amber-200',
      text: 'text-amber-900',
      badge: 'bg-amber-100 text-amber-900 border-amber-300',
      hoseColor: '#d97706',
      nozzleFill: '#b45309',
      dot: 'bg-amber-500',
    };
  }

  if (p.includes('s500') || p.includes('s-500') || p.includes('diesel')) {
    return {
      nomeCurto: 'DIESEL S500',
      sigla: 'S500',
      bgHeader: 'bg-indigo-600',
      bgSoft: 'bg-indigo-50',
      bar: 'bg-indigo-600',
      border: 'border-indigo-200',
      text: 'text-indigo-900',
      badge: 'bg-indigo-100 text-indigo-900 border-indigo-300',
      hoseColor: '#4f46e5',
      nozzleFill: '#4338ca',
      dot: 'bg-indigo-600',
    };
  }

  if (p.includes('gnv') || p.includes('gás') || p.includes('gas natural')) {
    return {
      nomeCurto: 'GNV',
      sigla: 'GNV',
      bgHeader: 'bg-cyan-700',
      bgSoft: 'bg-cyan-50',
      bar: 'bg-cyan-600',
      border: 'border-cyan-200',
      text: 'text-cyan-900',
      badge: 'bg-cyan-100 text-cyan-900 border-cyan-300',
      hoseColor: '#0e7490',
      nozzleFill: '#155e75',
      dot: 'bg-cyan-600',
    };
  }

  return {
    nomeCurto: 'GAS. COMUM',
    sigla: 'GC',
    bgHeader: 'bg-rose-600',
    bgSoft: 'bg-rose-50',
    bar: 'bg-rose-600',
    border: 'border-rose-200',
    text: 'text-rose-900',
    badge: 'bg-rose-100 text-rose-900 border-rose-300',
    hoseColor: '#e11d48',
    nozzleFill: '#be123c',
    dot: 'bg-rose-600',
  };
}
