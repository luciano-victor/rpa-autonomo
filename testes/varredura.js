/* Compara a busca do bruto com a força bruta, centavo a centavo, em uma faixa crítica.
 * `parte` de `partes` divide os mesmos alvos entre arquivos, que o Node roda em paralelo. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/motor.js');
const P = require('../js/parametros.js');
const R = M.centavos;
const base26 = { competencia: '2026-06', perfilConsumo: 'naoContribuinte' };

module.exports = (nome, de, ate, passo, parte = 1, partes = 1) => test(`Líquido para bruto confere com a força bruta: ${nome} (${parte}/${partes})`, () => {
  const primeiro = new Map();
  for (let b = R(de); b <= R(ate); b++) {
    const l = M.calcular(b, base26, P).liquidoFinal;
    if (!primeiro.has(l)) primeiro.set(l, b);
  }
  const margem = M.calcular(R(de), base26, P).liquidoFinal + 20n; // evita alvos cujo mínimo está antes da faixa
  let n = 0, alvo = 0;
  for (const [l, b] of primeiro) if (l >= margem && n++ % passo === 0 && alvo++ % partes === parte - 1) assert.equal(M.brutoParaLiquido(l, base26, P), b);
  assert.ok(n > 1000);
});
