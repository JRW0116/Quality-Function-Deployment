import {test} from 'node:test';import assert from 'node:assert/strict';import {validateAnalysis} from '../netlify/functions/analyses.mjs';
const good={project:{owner:'A'},needs:[{name:'Fast',importance:5,current:2,target:5}],responses:[{name:'Time',direction:'down',target:'5'}],relations:[[9]]};
test('accepts QFD matrix',()=>assert.equal(validateAnalysis(good),true));
test('rejects bad relationships and forged keys',()=>{assert.equal(validateAnalysis({...good,relations:[['9 onmouseover=alert(1)']]}),false);assert.equal(validateAnalysis({...good,owner_id:'other'}),false)});
