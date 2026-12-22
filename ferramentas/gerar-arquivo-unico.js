/* Junta página, estilos e scripts em um só arquivo, para colar em sites que não aceitam vários.
 * Uso: node ferramentas/gerar-arquivo-unico.js [--conferir] */
'use strict';
const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..'), ler = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const html = ler('index.html')
  .replace('<link rel="stylesheet" href="css/estilo.css">', () => '<style>\n' + ler('css/estilo.css') + '</style>')
  .replace(/<script src="(js\/[a-z]+\.js)"><\/script>/g, (_, f) => '<script>\n' + ler(f) + '</script>');
const destino = path.join(raiz, 'rpa-arquivo-unico.html');
if (process.argv.includes('--conferir')) {
  const igual = fs.existsSync(destino) && fs.readFileSync(destino, 'utf8') === html;
  console.log(igual ? 'Arquivo único em dia' : 'Arquivo único desatualizado: gere de novo'); process.exitCode = igual ? 0 : 1;
} else { fs.writeFileSync(destino, html); console.log('Gerado', destino, html.length, 'caracteres'); }
