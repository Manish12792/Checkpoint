import { fromIgdb } from '../server/providers/igdb.js';
import { fromRawg } from '../server/providers/rawg.js';
export const families=[
  ['Persona',1996],['Persona 2: Innocent Sin',1999],['Persona 2: Eternal Punishment',2000],['Persona 3',2006],
  ['Persona 3 FES',2007],['Persona 3 Portable',2009],['Persona 3 Reload',2024],['Persona 4',2008],
  ['Persona 4 Golden',2012],['Persona 5',2016],['Persona 5 Royal',2019],['Persona 5 Strikers',2020],
  ...[[1,1996,2002],[2,1998,2019],[3,1999,2020],[4,2005,2023]].flatMap(([n,a,b])=>[a,b].map(y=>['Resident Evil'+(n===1?'':' '+n),y])),
  ['Silent Hill 2',2001],['Silent Hill 2',2024],['God of War',2005],['God of War',2018],['Doom',1993],['Doom',2016],
  ['Final Fantasy VII',1997],['Final Fantasy VII Remake',2020],['The Last of Us',2013],['The Last of Us Part I',2022]
];
// Synthetic IDs, timestamps and platform/company labels, confined to this directory.
export function pair(title,year,id=1) {
  const date=year?year+'-04-05':null;
  const igdb=fromIgdb({id,name:title,first_release_date:date?Date.parse(date)/1000:null,
    involved_companies:[{developer:true,publisher:true,company:{name:'Fixture studio'}}],platforms:[{name:'Console'}]});
  const rawg=fromRawg({id:id+5000,name:title,released:date,developers:[{name:'Fixture studio'}],
    publishers:[{name:'Fixture studio'}],platforms:[{platform:{name:'Console'}}]});
  return [igdb,rawg];
}
// Optimistic, isolated transaction double. Commit retries if any read version changed.
export function memoryStore() {
  const docs=new Map(),versions=new Map();
  const get=async path=>structuredClone(docs.get(path) ?? null);
  const set=(path,v)=>{docs.set(path,structuredClone(v));versions.set(path,(versions.get(path) || 0)+1);};
  return {docs,get,set,async transaction(work) {
    for (let attempt=0;attempt<100;attempt++) {
      const reads=new Map(),writes=new Map();
      const result=await work({get:async p=>{
        if (writes.size) throw new Error('Firestore disallows reads after writes');
        if (!reads.has(p)) reads.set(p,versions.get(p) || 0);
        return get(p);
      },set:(p,v)=>writes.set(p,v)});
      if ([...reads].some(([p,v])=>(versions.get(p) || 0)!==v)) continue;
      writes.forEach((v,p)=>set(p,v));
      return result;
    }
    throw new Error('Transaction retry limit');
  }};
}
