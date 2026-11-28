const{test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),{chromium}=require('playwright');
test('Rolagem rápida real: grupos mistos, histórico, expiração, leitura e nova rolagem',{timeout:90000},async()=>{
 const root=path.resolve(__dirname,'..'),server=http.createServer(async(req,res)=>{try{const file=path.join(root,new URL(req.url,'http://localhost').pathname);res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.html':'text/html','.css':'text/css','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream'}).end(await fs.readFile(file));}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:1366,height:950}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://*.supabase.co/**',r=>r.abort());const base='http://127.0.0.1:'+server.address().port;
  await page.goto(base+'/engine/index.html');await page.waitForFunction(()=>window.characterStorageReady);
  const id=await page.evaluate(async()=>{const id=crypto.randomUUID(),s=createEmptyCharacterState();s.fields.nome='Rolagens fictícias';await writeStoredCharacter(id,s);let m=createEmptyCharacterManager();m=setCharacterSummary(m,id,await createCharacterSummary(s));await writeCharacterManager(m);return id;});
  await page.goto(base+'/ficha.html?character='+id);await page.waitForFunction(()=>window.fichaV2Ready);const frame=page.frames().find(f=>f.url().includes('/engine/'));
  await frame.evaluate(()=>{window.diceCalls=[];window.rollDie=faces=>{diceCalls.push(faces);return diceCalls.length%2?6:4;};});
  await page.clock.install();await page.locator('#quickDiceToggle').click();await page.locator('#quickDiceExpression').fill('1d10 + 1d8 + 3');await page.locator('#quickDiceExpression').press('Enter');
  await page.locator('#quickDiceResult').waitFor();assert.equal(await page.locator('#quickDiceTotal').evaluate(e=>e.value),'13');assert.deepEqual(await frame.evaluate(()=>diceCalls),[10,8]);assert.match(await page.locator('#quickDiceRolls').innerText(),/d10/i);assert.match(await page.locator('#quickDiceRolls').innerText(),/d8/i);
  await frame.waitForFunction(async()=>{const history=await ChroniclesStorage.listRollHistory('character',activeCharacterId,{limit:50});return history.records.some(r=>r.result.expression==='1d10+1d8+3'&&r.result.total===13);});
  await page.mouse.move(0,0);await page.clock.fastForward(5000);
  await page.locator('#quickDiceExpression').fill('1d10+1d8');await page.locator('#quickDiceExpression').press('Enter');await page.clock.fastForward(4000);assert(await page.locator('#quickDiceResult').isVisible(),'Temporizador antigo ocultou a nova rolagem');
  await page.locator('#quickDiceResult').hover();await page.clock.fastForward(12000);assert(await page.locator('#quickDiceResult').isVisible(),'Resultado sumiu durante leitura');
  await page.mouse.move(0,0);await page.clock.fastForward(8001);assert.equal(await page.locator('#quickDiceResult').isVisible(),false);assert(await page.locator('#quickDicePanel').isVisible());
  await page.locator('#quickDiceExpression').press('Enter');await page.locator('#quickDiceResult').waitFor();await page.locator('#quickDiceResult').focus();await page.clock.fastForward(12000);assert(await page.locator('#quickDiceResult').isVisible());
  await page.locator('#quickDiceExpression').focus();await page.clock.fastForward(8001);assert.equal(await page.locator('#quickDiceResult').isVisible(),false);
  await page.locator('#quickDiceExpression').press('Enter');await page.locator('#quickDiceResult').waitFor();await page.locator('#quickDiceClose').click();await page.locator('#quickDiceToggle').click();assert.equal(await page.locator('#quickDiceResult').isVisible(),false,'Resultado anterior reapareceu ao abrir');
  await page.setViewportSize({width:390,height:844});await page.locator('#quickDiceExpression').fill('1d10 + 1d8');await page.locator('#quickDiceExpression').press('Enter');await page.locator('#quickDiceResult').waitFor();assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);
 }finally{await browser.close();server.close();}
});
