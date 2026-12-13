import { readFileSync, writeFileSync } from 'node:fs';
const file = name => new URL('../'+name,import.meta.url);
const read = name => readFileSync(file('src/'+name),'utf8').replaceAll('\r\n','\n');
const js = read('shell.js').replace('/* studio:style */',()=>read('studio.css').replaceAll('`','\\`').replaceAll('${','\\${'))
  .replace('/* studio:logic */',()=>read('studio.js'));
writeFileSync(file('lib/client.js'), js);
