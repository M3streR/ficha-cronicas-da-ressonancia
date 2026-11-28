/* Official Alpha 2.0 abilities supplied by the author. */
window.CronicasAlphaAbilities = {
  "Vanguarda": [
    {
      "nome": "Assalto da Vanguarda",
      "nivel": "1",
      "custo": "1 PN",
      "acao": "Livre",
      "frequencia": "Uma vez por rodada",
      "alcance": "",
      "duracao": "",
      "efeito": "Até o fim do turno, o Vanguarda recebe +2 em todos os seus testes de ataque corpo a corpo.\n\nO bônus não se aplica automaticamente a ataques à distância.",
      "favoriteId": "vanguarda"
    },
    {
      "nome": "Ímpeto de Batalha",
      "nivel": "4",
      "custo": "1 PN",
      "acao": "",
      "frequencia": "Uma vez por rodada",
      "alcance": "",
      "duracao": "",
      "efeito": "Após acertar um ataque corpo a corpo, o Vanguarda pode gastar 1 PN para se deslocar até 5 metros adicionais sem consumir sua Ação de Movimento.\n\nEsse deslocamento pode ser utilizado para perseguir o alvo atingido, aproximar-se de outro inimigo, ocupar uma posição vantajosa, proteger uma passagem ou reposicionar-se durante o confronto.\n\nO deslocamento deve manter o personagem envolvido diretamente no combate, não representando uma fuga completa."
    },
    {
      "nome": "Tenacidade",
      "nivel": "7",
      "custo": "",
      "acao": "",
      "frequencia": "Uma vez por combate",
      "alcance": "",
      "duracao": "",
      "efeito": "Quando os Pontos de Vida do Vanguarda forem reduzidos à metade do valor máximo ou menos, ele recebe uma quantidade de Pontos de Vida temporários igual ao seu nível atual mais seu Vigor.\n\nPontos de Vida temporários = Nível + Vigor.\n\nEsses pontos absorvem dano antes dos Pontos de Vida normais e desaparecem ao final do combate.\n\nAo ativar Tenacidade, o Vanguarda também pode utilizar imediatamente Assalto da Vanguarda sem gastar PN ou consumir uma ação.\n\nEssa ativação pode ocorrer mesmo que Assalto da Vanguarda já tenha sido utilizado naquela rodada.\n\nA nova ativação substitui a anterior, não acumulando seus bônus."
    },
    {
      "nome": "Ofensiva Absoluta",
      "nivel": "10",
      "custo": "4 PN",
      "acao": "Livre",
      "frequencia": "Uma vez por cena",
      "alcance": "",
      "duracao": "3 rodadas",
      "efeito": "Durante a duração, o Vanguarda recebe:\n\n- +3 nos testes de ataque corpo a corpo.\n- +3 no dano causado por ataques corpo a corpo.\n\nOfensiva Absoluta pode permanecer ativa simultaneamente com Assalto da Vanguarda.\n\nEnquanto ambas estiverem ativas, o personagem recebe +5 nos testes de ataque corpo a corpo e +3 no dano.\n\nA duração começa na rodada de ativação e termina no final da terceira rodada do personagem."
    }
  ],
  "Atirador": [
    {
      "nome": "Mira Precisa",
      "nivel": "1",
      "custo": "1 PN",
      "acao": "Livre",
      "frequencia": "Uma vez por rodada",
      "alcance": "",
      "duracao": "",
      "efeito": "Antes de realizar um ataque à distância, o Atirador pode adicionar um dado de vinte lados ao teste de ataque, mantendo apenas o maior resultado entre todos os dados.\n\nEsse dado adicional não modifica o atributo Agilidade.",
      "favoriteId": "atirador"
    },
    {
      "nome": "Reposicionamento Tático",
      "nivel": "4",
      "custo": "Nenhum",
      "acao": "",
      "frequencia": "Uma vez por rodada",
      "alcance": "",
      "duracao": "",
      "efeito": "Após realizar um ataque à distância, o Atirador pode se deslocar até 5 metros adicionais sem consumir sua Ação de Movimento.\n\nO ataque não precisa acertar para que a habilidade seja utilizada.\n\nEsse deslocamento é adicional e não substitui a movimentação normal."
    },
    {
      "nome": "Ponto Fraco",
      "nivel": "7",
      "custo": "2 PN",
      "acao": "",
      "frequencia": "Uma vez por rodada",
      "alcance": "",
      "duracao": "",
      "efeito": "Quando acertar um ataque à distância utilizando Mira Precisa, o Atirador pode gastar 2 PN para acrescentar um dado adicional de dano da arma.\n\nO dado deve ser do mesmo tipo utilizado no dano principal da arma.\n\nExemplos:\n\n- Uma arma que causa 1d10 passa a causar 2d10.\n- Uma arma que causa 2d6 passa a causar 3d6.\n- Uma arma que causa 3d4 passa a causar 4d4.\n\nBônus fixos de dano não são duplicados.\n\nA habilidade deve ser ativada depois que o ataque acertar, mas antes da rolagem de dano."
    },
    {
      "nome": "Olho do Predador",
      "nivel": "10",
      "custo": "4 PN",
      "acao": "Livre",
      "frequencia": "Uma vez por cena",
      "alcance": "",
      "duracao": "3 rodadas",
      "efeito": "Durante a duração, o Atirador recebe:\n\n- +3 nos testes de ataque à distância.\n- +3 no dano de ataques à distância.\n- Utilização gratuita de Mira Precisa uma vez por rodada.\n- Capacidade de ignorar penalidades de distância expressamente impostas por efeitos específicos, quando aplicáveis.\n- Capacidade de ignorar o bônus de +2 de Defesa concedido pela Cobertura Parcial contra seus ataques à distância.\n\nOlho do Predador não ignora Cobertura Total.\n\nA habilidade não permite disparar através de obstáculos sólidos e não permite ultrapassar automaticamente o alcance máximo da arma.\n\nMira Precisa continua limitada a uma utilização por rodada."
    }
  ],
  "Arcano": [
    {
      "nome": "Canalização Arcana",
      "nivel": "1",
      "custo": "1 PN adicional",
      "acao": "A exigida pela Manifestação",
      "frequencia": "Uma vez por rodada",
      "alcance": "",
      "duracao": "",
      "efeito": "Ao utilizar uma Manifestação conhecida que cause dano ou recupere Pontos de Vida, o Arcano pode gastar 1 PN adicional para acrescentar um dado do mesmo tipo utilizado no dano ou na cura.\n\nExemplos:\n\n- Uma Manifestação que causa 2d8 passa a causar 3d8.\n- Uma Manifestação que recupera 2d6 + Intelecto passa a recuperar 3d6 + Intelecto.\n\nO custo normal da Manifestação continua sendo pago.\n\nCanalização Arcana não exige uma ação separada, não reduz o tempo de execução da Manifestação e não modifica outros efeitos.\n\nA habilidade não aprimora efeitos que não utilizem dados de dano ou cura.",
      "favoriteId": "arcano"
    },
    {
      "nome": "Moldagem Ressonante",
      "nivel": "4",
      "custo": "1 PN adicional",
      "acao": "",
      "frequencia": "Uma vez por rodada",
      "alcance": "",
      "duracao": "",
      "efeito": "Ao utilizar uma Manifestação, o Arcano pode gastar 1 PN adicional para escolher um dos seguintes aprimoramentos:\n\n### Alcance Ampliado\n\nAumenta o alcance da Manifestação em uma categoria.\n\n### Área Ampliada\n\nAmplia a área afetada pela Manifestação.\n\nA ampliação deve ser determinada pelo mestre conforme o formato original da capacidade.\n\n### Duração Prolongada\n\nAumenta em uma rodada a duração de uma Manifestação que permaneça ativa por rodadas.\n\nNão pode ser aplicada a efeitos instantâneos.\n\n### Conjuração Seletiva\n\nAo utilizar uma Manifestação em área, o Arcano escolhe um aliado que seria afetado para protegê-lo dos efeitos daquela utilização.\n\nA habilidade protege apenas um aliado.\n\nEfeitos anteriormente aplicados sobre esse aliado permanecem ativos.\n\nApenas um aprimoramento pode ser escolhido por utilização.\n\nO aprimoramento precisa ser compatível com a Manifestação utilizada."
    },
    {
      "nome": "Canalização Acelerada",
      "nivel": "7",
      "custo": "4 PN adicionais",
      "acao": "",
      "frequencia": "Uma vez por rodada",
      "alcance": "",
      "duracao": "",
      "efeito": "O Arcano pode utilizar como Ação de Movimento uma Manifestação que normalmente exigiria uma Ação Padrão.\n\nO custo normal da Manifestação também deve ser pago.\n\nPor exemplo, uma Manifestação que custa 3 PN passa a custar 7 PN quando utilizada através de Canalização Acelerada.\n\nO personagem conserva sua Ação Padrão, podendo utilizá-la normalmente.\n\nManifestações que exigem Ação Completa, Reação, preparação ou condições especiais não podem ser aceleradas, salvo determinação expressa do mestre.\n\nA habilidade deve respeitar a exclusividade da Manifestação X e as limitações da Convergência Arcana."
    },
    {
      "nome": "Convergência Arcana",
      "nivel": "10",
      "custo": "",
      "acao": "Padrão",
      "frequencia": "Uma vez por cena",
      "alcance": "",
      "duracao": "",
      "efeito": "O Arcano pode utilizar duas Manifestações comuns diferentes em uma única Ação Padrão.\n\nAs combinações permitidas são:\n\n- Duas Manifestações que normalmente exigem Ação Padrão.\n- Uma Manifestação de Ação Padrão e outra de Ação Completa.\n\nDuas Manifestações de Ação Completa não podem ser combinadas.\n\nCada Manifestação conserva seus próprios custos, testes, alcances, alvos, efeitos e limitações.\n\nManifestações sustentadas conservam seus requisitos nas rodadas seguintes.\n\nCanalização Arcana pode aprimorar uma das duas Manifestações, caso seja compatível, respeitando seu custo adicional e sua frequência.\n\nConvergência Arcana não possui um custo adicional próprio além dos custos das Manifestações e dos aprimoramentos utilizados.\n\nNo turno em que utilizar Convergência Arcana, o personagem pode conjurar somente as duas Manifestações escolhidas.\n\nCanalização Acelerada e outras fontes de ações não permitem acrescentar uma terceira Manifestação.\n\nA Manifestação X jamais pode integrar a Convergência Arcana."
    }
  ],
  "Guardião Bastião": [
    {
      "nome": "Guarda Ressonante",
      "nivel": "1",
      "custo": "1 PN",
      "acao": "Livre",
      "frequencia": "Uma vez por rodada",
      "alcance": "Curto",
      "duracao": "",
      "efeito": "O Bastião escolhe a si mesmo ou um aliado em alcance Curto que possa perceber.\n\nO alvo recebe +2 de Defesa até o início do próximo turno do Bastião.\n\nApenas uma criatura pode permanecer sob o efeito de Guarda Ressonante por vez.\n\nUtilizar novamente a habilidade encerra o efeito anterior.",
      "favoriteId": "guardiao-bastiao"
    },
    {
      "nome": "Intervenção Ressonante",
      "nivel": "4",
      "custo": "2 PN",
      "acao": "Reação",
      "frequencia": "",
      "alcance": "Curto",
      "duracao": "",
      "efeito": "Quando o Bastião ou um aliado em alcance Curto sofrer dano, o Bastião pode utilizar sua Reação para reduzir esse dano em 1d8 + Intelecto.\n\nA habilidade deve ser utilizada depois que o dano for anunciado, mas antes que seja aplicado aos Pontos de Vida do alvo.\n\nA redução pode diminuir o dano até zero, mas nunca transformar dano em cura.\n\nO Bastião precisa perceber o aliado ou compreender que ele está sendo atacado.\n\nA habilidade respeita o limite normal de uma Reação por rodada."
    },
    {
      "nome": "Guarda Inabalável",
      "nivel": "7",
      "custo": "",
      "acao": "",
      "frequencia": "",
      "alcance": "",
      "duracao": "",
      "efeito": "Sempre que utilizar Intervenção Ressonante em uma criatura, ela também recebe +2 de Defesa até o fim do próximo turno do Bastião.\n\nEsse bônus não acumula com os +2 de Defesa provenientes de Guarda Ressonante.\n\nCaso Intervenção Ressonante reduza completamente o dano a zero, o alvo não pode ser empurrado, derrubado ou deslocado contra sua vontade pelo efeito daquele ataque.\n\nA proteção contra deslocamento vale apenas para o ataque que ativou Intervenção Ressonante.\n\nO bônus de Defesa permanece durante sua duração normal, mesmo quando ainda houver dano a aplicar."
    },
    {
      "nome": "Fortaleza Ressonante",
      "nivel": "10",
      "custo": "5 PN",
      "acao": "Livre",
      "frequencia": "Uma vez por cena",
      "alcance": "",
      "duracao": "3 rodadas",
      "efeito": "O Bastião cria uma área de proteção que acompanha seus movimentos.\n\nEnquanto estiverem em alcance Curto do Bastião, ele e seus aliados recebem:\n\n- +3 de Defesa.\n- Redução de 2 de dano contra todas as fontes.\n- +2 no resultado dos testes realizados para resistir a empurrões, derrubadas e deslocamentos involuntários.\n\nO bônus de resistência não concede imunidade e só pode ser aplicado quando o efeito já permitir um teste de resistência.\n\nUma criatura perde os benefícios ao sair da área e volta a recebê-los ao entrar novamente.\n\nO bônus de +3 de Defesa pode acumular com um único bônus de +2 de Guarda Ressonante ou Guarda Inabalável.\n\nPortanto, essas três habilidades podem conceder juntas até +5 de Defesa.\n\nUma vez durante a duração de Fortaleza Ressonante, quando o Bastião ou um aliado em alcance Curto fosse reduzido a zero Pontos de Vida, o Bastião pode utilizar sua Reação para fazer com que ele permaneça com 1 Ponto de Vida."
    }
  ],
  "Guardião Regente": [
    {
      "nome": "Pulso Restaurador",
      "nivel": "1",
      "custo": "1 PN",
      "acao": "Padrão",
      "frequencia": "Uma vez por rodada",
      "alcance": "Curto",
      "duracao": "",
      "efeito": "O Regente escolhe a si mesmo ou uma criatura em alcance Curto que possa enxergar.\n\nO alvo recupera 2d4 + Intelecto Pontos de Vida.\n\nA habilidade não pode recuperar personagens mortos.",
      "favoriteId": "guardiao-regente"
    },
    {
      "nome": "Ordem Ressonante",
      "nivel": "4",
      "custo": "2 PN",
      "acao": "Padrão",
      "frequencia": "Uma vez por rodada",
      "alcance": "Curto",
      "duracao": "",
      "efeito": "O Regente escolhe um dos seguintes efeitos:\n\n### Fortalecer\n\nUm aliado recebe um dado de vinte lados adicional no próximo teste que realizar até o início do próprio próximo turno.\n\n### Enfraquecer\n\nUm inimigo realiza um teste de Vontade contra o Limiar de Ressonância do Regente.\n\nCaso falhe, perde um dado de vinte lados no próximo teste que realizar até o início de seu próximo turno."
    },
    {
      "nome": "Regência Compartilhada",
      "nivel": "7",
      "custo": "",
      "acao": "",
      "frequencia": "",
      "alcance": "",
      "duracao": "",
      "efeito": "Sempre que utilizar Ordem Ressonante, o Regente pode gastar 1 PN adicional para escolher uma segunda criatura em alcance Curto.\n\nCaso utilize Fortalecer, a segunda criatura deve ser um aliado.\n\nCaso utilize Enfraquecer, a segunda criatura deve ser um inimigo.\n\nCada criatura realiza seus efeitos e testes separadamente.\n\nAo utilizar Pulso Restaurador, o Regente também pode gastar 1 PN adicional para escolher uma segunda criatura em alcance Curto.\n\nA segunda criatura recupera uma quantidade de Pontos de Vida igual à metade da cura total produzida pelo Pulso Restaurador, arredondada para baixo.\n\nConsidere o valor completo da cura, incluindo Intelecto e outros bônus aplicáveis."
    },
    {
      "nome": "Campo de Regência",
      "nivel": "10",
      "custo": "5 PN",
      "acao": "Livre",
      "frequencia": "Uma vez por cena",
      "alcance": "",
      "duracao": "3 rodadas",
      "efeito": "O Regente cria uma área ressonante que acompanha seus movimentos.\n\nAliados em alcance Curto recebem:\n\n- Um dado de vinte lados adicional no primeiro teste realizado a cada rodada.\n- Um dado de seis lados adicional nas curas realizadas pelas habilidades do Guardião Regente.\n\nO dado adicional de cura é aplicado sempre que uma habilidade do Guardião Regente recuperar Pontos de Vida.\n\nCaso uma habilidade cure mais de uma criatura, role o bônus separadamente para cada alvo.\n\nInimigos em alcance Curto também são afetados pelo Campo de Regência.\n\nNa primeira vez em cada rodada em que um inimigo realizar um teste, ele deve realizar previamente um teste de Vontade contra o Limiar de Ressonância do Regente.\n\nCaso falhe, perde um dado de vinte lados naquele teste.\n\nUma vez durante a duração do Campo de Regência, o Regente pode escolher um aliado em alcance Curto e aplicar Purificação Ressonante ou Salvamento Emergencial.\n\n### Purificação Ressonante\n\nRemove uma das seguintes condições:\n\n- Sangrando.\n- Queimando.\n- Enfraquecido.\n- Lento.\n- Abalado.\n- Assustado.\n- Confuso.\n- Desorientado.\n- Atordoado.\n- Vulnerável.\n- Nexo Instável.\n\nA remoção não exige uma ação adicional nem gasto extra de PN.\n\nA fonte original pode reaplicar a condição caso continue ativa.\n\nPurificação Ressonante não remove condições diferentes das expressamente listadas, incluindo Cansado, Exausto, Cicatrizes Mentais, Nexo Bloqueado, Enlouquecendo ou inconsciência por outras causas.\n\nTambém não remove restrições materiais, como correntes e obstáculos.\n\n### Salvamento Emergencial\n\nEscolha um aliado no estado Morrendo em alcance Curto.\n\nO aliado:\n\n- Sai imediatamente do estado Morrendo.\n- Recupera exatamente 1 Ponto de Vida.\n- Retorna à consciência.\n- Recebe uma penalidade de -3 de Defesa até concluir um Descanso Completo.\n\nA habilidade não ressuscita personagens mortos.\n\nPurificação Ressonante e Salvamento Emergencial compartilham o mesmo uso especial.\n\nDepois de utilizar uma dessas opções, a outra permanece indisponível até uma nova ativação do Campo de Regência.\n\nCriaturas deixam de receber os efeitos do Campo ao sair do alcance e voltam a ser afetadas caso entrem novamente."
    }
  ]
};
