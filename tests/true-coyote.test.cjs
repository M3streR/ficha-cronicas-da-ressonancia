const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const window={crypto:require('node:crypto').webcrypto};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../js/coyote-eyes.js'),'utf8'),{window});
const api=window.CoyoteEyes,plain=value=>JSON.parse(JSON.stringify(value));
function fixture(){const data=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/coyote-test.json'),'utf8'));data.fields.nome='Coyote Summers';data.fields.tipoNexo='Nexo Comum';data.fields.pvAtual='7';data.fields.pnAtual='6';data.fields.psAtual='4';data.fields.customField='preservar';data.abilities=[{nome:'Habilidade preexistente',efeito:'Preservar'}];data.customRoot={inventory:['preservar']};return data;}
for(const eye of ['legacy','right','left'])test(`despertar de ${eye}: substitui conjuntos e preserva o restante da cópia`,()=>{
 const original=eye==='legacy'?fixture():plain(api.initialize(fixture()));
 if(eye!=='legacy'){original.coyoteEyes.unlocked=true;original.coyoteEyes.activeEye=eye;original.coyoteEyes.confidentManifestations[0].favorite=true;original.manifestations[0].coyoteRecordId='legacy-id';}
 const snapshot=plain(original),result=plain(api.awaken(original));
 assert.deepEqual(original,snapshot,'a entrada não pode sofrer mutação');
 assert.equal(result.fields.assinatura,'Rei dos Espectros');assert.equal(result.fields.formaConjuracao,'Ambos os Olhos');
 assert.match(result.fields.descricaoAssinatura,/Espectro Benevolente e o Espectro Malévolo/);
 const unchanged=plain(result);unchanged.fields=plain(original.fields);unchanged.abilities=plain(original.abilities);unchanged.manifestations=plain(original.manifestations);
 if(original.coyoteEyes)unchanged.coyoteEyes=plain(original.coyoteEyes);else delete unchanged.coyoteEyes;
 assert.deepEqual(unchanged,original);
 for(const key of Object.keys(original.fields).filter(k=>!['assinatura','formaConjuracao','descricaoAssinatura'].includes(k)))assert.deepEqual(result.fields[key],original.fields[key],key);
 assert.deepEqual(result.abilities.slice(0,-1),original.abilities);
 assert.deepEqual(result.coyoteEyes,{version:2,awakened:true});assert.equal(api.eligible(result),false);assert.equal(api.effectiveEye(result),'both');
 assert.deepEqual(plain(api.activeRecords(result)),result.manifestations);
 assert.deepEqual(result.manifestations.map(x=>x.nome),['Precisão Espectral','Passagem Espectral','Intervenção Espectral']);
 assert.deepEqual(result.manifestations.map(x=>x.custo),['2','2','4']);
 assert(!JSON.stringify(result.manifestations).includes('coyoteRecordId'));
 assert.equal(result.abilities.filter(x=>x.nome==='Visão Espectral').length,1);
 assert.deepEqual(plain(api.awaken(result)),result,'resgate repetido é inerte');
 assert.deepEqual(plain(api.normalize(JSON.parse(JSON.stringify(result.coyoteEyes)))),result.coyoteEyes);
});
test('valida exclusivamente pelo nome, sem exigir registros antigos',()=>{
 const other=fixture();other.fields.nome='Outro personagem';const before=plain(other);assert.throws(()=>api.awaken(other),/só pode/);assert.deepEqual(other,before);
 assert.equal(api.awaken({fields:{nome:'Coyote Summers'},manifestations:[]}).manifestations.length,3);
});
test('textos: conjuração, rerrolagem, três pedidos e restrição específica de Proteja-me',()=>{
 const result=plain(api.awaken(fixture())),[precision,passage,intervention]=result.manifestations;
 assert.equal(precision.acao,'Ação Livre');assert.match(precision.descricao,/Olho Direito/);assert.match(precision.efeito,/mesmo que seja inferior/);assert.match(precision.limitacoes,/apenas uma nova rolagem/);
 assert.equal(passage.acao,'Ação de Movimento');assert.equal(passage.alcance,'9 metros');assert.match(passage.descricao,/Olho Esquerdo/);assert.match(passage.limitacoes,/paredes completamente fechadas/);
 assert.equal(intervention.acao,'Reação');assert.match(intervention.descricao,/Ambos os Olhos/);
 for(const text of ['Proteja-me','Persiga-o','Impeça-o','−1d20','linha de tiro','anulando completamente o dano e os efeitos'])assert(intervention.efeito.includes(text));
 assert.match(intervention.limitacoes,/individualmente 4 PN por utilização/);assert.match(intervention.limitacoes,/exclusivamente ao pedido Proteja-me/);assert.match(intervention.limitacoes,/regras convencionais de Reação/);
 assert.match(result.abilities.at(-1).efeito,/não consome Pontos de Nexo/);
});
test('normalização do despertar descarta referências antigas e captura usa só a lista nova',()=>{
 const result=plain(api.awaken(fixture()));
 assert.deepEqual(plain(api.normalize({...result.coyoteEyes,activeEye:'left',confidentManifestations:[{nome:'órfã'}],blockedRightRecordId:'antigo'})),{version:2,awakened:true});
 api.capture(result,[{nome:'Edição posterior'}]);assert.deepEqual(result.manifestations,[{nome:'Edição posterior'}]);assert.deepEqual(plain(api.awaken(result)),result);
});
