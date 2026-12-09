import { runFullEscalaSuite } from '../src/features/planner/__tests__/validadorEscalaImagem.test';

async function main() {
  console.log('=== SUÍTE DE TESTES COMPLETA — ESCALA, OCR E COBERTURA (MEU POSTO 2.0) ===\n');
  const res = await runFullEscalaSuite();

  res.details.forEach((t) => {
    const icon = t.ok ? 'PASSOU' : 'FALHOU';
    console.log(`[${icon}] ${t.name}${t.info ? ` -> ${t.info}` : ''}`);
  });

  console.log(`\nResumo: ${res.passed} passou(aram), ${res.failed} falhou(aram)`);

  if (res.failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Erro inesperado na suíte de escala:', err);
  process.exit(1);
});
