import assert from 'node:assert/strict';
import {city,kitchen} from '../lib/rules.mjs';
const dish=[[0,0,0],[2,2,20],[5,2,0],[10,3,0],[15,5,0],[20,8,0],[22,2,22],[23,2,12],[25,2,12],[28,2,12],[30,2,2],[105,4,0],[200,6,0],[201,8,0],[210,5,0],[211,8,0],[220,9,0]];
assert.equal(kitchen(dish,60),550);
assert.equal(kitchen([...dish,[450,1,0]],60),550);
assert.equal(kitchen([...dish,[450,1,0],[480,1,1]],60),600);
assert.throws(()=>kitchen(dish.filter(e=>e[2]!==12),60),RangeError);
assert.throws(()=>city({},[[0,0,0,0,0],[1,0,1,0,0]],10),RangeError);
for(const invalid of [
 [[0,0,0],[1,9,0]],[[0,0,0],[2,5,0]],[[0,0,0],[5,3,0],[7,4,0]],
 [...dish,[230,9,0]], [...dish,[6001,1,0]], [...dish,[450,1,0],[455,1,1],[460,1,0]]
])assert.throws(()=>kitchen(invalid,60),RangeError);
const s=city({},[0,1,2,3,4].map(i=>[1000*i,0,i,0,0]),4500);
assert.equal(s.total,1000);
assert.equal(city(s,[[4600,0,4,0,0]],4700).total,1000);
assert.throws(()=>city({},[[0,0,0,0,0],[10,0,35,0,0]],1000),RangeError);
assert.throws(()=>city({},[[8000,0,0,0,0]],500),RangeError);
assert.throws(()=>city({},[[0,0,20000,0,0]],5),RangeError);
assert.equal(city({},[[0,1,0,0,0],[2000,1,0,1,0],[4000,1,0,2,0]],4000).total,800);
assert.equal(city({},[[0,1,0,2,0]],600).total,0);
console.log('Both scoring rules passed');
