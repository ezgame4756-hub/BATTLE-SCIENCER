import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';

// File URLs cannot fetch ES modules or GLBs in Chrome. The web build stays modular.
const models={};
for(const id of ['einstein','curie','turing','turing-golem','bohr','newton','darwin','hawking','tesla','schrodinger','galileo','archimedes','mendeleev','heisenberg','pasteur','oppenheimer','faraday','lovelace','alhazen','mendel','jang']){
  models[id]=(await readFile('assets/models/'+(id==='turing-golem'?'':'remaster/')+id+'.glb')).toString('base64');
}
await build({
  entryPoints:['arena3d.js'], bundle:true, minify:true, format:'iife',
  define:{OFFLINE_GLBS:JSON.stringify(models)}, outfile:'arena3d.offline.js'
});
