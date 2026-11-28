/* Sheet rules. Fundamental Alpha statistics are supplied by alpha-stats.js. */
(function(global){'use strict';
const ATTRIBUTE_IDS = ['forca', 'vigor', 'agilidade', 'intelecto', 'presenca'];
const pericias = [
  ['Acrobacia', 'Vigor'], ['Artes', 'Presença'], ['Atletismo', 'Vigor'], ['Atualidades', 'Intelecto'],
  ['Carisma', 'Presença'], ['Ciências', 'Intelecto'], ['Combate', 'Força'],
  ['Crime', 'Agilidade'], ['Diplomacia', 'Presença'], ['Enganação', 'Presença'],
  ['Fortitude', 'Vigor'], ['Furtividade', 'Agilidade'], ['História', 'Intelecto'], ['Iniciativa', 'Agilidade'],
  ['Intuição', 'Presença'], ['Investigação', 'Intelecto'], ['Medicina', 'Intelecto'],
  ['Percepção', 'Presença'], ['Pilotagem', 'Agilidade'], ['Pontaria', 'Agilidade'],
  ['Profissão', 'Intelecto'], ['Reflexos', 'Agilidade'], ['Ressonância', 'Intelecto'],
  ['Sobrevivência', 'Intelecto'], ['Tática', 'Intelecto'], ['Tecnologia', 'Intelecto'],
  ['Vontade', 'Presença']
];
const legacyPericias = [];
const graus = {
  'Sem Domínio': 0,
  'Praticante': 3,
  'Experiente': 6,
  'Mestre': 9
};
const skillDegreeSteps = {
  'Sem Domínio': 0,
  'Praticante': 1,
  'Experiente': 2,
  'Mestre': 3
};
const INITIAL_PRACTITIONER_SKILLS = 6;
const classDefinitions = {
  "Vanguarda": {
    "description": "O Vanguarda é o especialista em combate corpo a corpo. Sua função é permanecer na linha de frente, enfrentando os maiores perigos enquanto protege seus companheiros através da própria presença em combate. Essa Classe domina praticamente qualquer arma de curto alcance, desde espadas e lanças até machados, foices, manoplas, escudos e inúmeras outras possibilidades. Mais do que dominar uma arma específica, um Vanguarda aprende a transformar qualquer confronto direto em sua vantagem. Embora possua grande resistência e capacidade ofensiva, cada Vanguarda luta de maneira diferente, pois seu verdadeiro diferencial continua sendo o Nexo que carrega."
  },
  "Atirador": {
    "description": "O Atirador especializou sua vida em eliminar ameaças à distância. Seja utilizando armas de fogo, arcos, bestas, facas de arremesso ou qualquer outro armamento de longo alcance, sua maior característica é a precisão. Enquanto outras Classes precisam se aproximar do perigo, o Atirador prefere analisar o campo de batalha, encontrar a melhor posição possível e atacar no momento exato. Quando combinado com um Nexo criativo, torna-se capaz de transformar projéteis comuns em técnicas extremamente perigosas e imprevisíveis."
  },
  "Arcano": {
    "description": "O Arcano dedica praticamente toda a sua vida ao domínio da Ressonância. Para essa Classe, o Nexo não é apenas uma ferramenta de combate, mas sua principal arma. Sua força está na criatividade e na capacidade de explorar ao máximo sua Assinatura, desenvolvendo habilidades capazes de controlar o campo de batalha, causar grandes quantidades de dano ou resolver situações das formas mais inesperadas. Apesar de possuir menor resistência física que outras Classes, um Arcano bem preparado pode mudar completamente o rumo de um combate através do uso inteligente de seu Nexo."
  },
  "Guardião": {
    "pvBase": 22,
    "pvPerLevel": 5,
    "pnBase": 12,
    "pnPerLevel": 3,
    "legacy": true,
    "ability": {
      "nome": "Pulso Restaurador",
      "nivel": "1",
      "custo": "1 PN",
      "acao": "Padrão",
      "frequencia": "Uma vez por rodada",
      "alcance": "Curto",
      "duracao": "",
      "efeito": "Escolha você ou uma criatura em alcance curto que possa enxergar. O alvo recupera 2d4 + Intelecto Pontos de Vida.\n\nEssa habilidade não pode ser utilizada em personagens mortos."
    }
  },
  "Guardião Bastião": {
    "description": "O Guardião Bastião acredita que proteger também é uma forma de lutar. Feito para ocupar a linha de frente, ele transforma sua própria presença em uma barreira entre o perigo e seus aliados, resistindo a ataques, impedindo avanços e segurando posições que outros não conseguiriam manter. Um Bastião não luta apenas para sobreviver, mas para garantir que aqueles ao seu lado continuem de pé. Ainda assim, proteção não significa passividade: quando chega a hora de avançar, ele sabe usar sua força para pressionar o inimigo e abrir espaço para a equipe."
  },
  "Guardião Regente": {
    "description": "O Guardião Regente acredita que proteger um grupo também significa garantir que cada aliado consiga lutar em sua melhor condição. Especialista em suporte, restauração e controle do ritmo de combate, utiliza seu Nexo para fortalecer aliados, enfraquecer inimigos e impedir que pequenos problemas se transformem em derrotas. Sua função não é apenas curar: um Regente experiente observa o campo, identifica quem precisa de ajuda e interfere no momento certo."
  }
};
Object.entries(global.CronicasAlphaStats.classes).forEach(([name, stats]) => {
  Object.assign(classDefinitions[name], stats);
});
Object.entries(global.CronicasAlphaAbilities).forEach(([name, abilities]) => {
  classDefinitions[name].abilities = abilities;
  classDefinitions[name].progression = [
    [1,'Habilidade inicial, duas Manifestações e seis perícias Praticantes'],
    [2,'Terceira Manifestação'],[3,'+1 atributo e dois avanços de domínio'],
    [4,'Segunda habilidade de classe'],[5,'Quarta Manifestação'],
    [6,'+1 atributo, dois avanços e grau Experiente'],[7,'Terceira habilidade de classe'],
    [8,'Quinta Manifestação'],[9,'+1 atributo, dois avanços e grau Mestre'],
    [10,'Quarta habilidade de classe'],[11,'Ápice do Nexo, +1 atributo e Manifestação X']
  ];
});

function integerBetween(value, minimum, maximum) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return minimum;
  return Math.min(maximum, Math.max(minimum, parsed));
}
function calculateResonanceThreshold(level, intellect, classe) {
  return global.CronicasAlphaStats.threshold({nivel:level,intelecto:intellect,classe});
}
function getSkillAdvancesForLevel(level) {
  const safeLevel = integerBetween(level, 1, 11);
  return (safeLevel >= 3 ? 2 : 0) + (safeLevel >= 6 ? 2 : 0) + (safeLevel >= 9 ? 2 : 0);
}
function getMaximumSkillDegreeStep(level) {
  const safeLevel = integerBetween(level, 1, 11);
  if (safeLevel >= 9) return skillDegreeSteps.Mestre;
  if (safeLevel >= 6) return skillDegreeSteps.Experiente;
  return skillDegreeSteps.Praticante;
}
function analyzeSkillDistribution(
  degrees = getOfficialSkillDegrees(),
  level = integerBetween(document.getElementById('nivel')?.value, 1, 11),
  classe = document.getElementById('classe')?.value
) {
  return global.CronicasAlphaCharacterRules.analyzeSkills(degrees, level, classe);
}
function computeClassMaximums(snapshot) {
  return global.CronicasAlphaStats.maximums(snapshot);
}
function getAttributeLabel(id) {
  const labels = {
    forca: 'Força',
    vigor: 'Vigor',
    agilidade: 'Agilidade',
    intelecto: 'Intelecto',
    presenca: 'Presença'
  };
  return labels[id] || id;
}
function canChangeSkill(state,name,nextDegree) {
  return global.CronicasAlphaCharacterRules.changeSkill(state,name,nextDegree);
}

global.FichaV2Rules=Object.freeze({ATTRIBUTE_IDS,pericias,legacyPericias,graus,skillDegreeSteps,classDefinitions,integerBetween,calculateResonanceThreshold,getSkillAdvancesForLevel,getMaximumSkillDegreeStep,analyzeSkillDistribution,computeClassMaximums,getAttributeLabel,canChangeSkill});
})(typeof window==='undefined'?globalThis:window);
