/* Alpha 2.0 progression and load rules. Pure functions shared by every view. */
(function(global) {
  'use strict';
  const required = Object.freeze({
    Vanguarda:'Combate', Atirador:'Pontaria', Arcano:'Ressonância',
    'Guardião Bastião':'Fortitude', 'Guardião Regente':'Medicina'
  });
  const steps = {'Sem Domínio':0,Praticante:1,Experiente:2,Mestre:3};
  const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  const level = value => Math.max(1,Math.min(11,Math.trunc(number(value)||1)));
  const custom = s => s.statisticsMode==='custom'||s.fields?.statisticsMode==='custom';
  function progression(value) {
    const n=level(value);
    return {
      level:n, attributePoints:1+[3,6,9,11].filter(x=>n>=x).length,
      advances:2*[3,6,9].filter(x=>n>=x).length,
      maximumDegree:n>=9?3:n>=6?2:1,
      manifestations:2+[2,5,8].filter(x=>n>=x).length,
      manifestationX:n===11,
      abilities:[1,4,7,10].filter(x=>n>=x)
    };
  }
  function grantSkill(s) {
    if(custom(s))return;
    const name=required[s.fields?.classe];
    s.skills ||= {};
    if(name && (steps[s.skills[name]]||0)<1)s.skills[name]='Praticante';
  }
  function analyzeSkills(degrees,n,classe) {
    const p=progression(n), mandatory=required[classe];
    const entries=Object.entries(degrees).filter(([,degree])=>steps[degree]>0);
    const free=entries.filter(([name])=>name!==mandatory).length;
    const bonus=entries.reduce((sum,[,degree])=>sum+steps[degree]-1,0);
    const used=Math.max(0,free-(mandatory?5:6))+bonus;
    return {
      mandatory,free,initialUsed:Math.min(6,entries.length),initialRemaining:Math.max(0,(mandatory?5:6)-free),
      trainedCount:entries.length, advancesEarned:p.advances,advancesUsed:used,
      advancesAvailable:Math.max(0,p.advances-used),excessAdvances:Math.max(0,used-p.advances),
      lockedExperienced:p.level<6?entries.filter(([,d])=>d==='Experiente').map(([k])=>k):[],
      lockedMaster:p.level<9?entries.filter(([,d])=>d==='Mestre').map(([k])=>k):[],
      level:p.level,
      incompatible:used>p.advances||entries.some(([,d])=>steps[d]>p.maximumDegree)
    };
  }
  function changeSkill(s,name,degree) {
    const p=progression(s.fields.nivel), previous=steps[s.skills[name]]||0, next=steps[degree];
    if(next===undefined)return {allowed:false,message:'Grau inválido.'};
    if(!custom(s)&&required[s.fields.classe]===name&&next<1)return {allowed:false,message:'Perícia obrigatória de classe: mínimo Praticante.'};
    if(next<=previous)return {allowed:true};
    if(next>previous+1)return {allowed:false,message:'Cada avanço aumenta apenas um grau.'};
    if(!custom(s)&&next>p.maximumDegree)return {allowed:false,message:'Experiente exige nível 6; Mestre exige nível 9.'};
    const a=analyzeSkills({...s.skills,[name]:degree},p.level,s.fields.classe);
    return a.incompatible&&!custom(s)?{allowed:false,message:'Revise a distribuição ou aguarde novos avanços de domínio.'}:{allowed:true};
  }
  const normalized = value => String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
  function itemSpaces(item) {
    if(item.alphaEquipmentKind==='ammunition-load'||item.tipo==='Carga de munição')return 1;
    if(item.espacos!=='' && item.espacos!==undefined && Number.isInteger(Number(item.espacos)) && Number(item.espacos)>=0)return Number(item.espacos);
    if(item.catalogId==='general-backpack'||normalized(item.nome)==='mochila')return 0;
    return null;
  }
  function inventory(s) {
    const f=s.fields||{},equipment=s.equipment||[], seen=new Set(), warnings=[],unknown=[];
    let occupied=0, backpacks=0,pockets=0;
    for(const [index,item] of equipment.entries()){
      if(item.id && seen.has(item.id))continue;
      if(item.id)seen.add(item.id);
      const quantity=item.quantidade===''||item.quantidade===undefined?1:Number(item.quantidade);
      if(!Number.isInteger(quantity)||quantity<0){unknown.push(index);continue;}
      const spaces=itemSpaces(item);
      if(spaces===null)unknown.push(index);else occupied+=spaces*quantity;
      if(item.catalogId==='general-backpack'||normalized(item.nome)==='mochila')backpacks+=quantity;
      if((item.catalogModifications||[]).includes('bolsos-adicionais')){
        if(['protection-light','protection-heavy'].includes(item.catalogId)||['protecao leve','protecao pesada'].includes(normalized(item.tipo))) pockets+=quantity;
        else warnings.push('Bolsos Adicionais sem proteção leve/pesada identificada: confirme a compatibilidade; bônus pendente.');
      }
    }
    if(backpacks>1||pockets>1)warnings.push('Múltiplas mochilas ou Bolsos Adicionais: confirme o acúmulo com o mestre. Apenas uma unidade de cada bônus foi considerada.');
    const equipmentBonus=(backpacks>0?2:0)+(pockets>0?1:0);
    const capacity=3+2*(number(f.forca||1)-1)+(number(f.vigor||1)-1)+equipmentBonus+number(f.bonusCapacidade);
    const overloaded=occupied>capacity, exceeded=occupied>capacity+2;
    const baseMovement=overloaded?6:9;
    const movement=Math.max(0,baseMovement+number(f.modificadorDeslocamento));
    return {capacity,occupied,remaining:Math.max(0,capacity-occupied),absolute:capacity+2,
      equipmentBonus,unknown,warnings,overloaded,exceeded,movement:exceeded?null:movement,doubleMovement:exceeded?null:2*movement,
      status:exceeded?'Capacidade excedida':overloaded?'Sobrecarregado':occupied===capacity?'Inventário cheio':'Normal'};
  }
  function canIncreaseInventory(before,after) {
    const a=inventory(before),b=inventory(after);
    // Unknown legacy equipment remains editable; known increases respect the absolute limit.
    return !b.exceeded || b.occupied<=a.occupied;
  }
  global.CronicasAlphaCharacterRules=Object.freeze({required,progression,grantSkill,analyzeSkills,changeSkill,inventory,itemSpaces,canIncreaseInventory,custom});
})(typeof window==='undefined'?globalThis:window);
