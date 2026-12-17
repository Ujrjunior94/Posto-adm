import assert from 'node:assert/strict';
import {
  agruparBicosAfericao,
  bicosDoCombustivel,
  combustiveisComBicos,
  resumoValorAfericao,
} from '../src/utils/afericaoFluxo';
import type { Bico } from '../src/types';

let passou = 0;
const ok = (nome: string, fn: () => void) => {
  fn();
  passou += 1;
  console.log(`ok - ${nome}`);
};

const bico = (numero: number, produto: string, bomba: string, lado: 'A' | 'B'): Bico =>
  ({ id: `b${numero}`, numero, produto, bomba, lado }) as Bico;

const bicos = [
  bico(10, 'Gasolina Comum', 'Bomba 02', 'B'),
  bico(1, 'Gasolina Comum', 'Bomba 01', 'A'),
  bico(4, 'Gasolina Comum', 'Bomba 01', 'B'),
  bico(9, 'Diesel S10', 'Bomba 02', 'A'),
  bico(3, 'Etanol Hidratado', 'Bomba 01', 'A'),
];

ok('lista combustíveis com bicos', () => {
  assert.deepEqual(combustiveisComBicos(bicos), ['Diesel S10', 'Etanol Hidratado', 'Gasolina Comum']);
});

ok('filtra só bicos do combustível em ordem crescente', () => {
  assert.deepEqual(
    bicosDoCombustivel(bicos, 'Gasolina Comum').map((b) => b.numero),
    [1, 4, 10]
  );
});

ok('agrupa por bomba e lado', () => {
  const grupos = agruparBicosAfericao(bicos, 'Gasolina Comum');
  assert.equal(grupos.length, 3);
  assert.deepEqual(grupos[0].bicos.map((b) => b.numero), [1]);
  assert.equal(grupos[1].lado, 'B');
});

ok('valor total dos 20 litros pelo preço do litro', () => {
  const r = resumoValorAfericao(5.89, 20);
  assert.equal(r.valorTotalNominal, 117.8);
  assert.equal(r.valorTotalAferido, 117.8);
  assert.equal(r.valorDesvio, 0);
});

ok('desvio positivo vale a diferença em reais', () => {
  const r = resumoValorAfericao(6.19, 20.1);
  assert.equal(r.valorTotalNominal, 123.8);
  assert.equal(r.valorDesvio, 0.62);
});

ok('desvio negativo vale a diferença em reais', () => {
  const r = resumoValorAfericao(3.99, 19.9);
  assert.equal(r.valorDesvio, -0.4);
});

console.log(`\n${passou}/6 testes de fluxo de aferição passaram`);
