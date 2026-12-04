/* Portable awakenings: character name is the only redemption requirement. */
(function(global){
  'use strict';
  const clone=value=>JSON.parse(JSON.stringify(value));
  const name=value=>typeof value==='string'?value.trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR'):'';
  const code=value=>typeof value==='string'?value.normalize('NFC').trim().toLocaleUpperCase('pt-BR'):'';
  const definitions=Object.freeze({
    TRUECOY0TE:{character:'Coyote Summers',signature:'Rei dos Espectros',theme:'spectral'},
    TALIASEGREDO1:{character:'Talia Angelle',signature:'Absorção de Assinaturas',theme:'absorption'},
    'CONSTELAÇÃOKHA':{character:'Khalissa Aiye',signature:'Núcleo Estelar',theme:'celestial'}
  });
  const taliaMarker='talia-absorcao-v1';
  const taliaDescription='Durante sua formação, Talia acreditava que os selos representavam a verdadeira natureza de sua Assinatura. Entretanto, os selos eram apenas o meio pelo qual ela se manifestava.\n\nSua verdadeira Assinatura permite absorver e reproduzir manifestações de Ressonância pertencentes a outros indivíduos.\n\nAo receber diretamente um ataque proveniente de uma manifestação, seu verdadeiro selo modifica sua estrutura, adaptando-se às propriedades da Ressonância recebida e permitindo que Talia reproduza temporariamente aquela manifestação.\n\nO verdadeiro selo de Talia é denominado Flor de Absorção.';
  const taliaPassive='Ao ser atingida diretamente por um ataque proveniente de uma manifestação de Ressonância, Talia pode absorver aquela manifestação através de seu verdadeiro selo.\n\nO selo modifica sua estrutura, adaptando-se às propriedades da Assinatura absorvida e permitindo que Talia reproduza a manifestação original até o final da cena.\n\nA absorção respeita as seguintes condições:\n\n• Talia precisa ser atingida diretamente pela manifestação que deseja absorver.\n• A absorção não anula ou reduz o dano recebido.\n• Absorver uma manifestação não consome Pontos de Nexo.\n• Apenas uma manifestação pode ser absorvida por cena.\n• A manifestação absorvida permanece disponível até o final da cena.\n• A manifestação absorvida não pode ser substituída por outra durante a mesma cena.\n• A conjuração respeita o custo em PN, a ativação, o alcance, a duração e os efeitos da manifestação original.\n• Talia pode utilizar a manifestação absorvida quantas vezes seus Pontos de Nexo permitirem.\n• A absorção não concede passivas, encantamentos ou demais capacidades da Assinatura original.\n• Nenhuma manifestação absorvida é armazenada permanentemente.\n\nA primeira absorção acontece instintivamente durante o despertar da Assinatura.\n\nApós esse acontecimento, Talia poderá decidir conscientemente se deseja absorver uma manifestação que a atingiu, respeitando todas as condições estabelecidas.\n\nA manifestação absorvida será determinada pelo mestre durante a sessão.';
  function canRedeem(character,value){const definition=definitions[code(value)];return Boolean(definition&&name(character?.fields?.nome)===name(definition.character));}
  function isAwakened(character,value){return code(value)==='CONSTELAÇÃOKHA'?global.ResonantGaze.unlocked(character):code(value)==='TRUECOY0TE'?global.CoyoteEyes.awakened(character):code(value)==='TALIASEGREDO1'&&character?.fields?.assinaturaDespertada===taliaMarker;}
  function transform(character,value){
    const key=code(value),definition=definitions[key];
    if(!definition)throw new Error('Código não reconhecido.');
    if(!canRedeem(character,key))throw new Error(`Este código só pode ser resgatado na ficha de ${definition.character}.`);
    if(key==='TRUECOY0TE')return global.CoyoteEyes.awaken(character);
    if(key==='CONSTELAÇÃOKHA')return global.ResonantGaze.awaken(character);
    const next=clone(character);
    if(isAwakened(next,key))return next;
    next.fields.assinatura=definition.signature;
    next.fields.descricaoAssinatura=taliaDescription;
    // String fields already travel through saves, online snapshots and legacy JSON imports.
    next.fields.assinaturaDespertada=taliaMarker;
    next.abilities=next.abilities||[];
    const passive={nome:definition.signature,nivel:'1',custo:'0 PN',acao:'Passiva',frequencia:'Uma absorção por cena',alcance:'',duracao:'Até o final da cena',efeito:taliaPassive};
    const existing=next.abilities.find(item=>name(item.nome)===name(passive.nome));
    if(existing)Object.assign(existing,passive);else next.abilities.push(passive);
    return next;
  }
  function revelation(value){const definition=definitions[code(value)];return definition?{title:definition.theme==='celestial'?'OLHAR RESSONANTE':'ASSINATURA VERDADEIRA DESPERTADA',...(definition.theme==='celestial'?{subtitle:'NOVA CAPACIDADE DESPERTADA'}:{}),signature:definition.signature.toLocaleUpperCase('pt-BR'),theme:definition.theme}:null;}
  let hooks,busy=false;
  function configure(value){hooks=value;}
  async function redeem(value){
    if(busy||!hooks?.canEdit())return false;
    const current=hooks.read(),key=code(value);
    if(!canRedeem(current,key))transform(current,key); // Use the same name-only error before starting a write.
    if(isAwakened(current,key))return true;
    busy=true;
    try{return await hooks.commit(character=>transform(character,key));}
    finally{busy=false;}
  }
  function render(character,panel){
    let description=panel.querySelector('.signature-awakening-description');
    const theme=global.CoyoteEyes.awakened(character)?'spectral':isAwakened(character,'TALIASEGREDO1')?'absorption':null;
    if(!theme){description?.remove();return;}
    if(!description){description=document.createElement('section');panel.querySelector('#listaManifestacoes').before(description);}
    description.className=`signature-awakening-description${theme==='spectral'?' coyote-signature-description':''}`;
    description.dataset.theme=theme;
    const title=document.createElement('h3'),text=document.createElement('p');
    title.textContent=character.fields.assinatura;text.textContent=character.fields.descricaoAssinatura;
    description.replaceChildren(title,text);
  }
  global.SignatureAwakenings=Object.freeze({canRedeem,isAwakened,transform,revelation,configure,redeem,render});
})(window);
