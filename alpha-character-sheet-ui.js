/* Compact progression information in the main sheet. */
(function(){
  'use strict';
  let summary,inventory;
  function refresh(){
    if(!window.fichaV2Ready||!window.FichaV2)return;
    const s=FichaV2.getState(),r=CronicasAlphaCharacterRules,p=r.progression(s.fields.nivel);
    if(!summary){
      summary=document.createElement('p');summary.className='alpha-progress-summary';summary.id='alphaProgressSummary';
      document.querySelector('.attributes').append(summary);
      inventory=document.createElement('p');inventory.className='alpha-progress-summary';inventory.id='alphaMovementSummary';
      document.querySelector('#resources').after(inventory);
    }
    const used=FichaV2Rules.ATTRIBUTE_IDS.reduce((sum,key)=>sum+Math.max(0,Number(s.fields[key])-1),0);
    summary.textContent=r.custom(s)?'Estatísticas personalizadas · progressão sob controle do mestre':`Atributos: ${used}/${p.attributePoints} pontos distribuídos${used>p.attributePoints?' · revise a distribuição com o mestre':''}. Manifestações comuns: ${p.manifestations}${p.manifestationX?' + Manifestação X':''}. Habilidades oficiais nos níveis ${p.abilities.join(', ')}.`;
    const load=r.inventory(s);
    inventory.textContent=`Inventário: ${load.occupied}/${load.capacity} Espaços · ${load.status}${load.unknown.length?' · itens pendentes de configuração':''} · ${load.movement===null?'Transporte impossível':`deslocamento ${load.movement} m (${load.doubleMovement} m com duas ações)`}.`;
    const required=r.required[s.fields.classe];
    for(const row of document.querySelectorAll('#skills .skill-row')){
      row.querySelector('.alpha-required-badge')?.remove();
      if(row.dataset.name===required&&!r.custom(s)){
        const badge=document.createElement('small');badge.className='alpha-required-badge';badge.textContent='Classe · obrigatória';
        (row.querySelector('.skill-name')||row.firstElementChild).append(badge);
      }
    }
    document.getElementById('attribute-status').textContent=`Pontos disponíveis: ${Math.max(0,p.attributePoints-used)} · limite ${p.level===11?'6 em um único atributo':'5 por atributo'}.`;
  }
  document.addEventListener('cronicas:render',refresh);
  function ready(){if(window.fichaV2Ready&&window.FichaV2){refresh();}else setTimeout(ready,100);}
  ready();
})();
