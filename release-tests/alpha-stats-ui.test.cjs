const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),http=require('node:http'),path=require('node:path'),{chromium}=require('playwright');
test('Alpha 2.0 browser: DOM, imports, all levels and saved characters', {timeout:90000},async()=>{
 const root=path.resolve(__dirname,'..');
 const server=http.createServer(async(req,res)=>{
  const file=path.join(root,new URL(req.url,'http://localhost').pathname);
  try{const data=await fs.readFile(file);res.writeHead(200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream'}).end(data);}catch{res.writeHead(404).end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch();
 try{
  const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://*.supabase.co/**',r=>r.abort());
  await page.goto('http://127.0.0.1:'+server.address().port+'/engine/index.html');
  await page.waitForFunction(()=>window.characterStorageReady);
  const count=await page.evaluate(async()=>{
   const classes=['Vanguarda','Atirador','Arcano','Guardião Bastião','Guardião Regente'];
   let checks=0;
   for(const classe of classes)for(let nivel=1;nivel<=11;nivel++){
    const sheet=createEmptyCharacterState();
    Object.assign(sheet.fields,{classe,nivel:String(nivel),vigor:'2',intelecto:'2',pvAtual:'7',pnAtual:'3',psAtual:'9',pvMax:'0',pnMax:'0',psMax:String(20+(nivel-1)*2)});
    restoreState(sheet);
    const expected=CronicasAlphaStats.maximums({classe,nivel,vigor:2,intelecto:2});
    for(const key of ['pvMax','pnMax','psMax']){
     if(Number(document.getElementById(key).value)!==expected[key])throw Error(classe+' '+nivel+' '+key);
    }
    if(Number(document.getElementById('defesaTotal').textContent)!==CronicasAlphaStats.classes[classe].defense)throw Error('DEF '+classe);
    if(Number(document.getElementById('limiarRessonancia').value)!==CronicasAlphaStats.threshold({classe,nivel,intelecto:2}))throw Error('LR '+classe);
    if(document.getElementById('pvAtual').value!=='7')throw Error('Recursos recuperados');
    checks++;
   }
   const old=createEmptyCharacterState();
   Object.assign(old.fields,{nome:'Alpha fictício',classe:'Vanguarda',nivel:'3',vigor:'2',intelecto:'2',pvAtual:'37',pvMax:'38',pnAtual:'4',pnMax:'14',psAtual:'8',psMax:'24'});
   const imported=validateImportedSheet(old);if(!imported.valid)throw Error('Importação');
   restoreState(imported.normalized);captureState();
   if(state.fields.pvMax!=='33'||state.fields.pnMax!=='19'||state.fields.pvAtual!=='37')throw Error('Migração UI');
   document.getElementById('classe').value='Guardião Bastião';
   document.getElementById('classe').dispatchEvent(new Event('input',{bubbles:true}));
   if(document.getElementById('pvMax').value!=='40'||document.getElementById('defesaTotal').textContent!=='15'||document.getElementById('limiarRessonancia').value!=='14')throw Error('Mudança de caminho');
   captureState();
   const exported=cloneCharacterState();
   const roundtrip=validateImportedSheet(JSON.parse(JSON.stringify(exported)));
   if(!roundtrip.valid)throw Error('Reimportação');
   await writeStoredCharacter('local-alpha-test',roundtrip.normalized);
   const loaded=readStoredCharacter('local-alpha-test');
   restoreState(loaded);
   if(document.getElementById('pvAtual').value!=='37'||document.getElementById('pnAtual').value!=='4'||document.getElementById('pvMax').value!=='40')throw Error('Reabertura');
   discardPendingSave();
   return checks;
  });
  assert.equal(count,55);assert.deepEqual(errors,[]);
 }finally{await browser.close();server.close();}
});
