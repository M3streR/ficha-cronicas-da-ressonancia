const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http'),{chromium}=require('playwright');
test('dois despertares: nomes, fichas editadas, isolamento, JSON, recursos, revelações e códigos antigos',{timeout:150000},async()=>{
 const root=path.resolve(__dirname,'..'),server=http.createServer(async(req,res)=>{try{const file=path.join(root,new URL(req.url,'http://localhost').pathname),data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.html':'text/html','.css':'text/css','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream'}).end(data);}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
  const context=await browser.newContext(),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://*.supabase.co/**',r=>r.abort());
  const base=process.env.AWAKENINGS_BASE_URL||'http://127.0.0.1:'+server.address().port;
  await page.goto(base+'/engine/index.html');await page.waitForFunction(()=>window.characterStorageReady);
  const originalEyes=JSON.parse(await fs.readFile(path.join(root,'tests/fixtures/coyote-test.json'),'utf8'));
  const seeds=await page.evaluate(async originalEyes=>{
   let manager=createEmptyCharacterManager();const ids={};
   for(const [kind,nome] of [['coyote',' cOyOtE sUmMeRs '],['talia',' TALIA aNGELLE '],['other','Outro personagem']]){
    const s=createEmptyCharacterState();s.statisticsMode='custom';
    Object.assign(s.fields,{nome,assinatura:'Assinatura editada',formaConjuracao:kind==='talia'?'Selos':'Olho Direito',tipoNexo:kind==='talia'?'Nexo Abençoado':'Nexo Comum',classe:'Atirador',nivel:'3',patente:'Cadete',origem:'Origem preservada',afiliacao:'Afiliação preservada',especializacao:'Especialização preservada',pvAtual:'7',pvMax:'33',pnAtual:'6',pnMax:'24',psAtual:'4',psMax:'21'});
    s.futureRoot={inventory:{keep:true}};
    s.equipment=[{nome:'Arma preservada',tipo:'Arma',dano:'1d6',alcance:'9 m',municao:'7',modificacoes:'Anotações',descricao:'Preservar',quantidade:'2',espacos:'1',extra:'legado'}];
    s.enchantments=[{id:crypto.randomUUID(),name:'Selo preservado',principle:'Mitheriun',grade:'I',action:'Velar',target:'Assinatura',customTarget:'',description:'Texto preservado'}];
    s.abilities=[{nome:'Passiva anterior',nivel:'1',custo:'0',acao:'Passiva',frequencia:'',alcance:'',duracao:'',efeito:'Preservar',favorite:true,extra:'metadado preservado'}];
    s.manifestations=Array.from({length:kind==='coyote'?6:3},(_,i)=>({nome:`Manifestação personalizada ${i+1}`,custo:String(i+1),acao:'Livre',alcance:'Curto',alvo:'Pessoal',duracao:'Cena',teste:'',tipo:'',descricao:'Texto alterado pelo jogador',efeito:'Efeito preservado',limitacoes:'',alphaManifestationKind:'common',favorite:i===0,extra:'metadado preservado'}));
    if(kind==='other'){s.manifestations=originalEyes.manifestations;s.fields.assinatura='Fantasmagoria';}
    const id=crypto.randomUUID();ids[kind]=id;await writeStoredCharacter(id,s);manager=setCharacterSummary(manager,id,await createCharacterSummary(s));
   }
   await writeCharacterManager(manager);return ids;
  },originalEyes);
  let frame;
  const read=()=>frame.evaluate(()=>FichaV2Engine.getState());
  const open=async id=>{await page.goto(base+'/ficha.html?character='+id);await page.waitForFunction(()=>window.fichaV2Ready);frame=page.frames().find(f=>f.url().includes('/engine/'));};
  const codes=async()=>{await page.locator('#tab-geral').focus();for(let i=0;i<3;i++)await page.locator('#tab-geral').dispatchEvent('keydown',{key:'ç',code:'Semicolon',bubbles:true});await page.locator('#secret-codes-panel').waitFor({state:'visible'});};
  const submit=async value=>{await page.locator('#codes-input').fill(value);await page.locator('#codes-submit').click();await page.waitForFunction(()=>!document.querySelector('#codes-submit').disabled);};
  await open(seeds.coyote);
  const storedBefore=await frame.evaluate(ids=>Object.fromEntries(Object.entries(ids).map(([k,id])=>[k,readStoredCharacter(id)])),seeds);
  for(const spec of [{kind:'coyote',code:'TRUECOY0TE',wrong:'TALIASEGREDO1',signature:'Rei dos Espectros',passive:'Visão Espectral',theme:'spectral'},{kind:'talia',code:'TALIASEGREDO1',wrong:'TRUECOY0TE',signature:'Absorção de Assinaturas',passive:'Absorção de Assinaturas',theme:'absorption'}]){
   await open(seeds[spec.kind]);const before=await read();assert.equal(await frame.evaluate(()=>CoyoteEyes.eligible(state)),false,'nenhum arquivo original ou estado ocular é necessário');
   await codes();assert(!/TRUECOY0TE|TALIASEGREDO1|Rei dos Espectros|Absorção de Assinaturas/.test(await page.locator('#secret-codes-panel').innerText()));
   await submit(spec.wrong);assert.match(await page.locator('#codes-feedback').innerText(),/só pode ser resgatado/);assert.deepEqual(await read(),before);
   if(spec.kind==='coyote'){await submit('TRUECOYOTE');assert.match(await page.locator('#codes-feedback').innerText(),/não reconhecido/);assert.deepEqual(await read(),before);}
   await frame.evaluate(()=>{window.awakeningWriter=writeStoredCharacter;writeStoredCharacter=()=>{throw Error('TEST_WRITE_FAILURE');};});
   await submit(spec.code);assert.match(await page.locator('#codes-feedback').innerText(),/Não foi possível salvar/);assert.deepEqual(await read(),before);await frame.evaluate(()=>{writeStoredCharacter=window.awakeningWriter;});
   await submit(spec.code);const after=await read();
   assert.equal(after.fields.assinatura,spec.signature);assert.equal(after.abilities.filter(x=>x.nome===spec.passive).length,1);assert.deepEqual(after.abilities.slice(0,-1),before.abilities);
   for(const key of Object.keys(before).filter(k=>!['fields','abilities','manifestations','coyoteEyes'].includes(k)))assert.deepEqual(after[key],before[key],key);
   for(const key of Object.keys(before.fields).filter(k=>!['assinatura','descricaoAssinatura','formaConjuracao','assinaturaDespertada'].includes(k)))assert.equal(after.fields[key],before.fields[key],key);
   if(spec.kind==='talia'){assert.deepEqual(after.manifestations,before.manifestations);assert.equal(after.fields.formaConjuracao,'Selos');assert.equal(after.coyoteEyes,undefined);}
   else{assert.deepEqual(after.manifestations.map(x=>x.nome),['Precisão Espectral','Passagem Espectral','Intervenção Espectral']);assert.deepEqual(after.coyoteEyes,{version:2,awakened:true});assert.equal(after.fields.formaConjuracao,'Ambos os Olhos');assert.equal(await frame.evaluate(()=>CoyoteEyes.toggle()),false);assert.equal(await page.locator('#codes-coyote').isVisible(),false);}
   const reveal=page.locator('#codes-feedback.signature-reveal');assert.equal(await reveal.getAttribute('data-theme'),spec.theme);assert.match(await reveal.innerText(),/ASSINATURA VERDADEIRA DESPERTADA/);assert((await reveal.innerText()).includes(spec.signature.toLocaleUpperCase('pt-BR')));
   for(const width of [1366,390,320]){await page.setViewportSize({width,height:900});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));const box=await reveal.boundingBox();assert(box.x>=0&&box.x+box.width<=width+1);if(process.env.AWAKENINGS_EVIDENCE){await fs.mkdir(process.env.AWAKENINGS_EVIDENCE,{recursive:true});await page.screenshot({path:path.join(process.env.AWAKENINGS_EVIDENCE,`${spec.kind}-${width}.png`),fullPage:true});}}
   await submit(spec.code);assert.deepEqual(await read(),after,'resgate repetido inerte');
   await page.locator('#codes-close').click();await page.locator('[data-tab=manifestacoes]').click();assert.match(await frame.locator('.signature-awakening-description').innerText(),new RegExp(spec.signature));
   await frame.evaluate(()=>saveNow());assert.deepEqual(await read(),after);await page.reload();await page.waitForFunction(()=>window.fichaV2Ready);frame=page.frames().find(f=>f.url().includes('/engine/'));assert.deepEqual(await read(),after);
   const downloaded=page.waitForEvent('download');await frame.evaluate(()=>exportSheet({notify:false}));const exported=JSON.parse(await fs.readFile(await (await downloaded).path(),'utf8'));assert.deepEqual(exported,after);
   const validation=await frame.evaluate(s=>validateImportedSheet(s),exported);assert.equal(validation.valid,true);assert.deepEqual(validation.normalized.fields,after.fields);assert.deepEqual(validation.normalized.manifestations,after.manifestations);assert.deepEqual(validation.normalized.enchantments,after.enchantments);
   await frame.evaluate(async s=>{await FichaV2Engine.importRaw(s);},validation.normalized);assert.deepEqual(await read(),after);assert.equal(await frame.evaluate(code=>SignatureAwakenings.redeem(code),spec.code),true);assert.deepEqual(await read(),after);
   if(spec.kind==='coyote')assert.deepEqual(await frame.evaluate(id=>readStoredCharacter(id),seeds.talia),storedBefore.talia);
   assert.deepEqual(await frame.evaluate(id=>readStoredCharacter(id),seeds.other),storedBefore.other);
  }
  await open(seeds.other);const other=await read();await codes();
  for(const code of ['TRUECOY0TE','TALIASEGREDO1']){await submit(code);assert.match(await page.locator('#codes-feedback').innerText(),/só pode ser resgatado/);assert.deepEqual(await read(),other);}
  await submit('COY');assert.match(await page.locator('#codes-feedback').innerText(),/Código reconhecido/);assert.equal((await read()).coyoteEyes.unlocked,true);
  await submit('coy');assert.match(await page.locator('#codes-feedback').innerText(),/Código reconhecido/);
  const beforeGold=await read();await submit('G0LD');assert.match(await page.locator('#codes-feedback').innerText(),/Código reconhecido/);assert.equal((await read()).goldGeneration.unlocked,true);for(const resource of ['pvAtual','pvMax','pnAtual','pnMax','psAtual','psMax'])assert.equal((await read()).fields[resource],beforeGold.fields[resource]);
  assert.deepEqual(errors,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
