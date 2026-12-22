/* Parâmetros legais por vigência. É o ÚNICO arquivo a alterar quando a lei mudar.
 * Valores monetários em reais e alíquotas em pontos percentuais, sempre como texto,
 * para não passar por ponto flutuante. Cada vigência vale de `inicio` a `fim` (AAAA-MM). */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.PARAMETROS = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const IRRF_2026 = {
    // Lei nº 11.482/2007, com a redação da Lei nº 15.191/2025. ate: null = sem limite.
    faixas: [
      { ate: '2428.80', aliquota: '0', deduzir: '0' },
      { ate: '2826.65', aliquota: '7.5', deduzir: '182.16' },
      { ate: '3751.05', aliquota: '15', deduzir: '394.16' },
      { ate: '4664.68', aliquota: '22.5', deduzir: '675.49' },
      { ate: null, aliquota: '27.5', deduzir: '908.73' }
    ],
    dependente: '189.59',
    descontoSimplificado: '607.20',
    // Lei nº 9.250/1995, art. 3º-A (Lei nº 15.270/2025)
    reducao: { isentoAte: '5000.00', maximo: '312.89', ate: '7350.00', constante: '978.62', fator: '0.133145' },
    // Lei nº 9.430/1996, art. 67: não se retém imposto igual ou inferior a este valor
    dispensaAte: '10.00'
  };

  const INSS_2026 = {
    teto: '8475.55',          // Portaria Interministerial MPS/MF nº 13/2026
    salarioMinimo: '1621.00',
    segurado: '11',           // Lei nº 8.212/1991, arts. 21 e 30, § 4º; Lei nº 10.666/2003, art. 4º
    patronal: '20'            // Lei nº 8.212/1991, art. 22, III
  };

  return {
    atualizadoEm: '2026-12-22',
    vigencias: [
      {
        inicio: '2026-01', fim: '2026-12',
        inss: INSS_2026,
        irrf: IRRF_2026,
        // Ano de teste: recolhimento dispensado a quem cumpre as obrigações acessórias (LC nº 214/2025, art. 348, § 1º)
        consumo: { cobrado: false },
        provisorios: []
      },
      {
        inicio: '2027-01', fim: '2027-12',
        inss: INSS_2026,
        irrf: IRRF_2026,
        consumo: {
          cobrado: true,
          cbs: '10.4',            // Resolução do Senado nº 61/2026 (10,5%) menos 0,1 p.p. (LC nº 214/2025, art. 347)
          ibsEstadual: '0.05',    // LC nº 214/2025, art. 344
          ibsMunicipal: '0.05',
          reducaoConselho: '30',  // LC nº 214/2025, art. 127
          redutorCompraPublica: '39.7', // Resolução do Senado nº 61/2026, art. 2º
          redutorAlcancaIbs: false,     // A Resolução fixa o redutor "sobre as alíquotas da CBS"
          cbsDestinadaAoEnte: '0'       // LC nº 214/2025, art. 372: até 2028 só o IBS vai para o ente comprador
        },
        provisorios: ['O teto do INSS e o salário mínimo de 2027 ainda não foram publicados. O cálculo usa os valores de 2026.']
      }
    ]
  };
});
