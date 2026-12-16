import {cp, mkdir, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const root=new URL('../',import.meta.url);
const output=new URL('../_site/',import.meta.url);
const staticTools=['art-styles','auto-agents','boids','eliza','game-of-life','is-it-intelligent','mix-a-monster-tool','spectrograms','flybrain-layer-lab','fly-goes-bowling','seismometer'];
const ignore=source=>source.name==='node_modules'||source.name==='.git'||source.name==='.github'||source.name==='_site'||source.name==='.next'||source.name==='dist'||source.name==='static-dist'||source.name==='.vinext'||source.name==='.wrangler';

await rm(output,{recursive:true,force:true});
await mkdir(output,{recursive:true});
await cp(new URL('../index.html',import.meta.url),new URL('../_site/index.html',import.meta.url));
for(const file of ['studio-collections.js','studio-collections.css','studio-print-room.js','studio-print-room.css','studio-zip.js'])await cp(new URL('../'+file,import.meta.url),new URL('../_site/'+file,import.meta.url));
await cp(new URL('../studio-login.js',import.meta.url),new URL('../_site/studio-login.js',import.meta.url));
await cp(new URL('../studio-home.js',import.meta.url),new URL('../_site/studio-home.js',import.meta.url));
await cp(new URL('../activities/',import.meta.url),new URL('../_site/activities/',import.meta.url),{recursive:true});
for(const tool of staticTools)await cp(new URL(`../${tool}/`,import.meta.url),new URL(`../_site/${tool}/`,import.meta.url),{recursive:true,filter:source=>!ignore({name:source.split(/[\\/]/).pop()})});

for(const part of ['index.html','css','js','svg']){
  const source=new URL(`../flybrain-child-edition/${part}`,import.meta.url);
  const target=new URL(`../_site/flybrain-child-edition/${part}`,import.meta.url);
  await mkdir(new URL('../_site/flybrain-child-edition/',import.meta.url),{recursive:true});
  await cp(source,target,{recursive:true});
}
for(const part of ['index.html','css','js','vendor','examples']){
  const source=new URL(`../topbot/${part}`,import.meta.url);
  const target=new URL(`../_site/topbot/${part}`,import.meta.url);
  await mkdir(new URL('../_site/topbot/',import.meta.url),{recursive:true});
  await cp(source,target,{recursive:true});
}
await cp(new URL('../quake-quest/static-dist/',import.meta.url),new URL('../_site/quake-quest/',import.meta.url),{recursive:true});
// Copy only the Lab public build, never server code or local settings.
await cp(new URL('../3d-lab/dist/',import.meta.url),new URL('../_site/3d-lab/',import.meta.url),{recursive:true});
// Web HQ runs in a server function. Never copy its source, settings or classroom data into _site.
if(process.env.WEB_HQ_SUNDIAL_ORIGIN)
  await cp(new URL('../sundial-preview/',import.meta.url),new URL('../_site/sundial/',import.meta.url),{recursive:true});
if(process.env.WEB_HQ_ML_PREVIEW==='1'){
  await cp(new URL('../ml-preview/',import.meta.url),new URL('../_site/machine-learning/',import.meta.url),{recursive:true});
  await (await import('./prepare-ml-assets.mjs')).prepareMlAssets();
}
await writeFile(new URL('../_site/.nojekyll',import.meta.url),'');

console.log(`Assembled the public site in ${join(root.pathname,'_site')}`);
