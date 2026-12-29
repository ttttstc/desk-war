// Extract art at build time. No procedural vehicle builder runs on a phone.
import { readFile } from 'node:fs/promises';
const three=new URL('../../mirror/9/vendor/three.module.min.js',import.meta.url).href;
const id=process.argv[2];
const source=['ztz99a','zbl08','phl191','pgz09','bradley','himars','pantsir'].includes(id)?'china':
  ['as90','stormer','msta'].includes(id)?'tracked':'world';
const code=await readFile(new URL(source+'-models.js',import.meta.url),'utf8');
const lib=await import('data:text/javascript;base64,'+Buffer.from(code.replace("'three'",JSON.stringify(three))).toString('base64'));
const {body,turret,gun,muzzle}=lib[source+'Model'](id,0);
const encode=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
const data={pivots:{hull:body.position.toArray(),turret:turret.position.toArray(),
  gun:gun.position.clone().add(turret.position).toArray()},muzzle:muzzle.toArray(),parts:{}};
for(const [name,group] of Object.entries({hull:body,turret,gun})){
  let g=group.children[0].geometry;
  if(g.index)g=g.toNonIndexed();
  const {position,normal,color}=g.attributes;
  if(!position.count||position.count%3||normal.count!==position.count||color.count!==position.count)
    throw new Error(id+' malformed '+name);
  data.parts[name]={p:encode(position.array),n:encode(normal.array),c:encode(color.array)};
}
console.log(JSON.stringify(data));
