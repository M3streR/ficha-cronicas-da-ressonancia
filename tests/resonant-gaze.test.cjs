const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const window={},plain=value=>JSON.parse(JSON.stringify(value));
for(const file of ['coyote-eyes','resonant-gaze','signature-awakenings'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,`../js/${file}.js`),'utf8'),{window});
const gaze=window.ResonantGaze,codes=window.SignatureAwakenings;
const fixture=()=>({fields:{nome:'Khalissa Aiye',assinatura:'Preservar',formaConjuracao:'Selos',tipoNexo:'Nexo Comum',classe:'Arcano',especializacao:'Preservar',nivel:'4',pvAtual:'13',pvMax:'27',pnAtual:'7',pnMax:'9',psAtual:'5',psMax:'21'},skills:{Pontaria:'Praticante'},abilities:[{nome:'Passiva convencional'}],manifestations:[{nome:'Manifestação convencional'}],equipment:[{nome:'Item',quantidade:'3'}],enchantments:[{id:'antigo'}],futureRoot:{keep:true}});
for(const value of ['CONSTELAÇÃOKHA','constelaçãokha',' CONSTELAÇÃOKHA ','CONSTELAÇÃOKHA'.normalize('NFD')])test(`código acentuado reconhecido: ${JSON.stringify(value)}`,()=>{
 const source=fixture();source.fields.nome='  kHaLiSsA AiYe  ';const before=plain(source),result=plain(codes.transform(source,value));
 assert.deepEqual(source,before);assert.equal(gaze.unlocked(result),true);const {resonantGaze,...rest}=result;assert.deepEqual(rest,source);
 assert.equal(resonantGaze.passives.length,2);assert.equal(resonantGaze.abilities.length,1);assert.equal(resonantGaze.abilities[0].cost,2);
 assert.deepEqual(plain(codes.transform(JSON.parse(JSON.stringify(result)),value)),result);
});
for(const nome of ['Coyote Summers','Talia Angelle','Outro personagem',''])test(`outros nomes não resgatam o Olhar: ${nome||'vazio'}`,()=>{
 const source=fixture();source.fields.nome=nome;assert.throws(()=>codes.transform(source,'CONSTELAÇÃOKHA'),/só pode ser resgatado/);assert.equal(source.resonantGaze,undefined);
});
test('acentos não são removidos e não há dependência de arquivo, conta ou UUID',()=>{
 assert.throws(()=>codes.transform(fixture(),'CONSTELACAOKHA'),/não reconhecido/);
 assert.equal(gaze.unlocked(codes.transform({fields:{nome:'Khalissa Aiye'}},'CONSTELAÇÃOKHA')),true);
});
test('duas passivas sem custo e uma habilidade ocular completa, sem capacidades extras',()=>{
 const initial=plain(gaze.initial());assert.deepEqual(initial.passives.map(x=>x.name),['Visão do Passado','Radar de Constelações']);assert(initial.passives.every(x=>x.cost===0));
 const record=initial.abilities[0];assert.equal(record.name,'Núcleo Estelar');assert.equal(record.activation,'Ação Livre');assert.equal(record.range,'Visual');assert.equal(record.duration,'Até o final do próximo turno de Khalissa');assert.match(record.effect,/\+2d6 de dano adicional/);
 for(const phrase of ['indivíduo, objeto ou estrutura','Apenas um núcleo estelar','apenas uma vez por ativação','ao consumir seu benefício','não representa necessariamente uma vulnerabilidade anatômica'])assert(record.limitations.includes(phrase));
 assert.equal(gaze.normalize(undefined),undefined);assert.equal(gaze.unlocked(fixture()),false);
});
test('estrutura portátil extensível valida IDs, custos e tipos sem gerar dados em fichas antigas',()=>{
 const value=gaze.initial();value.abilities.push({...value.abilities[0],id:'future-ability',name:'Capacidade futura de teste',cost:3,custom:'preservado'});
 assert.deepEqual(plain(gaze.normalize(JSON.parse(JSON.stringify(value)))),plain(value));
 assert.throws(()=>gaze.normalize({...value,passives:[value.passives[0],value.passives[0]]}),/duplicada/);
 assert.throws(()=>gaze.normalize({...value,abilities:[{...value.abilities[0],cost:-1}]}),/Custo/);
 assert.throws(()=>gaze.normalize({...value,passives:[{...value.passives[0],cost:2}]}),/Custo/);
 assert.throws(()=>gaze.normalize({...value,version:999}),/inválidos/);
 assert.throws(()=>gaze.normalize({...value,abilities:[{...value.abilities[0],description:{unsafe:true}}]}),/Texto/);
});
test('resgate repetido mantém gastos posteriores e capacidades editadas sem regenerar',()=>{
 const source=plain(gaze.awaken(fixture()));source.fields.pnAtual='1';source.resonantGaze.abilities[0].description='Anotação posterior';
 assert.deepEqual(plain(gaze.awaken(source)),source);assert.equal(codes.revelation('CONSTELAÇÃOKHA').title,'OLHAR RESSONANTE');assert.equal(codes.revelation('CONSTELAÇÃOKHA').subtitle,'NOVA CAPACIDADE DESPERTADA');
});
