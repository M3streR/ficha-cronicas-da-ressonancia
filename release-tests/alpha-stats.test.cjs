const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const context = vm.createContext({console});
context.window=context; context.globalThis=context;
for (const name of ['alpha-stats.js','alpha-character-rules.js','alpha-class-abilities.js','rules.js','runtime.js']) vm.runInContext(fs.readFileSync(path.join(__dirname,'..',name),'utf8'),context);
const stats=context.CronicasAlphaStats, model=context.FichaV2Model;
const examples=[
 ['Vanguarda',33,19,24,12,13],
 ['Atirador',29,23,24,11,15],
 ['Arcano',26,30,24,10,18],
 ['Guardião Bastião',40,22,24,15,14],
 ['Guardião Regente',27,24,24,11,16]
];
const plain=v=>JSON.parse(JSON.stringify(v));
for (const [classe,pv,pn,ps,defense,threshold] of examples) {
 test(classe+' nível 3 e progressão 1–11',()=>{
   const definition=stats.classes[classe];
   for(let n=1;n<=11;n++){
     const fields={classe,nivel:String(n),vigor:'2',intelecto:'2'};
     const max=stats.maximums(fields);
     assert.equal(max.pvMax,definition.pvBase+2*n+(n-1)*definition.pvPerLevel);
     assert.equal(max.pnMax,definition.pnBase+2+(n-1)*definition.pnPerLevel);
     assert.equal(max.psMax,20+2*(n-1));
     assert.equal(stats.defense({fields}),defense);
     assert.equal(stats.threshold(fields),definition.threshold+2+Math.floor(n/2));
     assert.equal(stats.maximums({...fields,vigor:'3'}).pvMax-max.pvMax,n);
     assert.equal(stats.maximums({...fields,intelecto:'3'}).pnMax-max.pnMax,1);
   }
   assert.deepEqual(plain(stats.maximums({classe,nivel:3,vigor:2,intelecto:2})),{pvMax:pv,pnMax:pn,psMax:ps});
   assert.equal(stats.threshold({classe,nivel:3,intelecto:2}),threshold);
 });
}
test('migração antiga preserva atuais, alterações personalizadas e é idempotente',()=>{
 const s=model.empty();
 Object.assign(s.fields,{classe:'Vanguarda',nivel:'3',vigor:'2',intelecto:'2',pvMax:'38',pnMax:'14',psMax:'24',pvAtual:'37',pnAtual:'4',psAtual:'10',bonusDefesaEquipamento:'7'});
 const result=model.restore(s);
 assert.equal(result.fields.pvMax,'33');
 assert.equal(result.fields.pnMax,'19');
 assert.equal(result.fields.pvAtual,'37'); // Above the new maximum is preserved.
 assert.equal(result.fields.pnAtual,'4');
 assert.equal(result.fields.psAtual,'10');
 assert.equal(result.fields.bonusDefesaEquipamento,'7');
 assert.deepEqual(plain(model.restore(result)),plain(result));
 const custom=model.restore({...s,fields:{...s.fields,pvMax:'45'}});
 assert.equal(custom.fields.pvMax,'40'); // +7 custom maximum retained.
 model.setField(custom,'nivel',4);
 assert.equal(custom.fields.pvMax,'48');
 assert.equal(custom.fields.pvAtual,'37');
 const exported=JSON.parse(JSON.stringify(custom));
 assert.deepEqual(plain(model.restore(model.validate(exported))),plain(custom));
});
test('classe, atributos e caminho recalculam sem recuperar recursos',()=>{
 const s=model.empty();
 model.setField(s,'classe','Vanguarda');
 model.setField(s,'nivel',3);
 model.setField(s,'vigor',2);model.setField(s,'intelecto',2);
 s.fields.pvAtual='7';s.fields.pnAtual='3';s.fields.psAtual='9';
 for(const [classe,pv,pn,ps,defense,threshold] of examples){
   model.setField(s,'classe',classe);
   assert.equal(Number(s.fields.pvMax),pv);
   assert.equal(Number(s.fields.pnMax),pn);
   assert.equal(model.derived(s).defense,defense);
   assert.equal(model.derived(s).threshold,threshold);
   assert.equal(s.fields.pvAtual,'7');assert.equal(s.fields.pnAtual,'3');assert.equal(s.fields.psAtual,'9');
 }
 const n=model.empty();model.setField(n,'classe','Vanguarda');
 n.fields.pvAtual='5';model.setField(n,'vigor',2);assert.equal(n.fields.pvAtual,'5');
});
test('Agilidade, Reflexos e Ressonância não concedem DEF/PN; bônus e penalidades persistem',()=>{
 const fields={classe:'Guardião Bastião',nivel:3,vigor:2,intelecto:2,agilidade:5,bonusDefesaEquipamento:-4};
 const s={fields,skills:{Reflexos:'Mestre',Ressonância:'Mestre'},criticalStates:{resonantRecoveryDefensePenalty:true}};
 assert.equal(stats.defense(s),8); // Base 15 + modifier -4 - condition 3, no minimum.
 assert.equal(stats.maximums(fields).pnMax,22);
});
test('ameaças customizadas e Guardião sem caminho preservam máximos',()=>{
 for(const s of [
   {statisticsMode:'custom',fields:{classe:'Vanguarda',nivel:3,vigor:2,intelecto:2,pvMax:'300',pnMax:'80',psMax:'100'}},
   {fields:{classe:'Guardião',nivel:3,vigor:2,intelecto:2,pvMax:'34',pnMax:'20',psMax:'24'}}
 ]){
   const old=JSON.stringify(s);stats.recalculate(s);assert.equal(JSON.stringify(s),old);
 }
 assert.equal(stats.threshold({classe:'Guardião',nivel:3,intelecto:2}),null);
});
