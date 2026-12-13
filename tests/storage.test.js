import test from 'node:test';
import assert from 'node:assert/strict';
import { storageOperation } from '../server/storage.js';
import { handler } from '../server/http.js';
import { gameService } from '../server/service.js';
import { catalogue } from '../server/catalog.js';

test('list and resolve identify failed first reads without logging paths or SDK messages', async t => {
  const logs = t.mock.method(console,'warn',()=>{});
  const fail = () => {throw Object.assign(new Error('private SDK message'),{code:14});};
  const catalog = catalogue({
    get:()=>storageOperation('search-cache-read',fail),
    getMany:()=>storageOperation('batch-read',fail)
  });
  const service = gameService(catalog,{});
  const run = handler({catalog,service});
  for (const path of ['games','resolve?ids=1']) {
    const res = {setHeader(name,value){this[name]=value;},end(body){this.body=JSON.parse(body);}};
    await run({method:'GET',url:'/api/catalog/'+path,headers:{},socket:{}},res);
    assert.equal(res.statusCode,503);
    assert.equal(res.body.error,'Catalogue temporarily unavailable');
    assert.match(res['Server-Timing'],/^firestore;dur=/);
  }
  assert.deepEqual(logs.mock.calls.map(({arguments:[label,fields]})=>{
    assert.equal(label,'catalog.firestore');
    assert.deepEqual(Object.keys(fields).sort(),['code','durationMs','operation']);
    assert.equal(fields.code,14);
    return fields.operation;
  }),['search-cache-read','batch-read']);
});
