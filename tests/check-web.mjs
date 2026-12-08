// Static syntax checks for browser scripts; no live credentials.
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
for (const name of ['index.html','delete-account.html','moderation.html','terms.html','privacy.html']) {
 const source=readFileSync(name,'utf8');
 let i=0;
 for(const match of source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
  if(match[1].trim()) new Script(match[1],{filename:name+':'+(++i)});
 }
 console.log(name+' checked ('+i+' inline scripts)');
}
new Script(readFileSync('sw.js','utf8'),{filename:'sw.js'});
JSON.parse(readFileSync('manifest.json','utf8'));
JSON.parse(readFileSync('templates.json','utf8'));
