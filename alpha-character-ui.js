/* Engine integration. Mutations continue through the existing save pipeline. */
(function() {
  'use strict';
  const R=window.CronicasAlphaCharacterRules;
  const originalAdd=addDynamicCard,originalRestore=restoreState,originalClass=syncClassAbility;
  const originalCommit=commitAttributeValue,originalCapture=captureState;
  let summary,previousInventory=null,queued=false;
  function character() {
    return {statisticsMode:state.statisticsMode,fields:{...state.fields,
      classe:document.getElementById('classe').value,nivel:numberValue('nivel'),
      forca:numberValue('forca'),vigor:numberValue('vigor'),
      bonusCapacidade:document.getElementById('alpha-capacity-bonus')?.value||'0',
      modificadorDeslocamento:document.getElementById('alpha-movement-modifier')?.value||'0'
    },equipment:captureDynamicList('listaEquipamentos')};
  }
  function setup(){
    const host=document.getElementById('listaEquipamentos');
    if(!host||summary)return;
    summary=document.createElement('details');summary.className='alpha-inventory-header';summary.id='alphaInventory';
    const toggle=document.createElement('summary');toggle.title='Entenda como funcionam os espaços do inventário';
    toggle.setAttribute('aria-label','Como funcionam os espaços');
    const status=document.createElement('output');status.id='alpha-load-status';status.setAttribute('aria-live','polite');
    const caption=document.createElement('span');caption.className='alpha-space-caption';caption.textContent='Espaços';toggle.append(caption,status);
    const popup=document.createElement('div');popup.className='alpha-load-settings';popup.id='alpha-load-settings';popup.hidden=true;
    toggle.setAttribute('aria-controls',popup.id);toggle.setAttribute('aria-expanded','false');
    const title=document.createElement('h3');title.textContent='Como funcionam os espaços';
    const help=document.createElement('div');help.id='alpha-load-help';
    const warning=document.createElement('p');warning.id='alpha-load-warning';warning.className='alpha-warning';warning.hidden=true;
    const controls=document.createElement('div');controls.className='alpha-inline-fields';
    for(const [id,title] of [['alpha-capacity-bonus','Outros bônus de capacidade'],['alpha-movement-modifier','Outros modificadores de deslocamento (m)']]){
      const label=document.createElement('label');label.textContent=title;
      const input=document.createElement('input');input.type='number';input.step='1';input.id=id;input.value='0';
      label.append(input);controls.append(label);
    }
    const advanced=document.createElement('details');advanced.className='alpha-load-advanced';
    const advancedTitle=document.createElement('summary');advancedTitle.textContent='Ajustes manuais';advanced.append(advancedTitle,controls);
    popup.append(title,help,advanced);summary.append(toggle);
    summary.addEventListener('toggle',()=>{popup.hidden=!summary.open;toggle.setAttribute('aria-expanded',String(summary.open));});
    const header=host.closest('article').querySelector('.panel-title-row');
    header.insertBefore(summary,header.querySelector('.favorite-filter'));
    header.after(popup);
    host.before(warning);
    document.addEventListener('click',event=>{if(summary.open&&!summary.contains(event.target)&&!popup.contains(event.target))summary.open=false;});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&summary.open){summary.open=false;toggle.focus();}});
    const skillRow=[...document.querySelectorAll('#listaPericias .skill-row')].find(row=>row.dataset.skill==='Profissão');
    if(skillRow){
      const label=document.createElement('label');label.className='alpha-profession';label.textContent='Profissão';
      const input=document.createElement('input');input.type='text';input.id='alpha-profession';input.maxLength=160;
      label.append(input);document.getElementById('listaPericias').before(label);
    }
    for(const id of ['alpha-capacity-bonus','alpha-movement-modifier','alpha-profession']){
      document.getElementById(id)?.addEventListener('input',()=>{refresh();scheduleSave();});
    }
  }
  function queueRefresh(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;refresh();});}
  function refresh(){
    setup();if(!summary)return;
    const current=character(),inventory=R.inventory(current),p=R.progression(current.fields.nivel);
    const unknown=inventory.unknown.length;
    const status=document.getElementById('alpha-load-status');
    status.textContent=`(${inventory.occupied}/${inventory.capacity})`;
    status.setAttribute('aria-label',`${inventory.occupied} de ${inventory.capacity} espaços — ${inventory.status}${unknown?' · ocupação incompleta':''}`);
    summary.dataset.load=inventory.exceeded?'exceeded':inventory.overloaded?'overloaded':'normal';
    const help=document.getElementById('alpha-load-help');
    help.replaceChildren();
    for(const text of [
      `O contador mostra espaços usados / capacidade. Nesta ficha, (${inventory.occupied}/${inventory.capacity}) significa ${inventory.occupied} espaço(s) ocupado(s), com capacidade total de ${inventory.capacity}${unknown?' — alguns itens ainda precisam ter os espaços definidos':''}.`,
      'Cada item ocupa a quantidade de espaços indicada no seu cadastro. Multiplique pela quantidade: 2 itens de 1 espaço ocupam 2 espaços. Itens vestidos ou empunhados também contam.',
      'A capacidade é calculada automaticamente pela sua Força e Vigor. Mochila e Bolsos Adicionais compatíveis aumentam esse limite.',
      `Você pode carregar até 2 espaços além da capacidade (nesta ficha, até ${inventory.absolute}). Ao ultrapassar a capacidade normal, fica Sobrecarregado: o deslocamento base passa de 9 m para 6 m. Acima desse limite adicional, é preciso retirar ou redistribuir itens.`
    ]){const paragraph=document.createElement('p');paragraph.textContent=text;help.append(paragraph);}
    const warning=document.getElementById('alpha-load-warning');
    warning.textContent=[
      inventory.overloaded?`${inventory.status}: ${inventory.occupied}/${inventory.capacity} espaços. ${inventory.exceeded?'Ajuste a carga para transportar os equipamentos.':'Deslocamento reduzido para 6 m, antes de outros modificadores.'}`:'',
      unknown?`${unknown} equipamento(s) sem Espaços ou quantidade definidos. Configure os valores para conferir a carga.`:'',
      ...inventory.warnings
    ].filter(Boolean).join(' ');
    warning.hidden=!warning.textContent;
    document.querySelectorAll('#listaEquipamentos .editable-card').forEach((card,index)=>{
      const item=current.equipment[index];if(!item)return;const spaces=R.itemSpaces(item);
      const output=card.querySelector('.alpha-item-total');
      if(output)output.textContent=spaces===null?'Espaços pendentes':`${spaces*(item.quantidade===''?1:Number(item.quantidade??1))} espaço(s) no total`;
    });
    const required=R.required[current.fields.classe];
    for(const row of document.querySelectorAll('#listaPericias .skill-row')){
      const mandatory=row.dataset.skill===required&&!R.custom(current);
      row.classList.toggle('alpha-required',mandatory);
      row.querySelector('.alpha-required-badge')?.remove();
      if(mandatory){const badge=document.createElement('small');badge.className='alpha-required-badge';badge.textContent='Classe · obrigatória';row.querySelector('label,.skill-name')?.append(badge);}
    }
    for(const select of document.querySelectorAll('#listaManifestacoes [data-field=alphaManifestationKind]')){
      select.options[1].disabled=!p.manifestationX&&select.value!=='x'&&!R.custom(current);
    }
    const used=ATTRIBUTE_IDS.reduce((sum,key)=>sum+Math.max(0,numberValue(key)-1),0);
    const attributeHelp=document.getElementById('attributePointsHelp');
    if(attributeHelp)attributeHelp.textContent=`Pontos distribuídos: ${used}/${p.attributePoints}. ${used>p.attributePoints?'Distribuição antiga preservada; revise com o mestre.':'Escolha onde aplicar os pontos disponíveis.'} ${p.level===11?'Um único atributo pode alcançar 6.':'Limite de 5 por atributo.'}`;
    const available=document.getElementById('attributePointsAvailable');if(available)available.textContent=String(Math.max(0,p.attributePoints-used));
    previousInventory=current;
  }
  function setupCard(card,values){
    if(card.dataset.cardType==='equipment'){
      const legacyUnknown=isRestoring && R.itemSpaces(values)===null;
      if(legacyUnknown)card.dataset.alphaLegacyUnknown='true';
      const body=card.querySelector('.editable-card-body');
      const controls=document.createElement('div');controls.className='alpha-equipment-load span-2';
      const kindLabel=document.createElement('label');kindLabel.textContent='Categoria de carga';
      const kind=document.createElement('select');kind.dataset.field='alphaEquipmentKind';
      for(const [value,text] of [['equipment','Equipamento'],['ammunition-load','Carga de munição · 1 espaço por carga']]){
        const option=document.createElement('option');option.value=value;option.textContent=text;kind.append(option);
      }
      kind.value=values.alphaEquipmentKind || (values.tipo==='Carga de munição'?'ammunition-load':'equipment');
      let previousKind=kind.value;
      kind.addEventListener('change',()=>{
        if(previousInventory&&!R.canIncreaseInventory(previousInventory,character())){
          kind.value=previousKind;showNotification('Esta carga ultrapassa a capacidade +2.','warning');
        }else previousKind=kind.value;
        refresh();scheduleSave();
      });
      kindLabel.append(kind);controls.append(kindLabel);
      for(const [key,title] of [['quantidade','Quantidade'],['espacos','Espaços por unidade']]){
        const label=document.createElement('label');label.textContent=title;
        const input=document.createElement('input');input.dataset.field=key;input.type='number';input.min='0';input.step='1';input.inputMode='numeric';
        input.value=values[key]??(key==='quantidade'?'1':R.itemSpaces(values)??'');
        input.placeholder=key==='espacos'?'Definir':'1';
        input.addEventListener('input',()=>{
          const after=character(),before=previousInventory;
          if(before&&!R.canIncreaseInventory(before,after)&&!(key==='espacos'&&card.dataset.alphaLegacyUnknown==='true')){
            input.value=input.dataset.confirmed??'';
            showNotification('O item ultrapassa o limite de capacidade +2. Ajuste a carga.','warning');
          }else {
            input.dataset.confirmed=input.value;
            if(key==='espacos'&&input.value!=='')delete card.dataset.alphaLegacyUnknown;
          }
          refresh();scheduleSave();
        });
        input.dataset.confirmed=input.value;label.append(input);controls.append(label);
      }
      const total=document.createElement('div');total.className='alpha-occupation';
      const caption=document.createElement('span');caption.textContent='Ocupação total';
      const output=document.createElement('output');output.className='alpha-item-total';total.append(caption,output);controls.append(total);
      body.insertBefore(controls,body.querySelector('[data-field=dano]').closest('label'));
    }
    if(card.dataset.cardType==='manifestation'){
      const label=document.createElement('label');label.textContent='Espaço da Manifestação';
      const select=document.createElement('select');select.dataset.field='alphaManifestationKind';
      for(const [value,text] of [['common','Comum'],['x','Manifestação X']]){
        const option=document.createElement('option');option.value=value;option.textContent=text;select.append(option);
      }
      select.value=values.alphaManifestationKind||'common';
      select.addEventListener('change',()=>{refresh();scheduleSave();});
      label.append(select);card.querySelector('.editable-card-body').append(label);
    }
    card.addEventListener('input',queueRefresh);card.addEventListener('click',queueRefresh);queueRefresh();
  }
  addDynamicCard=function(...args){
    const before=summary?character():null;
    const card=originalAdd(...args);
    setupCard(card,args[2]||{});
    if(card.dataset.cardType==='equipment'&&!isRestoring&&before&&!R.canIncreaseInventory(before,character())){
      card.remove();
      showNotification('O equipamento ultrapassa o limite absoluto de transporte.','warning');
    }
    return card;
  };
  captureState=function(){
    originalCapture();
    for(const [field,id] of [['bonusCapacidade','alpha-capacity-bonus'],['modificadorDeslocamento','alpha-movement-modifier'],['profissao','alpha-profession']]){
      const input=document.getElementById(id);if(input)state.fields[field]=input.value;
    }
  };
  restoreState=function(saved){
    originalRestore(saved);setup();
    for(const [field,id] of [['bonusCapacidade','alpha-capacity-bonus'],['modificadorDeslocamento','alpha-movement-modifier'],['profissao','alpha-profession']]){
      const input=document.getElementById(id);if(input)input.value=saved?.fields?.[field]??(field==='profissao'?'':'0');
    }
    refresh();
  };
  syncClassAbility=function(){originalClass();queueRefresh();};
  commitAttributeValue=function(...args){originalCommit(...args);refresh();};
  document.addEventListener('input',event=>{if(event.target.id==='nivel'||event.target.id==='classe')queueRefresh();});
  const originalModifications=setEquipmentCatalogModifications;
  setEquipmentCatalogModifications=function(...args){const result=originalModifications(...args);queueRefresh();return result;};
  const originalAutomatic=addAutomaticClassAbility;
  addAutomaticClassAbility=function(className,ability){
    const card=originalAutomatic(className,ability);
    const match=/^(\d+) PN$/.exec(ability.custo);
    if(match){
      const button=document.createElement('button');button.type='button';button.className='btn secondary';
      button.textContent=`Registrar uso · ${match[1]} PN`;
      const feedback=document.createElement('p');feedback.className='alpha-manual-help';feedback.textContent='Alvo, frequência, duração e efeitos são controlados manualmente.';
      button.addEventListener('click',()=>{
        if(!activeCharacterCanMutate('edit'))return;
        const cost=Number(match[1]),pn=numberValue('pnAtual');
        if(pn<cost){showNotification('PN insuficiente.','warning');return;}
        document.getElementById('pnAtual').value=pn-cost;updateResourceUI('pnAtual');scheduleSave();
        showNotification(`${ability.nome}: ${cost} PN gastos. Resolva o efeito conforme a descrição.`);
      });
      card.querySelector('.editable-card-body').append(button,feedback);
    }
    return card;
  };
})();
