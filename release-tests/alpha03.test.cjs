const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const expected={Juvérion:['Justiça','Retribuir','Compensar'],Livraris:['Liberdade','Desprender','Flexibilizar'],Mitheriun:['Mistério','Velar','Perscrutar'],Hamyria:['Harmonia','Sintonizar','Estabilizar'],Criathis:['Criatividade','Adaptar','Reconfigurar']};
const universal=['Aprimorar','Fortalecer','Reforçar','Prolongar','Estender','Agilizar'];
const plain=v=>JSON.parse(JSON.stringify(v));
for(const source of ['js/enchantments.js','engine/js/enchantments.js']){
 const window={addEventListener(){}};vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'..',source),'utf8'),{window,document:{},JSON,Object});const api=window.Enchantments;
 const sample=(extra={})=>({id:'e1',name:'Selo de teste',principle:'Juvérion',grade:'I',action:'Retribuir',target:'Arma',customTarget:'',description:'Efeito definido pelo mestre.\nSegunda linha.',...extra});
 test(source+': cinco Princípios, seis Verbos universais, dez exclusivos e três Manifestações',()=>{
  assert.deepEqual(Object.keys(api.principles),Object.keys(expected));assert.deepEqual(plain(api.universalVerbs),universal);assert.deepEqual(plain(api.targets),['Assinatura','Arma','Proteção']);
  for(const [name,[meaning,...exclusive]] of Object.entries(expected)){assert.equal(api.meanings[name],meaning);assert.deepEqual(plain(api.verbs(name)),[...universal,...exclusive]);assert.equal(new Set(api.verbs(name)).size,8);}
 });
 test(source+': fórmulas válidas e bloqueio de exclusivos incompatíveis',()=>{
  for(const [principle,[,...exclusive]]of Object.entries(expected))for(const grade of ['I','II','III'])for(const action of [...universal,...exclusive])for(const target of api.targets){const item=sample({principle,grade,action,target});assert.deepEqual(plain(api.validate([item],{strictFormula:true}))[0],item);assert.equal(api.formula(item),`${principle} + ${action} + ${target}`);}
  for(const [principle]of Object.entries(expected))for(const [other,[,...exclusive]]of Object.entries(expected))if(principle!==other)for(const action of exclusive)assert.throws(()=>api.validate([sample({principle,action})],{strictFormula:true}));
  assert.throws(()=>api.validate([sample({principle:'Estrutura'})],{strictFormula:true}));
  assert.throws(()=>api.validate([sample({target:'Personalizado',customTarget:'Objeto'})],{strictFormula:true}));
 });
 test(source+': JSON antigo e campos personalizados preservados sem conversão',()=>{
  for(const principle of ['Estrutura','Ruptura','Psique','Fluxo','Vínculo']){
   const old=sample({name:'  Selo antigo  ',principle,action:'Conectar',target:'Personalizado',customTarget:'Objeto especial',cost:'2 PN',duration:'Uma cena',effects:{texto:'Manter exatamente',bonus:7},future:{custom:true}});
   const before=JSON.stringify(old),result=api.validate(JSON.parse(JSON.stringify([old])))[0];assert.deepEqual(plain(result),old);assert.equal(JSON.stringify(old),before);assert.equal(api.formula(result),`${principle} + Conectar + Objeto especial`);
  }
 });
 test(source+': limite de três, graus e identidade continuam validados',()=>{
  assert.equal(api.validate().length,0);assert.equal(api.validate([sample(),sample({id:'e2'}),sample({id:'e3'})]).length,3);
  assert.throws(()=>api.validate([sample(),sample()]));assert.throws(()=>api.validate([sample(),sample({id:'e2'}),sample({id:'e3'}),sample({id:'e4'})]));assert.throws(()=>api.validate([sample({grade:'IV'})]));
 });
}
