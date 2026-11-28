(function (global) {
  'use strict';
  const principles = Object.freeze({ Juvérion: '#D4AF37', Livraris: '#DC4545', Mitheriun: '#9B65E8', Hamyria: '#43B878', Criathis: '#4285E9' });
  const meanings = Object.freeze({ Juvérion: 'Justiça', Livraris: 'Liberdade', Mitheriun: 'Mistério', Hamyria: 'Harmonia', Criathis: 'Criatividade' });
  const legacyPrinciples = Object.freeze({ Estrutura: '#D4AF37', Ruptura: '#DC4545', Psique: '#9B65E8', Fluxo: '#43B878', Vínculo: '#4285E9' });
  const universalVerbs = Object.freeze(['Aprimorar', 'Fortalecer', 'Reforçar', 'Prolongar', 'Estender', 'Agilizar']);
  const exclusiveVerbs = Object.freeze({
    Juvérion: Object.freeze(['Retribuir', 'Compensar']), Livraris: Object.freeze(['Desprender', 'Flexibilizar']),
    Mitheriun: Object.freeze(['Velar', 'Perscrutar']), Hamyria: Object.freeze(['Sintonizar', 'Estabilizar']),
    Criathis: Object.freeze(['Adaptar', 'Reconfigurar'])
  });
  const targets = Object.freeze(['Assinatura', 'Arma', 'Proteção']);
  const verbs = principle => Object.hasOwn(principles, principle) ? [...universalVerbs, ...exclusiveVerbs[principle]] : [];
  const isCurrentFormula = item => Object.hasOwn(principles, item.principle) && verbs(item.principle).includes(item.action) && targets.includes(item.target);
  const copy = value => JSON.parse(JSON.stringify(value));
  function validate(list, { strictFormula = false } = {}) {
    if (list === undefined) return [];
    if (!Array.isArray(list) || list.length > 3) throw new Error('Encantamentos devem ser uma lista com no máximo três registros.');
    const ids = new Set();
    return list.map(item => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Registro de Encantamento inválido.');
      const result = copy(item);
      for (const key of ['id', 'name', 'principle', 'grade', 'action', 'target', 'customTarget', 'description']) {
        const value = item[key] ?? (key === 'customTarget' ? '' : null);
        if (typeof value !== 'string') throw new Error('Os campos do Encantamento devem conter texto.');
        result[key] = value;
      }
      if (!result.id.trim() || ids.has(result.id) || !result.name.trim() || !result.action.trim() || !result.description.trim()
        || !result.principle.trim() || !['I', 'II', 'III'].includes(result.grade)
        || ![...targets, 'Personalizado'].includes(result.target) || (result.target === 'Personalizado' && !result.customTarget.trim())) {
        throw new Error('Preencha nome, Princípio, Grau, Verbo, Manifestação e descrição válidos, com identificadores únicos.');
      }
      if (strictFormula && !isCurrentFormula(result)) throw new Error('Escolha um dos cinco Princípios, um Verbo disponível para ele e Assinatura, Arma ou Proteção como Manifestação.');
      ids.add(result.id);
      return result;
    });
  }
  const formula = item => [item.principle, item.action, item.target === 'Personalizado' ? item.customTarget : item.target].filter(Boolean).join(' + ');
  let hooks, session, inlineHost;
  const node = (tag, text = '', className = '') => {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  function button(label, action, disabled = false) {
    const element = node('button', label, 'btn secondary');
    element.type = 'button'; element.disabled = disabled;
    element.addEventListener('click', action);
    return element;
  }
  function changed() { return session?.draft && JSON.stringify(session.draft) !== session.originalDraft; }
  function requestClose() {
    if (!changed()) return true;
    confirmDiscard(() => hooks.close());
    return false;
  }
  function shell(content, focus, inlineList = false) {
    if (inlineHost && inlineList) {
      const currentSession = session;
      hooks.close();
      session = currentSession;
      inlineHost.replaceChildren(content);
      return;
    }
    hooks.openModal({ title: 'Encantamentos', content, actions: [], owner: 'enchantments', modalClass: 'enchantments-modal', beforeClose: requestClose, onClose: () => { session = inlineHost ? { identity: hooks.identity(), draft: null } : null; } });
    requestAnimationFrame(() => focus?.focus());
  }
  function confirmDiscard(proceed) {
    const content = node('div', '', 'enchantments-content');
    content.append(node('p', 'Há alterações não salvas. Descartar esta edição?'));
    content.append(button('Continuar editando', renderForm), button('Descartar alterações', () => { session.draft = null; proceed(); }));
    shell(content);
  }
  function error(content, message) {
    const alert = content.querySelector('[role="alert"]') || node('p', '', 'enchantments-error');
    alert.setAttribute('role', 'alert'); alert.textContent = message; content.append(alert);
  }
  function list() {
    if (!session) return;
    session.draft = null;
    const content = node('div', '', 'enchantments-content');
    const items = hooks.read();
    const counter = node('p', `Encantamentos conhecidos: ${items.length}/3`);
    counter.setAttribute('role', 'status');
    const add = button('+ Adicionar Encantamento', () => edit(), items.length >= 3 || !hooks.canEdit());
    const headerActions = inlineHost?.closest('#v2-enchantments')?.querySelector('.v2-enchantments-actions');
    if (headerActions) { add.classList.add('v2-enchantment-add'); headerActions.replaceChildren(add); content.append(counter); }
    else content.append(counter, add);
    if (items.length >= 3) content.append(node('p', 'Para aprender outro, abandone um dos Encantamentos conhecidos.'));
    if (!items.length) content.append(node('p', 'Nenhum Encantamento registrado.'));
    items.forEach(item => {
      const card = node('details', '', 'enchantment-card');
      card.style.setProperty('--principle-color', principles[item.principle] || legacyPrinciples[item.principle] || '#9B65E8');
      const summary = node('summary');
      summary.append(node('strong', item.name), node('span', `${item.principle} · Grau ${item.grade}`, 'enchantment-meta'));
      const body = node('div', '', 'enchantment-body');
      body.append(node('p', formula(item), 'enchantment-formula'), node('p', item.description, 'enchantment-description'));
      const actions = node('div', '', 'enchantment-actions');
      actions.append(button('Editar', () => edit(item), !hooks.canEdit()), button('Remover', () => abandon(item), !hooks.canEdit()));
      body.append(actions); card.append(summary, body); content.append(card);
    });
    shell(content, add.disabled ? null : add, true);
  }
  function edit(item) {
    if (!hooks.canEdit()) return;
    session.base = JSON.stringify(hooks.read());
    session.editId = item?.id || '';
    session.draft = item ? copy(item) : { id: `enchantment-${crypto.randomUUID()}`, name: '', principle: 'Juvérion', grade: 'I', action: '', target: 'Assinatura', customTarget: '', description: '' };
    session.originalDraft = JSON.stringify(session.draft);
    session.originalFormula = formula(session.draft);
    renderForm();
  }
  function renderForm() {
    const form = node('form', '', 'enchantment-form');
    const fields = [ ['name', 'Nome do Encantamento'], ['principle', 'Princípio Primordial', Object.keys(principles)], ['grade', 'Grau', ['I', 'II', 'III']], ['action', 'Verbo', []], ['target', 'Manifestação', targets], ['customTarget', 'Manifestação personalizada'], ['description', 'Descrição'] ];
    const preview = node('p', '', 'enchantment-formula'); preview.setAttribute('aria-live', 'polite');
    let first, customLabel;
    const fillVerbs = (input, preserveStored) => {
      input.replaceChildren();
      const blank = node('option', 'Selecione um Verbo'); blank.value = ''; input.append(blank);
      verbs(session.draft.principle).forEach(value => { const option = node('option', value); option.value = value; input.append(option); });
      if (preserveStored && session.draft.action && !verbs(session.draft.principle).includes(session.draft.action)) {
        const old = node('option', `${session.draft.action} (fórmula anterior)`); old.value = session.draft.action; input.append(old);
      }
      input.value = session.draft.action;
    };
    const updatePreview = () => {
      preview.textContent = `Fórmula: ${formula(session.draft)}`;
      customLabel.hidden = session.draft.target !== 'Personalizado';
      customLabel.querySelector('input').required = !customLabel.hidden;
      customLabel.querySelector('input').disabled = customLabel.hidden;
    };
    fields.forEach(([key, labelText, options]) => {
      const label = node('label', labelText);
      const input = node(options ? 'select' : key === 'description' ? 'textarea' : 'input');
      if (options) {
        options.forEach(value => { const option = node('option', key === 'principle' ? `${value} — ${meanings[value]}` : value); option.value = value; input.append(option); });
        if (key !== 'action' && session.editId && !options.includes(session.draft[key])) {
          const old = node('option', `${session.draft[key]} (fórmula anterior)`); old.value = session.draft[key]; input.append(old);
        }
      }
      input.name = key;
      if (key === 'action') fillVerbs(input, Boolean(session.editId));
      else input.value = session.draft[key];
      input.required = true;
      if (key === 'description') { input.rows = 7; label.className = 'enchantment-wide'; }
      input.addEventListener('input', () => {
        session.draft[key] = input.value;
        if (key === 'principle') {
          if (!verbs(session.draft.principle).includes(session.draft.action)) session.draft.action = '';
          fillVerbs(form.elements.namedItem('action'), false);
        }
        updatePreview();
      });
      label.append(input); form.append(label);
      if (key === 'customTarget') customLabel = label;
      if (!first) first = input;
    });
    if (session.editId && !isCurrentFormula(session.draft)) {
      form.append(node('p', 'Fórmula anterior preservada. Você pode atualizar manualmente Princípio, Verbo e Manifestação; nenhum efeito será convertido automaticamente.', 'enchantment-wide'));
    }
    updatePreview();
    const actions = node('div', '', 'enchantment-actions enchantment-wide');
    const save = node('button', 'Salvar Encantamento', 'btn'); save.type = 'submit';
    actions.append(save, button('Cancelar', () => changed() ? confirmDiscard(list) : list()));
    form.append(preview, actions);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      try {
        if (!hooks.canEdit() || hooks.identity() !== session.identity) throw new Error('Assuma a edição desta ficha antes de salvar.');
        if (JSON.stringify(hooks.read()) !== session.base) throw new Error('Os Encantamentos mudaram durante a edição. Seu texto foi preservado; cancele e revise a lista atual antes de salvar.');
        const item = validate([session.draft], { strictFormula: !session.editId || formula(session.draft) !== session.originalFormula })[0];
        const current = hooks.read();
        const next = session.editId ? current.map(value => value.id === session.editId ? item : value) : [...current, item];
        if (!await hooks.commit(validate(next))) throw new Error('Não foi possível salvar. O rascunho foi preservado.');
        list();
      } catch (failure) { error(form, failure.message); }
    });
    shell(form, first);
  }
  function abandon(item) {
    session.base = JSON.stringify(hooks.read());
    const content = node('div', '', 'enchantments-content');
    content.append(node('p', `Abandonar “${item.name}”?`), node('p', 'Este Encantamento será abandonado e removido da ficha. Será necessário encontrá-lo novamente para reaprendê-lo.'));
    content.append(button('Cancelar', list), button('Confirmar abandono', async () => {
      try {
        if (hooks.identity() !== session.identity || !hooks.canEdit()) throw new Error('Esta aba não possui autorização para alterar a ficha.');
        if (JSON.stringify(hooks.read()) !== session.base) throw new Error('A lista mudou. Cancele e revise antes de abandonar.');
        if (!await hooks.commit(hooks.read().filter(value => value.id !== item.id))) throw new Error('Não foi possível salvar o abandono. O registro foi preservado.');
        list();
      } catch (failure) { error(content, failure.message); }
    }));
    shell(content);
  }
  global.addEventListener('beforeunload', event => {
    if (!changed()) return;
    event.preventDefault();
    event.returnValue = '';
  });
  global.Enchantments = Object.freeze({ validate, formula, principles, meanings, universalVerbs, exclusiveVerbs, verbs, targets, isCurrentFormula, configure: value => { hooks = value; }, open(host = null) {
    inlineHost = host;
    if (session) {
      if (changed()) { confirmDiscard(() => { session = { identity: hooks.identity(), draft: null }; list(); }); return; }
    }
    session = { identity: hooks.identity(), draft: null }; list();
  } });
})(window);
