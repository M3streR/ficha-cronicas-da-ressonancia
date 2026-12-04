const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),{chromium}=require('playwright');
test('despertar: código real, cópia isolada, persistência, exportação/importação e rollback',{timeout:120000},async()=>{
 const root=path.resolve(__dirname,'..'),server=http.createServer(async(req,res)=>{try{const file=path.join(root,new URL(req.url,'http://localhost').pathname);res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.html':'text/html','.css':'text/css','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream'}).end(await fs.readFile(file));}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
 browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 const context=await browser.newContext(),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://*.supabase.co/**',r=>r.abort());const base='http://127.0.0.1:'+server.address().port;
 await page.goto(base+'/engine/index.html');await page.waitForFunction(()=>window.characterStorageReady);
 const raw=JSON.parse(await fs.readFile(path.join(root,'tests/fixtures/coyote-test.json'),'utf8'));
 const seed=await page.evaluate(async raw=>{
  const s=cloneCharacterState(raw);s.fields.nome='Coyote Summers';s.fields.tipoNexo='Nexo Comum';s.fields.pvAtual='7';s.fields.pnAtual='6';s.fields.psAtual='4';s.fields.origem='Origem preservada';s.futureRoot={preservar:true};
  s.abilities=[{nome:'Outra habilidade',nivel:'1',custo:'',acao:'',frequencia:'',alcance:'',duracao:'',efeito:'Preservar'}];
  s.equipment=[{nome:'Arma de teste',tipo:'Arma',dano:'1d6',alcance:'9 m',municao:'7',descricao:'Preservar',modificacoes:'',quantidade:'1',espacos:'1'}];
  s.coyoteEyes=CoyoteEyes.initialize(s).coyoteEyes;s.coyoteEyes.unlocked=true;s.coyoteEyes.activeEye='left';
  const id=crypto.randomUUID(),otherId=crypto.randomUUID(),other=cloneCharacterState(s);other.fields.nome='Outro personagem';
  await writeStoredCharacter(id,s);await writeStoredCharacter(otherId,other);let m=createEmptyCharacterManager();for(const[key,value]of [[id,s],[otherId,other]])m=setCharacterSummary(m,key,await createCharacterSummary(value));await writeCharacterManager(m);return{id,otherId};
 },raw);
 await page.goto(base+'/ficha.html?character='+seed.id);await page.waitForFunction(()=>window.fichaV2Ready);
 let frame=page.frames().find(f=>f.url().includes('/engine/'));
 const read=()=>frame.evaluate(()=>FichaV2Engine.getState());
 const before=await read(),otherBefore=await frame.evaluate(id=>readStoredCharacter(id),seed.otherId);
 const automaticCount=await frame.locator('#listaHabilidades .automatic-class-ability').count();
 const openCodes=async()=>{await page.locator('#tab-geral').focus();for(let i=0;i<3;i++)await page.locator('#tab-geral').dispatchEvent('keydown',{key:'ç',code:'Semicolon',bubbles:true});await page.locator('#secret-codes-panel').waitFor({state:'visible'});};
 const submit=async code=>{await page.locator('#codes-input').fill(code);await page.locator('#codes-submit').click();await page.waitForFunction(()=>!document.querySelector('#codes-submit').disabled);};
 await openCodes();
 assert(!/TRUECOY0TE|Rei dos Espectros|Visão Espectral/.test(await page.locator('#secret-codes-panel').innerText()));
 await submit('TRUECOYOTE');assert.match(await page.locator('#codes-feedback').innerText(),/não reconhecido/);assert.deepEqual(await read(),before);
 // A failed local write must restore both the visible left-eye list and all prior fields.
 await frame.evaluate(()=>{window.trueCoyoteOriginalWriter=writeStoredCharacter;writeStoredCharacter=()=>{throw Error('TEST_WRITE_FAILURE');};});
 await submit('TRUECOY0TE');assert.match(await page.locator('#codes-feedback').innerText(),/Não foi possível salvar/);assert.deepEqual(await read(),before);
 await frame.evaluate(()=>{writeStoredCharacter=window.trueCoyoteOriginalWriter;});
 await submit('TRUECOY0TE');assert.equal(await page.locator('#codes-feedback').textContent(),'ASSINATURA VERDADEIRA DESPERTADA\n\nREI DOS ESPECTROS');
 const after=await read(),expected=await frame.evaluate(s=>CoyoteEyes.awaken(s),before);
 assert.deepEqual(after,expected);assert.deepEqual(after.coyoteEyes,{version:2,awakened:true});
 assert.equal(after.fields.pvAtual,'7');assert.equal(after.fields.pnAtual,'6');assert.equal(after.fields.psAtual,'4');
 assert.equal(await frame.locator('#listaHabilidades .automatic-class-ability').count(),automaticCount);
 assert.equal(await page.locator('#codes-coyote').isVisible(),false);assert.equal(await frame.locator('#coyoteEyeLabel').isVisible(),false);
 await submit('TRUECOY0TE');assert.deepEqual(await read(),after);
 if(process.env.TRUE_COYOTE_EVIDENCE){await page.setViewportSize({width:390,height:844});await page.screenshot({path:process.env.TRUE_COYOTE_EVIDENCE,fullPage:true});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.setViewportSize({width:1280,height:900});}
 await submit('COY');assert.match(await page.locator('#codes-feedback').innerText(),/não possui os registros/);assert.deepEqual(await read(),after);
 await page.locator('#codes-close').click();await page.locator('[data-tab=manifestacoes]').click();
 assert.equal(await frame.locator('#listaManifestacoes .manifestation-card').count(),3);
 assert.match(await frame.locator('.coyote-signature-description').innerText(),/Espectro Benevolente e o Espectro Malévolo/);
 assert.equal(await frame.evaluate(()=>CoyoteEyes.toggle()),false);
 await frame.evaluate(()=>saveNow());assert.deepEqual(await read(),after);
 await page.reload();await page.waitForFunction(()=>window.fichaV2Ready);frame=page.frames().find(f=>f.url().includes('/engine/'));assert.deepEqual(await read(),after);
 const downloadPromise=page.waitForEvent('download');await frame.evaluate(()=>exportSheet({notify:false}));const download=await downloadPromise,exported=JSON.parse(await fs.readFile(await download.path(),'utf8'));assert.deepEqual(exported,after);
 const validated=await frame.evaluate(s=>validateImportedSheet(s),exported);assert.equal(validated.valid,true);assert.deepEqual(validated.normalized.coyoteEyes,after.coyoteEyes);assert.deepEqual(validated.normalized.manifestations,after.manifestations);
 await frame.evaluate(async s=>{await FichaV2Engine.importRaw(s);},validated.normalized);assert.deepEqual(await read(),after);
 assert.equal(await frame.evaluate(()=>CoyoteEyes.redeemTrueSignature()),true);assert.deepEqual(await read(),after);
 assert.deepEqual(await frame.evaluate(id=>readStoredCharacter(id),seed.otherId),otherBefore);
 await page.goto(base+'/ficha.html?character='+seed.otherId);await page.waitForFunction(()=>window.fichaV2Ready);frame=page.frames().find(f=>f.url().includes('/engine/'));
 assert.equal(await frame.evaluate(()=>CoyoteEyes.toggle()),true);assert.equal((await read()).coyoteEyes.activeEye,'right');
 assert.equal(await frame.evaluate(()=>CoyoteEyes.toggle()),true);assert.equal((await read()).coyoteEyes.activeEye,'left');
 const otherLoaded=await read();await openCodes();await submit('TRUECOY0TE');assert.match(await page.locator('#codes-feedback').innerText(),/só pode ser resgatado/);assert.deepEqual(await read(),otherLoaded);
 assert.deepEqual(errors,[]);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
