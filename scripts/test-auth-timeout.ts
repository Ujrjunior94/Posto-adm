/**
 * Teste focado do timeout recuperável de autenticação/sessão.
 * Garante que operação pendente para sempre vira erro claro (não trava a tela)
 * e que operação rápida passa intacta.
 */
import {
  comTimeout,
  isAuthTimeout,
  AuthTimeoutError,
  MENSAGEM_TIMEOUT_LOGIN,
} from '../src/utils/authTimeout';
import { traduzirErroFirebaseAuth } from '../src/utils/authErrors';

let falhas = 0;
function check(nome: string, ok: boolean, detalhe = '') {
  console.log(`${ok ? '✅' : '❌'} ${nome}${detalhe ? ` — ${detalhe}` : ''}`);
  if (!ok) falhas++;
}

async function main() {
  // 1. Operação rápida resolve normalmente
  const rapido = await comTimeout(Promise.resolve(42), 1000);
  check('operação rápida resolve', rapido === 42);

  // 2. Operação pendente para sempre estoura o timeout com mensagem em pt-BR
  const inicio = Date.now();
  let erro: unknown = null;
  try {
    await comTimeout(new Promise<never>(() => {}), 50, MENSAGEM_TIMEOUT_LOGIN);
  } catch (err) {
    erro = err;
  }
  const duracao = Date.now() - inicio;
  check('operação travada rejeita por timeout', isAuthTimeout(erro), `em ${duracao}ms`);
  check(
    'mensagem orienta verificar conexão e tentar de novo',
    erro instanceof AuthTimeoutError &&
      erro.message.includes('demorou demais') &&
      erro.message.includes('conexão')
  );

  // 3. Erro original (não timeout) é propagado sem disfarce
  let erroOriginal: unknown = null;
  try {
    await comTimeout(Promise.reject(new Error('falha original')), 1000);
  } catch (err) {
    erroOriginal = err;
  }
  check(
    'erro original propagado',
    erroOriginal instanceof Error && erroOriginal.message === 'falha original' && !isAuthTimeout(erroOriginal)
  );

  // 4. Tradução do erro de timeout mantém a mensagem clara
  const traduzido = traduzirErroFirebaseAuth(new AuthTimeoutError(MENSAGEM_TIMEOUT_LOGIN), {
    modo: 'LOGIN',
  });
  check('tradução mantém mensagem de timeout', traduzido === MENSAGEM_TIMEOUT_LOGIN);

  // 5. Depois do timeout, uma nova tentativa funciona (não fica bloqueada)
  const segunda = await comTimeout(Promise.resolve('ok'), 1000);
  check('nova tentativa após timeout funciona', segunda === 'ok');

  if (falhas > 0) {
    console.error(`\n${falhas} teste(s) falharam.`);
    process.exit(1);
  }
  console.log('\nTodos os testes de timeout de autenticação passaram.');
}

main();
