import test from 'node:test';
import assert from 'node:assert/strict';
import { filterMatureGames } from '../src/utils/age.js';

test('restricted catalogue requires a recognized safe rating and honors conflicting adult evidence',()=>{
  const teen={name:'Fixture',ageRatings:[{board:'ESRB',rating:'Teen'}]};
  const games=[teen,{}, {...teen,name:'Project Sena'}, {...teen,tags:[{slug:'sexual-content'}]},
    {...teen,ageRatings:[...teen.ageRatings,{board:'PEGI',rating:'18'}]}];
  for (const user of [null, {}, {birthDate:'invalid',showMatureContent:true},
    {birthDate:'2020-02-01',showMatureContent:true},{birthDate:'1990-02-01',showMatureContent:false}]) {
    assert.deepEqual(filterMatureGames(games,user),[teen]);
  }
  assert.deepEqual(filterMatureGames(games,{birthDate:'1990-02-01',showMatureContent:true}),games);
});
