const{test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),{chromium}=require('playwright');
test('Alpha 03: aba real, opções filtradas, CRUD, legado, JSON, mobile e recursos preservados',{timeout:120000},async()=>{
 const root=path.resolve(__dirname,'..'),server=http.createServer(async(req,res)=>{try{const file=path.join(root,new URL(req.url,'http://localhost').pathname);res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.html':'text/html','.css':'text/css','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream'}).end(await fs.readFile(file));}catch{res.writeHead(404).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();
 try{
 const page=await browser.newPage({viewport:{width:1366,height:950}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('https://*.supabase.co/**',r=>r.abort());const base='http://127.0.0.1:'+server.address().port;
 await page.goto(base+'/engine/index.html');await page.waitForFunction(()=>window.characterStorageReady);
 const legacy=await page.evaluate(async()=>{
  const id=crypto.randomUUID(),s=createEmptyCharacterState();s.fields.nome='Encantamentos fictícios';
  const old={id:'legacy-e1',name:'Selo antigo',principle:'Psique',grade:'II',action:'Conectar',target:'Personalizado',customTarget:'Objeto especial',description:'Custo: 2 PN.\nDuração: uma cena.\nEfeito personalizado.',cost:'2 PN',duration:'Uma cena',effects:{preservar:true}};
  s.enchantments=[old];await writeStoredCharacter(id,s);let m=createEmptyCharacterManager();m=setCharacterSummary(m,id,await createCharacterSummary(s));await writeCharacterManager(m);return{id,old};
 });
 await page.goto(base+'/ficha.html?character='+legacy.id);await page.waitForFunction(()=>window.fichaV2Ready);await page.locator('[data-tab=encantamentos]').click();
 let frame=page.frames().find(f=>f.url().includes('/engine/'));const list=frame.locator('#v2-enchantments'),modal=frame.locator('#appModal');await list.getByRole('button',{name:'+ Adicionar Encantamento',exact:true}).waitFor();
 await list.getByRole('button',{name:'+ Adicionar Encantamento',exact:true}).click();await modal.locator('[name=name]').fill('Selo Alpha');await modal.locator('[name=description]').fill('Efeito manual, sem bônus gerado.');
 const principles=await modal.locator('[name=principle] option').evaluateAll(options=>options.map(o=>({value:o.value,text:o.textContent})));
 assert.deepEqual(principles,[{value:'Juvérion',text:'Juvérion — Justiça'},{value:'Livraris',text:'Livraris — Liberdade'},{value:'Mitheriun',text:'Mitheriun — Mistério'},{value:'Hamyria',text:'Hamyria — Harmonia'},{value:'Criathis',text:'Criathis — Criatividade'}]);
 assert.deepEqual(await modal.locator('[name=target] option').allTextContents(),['Assinatura','Arma','Proteção']);
 const exclusive={Juvérion:'Retribuir',Livraris:'Desprender',Mitheriun:'Velar',Hamyria:'Sintonizar',Criathis:'Reconfigurar'};
 for(const [principle,verb]of Object.entries(exclusive)){
  await modal.locator('[name=principle]').selectOption(principle);
  assert.equal(await modal.locator('[name=action] option').evaluateAll(options=>options.filter(o=>o.value).length),8);
  if(principle!=='Juvérion')assert.equal(await modal.locator('[name=action]').inputValue(),'');
  await modal.locator('[name=action]').selectOption(verb);await modal.locator('[name=target]').selectOption('Arma');assert.match(await modal.locator('.enchantment-formula').innerText(),new RegExp(principle+' \\+ '+verb+' \\+ Arma'));
 }
 await fs.mkdir(path.join(root,'release-tests/evidence'),{recursive:true});await page.screenshot({path:path.join(root,'release-tests/evidence/alpha03-enchantments-desktop.png'),fullPage:true});
 await page.setViewportSize({width:390,height:844});assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:path.join(root,'release-tests/evidence/alpha03-enchantments-mobile.png'),fullPage:true});await page.setViewportSize({width:1366,height:950});
 await modal.getByRole('button',{name:'Salvar Encantamento',exact:true}).click();await list.locator('.enchantment-card').nth(1).waitFor();
 await list.locator('.enchantment-card').nth(1).locator('summary').click();await list.locator('.enchantment-card').nth(1).getByRole('button',{name:'Editar',exact:true}).click();
 await modal.locator('[name=grade]').selectOption('III');await modal.locator('[name=name]').fill('Selo atualizado');await modal.getByRole('button',{name:'Salvar Encantamento',exact:true}).click();await list.getByText('Selo atualizado',{exact:true}).waitFor();
 await list.locator('.enchantment-card').first().locator('summary').click();await list.locator('.enchantment-card').first().getByRole('button',{name:'Editar',exact:true}).click();
 assert.equal(await modal.locator('[name=principle]').inputValue(),'Psique');assert.equal(await modal.locator('[name=action]').inputValue(),'Conectar');assert.equal(await modal.locator('[name=customTarget]').inputValue(),'Objeto especial');
 await modal.locator('[name=name]').fill('Selo antigo renomeado');await modal.getByRole('button',{name:'Salvar Encantamento',exact:true}).click();await list.getByText('Selo antigo renomeado',{exact:true}).waitFor();
 const expectedOld={...legacy.old,name:'Selo antigo renomeado'};
 let stored=await frame.evaluate(()=>FichaV2Engine.getState());assert.deepEqual(stored.enchantments[0],expectedOld);
 const imported=await frame.evaluate(s=>validateImportedSheet(JSON.parse(JSON.stringify(s))),stored);assert(imported.valid);assert.deepEqual(imported.normalized.enchantments,stored.enchantments);
 const downloadPromise=page.waitForEvent('download');await frame.evaluate(()=>exportSheet({notify:false}));const download=await downloadPromise;const exported=JSON.parse(await fs.readFile(await download.path(),'utf8'));assert.deepEqual(exported.enchantments,stored.enchantments);
 await list.getByRole('button',{name:'+ Adicionar Encantamento',exact:true}).click();await modal.locator('[name=name]').fill('Terceiro selo');await modal.locator('[name=action]').selectOption('Aprimorar');await modal.locator('[name=description]').fill('Definido pelo mestre');await modal.getByRole('button',{name:'Salvar Encantamento',exact:true}).click();await list.locator('.enchantment-card').nth(2).waitFor();assert(await list.getByRole('button',{name:'+ Adicionar Encantamento',exact:true}).isDisabled());
 await list.locator('.enchantment-card').nth(2).locator('summary').click();await list.locator('.enchantment-card').nth(2).getByRole('button',{name:'Remover',exact:true}).click();await modal.getByRole('button',{name:'Confirmar abandono',exact:true}).click();await list.locator('.enchantment-card').nth(2).waitFor({state:'detached'});assert.equal(await list.locator('.enchantment-card').count(),2);
 await list.locator('.enchantment-card').first().locator('summary').click();await list.locator('.enchantment-card').first().getByRole('button',{name:'Editar',exact:true}).click();await modal.locator('[name=principle]').selectOption('Mitheriun');await modal.locator('[name=action]').selectOption('Velar');await modal.locator('[name=target]').selectOption('Assinatura');await modal.getByRole('button',{name:'Salvar Encantamento',exact:true}).click();await list.getByText('Selo antigo renomeado',{exact:true}).waitFor();
 stored=await frame.evaluate(()=>FichaV2Engine.getState());assert.deepEqual(stored.enchantments[0],{...expectedOld,principle:'Mitheriun',action:'Velar',target:'Assinatura'});const beforeReload=stored;
 await page.reload();await page.waitForFunction(()=>window.fichaV2Ready);frame=page.frames().find(f=>f.url().includes('/engine/'));stored=await frame.evaluate(()=>FichaV2Engine.getState());assert.deepEqual(stored.enchantments,beforeReload.enchantments);assert.equal(stored.fields.pnAtual,beforeReload.fields.pnAtual);assert.deepEqual(errors,[]);
 }finally{await browser.close();server.close();}
});
