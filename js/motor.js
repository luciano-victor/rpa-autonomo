/* Motor de cálculo. Sem DOM e sem dependências: roda no navegador e no Node.
 * Todo valor monetário é um BigInt em centavos; alíquotas são frações exatas.
 * Cada tributo é arredondado uma única vez, ao centavo. */
(function (raiz, fabrica) {
  if (typeof module === 'object' && module.exports) module.exports = fabrica();
  else raiz.Motor = fabrica();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const E8 = 100000000n;
  const min = (a, b) => (a < b ? a : b);
  const max = (a, b) => (a > b ? a : b);
  const pos = (a) => (a > 0n ? a : 0n);

  /** Texto decimal com ponto -> inteiro escalado por 10^casas, sem perda. */
  function escalar(texto, casas) {
    const m = /^(\d+)(?:\.(\d+))?$/.exec(String(texto));
    if (!m || (m[2] || '').length > casas) throw new Error('Número inválido: ' + texto);
    return BigInt(m[1] + (m[2] || '').padEnd(casas, '0'));
  }
  const centavos = (t) => escalar(t, 2);
  const taxa = (t) => escalar(t, 6); // pontos percentuais x 10^6; valor * taxa / 10^8

  function dividirMeioAcima(n, d) { return (2n * n + d) / (2n * d); }
  function dividirMeioPar(n, d) {
    const q = n / d, r2 = 2n * (n % d);
    return r2 > d || (r2 === d && q % 2n === 1n) ? q + 1n : q;
  }
  const percentual = (valor, tx) => dividirMeioAcima(valor * tx, E8);

  function vigencia(parametros, competencia) {
    const v = parametros.vigencias.find((x) => x.inicio <= competencia && competencia <= x.fim);
    if (!v) throw new Error('Não há parâmetros para a competência ' + competencia);
    return v;
  }

  /* ---------- INSS ---------- */
  function inssSegurado(remuneracao, v, e) {
    const teto = e.teto != null ? e.teto : centavos(v.inss.teto);
    const base = min(remuneracao, pos(teto - e.baseInssOutrasFontes));
    return { base, valor: percentual(base, taxa(v.inss.segurado)) };
  }

  /* ---------- IRRF ---------- */
  function irrf(rendimento, inss, v, e) {
    const p = v.irrf, r = p.reducao;
    const deducoesLegais = inss + BigInt(e.dependentes) * centavos(p.dependente) + e.pensao;
    const simplificado = centavos(p.descontoSimplificado);
    const usaSimplificado = simplificado > deducoesLegais;
    const deducao = usaSimplificado ? simplificado : deducoesLegais;
    const base = pos(rendimento - deducao);
    const faixa = p.faixas.find((f) => f.ate === null || base <= centavos(f.ate));
    const tabela = pos(dividirMeioAcima(base * taxa(faixa.aliquota) - centavos(faixa.deduzir) * E8, E8));

    let reducao = 0n;
    if (rendimento <= centavos(r.isentoAte)) reducao = min(tabela, centavos(r.maximo));
    else if (rendimento <= centavos(r.ate)) {
      const fator = escalar(r.fator, 6);
      reducao = min(tabela, pos(dividirMeioAcima(centavos(r.constante) * 1000000n - rendimento * fator, 1000000n)));
    }
    const devido = tabela - reducao;
    const dispensado = devido > 0n && devido <= centavos(p.dispensaAte);
    return { deducoesLegais, deducao, usaSimplificado, base, faixa, tabela, reducao, devido, dispensado, valor: dispensado ? 0n : devido };
  }

  /* ---------- CBS e IBS ---------- */
  /** Alíquotas efetivas em pontos percentuais x 10^4, arredondadas a 4 casas (meio para o par),
   *  como na calculadora oficial da Receita Federal. */
  function aliquotasConsumo(v, e) {
    const c = v.consumo;
    if (!c.cobrado || e.perfilConsumo === 'naoContribuinte') return null;
    const publico = e.contratante !== 'outro';
    const reducao = e.perfilConsumo === 'conselho' ? taxa(c.reducaoConselho) : 0n;
    const efetiva = (nominal, comRedutor) => {
      const redutor = comRedutor ? taxa(c.redutorCompraPublica) : 0n;
      return dividirMeioPar(taxa(nominal) * (E8 - reducao) * (E8 - redutor), E8 * E8 * 100n);
    };
    const cbs = efetiva(c.cbs, publico);
    const uf = efetiva(c.ibsEstadual, publico && c.redutorAlcancaIbs);
    const mun = efetiva(c.ibsMunicipal, publico && c.redutorAlcancaIbs);
    const total = cbs + uf + mun;
    // LC nº 214/2025, arts. 372 e 473: na compra pública, o IBS vai para o ente comprador e a
    // CBS acompanha na proporção da transição. O total não se altera.
    const cbsCedida = dividirMeioPar(cbs * taxa(c.cbsDestinadaAoEnte), E8);
    const destino = {
      uniao: [total, 0n, 0n],
      estado: [cbs - cbsCedida, uf + mun + cbsCedida, 0n],
      municipio: [cbs - cbsCedida, 0n, uf + mun + cbsCedida],
      outro: [cbs, uf, mun]
    }[e.contratante];
    return { cbs: destino[0], ibsEstadual: destino[1], ibsMunicipal: destino[2], total };
  }

  function consumo(base, v, e) {
    const a = aliquotasConsumo(v, e);
    const zero = { base, aliquotas: null, cbs: 0n, ibsEstadual: 0n, ibsMunicipal: 0n, total: 0n };
    if (!a) return zero;
    const valor = (al) => dividirMeioPar(base * al, 1000000n);
    const r = { base, aliquotas: a, cbs: valor(a.cbs), ibsEstadual: valor(a.ibsEstadual), ibsMunicipal: valor(a.ibsMunicipal) };
    r.total = r.cbs + r.ibsEstadual + r.ibsMunicipal;
    return r;
  }

  /* ---------- Entrada ---------- */
  function normalizar(entrada) {
    const e = Object.assign({
      dependentes: 0, pensao: 0n, baseInssOutrasFontes: 0n, jaPagoNoMes: 0n, teto: null,
      iss: { modo: 'nenhum' }, contratante: 'estado', perfilConsumo: 'conselho'
    }, entrada);
    if (!Number.isInteger(e.dependentes) || e.dependentes < 0) throw new Error('Número de dependentes inválido');
    if (!['uniao', 'estado', 'municipio', 'outro'].includes(e.contratante)) throw new Error('Contratante inválido');
    if (!['conselho', 'geral', 'naoContribuinte'].includes(e.perfilConsumo)) throw new Error('Perfil de CBS e IBS inválido');
    if (e.iss.modo === 'fixo' && (!Number.isInteger(e.iss.meses) || e.iss.meses < 1)) throw new Error('Número de meses inválido');
    return e;
  }

  /** Parcela mensal da taxa anual, arredondada para cima para que a soma cubra a taxa. */
  function provisaoIss(e) {
    if (e.iss.modo !== 'fixo') return 0n;
    const m = BigInt(e.iss.meses);
    return (e.iss.anual + m - 1n) / m;
  }

  /* ---------- Do bruto ao líquido ---------- */
  function calcular(bruto, entrada, parametros) {
    const e = normalizar(entrada);
    const v = vigencia(parametros, e.competencia);

    // Lei nº 7.713/1988, art. 7º, § 1º: pagamentos do mesmo contratante no mês são somados
    const antes = inssSegurado(e.jaPagoNoMes, v, e);
    const total = inssSegurado(e.jaPagoNoMes + bruto, v, e);
    const irAntes = irrf(e.jaPagoNoMes, antes.valor, v, e);
    const irTotal = irrf(e.jaPagoNoMes + bruto, total.valor, v, e);
    const inss = total.valor - antes.valor;
    const ir = pos(irTotal.valor - irAntes.valor);

    const issRetido = e.iss.modo === 'percentual' ? percentual(bruto, e.iss.aliquota) : 0n;
    const provisao = provisaoIss(e);
    const cons = consumo(bruto - issRetido, v, e);
    const patronal = percentual(bruto, taxa(v.inss.patronal));
    const descontos = inss + ir + issRetido;
    const honorarioRecebido = bruto - descontos;

    return {
      bruto, vigencia: v,
      inss: { valor: inss, base: total.base - antes.base, noTeto: total.base < e.jaPagoNoMes + bruto },
      irrf: Object.assign({}, irTotal, { rendimento: e.jaPagoNoMes + bruto, inssDeduzido: total.valor, retidoAntes: irAntes.valor, valor: ir }),
      issRetido, provisaoIss: provisao, descontos,
      honorarioRecebido,                                   // o que sobra do bruto após as retenções
      liquidoFinal: honorarioRecebido - provisao,          // livre, já separada a parcela do ISS anual
      consumo: cons,
      deposito: honorarioRecebido + cons.total,            // CBS/IBS transitam pela conta e são recolhidos pelo consultor
      patronal,
      gastoTotal: bruto + patronal,                        // honorário mais INSS patronal, sem CBS e IBS
      custoContratante: bruto + cons.total + patronal,
      abaixoDoMinimo: e.baseInssOutrasFontes + e.jaPagoNoMes + bruto < centavos(v.inss.salarioMinimo)
    };
  }

  /* ---------- Do líquido ao bruto ---------- */
  /** Menor bruto cujo líquido final é igual ao desejado. */
  function brutoParaLiquido(liquido, entrada, parametros) {
    const e = normalizar(entrada);
    if (liquido <= 0n) throw new Error('Informe um líquido maior que zero');
    const f = (b) => calcular(b, e, parametros).liquidoFinal;

    // O líquido não cresce de forma estrita: arredondar cada tributo ao centavo o faz oscilar um
    // ou dois centavos, e a dispensa de retenção até R$ 10,00 o faz cair uma vez, ao ser superada.
    // A busca binária ignora a dispensa e chega à vizinhança; a varredura para trás encontra o
    // primeiro bruto que atende. Fora da faixa da dispensa, a oscilação cabe em poucos centavos.
    const semDispensa = {
      vigencias: parametros.vigencias.map((x) => Object.assign({}, x, { irrf: Object.assign({}, x.irrf, { dispensaAte: '0' }) }))
    };
    const g = (b) => calcular(b, e, semDispensa).liquidoFinal;
    let lo = 0n, hi = liquido + provisaoIss(e) + 100000n;
    while (g(hi) < liquido) hi *= 2n;
    while (lo < hi) { const m = (lo + hi) / 2n; if (g(m) >= liquido) hi = m; else lo = m + 1n; }
    const devido = (b) => calcular(b, e, parametros).irrf.devido;
    const limite = centavos(vigencia(parametros, e.competencia).irrf.dispensaAte);
    const pertoDaDispensa = devido(lo) > 0n && devido(max(1n, lo - 3000n)) <= limite;
    const inicio = max(1n, lo - (pertoDaDispensa ? 3000n : 50n));
    for (let b = inicio; b < lo; b++) if (f(b) >= liquido) return b;
    return lo;
  }

  /** Bruto contido em um preço que já inclui CBS e IBS. */
  function brutoDePrecoComConsumo(preco, entrada, parametros) {
    let lo = 0n, hi = preco;
    const f = (b) => b + calcular(b, entrada, parametros).consumo.total;
    while (lo < hi) { const m = (lo + hi + 1n) / 2n; if (f(m) <= preco) lo = m; else hi = m - 1n; }
    return lo;
  }

  /* ---------- Honorário por hora ---------- */
  /* As horas do mês vêm em centésimos: 87,5 horas = 8750n. */
  const mensalDeHoras = (valorHora, horas) => dividirMeioAcima(valorHora * horas, 100n);
  const porHora = (valorMensal, horas) => dividirMeioAcima(valorMensal * 100n, horas);

  /** Menor valor bruto por hora, em centavos inteiros, que garante o líquido mensal desejado.
   *  O contrato fixa o valor da hora, então o bruto do mês tem de ser hora x quantidade. */
  function brutoHoraParaLiquido(liquido, horas, entrada, parametros) {
    if (horas <= 0n) throw new Error('Informe as horas do mês');
    const b = brutoParaLiquido(liquido, entrada, parametros);
    let h = max(1n, b * 100n / horas);
    while (calcular(mensalDeHoras(h, horas), entrada, parametros).liquidoFinal < liquido) h++;
    return h;
  }

  return { escalar, centavos, taxa, vigencia, irrf, normalizar, calcular, brutoParaLiquido, brutoDePrecoComConsumo, mensalDeHoras, porHora, brutoHoraParaLiquido };
});
