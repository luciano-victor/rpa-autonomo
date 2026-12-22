/* Interface: lê os campos, chama o cálculo e preenche o recibo. Nenhuma regra tributária fica aqui. */
(function () {
  'use strict';
  const P = window.PARAMETROS, M = window.Motor, RPA = window.RPA;
  const $ = (id) => document.getElementById(id);
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const CAMARA = 'https://www2.camara.leg.br/legin/fed/';
  const LEIS = [
    ['Comprovante ao autônomo', 'Decreto nº 3.048/1999, art. 216, XII: quem paga deve fornecer comprovante com a remuneração, o desconto e o número de inscrição no INSS.', CAMARA + 'decret/1999/decreto-3048-6-maio-1999-368532-normaatualizada-pe.html'],
    ['INSS', 'Lei nº 8.212/1991, arts. 21, 28 e 30, § 4º, e Lei nº 10.666/2003, art. 4º: 11% retidos por quem paga, até o teto.', CAMARA + 'lei/2003/lei-10666-8-maio-2003-496649-normaatualizada-pl.html'],
    ['Imposto de renda na fonte', 'Lei nº 7.713/1988, art. 7º, e Lei nº 9.250/1995, arts. 3º-A e 4º: tabela progressiva, deduções, desconto simplificado e a redução criada pela Lei nº 15.270/2025.', 'https://www.gov.br/receitafederal/pt-br/assuntos/meu-imposto-de-renda/tabelas/2026'],
    ['Dispensa de retenção', 'Lei nº 9.430/1996, art. 67: não se retém imposto de renda de até R$ 10,00.', CAMARA + 'lei/1996/lei-9430-27-dezembro-1996-367738-normaatualizada-pl.html'],
    ['ISS', 'Lei Complementar nº 116/2003, arts. 6º a 8º-A: alíquota entre 2% e 5%, retida quando a lei do município determina.', CAMARA + 'leicom/2003/leicomplementar-116-31-julho-2003-492028-normaatualizada-pl.html'],
    ['Nota fiscal a partir de 2027', 'Lei Complementar nº 214/2025, arts. 21 e 60, e Decreto nº 12.955/2026, arts. 105, 112 e 115: a pessoa física contribuinte de CBS e IBS se inscreve no CNPJ e emite nota.', CAMARA + 'decret/2026/decreto-12955-29-abril-2026-799019-normaatualizada-pe.html'],
    ['Dispensa do nanoempreendedor', 'Ato Conjunto RFB/CGIBS nº 6/2026: sem CNPJ e sem nota até 31 de dezembro de 2028.', 'https://cgibs.gov.br/upload/arquivos/202608/28193542-ade-rfb-cgibs-n-6-28-8-2026-com-paragrafo-unico-assinado.pdf']
  ];
  const PERFIL = {
    conselho: 'Administradores, advogados, arquitetos, contadores, economistas, engenheiros, estatísticos e outras da lista do art. 127 da Lei Complementar nº 214/2025.',
    geral: 'Quem presta serviço de forma habitual ou profissional e não se enquadra nas outras duas opções.',
    naoContribuinte: 'Receita anual inferior a R$ 55 mil em 2027, atividade permitida ao MEI e sem ser MEI. Quem optou por pagar CBS e IBS não entra aqui.'
  };
  const NOTA = {
    antes: 'Serviço anterior a 2027: a obrigação federal ainda não vale para pessoa física. Informe a nota se o município exigir.',
    obrigatoria: 'Nota fiscal obrigatória. O prestador precisa de CNPJ de pessoa física e deve emitir a NFS-e. O recibo não a substitui.',
    dispensada: 'Nota fiscal e CNPJ dispensados na esfera federal até 31 de dezembro de 2028. Informe a nota se o município exigir.',
    conferir: 'A dispensa federal conhecida terminou em 31 de dezembro de 2028. Confira a regra atual.'
  };

  /* ---------- Formatação ---------- */
  const milhar = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const numero = (c) => { const s = String(c).padStart(3, '0'); return milhar(s.slice(0, -2)) + ',' + s.slice(-2); };
  const reais = (c) => 'R$\u00a0' + numero(c);
  const pct = (t) => String(t).replace('.', ',') + '%';
  const texto = (id) => $(id).value.trim().replace(/\s+/g, ' ');
  const lerMoeda = (id) => BigInt($(id).value.replace(/\D/g, '') || '0');
  const dataLonga = (iso) => { const [a, m, d] = iso.split('-').map(Number); return (d === 1 ? '1º' : d) + ' de ' + MESES[m - 1] + ' de ' + a; };
  const cel = (tag, t, filhos) => { const x = document.createElement(tag); if (t != null) x.textContent = t; (filhos || []).forEach((f) => x.append(f)); return x; };
  const vigente = (mes) => P.vigencias.find((v) => v.inicio <= mes && mes <= v.fim);

  /* ---------- Leitura ---------- */
  function ler() {
    const dep = parseInt($('dependentes').value, 10);
    return {
      valor: lerMoeda('valor'), pagamento: $('pagamento').value.slice(0, 7), servico: RPA.lerMes($('servico').value),
      perfilConsumo: $('perfilConsumo').value, contratante: $('contratante').value,
      dependentes: Number.isNaN(dep) ? 0 : Math.min(20, Math.max(0, dep)), pensao: lerMoeda('pensao'),
      baseInssOutrasFontes: lerMoeda('outrasFontes'), jaPagoNoMes: lerMoeda('jaPago'), teto: lerMoeda('teto') || null,
      issAliquota: $('issSim').checked ? lerMoeda('issAliquota') * 10000n : null,
      precoComConsumo: !$('linhaPreco').hidden && $('precoComConsumo').checked
    };
  }

  /** Motivo que impede o cálculo, ou null. */
  function impedimento(d) {
    const ultima = P.vigencias[P.vigencias.length - 1].fim;
    if (!d.valor) return 'Informe o valor bruto para ver o cálculo.';
    if (!d.pagamento) return 'Informe a data do pagamento.';
    if (!vigente(d.pagamento)) return 'Não há tabela de INSS e de imposto de renda cadastrada para a data do pagamento. O recibo aceita pagamentos de ' + P.vigencias[0].inicio.slice(0, 4) + ' a ' + ultima.slice(0, 4) + '.';
    if (!d.servico) return 'Informe o mês do serviço no formato mm/aaaa.';
    if (d.servico > ultima) return 'Não há regra de CBS e IBS cadastrada para o mês do serviço.';
    if (d.valor > 100000000000n) return 'O valor informado é alto demais. Confira os dígitos.';
    if (d.issAliquota !== null && (d.issAliquota < 2000000n || d.issAliquota > 5000000n)) return 'A alíquota de ISS fica entre 2% e 5%. Confira o valor informado.';
    return null;
  }

  /* ---------- Documentos ---------- */
  const DOCUMENTOS = { cnpj: [RPA.cnpjValido, 18, 'CNPJ'], cpf: [RPA.cpfValido, 14, 'CPF'], nit: [RPA.nitValido, 14, 'NIT'], cnpjPrestador: [RPA.cnpjValido, 18, 'CNPJ'] };
  /** Mostra o erro quando o número está completo, ou incompleto depois de sair do campo. */
  function conferirDocumentos() {
    for (const [id, [valido, tamanho, nome]] of Object.entries(DOCUMENTOS)) {
      const c = $(id), incompleto = c.value.length < tamanho;
      const errado = c.value !== '' && !valido(c.value) && !(incompleto && document.activeElement === c);
      $('erro-' + id).hidden = !errado;
      $('erro-' + id).textContent = incompleto ? nome + ' incompleto.' : nome + ' inválido. Confira os números.';
      c.setAttribute('aria-invalid', errado); c.setAttribute('aria-describedby', 'erro-' + id);
    }
  }

  /* ---------- Desenho ---------- */
  function notaIrrf(r, d) {
    const i = r.irrf, p = [];
    p.push('Imposto de renda: base de ' + reais(i.base) + (i.usaSimplificado ? ', com o desconto simplificado de ' : ', após deduções de ') + reais(i.deducao) + '.');
    if (i.reducao > 0n) p.push('Redução da Lei nº 15.270/2025: ' + reais(i.reducao) + '.');
    if (i.dispensado) p.push('Retenção dispensada, por não passar de R$ 10,00.');
    if (d.jaPagoNoMes > 0n) p.push('Cálculo sobre a soma do mês, menos ' + reais(i.retidoAntes) + ' já retidos.');
    return p.join(' ');
  }

  function lancamentos(r, d) {
    const v = r.vigencia, linha = (cod, nome, nota, mais, menos) => {
      const n = cel('td', nome); if (nota) n.append(cel('small', nota));
      return cel('tr', null, [cel('td', cod), n, cel('td', mais == null ? '' : numero(mais)), cel('td', menos == null ? '' : numero(menos))]);
    };
    return [
      linha('002', 'Remuneração de autônomo', '', r.bruto),
      r.consumo.total > 0n && linha('', 'CBS e IBS destacados na nota fiscal', 'A recolher pelo prestador', r.consumo.total),
      linha('013', 'INSS', pct(v.inss.segurado) + ' sobre ' + reais(r.inss.base) + (r.inss.noTeto ? ', limitado ao teto' : ''), null, r.inss.valor),
      linha('014', 'Imposto de renda retido na fonte', '', null, r.irrf.valor),
      d.issAliquota !== null && linha('', 'ISS retido', pct((Number(d.issAliquota) / 1e6).toFixed(2)) + ' sobre a remuneração', null, r.issRetido)
    ].filter(Boolean);
  }

  function desenharValores(r, d) {
    $('principal').textContent = reais(r.recebido);
    const trio = [
      ['Valor bruto', d.precoComConsumo ? 'Sem CBS e IBS' : '', r.bruto],
      ['INSS retido', r.inss.noTeto ? 'Limitado ao teto' : '', r.inss.valor],
      ['Imposto de renda retido', '', r.irrf.valor],
      d.issAliquota !== null && ['ISS retido', '', r.issRetido],
      r.consumo.total > 0n && ['CBS e IBS da nota', 'Entram no pagamento, e o prestador recolhe', r.consumo.total],
      ['INSS patronal', pct(r.vigencia.inss.patronal) + ', custo de quem paga, fora do recibo', r.patronal]
    ].filter(Boolean);
    $('trio').replaceChildren(...trio.map(([t, s, x]) => cel('div', null, [cel('dt', t, s ? [cel('small', s)] : []), cel('dd', reais(x))])));
    $('notaIrrf').textContent = notaIrrf(r, d);
    $('r-lancamentos').replaceChildren(...lancamentos(r, d));
    $('r-liquido').textContent = reais(r.recebido);
    $('r-bases').textContent = 'Base do INSS: ' + reais(r.inss.base) + '. Base do imposto de renda' + (d.jaPagoNoMes > 0n ? ', somados os pagamentos do mês' : '') + ': ' + reais(r.irrf.base) + '. Dependentes: ' + d.dependentes + '.';
    $('r-declaracao').textContent = 'Recebi de ' + (texto('empresa') || '____________________') + ' a importância líquida de ' + reais(r.recebido) + ' (' + RPA.extenso(r.recebido) + '), pelo serviço descrito acima.';
  }

  function reciboSemValores() {
    const vazia = (cod, nome) => cel('tr', null, [cel('td', cod), cel('td', nome), cel('td'), cel('td')]);
    $('r-lancamentos').replaceChildren(vazia('002', 'Remuneração de autônomo'), vazia('013', 'INSS'), vazia('014', 'Imposto de renda retido na fonte'));
    for (const id of ['r-liquido', 'r-bases', 'r-declaracao']) $(id).textContent = '';
  }

  function desenharDados(d, nota) {
    for (const id of ['numero', 'empresa', 'cnpj', 'nome', 'cpf', 'nit', 'servicoDescricao', 'servico', 'cnpjPrestador', 'nfse']) $('r-' + id).textContent = texto(id);
    $('r-linhaNota').hidden = nota !== 'obrigatoria' && !texto('nfse') && !texto('cnpjPrestador');
    const data = $('pagamento').value;
    $('r-localData').textContent = [texto('local'), data && dataLonga(data)].filter(Boolean).join(', ') + (data ? '.' : '');
    $('r-assinaNome').textContent = texto('nome');
    $('r-assinaCpf').textContent = texto('cpf') && 'CPF ' + texto('cpf');
  }

  function pendencias(nota) {
    const faltam = [['empresa', 'Nome da fonte pagadora'], ['cnpj', 'CNPJ da fonte pagadora'], ['nome', 'Nome do prestador'], ['cpf', 'CPF do prestador'],
      ['nit', 'NIT, PIS ou Pasep, exigido no comprovante'], ['servicoDescricao', 'Descrição do serviço'], ['local', 'Cidade e UF']];
    if (nota === 'obrigatoria') faltam.push(['nfse', 'Número da nota fiscal, obrigatória neste caso'], ['cnpjPrestador', 'CNPJ do prestador']);
    const lista = faltam.filter(([id]) => !texto(id) || (DOCUMENTOS[id] && !DOCUMENTOS[id][0](texto(id))))
      .map(([id, t]) => (texto(id) ? t.split(',')[0] + ': número inválido' : t));
    $('pendencias').hidden = !lista.length;
    $('listaPendencias').replaceChildren(...lista.map((t) => cel('li', t)));
  }

  function avisos(r, d) {
    const a = [];
    if (d.teto === null || d.teto === M.centavos(r.vigencia.inss.teto)) a.push(...r.vigencia.provisorios);
    if (r.abaixoDoMinimo) a.push('A remuneração do mês fica abaixo do salário mínimo de ' + reais(M.centavos(r.vigencia.inss.salarioMinimo)) + '. O prestador precisa complementar a contribuição ao INSS para o mês contar (Lei nº 10.666/2003, art. 5º).');
    if (d.servico > d.pagamento) a.push('O mês do serviço é posterior ao do pagamento. Confira se é um adiantamento.');
    return a;
  }

  /* ---------- Ciclo ---------- */
  function atualizar() {
    const mesServico = RPA.lerMes($('servico').value), v = mesServico && vigente(mesServico);
    const de2027 = !!mesServico && mesServico >= RPA.NOTA.obrigatoriaDesde;
    $('blocoPerfil').hidden = !de2027;
    $('ajudaPerfil').textContent = PERFIL[$('perfilConsumo').value];
    $('linhaPreco').hidden = !(v && v.consumo.cobrado) || $('perfilConsumo').value === 'naoContribuinte';
    $('blocoIss').hidden = !$('issSim').checked;
    const d = ler(), nota = mesServico ? RPA.situacaoNota(mesServico, d.perfilConsumo) : null;
    $('situacaoNota').hidden = !nota;
    $('situacaoNota').textContent = nota ? NOTA[nota] : '';

    const motivo = impedimento(d);
    $('painel').hidden = !!motivo; $('mensagem').hidden = !motivo; $('mensagem').textContent = motivo || '';
    $('imprimir').disabled = !!motivo;
    desenharDados(d, nota); pendencias(nota); conferirDocumentos();
    if (motivo) { reciboSemValores(); $('avisos').replaceChildren(); } else {
      const r = RPA.calcularRecibo(d, P);
      desenharValores(r, d);
      $('avisos').replaceChildren(...avisos(r, d).map((t) => cel('p', t)));
    }
    guardar();
  }

  /* Os campos sobrevivem a um recarregamento da página, só nesta aba. */
  const campos = [...$('formulario').querySelectorAll('input,select')];
  const caixa = (c) => c.type === 'radio' || c.type === 'checkbox';
  function guardar() { try { sessionStorage.setItem('rpa', JSON.stringify(campos.map((c) => [c.id, caixa(c) ? c.checked : c.value]))); } catch (_) { /* sem armazenamento */ } }
  function recuperar() {
    try { (JSON.parse(sessionStorage.getItem('rpa')) || []).forEach(([id, x]) => { const c = $(id); if (c) { if (caixa(c)) c.checked = x; else c.value = x; } }); } catch (_) { /* sem armazenamento */ }
  }
  function tetoLegal() { const v = vigente($('pagamento').value.slice(0, 7)); if (v) $('teto').value = numero(M.centavos(v.inss.teto)); }
  const mesDaData = () => { const [a, m] = $('pagamento').value.split('-'); return m ? m + '/' + a : ''; };
  let mesSugerido = '';
  function sugerirMes() { if ($('servico').value === mesSugerido) $('servico').value = mesDaData(); mesSugerido = mesDaData(); }
  function iniciar() {
    const h = new Date(), dois = (n) => String(n).padStart(2, '0');
    $('pagamento').value = h.getFullYear() + '-' + dois(h.getMonth() + 1) + '-' + dois(h.getDate());
    $('servico').value = mesSugerido = mesDaData();
    tetoLegal();
  }

  /** Aplica a máscara sem jogar o cursor para o fim quando se edita no meio. */
  function mascarar(c) {
    const util = /[0-9A-Za-z]/g, antes = (c.value.slice(0, c.selectionStart).match(util) || []).length;
    c.value = RPA.mascaras[c.dataset.mascara](c.value);
    let i = 0, n = 0;
    while (i < c.value.length && n < antes) if (/[0-9A-Z]/.test(c.value[i++])) n++;
    if (document.activeElement === c) c.setSelectionRange(i, i);
  }

  /* ---------- Início ---------- */
  $('leis').replaceChildren(...LEIS.map(([t, x, u]) => { const l = cel('a', 'Ver o texto'); l.href = u; l.target = '_blank'; l.rel = 'noopener'; return cel('li', null, [cel('strong', t + '. '), x + ' ', l]); }));
  $('atualizado').textContent = dataLonga(P.atualizadoEm);

  $('formulario').addEventListener('input', (ev) => {
    const c = ev.target;
    if (c.dataset.moeda !== undefined) { const x = c.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 15); c.value = x ? numero(BigInt(x)) : ''; }
    if (c.dataset.mascara) mascarar(c);
    if (c.id === 'pagamento') { sugerirMes(); tetoLegal(); }
    atualizar();
  });
  $('formulario').addEventListener('focusout', () => setTimeout(conferirDocumentos));
  $('formulario').addEventListener('submit', (ev) => ev.preventDefault());
  $('limpar').addEventListener('click', () => { $('formulario').reset(); iniciar(); atualizar(); $('empresa').focus(); });
  $('imprimir').addEventListener('click', () => window.print());
  const titulo = document.title; // o navegador sugere o título da página como nome do PDF
  window.addEventListener('beforeprint', () => { document.title = ['RPA', texto('numero'), texto('nome')].filter(Boolean).join(' ').replace(/[\\/:*?"<>|]/g, '-'); });
  window.addEventListener('afterprint', () => { document.title = titulo; });
  iniciar();
  recuperar();
  mesSugerido = mesDaData();
  atualizar();
})();
