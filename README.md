# Recibo de pagamento a autônomo (RPA)

Preenche, calcula e imprime o recibo de pagamento a autônomo contratado como pessoa física. Calcula a contribuição ao Instituto Nacional do Seguro Social (INSS), o Imposto de Renda Retido na Fonte (IRRF) e, quando for o caso, o Imposto sobre Serviços (ISS), a Contribuição sobre Bens e Serviços (CBS) e o Imposto sobre Bens e Serviços (IBS). Avisa quando a nota fiscal é obrigatória.

É uma página estática: não tem servidor, banco de dados nem coleta de dados. Os campos ficam só na aba aberta e somem quando ela é fechada.

## Usar

Abra `index.html` no navegador, preencha e clique em "Imprimir ou salvar em PDF". O arquivo `rpa-arquivo-unico.html` tem a mesma página em um só arquivo, para enviar a alguém ou colar em um site.

## Atualizar os parâmetros

`js/parametros.js` e `js/motor.js` são cópias idênticas dos arquivos da calculadora para autônomo. Altere lá, siga as instruções do README dela e copie os dois arquivos para cá.

As datas da obrigação de nota fiscal estão em `NOTA`, no início de `js/rpa.js`. Os textos que citam essas datas e o limite do nanoempreendedor estão em `NOTA` e `PERFIL`, em `js/app.js`.

Depois de qualquer mudança, rode os testes e gere de novo o arquivo único.

## Testar

Requer Node.js 22, sem instalar pacotes.

```bash
node --test 'testes/*.test.js'
```

```bash
node ferramentas/gerar-arquivo-unico.js
```

## Arquivos

| Caminho | Conteúdo |
|---|---|
| `index.html`, `css/`, `js/app.js` | Interface e recibo |
| `js/rpa.js` | Documentos, valor por extenso, nota fiscal e montagem do cálculo |
| `js/motor.js`, `js/parametros.js` | Cálculo e tabelas, iguais aos da calculadora |
| `testes/` | Testes do cálculo e das regras do recibo |
| `docs/legislacao.md` | Nota fiscal do autônomo, regras do recibo e o que não foi conferido |
| `ferramentas/` | Geração do arquivo único |
