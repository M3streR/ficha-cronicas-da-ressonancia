/* Alpha 2.0 fundamental statistics, shared by the sheet and master tools. */
(function (global) {
  'use strict';
  const classes = Object.freeze({
    Vanguarda: Object.freeze({pvBase:15,pvPerLevel:6,pnBase:11,pnPerLevel:3,defense:12,threshold:10}),
    Atirador: Object.freeze({pvBase:13,pvPerLevel:5,pnBase:13,pnPerLevel:4,defense:11,threshold:12}),
    Arcano: Object.freeze({pvBase:12,pvPerLevel:4,pnBase:18,pnPerLevel:5,defense:10,threshold:15}),
    'Guardião Bastião': Object.freeze({pvBase:18,pvPerLevel:8,pnBase:12,pnPerLevel:4,defense:15,threshold:11}),
    'Guardião Regente': Object.freeze({pvBase:13,pvPerLevel:4,pnBase:14,pnPerLevel:4,defense:11,threshold:13})
  });
  const legacy = {
    Vanguarda:[24,6,8,2], Atirador:[20,5,10,3], Arcano:[16,4,16,4],
    'Guardião Bastião':[22,5,12,3], 'Guardião Regente':[22,5,12,3]
  };
  const numeric = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  const level = value => Math.max(1,Math.min(11,Math.trunc(numeric(value) || 1)));
  const isCustom = character => character.statisticsMode === 'custom' || character.fields?.statisticsMode === 'custom';
  function maximums(fields) {
    if (fields.statisticsMode === 'custom') return null;
    const definition = classes[fields.classe];
    if (!definition) return null;
    const n = level(fields.nivel), vigor = numeric(fields.vigor);
    return {
      pvMax: definition.pvBase + n*vigor + (n-1)*definition.pvPerLevel + numeric(fields.alphaPvAdjustment),
      pnMax: definition.pnBase + numeric(fields.intelecto) + (n-1)*definition.pnPerLevel + numeric(fields.alphaPnAdjustment),
      psMax: 20 + (n-1)*2 + numeric(fields.alphaPsAdjustment)
    };
  }
  function migrate(fields) {
    if (fields.alphaStatsVersion === '2' || fields.statisticsMode === 'custom' || !classes[fields.classe]) return;
    const n = level(fields.nivel), previous = legacy[fields.classe];
    const expected = {
      pvMax: previous[0]+numeric(fields.vigor)+(n-1)*previous[1],
      pnMax: previous[2]+numeric(fields.intelecto)+(n-1)*previous[3],
      psMax: 20+(n-1)*2
    };
    for (const [key,adjustment] of [['pvMax','alphaPvAdjustment'],['pnMax','alphaPnAdjustment'],['psMax','alphaPsAdjustment']]) {
      if (fields[adjustment] === undefined) {
        fields[adjustment] = String(fields[key] !== undefined && numeric(fields[key]) > 0 ? numeric(fields[key])-expected[key] : 0);
      }
    }
    fields.alphaStatsVersion = '2';
  }
  function recalculate(character) {
    if (isCustom(character)) return character;
    const fields = character.fields || {};
    migrate(fields);
    const result = maximums(fields);
    if (result) for (const [key,value] of Object.entries(result)) fields[key] = String(value);
    return character;
  }
  function defense(character) {
    const fields = character.fields || {};
    const base = classes[fields.classe]?.defense ?? 10;
    return base + numeric(fields.bonusDefesaEquipamento)
      + (character.criticalStates?.resonantRecoveryDefensePenalty ? -3 : 0);
  }
  function threshold(fields) {
    const definition = classes[fields.classe];
    return definition ? definition.threshold + numeric(fields.intelecto) + Math.floor(level(fields.nivel)/2) : null;
  }
  global.CronicasAlphaStats = Object.freeze({classes,maximums,migrate,recalculate,defense,threshold});
})(typeof window === 'undefined' ? globalThis : window);
