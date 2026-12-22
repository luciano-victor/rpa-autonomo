'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/motor.js');
const P = require('../js/parametros.js');
const R = M.centavos;
const base26 = { competencia: '2026-06', perfilConsumo: 'naoContribuinte' };
const base27 = { competencia: '2027-01' };
const v26 = M.vigencia(P, '2026-01');

test('IRRF: os cinco exemplos publicados pela Receita Federal', () => {
  const e = M.normalizar(base26);
  for (const [bruto, inss, imposto] of [
    ['3036.00', '257.73', '0'], ['4000.00', '373.41', '0'], ['5000.00', '509.60', '0'],
    ['6000.00', '649.60', '382.88'], ['7607.20', '0', '1016.27']
  ]) assert.equal(M.irrf(R(bruto), R(inss), v26, e).valor, R(imposto), bruto);
});

test('IRRF: limites da redução', () => {
  const e = M.normalizar(base26);
  assert.equal(M.irrf(R('5000.00'), 0n, v26, e).reducao, R('312.89'));
  assert.equal(M.irrf(R('7350.01'), 0n, v26, e).reducao, 0n);
});

test('IRRF: escolha entre deduções legais e simplificado', () => {
  assert.equal(M.calcular(R('4000.00'), base26, P).irrf.usaSimplificado, true);                      // 440,00 < 607,20
  assert.equal(M.calcular(R('4000.00'), { ...base26, dependentes: 1 }, P).irrf.usaSimplificado, false); // 629,59 > 607,20
});

test('IRRF: retenção de até R$ 10,00 é dispensada', () => {
  const r = M.calcular(R('5010.00'), base26, P);
  assert.ok(r.irrf.devido > 0n && r.irrf.devido <= R('10.00'));
  assert.equal(r.irrf.valor, 0n);
});

test('INSS: teto, outras fontes e patronal sem teto', () => {
  const r = M.calcular(R('20000.00'), base26, P);
  assert.equal(r.inss.valor, R('932.31'));
  assert.equal(r.patronal, R('4000.00'));
  assert.equal(M.calcular(R('20000.00'), { ...base26, baseInssOutrasFontes: R('8475.55') }, P).inss.valor, 0n);
  assert.equal(M.calcular(R('5000.00'), { ...base26, baseInssOutrasFontes: R('7475.55') }, P).inss.valor, R('110.00'));
});

test('Dois pagamentos do mesmo contratante equivalem a um só', () => {
  const um = M.calcular(R('9000.00'), base26, P);
  const a = M.calcular(R('4000.00'), base26, P);
  const b = M.calcular(R('5000.00'), { ...base26, jaPagoNoMes: R('4000.00') }, P);
  assert.equal(a.inss.valor + b.inss.valor, um.inss.valor);
  assert.equal(a.irrf.valor + b.irrf.valor, um.irrf.valor);
});

test('CBS e IBS: 2026 não é cobrado; 2027 segue as alíquotas efetivas', () => {
  assert.equal(M.calcular(R('10000.00'), { competencia: '2026-12' }, P).consumo.total, 0n);
  const c = (x) => M.calcular(R('10000.00'), { ...base27, ...x }, P).consumo;
  assert.equal(c({ contratante: 'estado' }).total, R('445.98'));      // 10,4 x 0,7 x 0,603 = 4,3898; + 0,07
  assert.equal(c({ contratante: 'estado' }).cbs, R('438.98'));        // art. 372: a CBS fica com a União até 2028
  assert.equal(c({ contratante: 'estado' }).ibsEstadual, R('7.00'));  // o IBS municipal vai para o Estado comprador
  assert.equal(c({ contratante: 'municipio' }).ibsMunicipal, R('7.00'));
  assert.equal(c({ contratante: 'uniao' }).cbs, R('445.98'));
  assert.equal(c({ contratante: 'outro' }).total, R('735.00'));
  assert.equal(c({ contratante: 'outro', perfilConsumo: 'geral' }).total, R('1050.00'));
  assert.equal(c({ perfilConsumo: 'naoContribuinte' }).total, 0n);
});

test('CBS e IBS: o ISS percentual sai da base; a taxa anual não', () => {
  const pct = M.calcular(R('10000.00'), { ...base27, iss: { modo: 'percentual', aliquota: M.taxa('5') } }, P);
  assert.equal(pct.issRetido, R('500.00'));
  assert.equal(pct.consumo.base, R('9500.00'));
  const fixo = M.calcular(R('10000.00'), { ...base27, iss: { modo: 'fixo', anual: R('1200.00'), meses: 12 } }, P);
  assert.equal(fixo.consumo.base, R('10000.00'));
  assert.equal(fixo.provisaoIss, R('100.00'));
});

test('ISS anual: a soma das parcelas cobre a taxa', () => {
  const r = M.calcular(R('10000.00'), { ...base27, iss: { modo: 'fixo', anual: R('1000.00'), meses: 12 } }, P);
  assert.equal(r.provisaoIss, R('83.34'));
});

test('ISS anual entra no líquido antes do cálculo do bruto', () => {
  const comIss = M.brutoParaLiquido(R('10000.00'), { ...base26, iss: { modo: 'fixo', anual: R('1200.00'), meses: 12 } }, P);
  assert.equal(comIss, M.brutoParaLiquido(R('10100.00'), base26, P));
});

test('Líquido para bruto: exato ao centavo e o menor possível', () => {
  const cenarios = [
    base26, { ...base26, dependentes: 3 }, { ...base27, iss: { modo: 'percentual', aliquota: M.taxa('5') } },
    { ...base27, contratante: 'municipio', iss: { modo: 'fixo', anual: R('987.65'), meses: 7 } },
    { ...base26, jaPagoNoMes: R('3000.00') }, { ...base26, baseInssOutrasFontes: R('6000.00'), pensao: R('800.00') }
  ];
  let s = 12345;
  const sorteio = () => (s = (s * 1103515245 + 12345) % 2147483648);
  for (const c of cenarios) for (let i = 0; i < 150; i++) {
    const alvo = BigInt(50000 + (sorteio() % 3000000));
    const b = M.brutoParaLiquido(alvo, c, P);
    assert.equal(M.calcular(b, c, P).liquidoFinal, alvo, `alvo ${alvo}`);
    assert.ok(M.calcular(b - 1n, c, P).liquidoFinal < alvo);
  }
});

// A comparação com a força bruta está em varredura-*.test.js, um arquivo por faixa, para rodar em paralelo.

test('Preço que já inclui CBS e IBS', () => {
  const b = M.brutoDePrecoComConsumo(R('10445.98'), base27, P);
  assert.equal(b, R('10000.00'));
});

test('Honorário por hora: conversão para o mês e de volta', () => {
  assert.equal(M.mensalDeHoras(R('100.00'), 16000n), R('16000.00'));
  assert.equal(M.mensalDeHoras(R('99.99'), 8750n), R('8749.13'));   // 8.749,125 arredonda para cima
  assert.equal(M.porHora(R('16000.00'), 16000n), R('100.00'));
  assert.equal(M.porHora(R('10000.00'), 17600n), R('56.82'));
});

test('Honorário por hora: menor valor da hora que garante o líquido', () => {
  const cenarios = [base26, base27, { ...base26, dependentes: 2, iss: { modo: 'fixo', anual: R('987.65'), meses: 7 } },
    { ...base27, iss: { modo: 'percentual', aliquota: M.taxa('5') } }];
  for (const c of cenarios) for (const horas of [100n, 2000n, 8750n, 16000n, 17600n]) for (const alvo of ['1500.00', '4490.00', '5000.00', '7000.00', '16000.00']) {
    const h = M.brutoHoraParaLiquido(R(alvo), horas, c, P);
    const liquido = (x) => M.calcular(M.mensalDeHoras(x, horas), c, P).liquidoFinal;
    assert.ok(liquido(h) >= R(alvo), `${alvo} em ${horas}`);
    assert.ok(liquido(h - 1n) < R(alvo), `${alvo} em ${horas}: há valor menor`);
  }
});

test('Identidades contábeis', () => {
  const r = M.calcular(R('12345.67'), { ...base27, iss: { modo: 'percentual', aliquota: M.taxa('3') } }, P);
  assert.equal(r.bruto, r.honorarioRecebido + r.inss.valor + r.irrf.valor + r.issRetido);
  assert.equal(r.gastoTotal, r.bruto + r.patronal);
  assert.equal(r.custoContratante, r.gastoTotal + r.consumo.total);
});
