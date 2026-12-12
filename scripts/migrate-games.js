import { mkdir, open } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { parseArgs } from 'node:util';
import { firebaseStore } from '../server/storage.js';
import { archives, journalPath, planRecord } from './migration.js';

const {values}=parseArgs({options:{apply:{type:'boolean'},rollback:{type:'string'},project:{type:'string'}}});
const project=values.project;
if (!project || project!==process.env.CATALOG_PROJECT_ID) throw new Error('Pass --project matching CATALOG_PROJECT_ID');
const run=values.rollback || randomUUID();
if (!/^[a-zA-Z0-9-]{1,64}$/.test(run)) throw new Error('Invalid migration run ID');
const {db}=firebaseStore(project);
const mode=(values.rollback?'rollback':'migration')+(values.apply?'-apply':'-dry');
await mkdir('migration-reports',{recursive:true});
const file='migration-reports/'+mode+'-'+run+'-'+Date.now()+'.jsonl';
const report=await open(file,'wx');
const counts={};
async function log(path,status,dest) {
  counts[status]=(counts[status] || 0)+1;
  await report.write(JSON.stringify({path,status,dest})+'\n');
}
console.log(JSON.stringify({project,run,mode,report:file}));
try {
  if (values.rollback) {
    for await (const entry of db.collection('gameMigrationRuns/'+run+'/entries').stream()) {
      const status=await db.runTransaction(async tx=>{
        const journal=await tx.get(entry.ref);
        const {source,dest,before,status}=journal.data();
        if (status==='rolled-back') return 'unchanged';
        const target=await tx.get(db.doc(dest));
        if (!target.exists || !target.updateTime.isEqual(journal.updateTime)) return 'edited-after-migration';
        if (source!==dest && (await tx.get(db.doc(source))).exists) return 'source-recreated';
        if (values.apply) {
          tx.set(db.doc(source),before);
          if (source!==dest) tx.delete(db.doc(dest));
          tx.update(entry.ref,{status:'rolled-back'});
        }
        return values.apply?'rolled-back':'rollback-planned';
      });
      await log(entry.data().source,status,entry.data().dest);
    }
  } else {
    const projections=new Set();
    for (const name of archives) {
      for await (const snap of db.collectionGroup(name).stream()) {
        const path=snap.ref.path;
        const plan=await db.runTransaction(async tx=>{
          const source=await tx.get(snap.ref);
          if (!source.exists) return {status:'already-moved'};
          const reader={get:async path=>(await tx.get(db.doc(path))).data() || null};
          const plan=await planRecord(reader,path,source.data());
          if (plan.status!=='planned') return plan;
          if (projections.has(plan.dest)) return {status:'collision',dest:plan.dest};
          if (values.apply) {
            tx.create(db.doc(journalPath(run,path)),{source:path,dest:plan.dest,before:source.data(),status:'applied'});
            tx.set(db.doc(plan.dest),plan.after);
            if (path!==plan.dest) tx.delete(snap.ref);
          }
          return {status:values.apply?'applied':'planned',dest:plan.dest};
        });
        if (['applied','planned'].includes(plan.status)) projections.add(plan.dest);
        await log(path,plan.status,plan.dest);
      }
    }
  }
} finally {
  await report.close();
  console.log(JSON.stringify({project,run,mode,counts,report:file}));
  await db.terminate();
}
