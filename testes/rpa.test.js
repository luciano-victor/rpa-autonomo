'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/motor.js');
const P = require('../js/parametros.js');
const RPA = require('../js/rpa.js');
const R = M.centavos;
const base = {
  pagamento: '2026-12', servico: '2026-12', perfilConsumo: 'geral', contratante: 'outro', dependentes: 0,
  pensao: 0n, baseInssOutrasFontes: 0n, jaPagoNoMes: 0n, teto: null, issAliquota: null, precoComConsumo: false
};
const recibo = (valor, x) => RPA.calcularRecibo({ ...base, valor: R(valor), ...x }, P);

test('CPF', () => {
  assert.ok(RPA.cpfValido('529.982.247-25'));
  for (const s of ['529.982.247-24', '111.111.111-11', '529.982.247', '']) assert.ok(!RPA.cpfValido(s), s);
});

test('CNPJ numérico e alfanumérico', () => {
  assert.ok(RPA.cnpjValido('00.000.000/0001-91'));       // Banco do Brasil
  assert.ok(RPA.cnpjValido('12.ABC.345/01DE-35'));       // exemplo publicado pela Receita Federal
  assert.ok(RPA.cnpjValido('12.abc.345/01de-35'));
  for (const s of ['00.000.000/0001-92', '12.ABC.345/01DE-36', '00.000.000/0000-00', '12.ABC.345/01DE-3A', '']) assert.ok(!RPA.cnpjValido(s), s);
});

test('NIT', () => {
  assert.ok(RPA.nitValido('170.33259.50-4'));
  for (const s of ['170.33259.50-5', '000.00000.00-0', '120']) assert.ok(!RPA.nitValido(s), s);
});

test('Máscaras em digitação parcial e completa', () => {
  assert.equal(RPA.mascaras.cpf('5299'), '529.9');
  assert.equal(RPA.mascaras.cpf('529982247259999'), '529.982.247-25');
  assert.equal(RPA.mascaras.cnpj('12abc34501de35'), '12.ABC.345/01DE-35');
  assert.equal(RPA.mascaras.nit('17033259504'), '170.33259.50-4');
  assert.equal(RPA.mascaras.mes('122026'), '12/2026');
  assert.equal(RPA.lerMes('12/2026'), '2026-12');
  assert.equal(RPA.lerMes('13/2026'), null);
  assert.equal(RPA.lerMes('1/2026'), null);
});

test('Valor por extenso', () => {
  for (const [v, t] of [
    ['0.01', 'um centavo'], ['1.00', 'um real'], ['1.01', 'um real e um centavo'], ['16.00', 'dezesseis reais'],
    ['100.00', 'cem reais'], ['101.50', 'cento e um reais e cinquenta centavos'], ['1000.00', 'mil reais'],
    ['1100.00', 'mil e cem reais'], ['1001.00', 'mil e um reais'], ['2345.67', 'dois mil trezentos e quarenta e cinco reais e sessenta e sete centavos'],
    ['4450.00', 'quatro mil quatrocentos e cinquenta reais'], ['21000.00', 'vinte e um mil reais'],
    ['1000000.00', 'um milhão de reais'], ['1000001.00', 'um milhão e um reais'], ['2500000.00', 'dois milhões e quinhentos mil reais']
  ]) assert.equal(RPA.extenso(R(v)), t);
});

test('Nota fiscal: quem precisa e quando', () => {
  assert.equal(RPA.situacaoNota('2026-12', 'conselho'), 'antes');
  assert.equal(RPA.situacaoNota('2027-01', 'conselho'), 'obrigatoria');
  assert.equal(RPA.situacaoNota('2027-01', 'geral'), 'obrigatoria');
  assert.equal(RPA.situacaoNota('2027-01', 'naoContribuinte'), 'dispensada');
  assert.equal(RPA.situacaoNota('2028-12', 'naoContribuinte'), 'dispensada');
  assert.equal(RPA.situacaoNota('2029-01', 'naoContribuinte'), 'conferir');
});

test('IRRF: valores que o modelo antigo retinha a mais', () => {
  for (const [bruto, inss, irrf] of [['3000.00', '330.00', '0'], ['5000.00', '550.00', '0'], ['6000.00', '660.00', '380.02'], ['10000.00', '932.31', '1584.88']]) {
    const r = recibo(bruto);
    assert.equal(r.inss.valor, R(inss), bruto);
    assert.equal(r.irrf.valor, R(irrf), bruto);
    assert.equal(r.recebido, R(bruto) - R(inss) - R(irrf));
  }
});

test('CBS e IBS seguem o mês do serviço, não o do pagamento', () => {
  assert.equal(recibo('10000.00', { pagamento: '2027-01', servico: '2026-12' }).consumo.total, 0n);
  assert.equal(recibo('10000.00', { pagamento: '2027-01', servico: '2027-01' }).consumo.total, R('1050.00'));
  assert.equal(recibo('10000.00', { pagamento: '2026-01', servico: '2025-12' }).consumo.total, 0n);
  assert.equal(recibo('10000.00', { pagamento: '2027-01', servico: '2027-01', perfilConsumo: 'naoContribuinte' }).consumo.total, 0n);
});

test('CBS e IBS não alteram INSS nem IRRF e entram no valor recebido', () => {
  const a = recibo('10000.00', { pagamento: '2027-01' });
  const b = recibo('10000.00', { pagamento: '2027-01', servico: '2027-01', perfilConsumo: 'conselho' });
  assert.equal(b.inss.valor, a.inss.valor);
  assert.equal(b.irrf.valor, a.irrf.valor);
  assert.equal(b.recebido - a.recebido, R('735.00'));
});

test('Preço que já inclui CBS e IBS', () => {
  const x = { pagamento: '2027-01', servico: '2027-01', precoComConsumo: true };
  assert.equal(recibo('11050.00', x).bruto, R('10000.00'));
  assert.equal(recibo('11050.00', { ...x, servico: '2026-12' }).bruto, R('11050.00')); // em 2026 nada é cobrado
});

test('Adições menos descontos dão o valor recebido', () => {
  const r = recibo('12345.67', { pagamento: '2027-03', servico: '2027-03', issAliquota: M.taxa('3'), dependentes: 2, jaPagoNoMes: R('1500.00') });
  assert.equal(r.recebido, r.bruto + r.consumo.total - r.inss.valor - r.irrf.valor - r.issRetido);
});

test('Mês sem parâmetros é recusado', () => {
  assert.throws(() => recibo('1000.00', { pagamento: '2025-12', servico: '2025-12' }));
  assert.throws(() => recibo('1000.00', { pagamento: '2028-01', servico: '2028-01' }));
});
