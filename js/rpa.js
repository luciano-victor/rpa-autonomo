/* Regras próprias do recibo: documentos, valor por extenso, nota fiscal e montagem do cálculo.
 * Sem DOM. Os tributos vêm de motor.js e parametros.js, idênticos aos da calculadora. */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica(require('./motor.js'));
  else raiz.RPA = fabrica(raiz.Motor);
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';

  /* Decreto nº 12.955/2026, art. 115, § 3º: pessoa física contribuinte emite nota a partir de 2027.
   * Ato Conjunto RFB/CGIBS nº 6/2026: nanoempreendedor dispensado até o fim de 2028. */
  const NOTA = { obrigatoriaDesde: '2027-01', dispensaNanoAte: '2028-12' };

  /* ---------- Documentos ---------- */
  const digitos = (s) => String(s).replace(/\D/g, '');
  const repetido = (s) => /^(.)\1*$/.test(s);
  /** Dígito verificador por módulo 11. Letras valem o código ASCII menos 48 (CNPJ alfanumérico). */
  function dv(texto, pesos) {
    const soma = pesos.reduce((s, p, i) => s + (texto.charCodeAt(i) - 48) * p, 0);
    return soma % 11 < 2 ? 0 : 11 - (soma % 11);
  }
  const PESOS_CNPJ = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  function cpfValido(s) {
    const d = digitos(s);
    if (d.length !== 11 || repetido(d)) return false;
    return dv(d, [10, 9, 8, 7, 6, 5, 4, 3, 2]) === +d[9] && dv(d, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) === +d[10];
  }
  const limparCnpj = (s) => String(s).toUpperCase().replace(/[^0-9A-Z]/g, '');
  function cnpjValido(s) {
    const c = limparCnpj(s);
    if (!/^[0-9A-Z]{12}\d{2}$/.test(c) || repetido(c)) return false;
    return dv(c, PESOS_CNPJ.slice(1)) === +c[12] && dv(c, PESOS_CNPJ) === +c[13];
  }
  /** NIT, PIS, Pasep e NIS têm o mesmo dígito verificador. */
  function nitValido(s) {
    const d = digitos(s);
    return d.length === 11 && !repetido(d) && dv(d, [3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) === +d[10];
  }

  /* ---------- Máscaras ---------- */
  /** Encaixa os caracteres no molde, parando quando eles acabam. */
  function encaixar(texto, molde) {
    let r = '', i = 0;
    for (const m of molde) {
      if (i >= texto.length) break;
      r += m === '#' ? texto[i++] : m;
    }
    return r;
  }
  const mascaras = {
    cpf: (s) => encaixar(digitos(s), '###.###.###-##'),
    cnpj: (s) => encaixar(limparCnpj(s), '##.###.###/####-##'),
    nit: (s) => encaixar(digitos(s), '###.#####.##-#'),
    mes: (s) => encaixar(digitos(s), '##/####')
  };
  /** "12/2026" -> "2026-12"; null se incompleto ou inexistente. */
  function lerMes(s) {
    const m = /^(0[1-9]|1[0-2])\/(\d{4})$/.exec(s);
    return m ? m[2] + '-' + m[1] : null;
  }

  /* ---------- Valor por extenso ---------- */
  const ATE19 = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
  const DEZENAS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
  const CENTENAS = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
  function ate999(n) {
    if (n === 100) return 'cem';
    const r = n % 100, p = [CENTENAS[Math.floor(n / 100)]];
    if (r < 20) p.push(ATE19[r]); else p.push(DEZENAS[Math.floor(r / 10)], ATE19[r % 10]);
    return p.filter(Boolean).join(' e ');
  }
  function inteiroPorExtenso(n) {
    const grupos = [[1000000000, 'bilhão', 'bilhões'], [1000000, 'milhão', 'milhões'], [1000, 'mil', 'mil'], [1, '', '']];
    const partes = [];
    let resto = n;
    for (const [tamanho, um, varios] of grupos) {
      const g = Math.floor(resto / tamanho);
      resto %= tamanho;
      if (g) partes.push({ g, texto: tamanho === 1000 && g === 1 ? 'mil' : (ate999(g) + ' ' + (g === 1 ? um : varios)).trim() });
    }
    return partes.reduce((t, p, i) => {
      if (!i) return p.texto;
      const comE = i === partes.length - 1 && (p.g < 100 || p.g % 100 === 0);
      return t + (comE ? ' e ' : ' ') + p.texto;
    }, '');
  }
  function extenso(centavos) {
    const reais = Number(centavos / 100n), cent = Number(centavos % 100n), p = [];
    if (reais) p.push(inteiroPorExtenso(reais) + (reais >= 1000000 && reais % 1000000 === 0 ? ' de' : '') + (reais === 1 ? ' real' : ' reais'));
    if (cent) p.push(ate999(cent) + (cent === 1 ? ' centavo' : ' centavos'));
    return p.join(' e ') || 'zero real';
  }

  /* ---------- Nota fiscal ---------- */
  /** 'antes': a obrigação federal ainda não vale; 'obrigatoria'; 'dispensada'; 'conferir': dispensa vencida. */
  function situacaoNota(servico, perfilConsumo) {
    if (servico < NOTA.obrigatoriaDesde) return 'antes';
    if (perfilConsumo !== 'naoContribuinte') return 'obrigatoria';
    return servico <= NOTA.dispensaNanoAte ? 'dispensada' : 'conferir';
  }

  /* ---------- Cálculo do recibo ---------- */
  /** INSS e IRRF seguem o mês do pagamento; CBS, IBS e nota fiscal seguem o mês do serviço.
   *  `valor` é o honorário bruto ou, com `precoComConsumo`, o preço que já inclui CBS e IBS. */
  function calcularRecibo(d, parametros) {
    const comum = {
      contratante: d.contratante, dependentes: d.dependentes, pensao: d.pensao, teto: d.teto,
      baseInssOutrasFontes: d.baseInssOutrasFontes, jaPagoNoMes: d.jaPagoNoMes,
      iss: d.issAliquota == null ? { modo: 'nenhum' } : { modo: 'percentual', aliquota: d.issAliquota }
    };
    const doPagamento = Object.assign({}, comum, { competencia: d.pagamento, perfilConsumo: 'naoContribuinte' });
    const doServico = Object.assign({}, comum, { competencia: d.servico, perfilConsumo: d.perfilConsumo });
    // Serviço anterior à primeira vigência conhecida é anterior à CBS e ao IBS.
    const temConsumo = d.servico >= parametros.vigencias[0].inicio;
    const bruto = temConsumo && d.precoComConsumo ? M.brutoDePrecoComConsumo(d.valor, doServico, parametros) : d.valor;
    const r = M.calcular(bruto, doPagamento, parametros);
    const consumo = temConsumo ? M.calcular(bruto, doServico, parametros).consumo : r.consumo;
    return Object.assign({}, r, {
      consumo,
      recebido: r.honorarioRecebido + consumo.total,
      nota: situacaoNota(d.servico, d.perfilConsumo)
    });
  }

  return { NOTA, cpfValido, cnpjValido, nitValido, mascaras, lerMes, extenso, situacaoNota, calcularRecibo };
});
