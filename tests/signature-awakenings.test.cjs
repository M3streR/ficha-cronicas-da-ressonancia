const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const window={crypto:require('node:crypto').webcrypto},plain=value=>JSON.parse(JSON.stringify(value));
for(const file of ['coyote-eyes','signature-awakenings'])vm.runInNewContext(fs.readFileSync(path.join(__dirname,`../js/${file}.js`),'utf8'),{window});
const api=window.SignatureAwakenings;
function fixture(nome){return {schemaVersion:'0.3-pre-alpha',fields:{nome,assinatura:'Assinatura editada pelo jogador',formaConjuracao:'Selos',tipoNexo:'Nexo Comum',classe:'Atirador',nivel:'3',especializacao:'Preservar',patente:'Cadete',origem:'Origem',afiliacao:'Afiliação',pvAtual:'7',pvMax:'33',pnAtual:'6',pnMax:'24',psAtual:'4',psMax:'21',forca:'2'},skills:{Pontaria:'Praticante'},manifestations:Array.from({length:6},(_,i)=>({nome:`Manifestação editada ${i}`,custo:String(i),descricao:'Texto livre do jogador',custom:true})),abilities:[{nome:'Passiva anterior',efeito:'Preservar',favorite:true}],equipment:[{nome:'Equipamento',quantidade:'7',custom:{keep:true}}],enchantments:[{id:'selo',description:'Preservar'}],notes:[{content:'Anotação preservada'}],futureRoot:{keep:true}};}
for(const [nome,code] of [[' Coyote Summers ','TRUECOY0TE'],['cOyOtE sUmMeRs','TRUECOY0TE'],[' TALIA ANGELLE ','TALIASEGREDO1'],['talia angelle','TALIASEGREDO1']])test(`${code}: nome normalizado é o único requisito (${nome})`,()=>{
 const source=fixture(nome),before=plain(source),result=plain(api.transform(source,code));assert.deepEqual(source,before);
 assert.equal(api.canRedeem(source,code),true);assert.equal(api.isAwakened(result,code),true);
 for(const key of Object.keys(source).filter(k=>!['fields','abilities','manifestations','coyoteEyes'].includes(k)))assert.deepEqual(result[key],source[key],key);
 for(const key of Object.keys(source.fields).filter(k=>!['assinatura','formaConjuracao','descricaoAssinatura','assinaturaDespertada'].includes(k)))assert.equal(result.fields[key],source.fields[key],key);
 assert.deepEqual(result.abilities.slice(0,-1),source.abilities);
 if(code==='TALIASEGREDO1'){assert.equal(result.fields.assinatura,'Absorção de Assinaturas');assert.equal(result.fields.formaConjuracao,'Selos');assert.deepEqual(result.manifestations,source.manifestations);assert(!Object.hasOwn(result,'coyoteEyes'));}
 else{assert.equal(window.CoyoteEyes.eligible(source),false);assert.deepEqual(result.manifestations.map(x=>x.nome),['Precisão Espectral','Passagem Espectral','Intervenção Espectral']);assert.deepEqual(result.coyoteEyes,{version:2,awakened:true});}
 assert.deepEqual(plain(api.transform(JSON.parse(JSON.stringify(result)),code)),result);
 result.fields.pnAtual='1';result.fields.pvAtual='0';result.fields.psAtual='2';result.abilities.at(-1).favorite=true;
 assert.deepEqual(plain(api.transform(result,code)),result,'repetir não recupera recursos nem desfaz edições');
});
for(const [nome,code] of [['Coyote Summers','TALIASEGREDO1'],['Talia Angelle','TRUECOY0TE'],['Outro personagem','TRUECOY0TE'],['Outro personagem','TALIASEGREDO1'],['','TRUECOY0TE'],['','TALIASEGREDO1']])test(`bloqueia ${code} para ${nome||'nome vazio'}`,()=>{
 const source=fixture(nome),before=plain(source);assert.equal(api.canRedeem(source,code),false);assert.throws(()=>api.transform(source,code),/só pode ser resgatado/);assert.deepEqual(source,before);
});
test('zero obrigatório; nenhum vínculo a conta, arquivo ou dispositivo é exigido',()=>{
 const coyote={fields:{nome:'Coyote Summers'}};assert.throws(()=>api.transform(coyote,'TRUECOYOTE'),/não reconhecido/);assert.equal(api.transform(coyote,' truecoy0te ').fields.assinatura,'Rei dos Espectros');
 const talia={fields:{nome:'Talia Angelle',formaConjuracao:'Selos'}};assert.equal(api.transform(talia,'TALIASEGREDO1').manifestations,undefined);
});
test('Talia: passiva completa, Flor de Absorção e nenhuma criação de manifestação',()=>{
 const original=fixture('Talia Angelle'),result=plain(api.transform(original,'TALIASEGREDO1')),passive=result.abilities.at(-1);
 assert.match(result.fields.descricaoAssinatura,/Flor de Absorção/);assert.equal(passive.nome,'Absorção de Assinaturas');assert.equal(passive.custo,'0 PN');
 for(const phrase of ['atingida diretamente','não anula ou reduz o dano','não consome Pontos de Nexo','Apenas uma manifestação','não pode ser substituída','custo em PN, a ativação, o alcance, a duração e os efeitos','quantas vezes seus Pontos de Nexo permitirem','não concede passivas, encantamentos','Nenhuma manifestação absorvida é armazenada permanentemente','acontece instintivamente','decidir conscientemente','determinada pelo mestre'])assert(passive.efeito.includes(phrase),phrase);
 assert.deepEqual(result.manifestations,original.manifestations);
 assert.deepEqual(Object.keys(result).sort(),Object.keys(original).sort());
});
test('nova passiva não duplica registro existente e mantém suas informações extras',()=>{
 const original=fixture('Talia Angelle');original.abilities.push({nome:'Absorção de Assinaturas',efeito:'Rascunho',favorite:true,custom:'preservado'});
 const result=plain(api.transform(original,'TALIASEGREDO1'));assert.equal(result.abilities.length,2);assert.equal(result.abilities.at(-1).custom,'preservado');assert.equal(result.abilities.at(-1).favorite,true);
});
