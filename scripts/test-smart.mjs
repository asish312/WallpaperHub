import fs from 'node:fs';
import vm from 'node:vm';
const ctx=vm.createContext({console});
for(const name of ['37_Service_Smart.gs','91_Test_Smart.gs'])vm.runInContext(fs.readFileSync(new URL('../Code/'+name,import.meta.url),'utf8'),ctx,{filename:name});
console.log(vm.runInContext('testWallpaperSmartRules()',ctx));
for(const name of fs.readdirSync(new URL('../Code/',import.meta.url))) { new vm.Script(fs.readFileSync(new URL('../Code/'+name,import.meta.url),'utf8'),{filename:name}); }
console.log('All Apps Script source files parse.');
