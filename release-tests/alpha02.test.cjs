const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),w=vm.createContext({console});w.window=w;w.globalThis=w;
for(const name of ['alpha-stats.js','alpha-character-rules.js','alpha-class-abilities.js','rules.js','runtime.js'])vm.runInContext(fs.readFileSync(path.join(root,name),'utf8'),w);
const R=w.CronicasAlphaCharacterRules,M=w.FichaV2Model,plain=v=>JSON.parse(JSON.stringify(v));
test('five classes: mandatory skills, five free choices and no cumulative bonus',()=>{
 for(const [classe,required] of Object.entries(R.required)){
  const s=M.empty();M.setField(s,'classe',classe);
  assert.equal(s.skills[required],'Praticante');
  const free=w.FichaV2Rules.pericias.map(x=>x[0]).filter(x=>x!==required).slice(0,5);
  for(const name of free)assert(M.setSkill(s,name,'Praticante').allowed,name);
  assert.equal(M.derived(s).skills.initialRemaining,0);
  assert.equal(M.derived(s).skills.advancesUsed,0);
  assert.equal(Object.keys(s.skills).length,6);
  assert(!M.setSkill(s,required,'Sem Domínio').allowed);
  assert(!M.setSkill(s,w.FichaV2Rules.pericias.map(x=>x[0]).find(x=>!s.skills[x]),'Praticante').allowed);
  R.grantSkill(s);assert.equal(Object.keys(s.skills).length,6);
 }
});
test('old seventh skill retained and marked for review; class changes keep every old selection',()=>{
 const s=M.empty();s.fields.classe='Arcano';
 const existing=w.FichaV2Rules.pericias.map(x=>x[0]).filter(x=>x!=='Ressonância').slice(0,6);
 for(const name of existing)s.skills[name]='Praticante';
 const loaded=M.restore(s);assert.equal(Object.keys(loaded.skills).length,7);
 assert(M.derived(loaded).skills.incompatible);
 M.setField(loaded,'classe','Guardião Regente');
 for(const name of existing)assert.equal(loaded.skills[name],'Praticante');
 assert.equal(loaded.skills.Medicina,'Praticante');
});
test('skill levels 1–11, exact advances, no skipped degrees',()=>{
 for(let n=1;n<=11;n++){
  const p=R.progression(n);
  assert.equal(p.advances,[0,0,2,2,2,4,4,4,6,6,6][n-1]);
  const s=M.empty();s.fields.nivel=String(n);M.setField(s,'classe','Vanguarda');
  assert.equal(M.setSkill(s,'Combate','Experiente').allowed,n>=6);
  assert.equal(M.setSkill(s,'Combate','Mestre').allowed,n>=9);
  assert(!M.setSkill(s,'Artes','Mestre').allowed);
 }
 const s=M.empty();M.setField(s,'classe','Vanguarda');M.setField(s,'nivel',3);
 const free=w.FichaV2Rules.pericias.map(x=>x[0]).filter(x=>x!=='Combate');
 for(const name of free.slice(0,7))assert(M.setSkill(s,name,'Praticante').allowed);
 assert.equal(M.derived(s).skills.advancesUsed,2);
 assert(!M.setSkill(s,free[7],'Praticante').allowed);
});
test('attribute budget, one Apex, old distribution preserved',()=>{
 for(let n=1;n<=11;n++){
  const s=M.empty();s.fields.nivel=String(n);
  const budget=R.progression(n).attributePoints;
  assert.equal(budget,1+[3,6,9,11].filter(x=>x<=n).length);
  let distributed=0;
  for(const id of w.FichaV2Rules.ATTRIBUTE_IDS){
   while(Number(s.fields[id])<(n===11?6:5)&&distributed<budget){assert(M.setField(s,id,Number(s.fields[id])+1).allowed);distributed++;}
  }
  assert(!M.setField(s,'presenca',2).allowed);
 }
 const old=M.empty();Object.assign(old.fields,{nivel:'3',forca:'4',vigor:'4'});
 const loaded=M.restore(old);assert.equal(loaded.fields.forca,'4');assert.equal(loaded.fields.vigor,'4');
 assert(M.setField(loaded,'forca',3).allowed);assert(!M.setField(loaded,'vigor',5).allowed);
});
test('manifestation slots and 20 official descriptions',()=>{
 const expected=[2,3,3,3,4,4,4,5,5,5,5];
 for(let n=1;n<=11;n++){assert.equal(R.progression(n).manifestations,expected[n-1]);assert.equal(R.progression(n).manifestationX,n===11);}
 assert.equal(M.empty().manifestations.length,0);
 const abilities=Object.values(w.CronicasAlphaAbilities).flat();
 assert.equal(abilities.length,20);
 for(const list of Object.values(w.CronicasAlphaAbilities)){
  assert.deepEqual(plain(list.map(x=>Number(x.nivel))),[1,4,7,10]);
  for(const a of list)assert(a.efeito.length>100);
 }
 assert.equal(w.FichaV2Rules.classDefinitions.Vanguarda.abilities[0].nome,'Assalto da Vanguarda');
 assert(w.CronicasAlphaAbilities.Arcano[3].efeito.includes('terceira Manifestação'));
 assert(w.CronicasAlphaAbilities['Guardião Regente'][3].efeito.includes('Cicatrizes Mentais'));
});
test('inventory capacity table; quantity, zero slots, duplicate IDs and installed modifications',()=>{
 for(const [forca,vigor,cap] of [[1,1,3],[2,1,5],[1,2,4],[2,2,6],[3,1,7],[3,2,8],[4,3,11],[5,5,15],[6,5,17]]){
  assert.equal(R.inventory({fields:{forca,vigor},equipment:[]}).capacity,cap);
 }
 const item={id:'same',quantidade:'2',espacos:'1'};
 const s={fields:{forca:2,vigor:2},equipment:[item,{...item},{espacos:0,quantidade:3},{tipo:'Carga de munição',quantidade:2}]};
 assert.equal(R.inventory(s).occupied,4);
 s.equipment.push({catalogId:'general-backpack',espacos:0,quantidade:1});
 assert.equal(R.inventory(s).capacity,8);
 assert.equal(R.itemSpaces({nome:'Mochila'}),0);
 assert.equal(R.itemSpaces({alphaEquipmentKind:'ammunition-load',espacos:0}),1);
 s.equipment.push({catalogId:'protection-light',espacos:2,quantidade:1,catalogModifications:['bolsos-adicionais']});
 assert.equal(R.inventory(s).capacity,9);assert.equal(R.inventory(s).occupied,6);
 s.equipment.push({catalogId:'general-backpack',espacos:0,quantidade:1});
 assert.equal(R.inventory(s).capacity,9);assert.equal(R.inventory(s).warnings.length,1);
 assert.equal(R.inventory({fields:{forca:1,vigor:1},equipment:[{nome:'Item desconhecido'}]}).unknown.length,1);
});
test('load thresholds, movement, additions, capacity reduction and active effects preserved',()=>{
 for(const [occupied,status,movement] of [[4,'Normal',9],[5,'Normal',9],[6,'Inventário cheio',9],[7,'Sobrecarregado',6],[8,'Sobrecarregado',6],[9,'Capacidade excedida',null]]){
  const s={fields:{forca:2,vigor:2},equipment:[{quantidade:occupied,espacos:1}],activeEffects:[{nome:'Efeito preservado'}]};
  const before=JSON.stringify(s),load=R.inventory(s);
  assert.equal(load.status,status);assert.equal(load.movement,movement);assert.equal(JSON.stringify(s),before);
 }
 const s={fields:{forca:2,vigor:2,modificadorDeslocamento:-2},equipment:[{quantidade:7,espacos:1}]};
 assert.equal(R.inventory(s).movement,4);assert.equal(R.inventory(s).doubleMovement,8);
 assert(R.canIncreaseInventory(s,{...s,equipment:[{quantidade:8,espacos:1}]}));
 assert(!R.canIncreaseInventory(s,{...s,equipment:[{quantidade:9,espacos:1}]}));
 const reduced={...s,fields:{forca:1,vigor:1}};assert(R.inventory(reduced).exceeded);assert.equal(reduced.equipment[0].quantidade,7);
});
test('round-trip keeps new fields, personal powers, notes and spent resources',()=>{
 const s=M.empty();Object.assign(s.fields,{classe:'Vanguarda',nivel:'3',profissao:'Investigador',pvAtual:'7',pnAtual:'2',bonusCapacidade:'1'});
 s.skills={Artes:'Praticante'};s.abilities=[{nome:'Poder pessoal',efeito:'Preservar'}];s.manifestations=[{nome:'Especial',alphaManifestationKind:'x'}];s.equipment=[{nome:'Personalizado',quantidade:'2',espacos:'1'}];s.notes=[{content:'Anotação'}];
 const saved=M.restore(M.validate(JSON.parse(JSON.stringify(s))));
 assert.equal(saved.fields.profissao,'Investigador');assert.equal(saved.fields.pvAtual,'7');assert.equal(saved.fields.pnAtual,'2');
 assert.deepEqual(plain(saved.equipment),s.equipment);assert.deepEqual(plain(saved.abilities),s.abilities);assert.deepEqual(plain(saved.manifestations),s.manifestations);
});
