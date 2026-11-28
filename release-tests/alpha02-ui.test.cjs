const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),{chromium}=require('playwright');
test('Alpha 02 UI: classes, required skills, inventory limits, JSON and touch layouts',{timeout:90000},async()=>{
 const root=path.resolve(__dirname,'..'),server=http.createServer(async(req,res)=>{
  const file=path.join(root,new URL(req.url,'http://localhost').pathname);
  try{const bytes=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.html':'text/html','.css':'text/css','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream'}).end(bytes);}
  catch{res.writeHead(404).end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();
 try{
 const page=await browser.newPage({viewport:{width:1366,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.accept());await page.route('https://*.supabase.co/**',r=>r.abort());
 await page.goto('http://localhost:'+server.address().port+'/engine/index.html');await page.waitForFunction(()=>window.characterStorageReady);
 const outcome=await page.evaluate(async()=>{
  let checks=0;
  for(const classe of Object.keys(CronicasAlphaCharacterRules.required))for(let nivel=1;nivel<=11;nivel++){
   const s=createEmptyCharacterState();
   Object.assign(s.fields,{classe,nivel:String(nivel),forca:'2',vigor:'2',intelecto:'1',pvAtual:'7',pnAtual:'30',psAtual:'9'});
   s.abilities=[{nome:'Poder pessoal',efeito:'Preservar'}];
   restoreState(s);
   const cards=[...document.querySelectorAll('.automatic-class-ability')];
   if(cards.length!==[1,4,7,10].filter(n=>n<=nivel).length)throw Error('Habilidades '+classe+' '+nivel);
   if(document.querySelectorAll('#listaHabilidades .editable-card:not(.automatic-class-ability)').length!==1)throw Error('Perda personalizada');
   const required=CronicasAlphaCharacterRules.required[classe];
   const row=[...document.querySelectorAll('#listaPericias .skill-row')].find(r=>r.dataset.skill===required);
   if(row.querySelector('select').value!=='Praticante')throw Error('Perícia obrigatória '+classe);
   syncClassAbility();
   if(document.querySelectorAll('.automatic-class-ability').length!==cards.length)throw Error('Duplicação');
   checks++;
  }
  const s=createEmptyCharacterState();Object.assign(s.fields,{classe:'Vanguarda',nivel:'3',forca:'2',vigor:'2',intelecto:'1',pvAtual:'7',pnAtual:'10',psAtual:'9'});
  const old=createEmptyCharacterState();Object.assign(old.fields,{nivel:'3',forca:'6',vigor:'6'});
  const legacy=validateImportedSheet(old);
  if(!legacy.valid||legacy.normalized.fields.forca!=='6'||legacy.normalized.fields.vigor!=='6')throw Error('Importação alterou atributos antigos');
  const custom=createEmptyCharacterState();custom.statisticsMode='custom';custom.fields.classe='Arcano';
  restoreState(custom);
  if(document.querySelectorAll('.automatic-class-ability').length||CronicasCombatRules.abilities(custom).length)throw Error('Ameaça recebeu habilidades de PC');
  s.skills={Artes:'Praticante'};s.manifestations=[{nome:'Poder comum'},{nome:'Especial',alphaManifestationKind:'x'}];
  s.equipment=[{nome:'Carga fictícia',quantidade:'3',espacos:'2'}];
  restoreState(s);
  const ability=document.querySelector('.automatic-class-ability');
  const use=[...ability.querySelectorAll('button')].find(b=>b.textContent.includes('Registrar uso'));
  if(!use)throw Error('Controle de custo ausente');
  use.click();if(numberValue('pnAtual')!==9)throw Error('Custo incorreto');
  document.getElementById('pnAtual').value='0';use.click();if(numberValue('pnAtual')!==0)throw Error('PN negativo');
  const quantity=document.querySelector('#listaEquipamentos [data-field=quantidade]');
  quantity.value='4';quantity.dispatchEvent(new Event('input',{bubbles:true}));
  if(!document.getElementById('alpha-load-status').textContent.includes('8/6'))throw Error('Carga não atualizou');
  quantity.value='5';quantity.dispatchEvent(new Event('input',{bubbles:true}));
  if(quantity.value!=='4')throw Error('Excesso voluntário não rejeitado');
  document.getElementById('forca').value='1';document.getElementById('forca').dispatchEvent(new Event('change',{bubbles:true}));
  if(!document.getElementById('alpha-load-warning').textContent.includes('Capacidade excedida'))throw Error('Redução capacidade');
  if(document.querySelectorAll('#listaEquipamentos .editable-card').length!==1)throw Error('Item excluído');
  document.getElementById('alpha-profession').value='Médico';document.getElementById('alpha-profession').dispatchEvent(new Event('input',{bubbles:true}));
  captureState();const exported=cloneCharacterState(),validation=validateImportedSheet(JSON.parse(JSON.stringify(exported)));
  if(!validation.valid)throw Error(validation.message);
  if(validation.normalized.equipment[0].quantidade!=='4'||validation.normalized.equipment[0].espacos!=='2')throw Error('JSON inventário');
  if(validation.normalized.manifestations[1].alphaManifestationKind!=='x')throw Error('JSON X');
  await writeStoredCharacter('local-alpha02',validation.normalized);
  restoreState(readStoredCharacter('local-alpha02'));
  if(document.getElementById('alpha-profession').value!=='Médico')throw Error('Profissão não persistiu');
  if(document.querySelector('#listaEquipamentos [data-field=quantidade]').value!=='4')throw Error('Equipamento não persistiu');
  if(document.getElementById('alphaManifestations')||document.getElementById('alpha-load-bar'))throw Error('Painel antigo ainda presente');
  if(!document.querySelector('.panel-title-row #alpha-load-status'))throw Error('Contador fora do cabeçalho');
  discardPendingSave();
  showCharacterSheetView();document.getElementById('contentTabEquipamentos').click();
  return checks;
 });
 assert.equal(outcome,55);assert.deepEqual(errors,[]);
 await fs.mkdir(path.join(root,'release-tests/evidence'),{recursive:true});
 for(const width of [320,390,768,1366]){
  await page.setViewportSize({width,height:900});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'corte em '+width);
  if(width===390||width===1366)await page.screenshot({path:path.join(root,'release-tests/evidence/alpha02-inventory-'+width+'.png'),fullPage:true});
 }
 }finally{await browser.close();server.close();}
});
