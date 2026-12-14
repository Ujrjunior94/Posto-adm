/**
 * Teste focado do rascunho automático local de formulários.
 * Garante salvar/restaurar/limpar/expirar e que senha nunca é gravada.
 */
import {
  chaveRascunho,
  lerRascunho,
  limparRascunho,
  salvarRascunho,
  RASCUNHO_VALIDADE_MS,
  StorageRascunho,
} from '../src/utils/rascunhoFormulario';

let falhas = 0;
function check(nome: string, ok: boolean, detalhe = '') {
  console.log(`${ok ? '✅' : '❌'} ${nome}${detalhe ? ` — ${detalhe}` : ''}`);
  if (!ok) falhas++;
}

function storageMemoria(): StorageRascunho & { mapa: Map<string, string> } {
  const mapa = new Map<string, string>();
  return {
    mapa,
    getItem: (k) => mapa.get(k) ?? null,
    setItem: (k, v) => void mapa.set(k, v),
    removeItem: (k) => void mapa.delete(k),
  };
}

const storage = storageMemoria();
const chave = chaveRascunho('fechamento-caixa', 'posto-1', 'user-1', 'novo');
check('chave separa tela/posto/usuário/contexto', chave.includes('fechamento-caixa') && chave.includes('posto-1') && chave.includes('user-1') && chave.endsWith('novo'));

const agora = 1_700_000_000_000;
check('salva rascunho', salvarRascunho(chave, { pix: 100, observacao: 'teste' }, { agora, storage }));
const lido = lerRascunho<{ pix: number; observacao: string }>(chave, { agora: agora + 1000, storage });
check('restaura rascunho', lido?.dados.pix === 100 && lido?.dados.observacao === 'teste' && lido?.salvoEm === agora);

salvarRascunho(chave, { usuario: 'x', senha: 'nao-gravar', nested: { password: 'nao', valor: 1 } }, { agora, storage });
const bruto = storage.mapa.get(chave) || '';
check('senha nunca é gravada', !bruto.includes('nao-gravar') && !bruto.includes('password'));

const expirado = lerRascunho(chave, { agora: agora + RASCUNHO_VALIDADE_MS + 1, storage });
check('rascunho com mais de 24h expira e é removido', expirado === null && !storage.mapa.has(chave));

salvarRascunho(chave, { pix: 1 }, { agora, storage });
limparRascunho(chave, { storage });
check('limpar remove o rascunho', lerRascunho(chave, { agora, storage }) === null);

storage.setItem(chave, '{json quebrado');
check('rascunho corrompido é descartado sem quebrar', lerRascunho(chave, { agora, storage }) === null && !storage.mapa.has(chave));

check('sem storage não quebra', salvarRascunho(chave, { a: 1 }, { storage: null }) === false && lerRascunho(chave, { storage: null }) === null);

if (falhas > 0) {
  console.error(`\n${falhas} teste(s) falharam.`);
  process.exit(1);
}
console.log('\nTodos os testes de rascunho de formulário passaram.');
