/* Independent ocular capacities. Conventional abilities and manifestations stay untouched. */
(function(global){
  'use strict';
  const clone=value=>JSON.parse(JSON.stringify(value));
  const plain=value=>value&&typeof value==='object'&&!Array.isArray(value);
  const normalizeName=value=>typeof value==='string'?value.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR'):'';
  const description='O Olhar Ressoante permite que Khalissa perceba aspectos da existência que normalmente permanecem ocultos à percepção humana.\n\nAtravés de seus olhos, Khalissa consegue acessar memórias, identificar indivíduos por meio de suas constelações e perceber núcleos de Ressonância presentes no mundo ao seu redor.\n\nSeu domínio sobre essa capacidade ainda está em desenvolvimento.';
  function initial(){return {
    version:1,unlocked:true,description,
    passives:[
      {id:'vision-of-the-past',name:'Visão do Passado',cost:0,description:'Khalissa é capaz de acessar memórias e visualizar acontecimentos do passado através de seu Olhar Ressoante.\n\nEssa capacidade permite testemunhar experiências e acontecimentos que não foram necessariamente vivenciados por ela.\n\nAs circunstâncias de utilização, as memórias acessíveis e as informações reveladas serão determinadas pelo mestre, de acordo com o contexto narrativo.\n\nEsta passiva não consome Pontos de Nexo.'},
      {id:'constellation-radar',name:'Radar de Constelações',cost:0,description:'Khalissa consegue perceber a presença de indivíduos através das constelações que representam suas existências.\n\nEssa percepção permite identificar e localizar presenças mesmo quando estas não estão diretamente visíveis aos seus olhos.\n\nO alcance e as informações disponíveis deverão respeitar as determinações do mestre.\n\nEsta passiva não consome Pontos de Nexo.'}
    ],
    abilities:[{id:'stellar-core',name:'Núcleo Estelar',cost:2,activation:'Ação Livre',range:'Visual',duration:'Até o final do próximo turno de Khalissa',description:'Ao utilizar seu Olhar Ressoante, Khalissa passa a perceber pequenos pontos luminosos interligados, formando uma constelação que representa o alvo observado.\n\nEntre esses pontos, Khalissa consegue identificar um núcleo estelar que pulsa e se movimenta de acordo com a circulação da Ressonância.\n\nAo identificar esse núcleo, Khalissa revela um ponto de vulnerabilidade do alvo.',effect:'Caso Khalissa acerte um ataque contra o alvo identificado durante a duração da habilidade, o ataque causa +2d6 de dano adicional.',limitations:'• Khalissa pode identificar o núcleo de um indivíduo, objeto ou estrutura.\n• Apenas um núcleo estelar pode permanecer identificado simultaneamente.\n• O dano adicional pode ser aplicado apenas uma vez por ativação.\n• A habilidade se encerra ao consumir seu benefício ou ao atingir seu limite de duração.\n\nO Núcleo Estelar não representa necessariamente uma vulnerabilidade anatômica. Trata-se de um ponto de concentração e vulnerabilidade percebido através do Olhar Ressoante.'}]
  };}
  function records(list,passive){
    if(!Array.isArray(list)||list.length>100)throw new Error('Lista de capacidades oculares inválida.');
    const ids=new Set();
    return list.map(record=>{
      if(!plain(record)||typeof record.id!=='string'||!record.id||record.id.length>128||ids.has(record.id))throw new Error('Identidade de capacidade ocular inválida ou duplicada.');
      ids.add(record.id);
      if(typeof record.name!=='string'||!record.name.trim()||record.name.length>200)throw new Error('Nome de capacidade ocular inválido.');
      for(const key of ['description','effect','limitations','activation','range','duration'])if(record[key]!==undefined&&(typeof record[key]!=='string'||record[key].length>50000))throw new Error('Texto de capacidade ocular inválido.');
      if(typeof record.cost!=='number'||!Number.isFinite(record.cost)||record.cost<0||(passive&&record.cost!==0))throw new Error('Custo de capacidade ocular inválido.');
      return clone(record);
    });
  }
  function normalize(value){
    if(value===undefined)return undefined;
    if(!plain(value)||value.version!==1||value.unlocked!==true||typeof value.description!=='string'||value.description.length>50000)throw new Error('Dados do Olhar Ressoante inválidos.');
    return {...clone(value),version:1,unlocked:true,description:value.description,passives:records(value.passives,true),abilities:records(value.abilities,false)};
  }
  function unlocked(character){return character?.resonantGaze?.version===1&&character.resonantGaze.unlocked===true;}
  function awaken(character){
    if(normalizeName(character?.fields?.nome)!=='khalissa aiye')throw new Error('Este código só pode ser resgatado na ficha de Khalissa Aiye.');
    const next=clone(character);
    if(!unlocked(next))next.resonantGaze=initial();
    return next;
  }
  function ability(character,id){return unlocked(character)?character.resonantGaze.abilities.find(record=>record.id===id):undefined;}
  let hooks,panel,rendered='',identity='',busy=false;
  function node(tag,text,className){const element=document.createElement(tag);if(text!==undefined)element.textContent=text;if(className)element.className=className;return element;}
  function constellation(){
    const icon=node('span',undefined,'ocular-constellation');icon.setAttribute('aria-hidden','true');
    icon.innerHTML='<svg viewBox="0 0 150 90"><path d="M12 56 39 18 76 39 117 12 139 65 98 78 76 39 44 70 12 56M39 18 44 70 98 78"/><g><circle cx="12" cy="56" r="2.5"/><circle cx="39" cy="18" r="3"/><circle cx="76" cy="39" r="5"/><circle cx="117" cy="12" r="2.5"/><circle cx="139" cy="65" r="3"/><circle cx="98" cy="78" r="3"/><circle cx="44" cy="70" r="2.5"/></g></svg>';
    return icon;
  }
  function build(character){
    const data=character.resonantGaze;
    panel.replaceChildren();
    const intro=node('section',undefined,'ocular-intro');intro.append(constellation(),node('p','PERCEPÇÃO ALÉM DO VISÍVEL','ocular-eyebrow'),node('h2','Olhar Ressoante'));
    const info=node('details',undefined,'ocular-information');info.open=true;info.append(node('summary','Informações sobre o Olhar Ressoante'),node('p',data.description,'ocular-text'));intro.append(info);panel.append(intro);
    const passives=node('section',undefined,'ocular-section');passives.setAttribute('aria-labelledby','ocular-passives-title');const passiveTitle=node('h3','Passivas Oculares');passiveTitle.id='ocular-passives-title';passives.append(passiveTitle);
    const grid=node('div',undefined,'ocular-passives');
    for(const record of data.passives){const card=node('details',undefined,'ocular-card');card.dataset.ocularPassive=record.id;card.append(node('summary',record.name),node('p','Passiva Ocular · Custo: Nenhum','ocular-meta'),node('p',record.description,'ocular-text'));grid.append(card);}
    passives.append(grid);panel.append(passives);
    const abilities=node('section',undefined,'ocular-section');abilities.setAttribute('aria-labelledby','ocular-abilities-title');const abilityTitle=node('h3','Habilidades Oculares');abilityTitle.id='ocular-abilities-title';abilities.append(abilityTitle);
    const resource=node('p',undefined,'ocular-resource');resource.append(node('span','Pontos de Nexo disponíveis'),node('output',String(hooks.pn())));resource.querySelector('output').id='ocular-pn';resource.querySelector('output').setAttribute('aria-live','polite');abilities.append(resource);
    for(const record of data.abilities){
      const card=node('article',undefined,'ocular-card ocular-ability');card.dataset.ocularAbility=record.id;
      const header=node('header',undefined,'ocular-ability-heading');header.append(node('h4',record.name));const use=node('button',`Usar · ${record.cost} PN`,'btn ocular-use');use.type='button';use.dataset.ocularUse=record.id;use.addEventListener('click',()=>void useAbility(record.id));header.append(use);card.append(header,node('p','Habilidade Ocular','ocular-meta'));
      const stats=node('dl',undefined,'ocular-stats');for(const[label,value]of [['Custo',`${record.cost} PN`],['Ativação',record.activation],['Alcance',record.range],['Duração',record.duration]]){const pair=node('div');pair.append(node('dt',label),node('dd',value||'—'));stats.append(pair);}card.append(stats,node('p',record.description,'ocular-text'),node('p',record.effect,'ocular-benefit'));
      const conditions=node('details',undefined,'ocular-conditions');conditions.append(node('summary','Condições de utilização'),node('p',record.limitations,'ocular-text'));card.append(conditions);
      const status=node('p','', 'ocular-feedback');status.setAttribute('role','status');status.setAttribute('aria-live','polite');card.append(status);abilities.append(card);
    }
    abilities.append(node('p','Alvo, duração e aplicação única do dano adicional são controlados pelo jogador e pelo mestre.','ocular-manual'));panel.append(abilities);
  }
  function refresh(){
    if(!hooks)return;
    const character=hooks.read(),current=hooks.identity();
    if(!unlocked(character)){panel?.remove();panel=null;rendered='';identity=current;return;}
    if(!panel){panel=node('section',undefined,'resonant-gaze-panel');panel.id='resonant-gaze-panel';panel.setAttribute('aria-label','Olhar Ressoante');document.getElementById('characterSheetView').append(panel);}
    const serialized=JSON.stringify(character.resonantGaze);
    if(serialized!==rendered||identity!==current){rendered=serialized;identity=current;build(character);}
    panel.hidden=document.body.dataset.v2Section!=='olhar';
    panel.querySelector('#ocular-pn').textContent=String(hooks.pn());
    for(const button of panel.querySelectorAll('[data-ocular-use]')){const record=ability(character,button.dataset.ocularUse);button.disabled=busy||!hooks.canEdit()||!record||hooks.pn()<record.cost;button.title=record&&hooks.pn()<record.cost?`PN insuficiente: são necessários ${record.cost} PN.`:'';}
  }
  async function useAbility(id){
    if(busy||!hooks?.canEdit()||!ability(hooks.read(),id))return false;
    busy=true;refresh();const current=hooks.identity();
    try{
      const result=await hooks.use(id);
      if(current===hooks.identity()){
        refresh();const card=[...panel.querySelectorAll('[data-ocular-ability]')].find(element=>element.dataset.ocularAbility===id);
        if(card){const feedback=card.querySelector('.ocular-feedback');feedback.textContent=result.message;feedback.dataset.kind=result.ok?'success':'error';}
      }
      return result.ok;
    }catch(error){if(current===hooks.identity())hooks.feedback(error.message,'error');return false;}
    finally{busy=false;refresh();}
  }
  function configure(value){hooks=value;global.addEventListener('cronicas:character-edit-authority',refresh);refresh();}
  global.ResonantGaze=Object.freeze({initial,normalize,unlocked,awaken,ability,configure,refresh,useAbility});
})(window);
