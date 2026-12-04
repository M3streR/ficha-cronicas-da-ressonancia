(function initializeChroniclesCollaboration(global) {
  'use strict';

  let currentChronicle = null;
  let castManagerOpen = false;
  let castSearch = '';
  let pending = false;
  let realtimeChannel = null;
  let refreshTimer = null;
  let viewEpoch = 0;
  let participantsEpoch = 0;
  let castEpoch = 0;
  let managerEpoch = 0;
  let syncEpoch = 0;
  let syncUserId = null;
  let characterRealtimeChannel = null;
  let characterRealtimeDesiredLocalId = '';
  let characterRealtimeSession = null;
  let characterRealtimeEpoch = 0;
  let characterRealtimeRestartTimer = null;
  let recoveryTimer = null;
  let recoveryPromise = null;
  let recoveryRequested = false;
  const recoveryTriggers = new Set();
  let currentCastIds = new Set();
  const characterSyncStates = new Map();
  const characterSyncTimers = new Map();
  const characterSyncQueues = new Map();
  const characterSyncRetries = new Map();
  const latestCharacterSnapshots = new Map();
  const characterSyncWaiters = new Map();
  const characterSyncVersions = new Map();
  const CHARACTER_SYNC_META_PREFIX = 'cronicasRessonanciaOnlineCharacterSyncV1:';
  const ONLINE_CHARACTER_COLUMNS = 'id, owner_id, source_local_id, name, level, class_name, signature, thumbnail, snapshot, created_at, updated_at';
  const PERMANENT_SYNC_FAILURES = new Set(['auth', 'permission', 'permanent']);
  const authorityTokenStacks = new Map();

  function editAuthority() {
    return global.CharacterEditAuthority || null;
  }

  function currentAuthorityToken(localId) {
    const stack = authorityTokenStacks.get(localId) || [];
    return stack[stack.length - 1] || null;
  }

  async function withCharacterAuthority(localId, operation, callback, options = {}) {
    const authority = editAuthority();
    const state = authority?.getState?.(localId);
    let token = options.authorityToken || null;
    let ownsToken = false;
    if (authority && state?.mode !== 'closed' && !token) {
      token = authority.beginOperation(localId, operation, options);
      ownsToken = Boolean(token);
    }
    if (authority && state?.mode !== 'closed' && !token) {
      return { ok: false, cancelled: true, unauthorized: true };
    }
    const stack = authorityTokenStacks.get(localId) || [];
    stack.push(token);
    authorityTokenStacks.set(localId, stack);
    try {
      await global.CharacterStorage?.initialize?.();
      await global.CharacterStorage?.flush?.();
      const result = await callback(token);
      await global.CharacterStorage?.flush?.();
      return result;
    } finally {
      stack.pop();
      if (!stack.length) authorityTokenStacks.delete(localId);
      if (ownsToken) authority?.endOperation?.(token);
    }
  }

  function metadataWriteAuthorized(localId) {
    const authority = editAuthority();
    const state = authority?.getState?.(localId);
    if (!authority || !state || state.mode === 'closed') return true;
    const token = currentAuthorityToken(localId);
    return authority.authorizeWrite(localId, token, token?.operation || 'write');
  }

  function announceCharacterEvent(type, localId, payload = {}) {
    if (!global.CharacterStorage) { editAuthority()?.announce?.(type, localId, payload); return; }
    void global.CharacterStorage.flush().then(() => editAuthority()?.announce?.(type, localId, payload)).catch(error => console.error('[Personagem online] Evento não confirmado:', error));
  }

  function isOnlineChronicle(chronicle = currentChronicle) {
    return Boolean(chronicle && chronicle.storage === 'online' && chronicle.remoteId);
  }

  async function requireContext(chronicle = currentChronicle) {
    if (!isOnlineChronicle(chronicle)) throw new Error('ONLINE_CHRONICLE_REQUIRED');
    const auth = global.CronicasSupabase;
    if (!auth) throw new Error('ONLINE_AUTH_UNAVAILABLE');
    await auth.ready;
    const user = await auth.getUser();
    if (!user) throw new Error('ONLINE_AUTH_REQUIRED');
    return { auth, user, chronicle };
  }

  async function requireUser() {
    const auth = global.CronicasSupabase;
    if (!auth) throw new Error('ONLINE_AUTH_UNAVAILABLE');
    await auth.ready;
    const user = await auth.getUser();
    if (!user) throw new Error('ONLINE_AUTH_REQUIRED');
    return { auth, user };
  }

  function hasConnectivitySignal() {
    return global.navigator?.onLine !== false;
  }

  function errorStatus(error) {
    const status = Number(error?.status ?? error?.statusCode ?? error?.context?.status);
    return Number.isFinite(status) ? status : 0;
  }

  function classifySyncError(error) {
    const message = String(error?.message || '').toLowerCase();
    const code = String(error?.code || '').toUpperCase();
    const status = errorStatus(error);
    if (!hasConnectivitySignal()) return { kind: 'offline', transient: true };
    if (
      error?.message === 'ONLINE_AUTH_REQUIRED'
      || error?.message === 'ONLINE_AUTH_UNAVAILABLE'
      || status === 401
      || code === 'PGRST301'
      || message.includes('jwt')
      || message.includes('auth session')
      || message.includes('not authenticated')
    ) return { kind: 'auth', transient: false };
    if (
      status === 403
      || code === '42501'
      || message.includes('row-level security')
      || message.includes('permission denied')
    ) return { kind: 'permission', transient: false };
    if (
      [408, 425, 429, 500, 502, 503, 504].includes(status)
      || ['40001', '40P01', '53300', '57P03'].includes(code)
      || error?.name === 'AbortError'
      || error?.name === 'TimeoutError'
      || message.includes('failed to fetch')
      || message.includes('network')
      || message.includes('timeout')
      || message.includes('temporarily unavailable')
      || message.includes('connection')
    ) return { kind: 'transient', transient: true };
    return { kind: 'permanent', transient: false };
  }

  function setCharacterSyncState(localId, state, message = '', extra = {}) {
    const previous = characterSyncStates.get(localId) || {};
    const detail = { ...previous, ...extra, localId, state, message };
    if (state === 'synced' && global.CharacterStorage?.isPending?.()) {
      const confirming = { ...detail, state: 'syncing', message: 'Confirmando gravação Local' };
      characterSyncStates.set(localId, confirming);
      global.dispatchEvent(new CustomEvent('cronicas:character-sync-state', { detail: confirming }));
      void global.CharacterStorage.flush().then(() => {
        if (characterSyncStates.get(localId) !== confirming) return;
        characterSyncStates.set(localId, detail);
        global.dispatchEvent(new CustomEvent('cronicas:character-sync-state', { detail }));
      }).catch(error => {
        if (characterSyncStates.get(localId) === confirming) setCharacterSyncState(localId, 'error', 'Falha ao persistir estado Online · trabalho Local preservado');
        console.error('[Personagem online] Confirmação Local falhou:', error);
      });
      return;
    }
    characterSyncStates.set(localId, detail);
    global.dispatchEvent(new CustomEvent('cronicas:character-sync-state', { detail }));
  }

  function failureFeedback(kind, retryScheduled = false) {
    if (kind === 'offline') return { state: 'offline', message: 'Salvo Localmente · Offline' };
    if (kind === 'auth') return { state: 'auth-required', message: 'Salvo Localmente · entre na conta' };
    if (kind === 'permission' || kind === 'permanent') {
      return { state: 'permanent-error', message: 'Falha Online · ação necessária' };
    }
    return retryScheduled
      ? { state: 'reconnecting', message: 'Conexão instável · nova tentativa' }
      : { state: 'pending', message: 'Alterações Online pendentes' };
  }

  function showPersistedPendingState(localId, metadata = currentVersion(localId)) {
    if (!metadata?.remoteId || !metadata.dirty) return false;
    if (metadata.conflict) {
      setCharacterSyncState(localId, 'conflict', 'Conflito Online · revisão necessária');
      return true;
    }
    const feedback = !hasConnectivitySignal()
      ? failureFeedback('offline')
      : failureFeedback(metadata.lastFailureKind || 'transient');
    setCharacterSyncState(localId, feedback.state, feedback.message, { syncedAt: metadata.baseUpdatedAt });
    return true;
  }

  function text(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function neutralName(userId) {
    return `Caçador ${String(userId || '').replace(/-/g, '').slice(0, 8).toUpperCase()}`;
  }

  function normalizeSearch(value) {
    return text(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function displayDate(value) {
    if (!value || !Number.isFinite(Date.parse(value))) return '';
    return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' }).format(new Date(value));
  }

  function humanizeError(error) {
    if (error?.message === 'ONLINE_CHARACTER_CONFLICT') return 'A ficha Online mudou em outro local. Nenhuma versão foi sobrescrita.';
    const message = String(error?.message || '').toLowerCase();
    if (message.includes('row-level security')) return 'Sua conta não tem permissão para concluir esta ação.';
    if (message.includes('duplicate') || error?.code === '23505') return 'Este personagem já está vinculado ao Elenco.';
    if (message.includes('failed to fetch') || message.includes('network')) return 'Não foi possível alcançar o serviço online. Confira sua conexão.';
    if (error?.message === 'ONLINE_AUTH_REQUIRED') return 'Entre na sua conta para continuar.';
    return 'Não foi possível concluir a operação online. Tente novamente.';
  }

  function setCastFeedback(message = '', kind = '', manager = false) {
    const element = document.getElementById(manager ? 'chronicleCastManagerFeedback' : 'chronicleCastFeedback');
    if (!element) return;
    element.textContent = message;
    element.dataset.kind = kind;
  }

  function setParticipantFeedback(message = '', kind = '') {
    const element = document.getElementById('chronicleParticipantsFeedback');
    if (!element) return;
    element.textContent = message;
    element.dataset.kind = kind;
  }

  function portrait(entry, className) {
    const shell = document.createElement('span');
    shell.className = className;
    if (entry?.thumbnail) {
      const image = document.createElement('img');
      image.src = entry.thumbnail;
      image.alt = '';
      shell.appendChild(image);
    } else {
      const placeholder = document.createElement('span');
      placeholder.setAttribute('aria-hidden', 'true');
      placeholder.textContent = text(entry?.name).charAt(0).toUpperCase() || '◇';
      shell.appendChild(placeholder);
    }
    return shell;
  }

  async function fetchProfiles(userIds) {
    const ids = [...new Set((userIds || []).filter(Boolean))];
    if (!ids.length) return new Map();
    const { auth } = await requireContext();
    const { data, error } = await auth.client
      .from('account_profiles')
      .select('user_id, display_name')
      .in('user_id', ids);
    if (error) throw error;
    return new Map((data || []).map(row => [row.user_id, text(row.display_name) || neutralName(row.user_id)]));
  }

  async function fetchParticipants(chronicle = currentChronicle) {
    const { auth, chronicle: active } = await requireContext(chronicle);
    const { data: members, error } = await auth.client
      .from('chronicle_members')
      .select('user_id, created_at')
      .eq('chronicle_id', active.remoteId)
      .order('created_at', { ascending: true });
    if (error) throw error;
    const ids = [active.ownerId, ...(members || []).map(row => row.user_id)].filter(Boolean);
    const profiles = await fetchProfiles(ids);
    return {
      owner: {
        userId: active.ownerId,
        name: profiles.get(active.ownerId) || neutralName(active.ownerId),
        role: 'owner',
        joinedAt: active.createdAt
      },
      members: (members || []).map(row => ({
        userId: row.user_id,
        name: profiles.get(row.user_id) || neutralName(row.user_id),
        role: 'member',
        joinedAt: row.created_at
      }))
    };
  }

  async function removeParticipant(userId) {
    if (pending) return;
    const { auth, chronicle } = await requireContext();
    if (chronicle.role !== 'owner') return;
    pending = true;
    setParticipantFeedback('Removendo participante…');
    try {
      const { error } = await auth.client
        .from('chronicle_members')
        .delete()
        .eq('chronicle_id', chronicle.remoteId)
        .eq('user_id', userId);
      if (error) throw error;
      global.showNotification?.('Participante removido da Crônica.');
      await renderParticipants(chronicle);
      await renderCast(chronicle);
    } catch (error) {
      setParticipantFeedback(humanizeError(error), 'error');
    } finally {
      pending = false;
    }
  }

  function participantRow(entry, index, canRemove) {
    const row = document.createElement('li');
    row.className = 'chronicle-participant-row online-participant-row';
    row.dataset.userId = entry.userId || '';

    const number = document.createElement('span');
    number.className = 'chronicle-participant-number';
    number.textContent = String(index + 1).padStart(2, '0');
    number.setAttribute('aria-hidden', 'true');

    const identity = document.createElement('div');
    identity.className = 'chronicle-participant-identity';
    const name = document.createElement('h4');
    name.textContent = entry.name;
    const label = document.createElement('span');
    label.textContent = entry.role === 'owner'
      ? 'Mestre da Crônica'
      : `Participante${entry.joinedAt ? ` · desde ${displayDate(entry.joinedAt)}` : ''}`;
    identity.append(name, label);

    const actions = document.createElement('div');
    actions.className = 'chronicle-participant-row-actions';
    if (canRemove && entry.role === 'member') {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn danger';
      remove.textContent = 'Remover acesso';
      remove.disabled = pending;
      remove.addEventListener('click', () => {
        const confirmed = global.confirm(`Remover ${entry.name} desta Crônica? Os personagens dessa conta também sairão do Elenco.`);
        if (confirmed) void removeParticipant(entry.userId);
      });
      actions.appendChild(remove);
    }

    row.append(number, identity, actions);
    return row;
  }

  async function renderParticipants(chronicle = currentChronicle) {
    if (!isOnlineChronicle(chronicle)) return false;
    currentChronicle = chronicle;
    const token = ++participantsEpoch, view = viewEpoch;
    const list = document.getElementById('chronicleParticipantsList');
    const empty = document.getElementById('chronicleParticipantsEmpty');
    const form = document.getElementById('chronicleParticipantForm');
    if (!list || !empty) return true;
    if (form) form.hidden = true;
    list.replaceChildren();
    empty.hidden = true;
    setParticipantFeedback('Carregando participantes…');
    try {
      const { owner, members } = await fetchParticipants(chronicle);
      if (token !== participantsEpoch || view !== viewEpoch || currentChronicle?.id !== chronicle.id) return true;
      const entries = [owner, ...members];
      entries.forEach((entry, index) => list.appendChild(participantRow(entry, index, chronicle.role === 'owner')));
      empty.hidden = entries.length !== 0;
      setParticipantFeedback(
        chronicle.role === 'owner'
          ? 'Os participantes abaixo possuem acesso online a esta Crônica. Use “Convidar Participantes” para adicionar novas contas.'
          : 'Estas são as contas com acesso a esta Crônica compartilhada.'
      );
    } catch (error) {
      if (token !== participantsEpoch || view !== viewEpoch) return true;
      setParticipantFeedback(humanizeError(error), 'error');
    }
    return true;
  }

  async function fetchCast(chronicle = currentChronicle) {
    const { auth, chronicle: active } = await requireContext(chronicle);
    const { data: links, error: linkError } = await auth.client
      .from('chronicle_cast_members')
      .select('character_id, added_by, created_at')
      .eq('chronicle_id', active.remoteId)
      .order('created_at', { ascending: true });
    if (linkError) throw linkError;
    const ids = (links || []).map(row => row.character_id);
    if (currentChronicle?.id === active.id) currentCastIds = new Set(ids);
    if (!ids.length) return [];
    const { data: characters, error: characterError } = await auth.client
      .from('online_characters')
      .select('id, owner_id, source_local_id, name, level, class_name, signature, thumbnail, snapshot, created_at, updated_at')
      .in('id', ids);
    if (characterError) throw characterError;
    const { data: summaries, error: summaryError } = await auth.client.rpc('chronicle_character_summaries', {p_chronicle_id: active.remoteId});
    if (summaryError) throw summaryError;
    const byId = new Map([...(summaries || []), ...(characters || [])].map(row => [row.id, row]));
    const profiles = await fetchProfiles([...byId.values()].map(row => row.owner_id));
    return (links || []).map(link => {
      const row = byId.get(link.character_id);
      if (!row) return null;
      return {
        id: row.id,
        ownerId: row.owner_id,
        sourceLocalId: row.source_local_id,
        name: text(row.name) || 'Personagem',
        level: Number(row.level) || 1,
        className: text(row.class_name),
        signature: text(row.signature),
        thumbnail: text(row.thumbnail),
        snapshot: row.snapshot || {},
        ownerName: profiles.get(row.owner_id) || neutralName(row.owner_id),
        updatedAt: row.updated_at
      };
    }).filter(Boolean);
  }

  function castMember(entry, index, userId, ownerRole) {
    const member = document.createElement('article');
    member.className = 'chronicle-cast-member online-cast-member';
    member.dataset.characterId = entry.id;

    const number = document.createElement('span');
    number.className = 'chronicle-cast-member-index';
    number.textContent = String(index + 1).padStart(2, '0');
    number.setAttribute('aria-hidden', 'true');

    const identity = document.createElement('div');
    identity.className = 'chronicle-cast-member-identity';
    const name = document.createElement('h4');
    name.textContent = entry.name;
    const details = document.createElement('p');
    details.textContent = [`Nível ${entry.level}`, entry.className, entry.signature].filter(Boolean).join(' · ');
    const owner = document.createElement('small');
    owner.className = 'online-cast-owner';
    owner.textContent = `Ficha de ${entry.ownerName}`;
    identity.append(name, details, owner);

    const actions = document.createElement('div');
    actions.className = 'online-cast-member-actions';
    if (ownerRole || entry.ownerId === userId) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn secondary';
      remove.textContent = 'Remover do Elenco';
      remove.addEventListener('click', () => void removeCastCharacter(entry.id));
      actions.appendChild(remove);
    }

    member.append(number, portrait(entry, 'chronicle-cast-member-portrait'), identity, actions);
    return member;
  }

  async function renderCast(chronicle = currentChronicle) {
    if (!isOnlineChronicle(chronicle)) return false;
    currentChronicle = chronicle;
    const token = ++castEpoch, view = viewEpoch;
    const list = document.getElementById('chronicleCastList');
    const empty = document.getElementById('chronicleCastEmpty');
    const count = document.getElementById('chronicleCastCount');
    if (!list || !empty || !count) return true;
    list.replaceChildren();
    empty.hidden = true;
    list.setAttribute('aria-busy', 'true');
    setCastFeedback('Carregando Elenco online…');
    try {
      const { user } = await requireContext(chronicle);
      const entries = await fetchCast(chronicle);
      if (token !== castEpoch || view !== viewEpoch || currentChronicle?.id !== chronicle.id) return true;
      entries.forEach((entry, index) => list.appendChild(castMember(entry, index, user.id, chronicle.role === 'owner')));
      count.textContent = String(entries.length).padStart(2, '0');
      count.setAttribute('aria-label', entries.length === 1 ? '1 personagem no Elenco' : `${entries.length} personagens no Elenco`);
      empty.hidden = entries.length !== 0;
      if (!entries.length) {
        const copy = empty.querySelector('p');
        if (copy) copy.textContent = 'Publique um personagem local para começar o Elenco compartilhado desta Crônica.';
      }
      setCastFeedback(entries.length ? 'Elenco compartilhado entre os participantes desta Crônica.' : '');
    } catch (error) {
      if (token !== castEpoch || view !== viewEpoch) return true;
      setCastFeedback(humanizeError(error), 'error');
    } finally {
      if (token === castEpoch && view === viewEpoch) list.removeAttribute('aria-busy');
    }
    return true;
  }

  function localCharacters() {
    try {
      return global.ChroniclesLocalCharacters?.list?.() || [];
    } catch (error) {
      console.error('Não foi possível ler os personagens locais para publicação:', error);
      return [];
    }
  }

  function sanitizeSnapshot(character) {
    const source = character && typeof character === 'object' ? character : {};
    const clone = value => JSON.parse(JSON.stringify(value ?? null));
    return {
      schemaVersion: source.schemaVersion || '0.3-pre-alpha',
      fields: clone(source.fields || {}),
      skills: clone(source.skills || {}),
      equipment: clone(source.equipment || []),
      enchantments: clone(source.enchantments || []),
      goldGeneration: global.GoldGeneration
        ? global.GoldGeneration.normalizeState(source.goldGeneration)
        : clone(source.goldGeneration || { version: 1, unlocked: false, active: false, officialEnhancements: {} }),
      abilities: clone(source.abilities || []),
      manifestations: clone(source.manifestations || []),
      ...(source.coyoteEyes !== undefined ? { coyoteEyes: global.CoyoteEyes ? global.CoyoteEyes.normalize(source.coyoteEyes) : clone(source.coyoteEyes) } : {}),
      ...(source.resonantGaze !== undefined ? { resonantGaze: global.ResonantGaze ? global.ResonantGaze.normalize(source.resonantGaze) : clone(source.resonantGaze) } : {}),
      automaticAbilityFavorites: clone(source.automaticAbilityFavorites || {}),
      activeEffects: clone(source.activeEffects || []),
      criticalStates: clone(source.criticalStates || {
        dyingRounds: 0,
        losingMindRounds: 0,
        resonantRecoveryDefensePenalty: false
      })
    };
  }

  function isConsistentOnlineCharacter(row, localId, ownerId) {
    const snapshot = row?.snapshot;
    return Boolean(
      text(row?.id)
      && row?.owner_id === ownerId
      && row?.source_local_id === localId
      && Number.isFinite(Date.parse(row?.updated_at))
      && snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot)
      && snapshot.fields && typeof snapshot.fields === 'object' && !Array.isArray(snapshot.fields)
      && snapshot.skills && typeof snapshot.skills === 'object' && !Array.isArray(snapshot.skills)
      && Array.isArray(snapshot.equipment)
      && Array.isArray(snapshot.abilities)
      && Array.isArray(snapshot.manifestations)
    );
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value ?? null));
  }

  function stableSerialize(value) {
    if (Array.isArray(value)) return '[' + value.map(stableSerialize).join(',') + ']';
    if (value && typeof value === 'object') {
      return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + stableSerialize(value[key])).join(',') + '}';
    }
    return JSON.stringify(value);
  }

  function snapshotsEqual(left, right) {
    return stableSerialize(sanitizeSnapshot(left)) === stableSerialize(sanitizeSnapshot(right));
  }

  function valueFingerprint(value) {
    const serialized = stableSerialize(value);
    let hash = 2166136261;
    for (let index = 0; index < serialized.length; index += 1) {
      hash = Math.imul(hash ^ serialized.charCodeAt(index), 16777619);
    }
    return `${serialized.length.toString(36)}-${(hash >>> 0).toString(36)}`;
  }

  function normalizeConflictReason(reason) {
    if (reason === 'remote-deleted') return 'remote-deleted';
    if (reason === 'account-changed' || reason === 'owner-mismatch') return 'owner-mismatch';
    if (reason === 'publication-changed' || reason === 'publication-replaced') return 'publication-replaced';
    if (reason === 'publication-inconsistent') return 'publication-inconsistent';
    if (reason === 'legacy-divergence' || reason === 'missing-base-version' || reason === 'legacy-no-base') return 'legacy-no-base';
    if (reason === 'unresolved') return 'unresolved';
    return 'remote-changed';
  }

  function normalizeBackupMetadata(value) {
    if (!value || typeof value !== 'object') return {};
    return Object.fromEntries(['local', 'online'].flatMap(kind => {
      const backup = value[kind];
      if (!backup || typeof backup !== 'object' || !backup.fingerprint || !backup.characterId) return [];
      return [[kind, {
        fingerprint: String(backup.fingerprint),
        characterId: String(backup.characterId),
        createdAt: String(backup.createdAt || '')
      }]];
    }));
  }

  function mergeRemoteSnapshot(remoteSnapshot, localCharacter) {
    const local = localCharacter && typeof localCharacter === 'object' ? localCharacter : {};
    return {
      ...sanitizeSnapshot(remoteSnapshot),
      photo: typeof local.photo === 'string' ? local.photo : '',
      notes: Array.isArray(local.notes) ? clone(local.notes) : []
    };
  }

  function syncMetadataKey(localId) {
    return CHARACTER_SYNC_META_PREFIX + localId;
  }

  function normalizeFailureKind(value) {
    return ['offline', 'transient', 'auth', 'permission', 'permanent'].includes(value) ? value : '';
  }

  function readSyncMetadata(localId) {
    try {
      const value = JSON.parse((global.CharacterStorage ? global.CharacterStorage.get(syncMetadataKey(localId)) : global.localStorage?.getItem(syncMetadataKey(localId))) || 'null');
      if (!value || typeof value !== 'object') return null;
      if (!value.remoteId || !value.ownerId || !value.baseUpdatedAt) return null;
      return {
        remoteId: String(value.remoteId),
        ownerId: String(value.ownerId),
        baseUpdatedAt: String(value.baseUpdatedAt),
        dirty: value.dirty === true,
        conflict: value.conflict === true,
        conflictReason: value.conflictReason ? normalizeConflictReason(value.conflictReason) : '',
        conflictDetectedAt: String(value.conflictDetectedAt || ''),
        remoteUpdatedAt: String(value.remoteUpdatedAt || ''),
        backups: normalizeBackupMetadata(value.backups),
        lastFailureKind: normalizeFailureKind(value.lastFailureKind),
        lastFailureAt: String(value.lastFailureAt || '')
      };
    } catch (error) {
      console.warn('[Personagem online] Metadados locais de sincronização inválidos:', error);
      return null;
    }
  }

  function writeSyncMetadata(localId, value) {
    if (!metadataWriteAuthorized(localId)) return false;
    try {
      const serialized = JSON.stringify({
        remoteId: value.remoteId,
        ownerId: value.ownerId,
        baseUpdatedAt: value.baseUpdatedAt,
        dirty: value.dirty === true,
        conflict: value.conflict === true,
        conflictReason: value.conflictReason || '',
        conflictDetectedAt: value.conflictDetectedAt || '',
        remoteUpdatedAt: value.remoteUpdatedAt || '',
        backups: normalizeBackupMetadata(value.backups),
        lastFailureKind: normalizeFailureKind(value.lastFailureKind),
        lastFailureAt: value.lastFailureAt || ''
      });
      if (global.CharacterStorage) {
        const authority = editAuthority();
        const state = authority?.getState?.(localId);
        const supplied = currentAuthorityToken(localId);
        const token = supplied || (state && state.mode !== 'closed' ? authority.beginOperation(localId, 'metadata') : null);
        if (state && state.mode !== 'closed' && !token) return false;
        const persisted = global.CharacterStorage.commit({ [syncMetadataKey(localId)]: serialized }, [], () => !state || state.mode === 'closed' || authority.authorizeWrite(localId, token, token?.operation || 'metadata'));
        void persisted.catch(error => {
          setCharacterSyncState(localId, 'error', 'Falha ao persistir estado Online · trabalho Local preservado');
          console.error('[Personagem online] Metadata não persistido:', error);
        }).finally(() => { if (!supplied) authority?.endOperation?.(token); });
      } else global.localStorage?.setItem(syncMetadataKey(localId), serialized);
      return true;
    } catch (error) {
      console.warn('[Personagem online] Não foi possível salvar os metadados de sincronização:', error);
      return false;
    }
  }

  function rememberVersion(localId, row, options = {}) {
    if (!metadataWriteAuthorized(localId)) return currentVersion(localId);
    const previous = currentVersion(localId);
    const version = {
      remoteId: row.id,
      ownerId: row.owner_id,
      baseUpdatedAt: row.updated_at,
      dirty: options.dirty === true,
      conflict: options.conflict === true,
      conflictReason: '',
      conflictDetectedAt: '',
      remoteUpdatedAt: '',
      backups: {},
      lastFailureKind: '',
      lastFailureAt: ''
    };
    characterSyncVersions.set(localId, version);
    writeSyncMetadata(localId, version);
    announceCharacterEvent('online-version-changed', localId, {
      remoteId: row.id,
      updatedAt: row.updated_at,
      dirty: options.dirty === true
    });
    if (characterRealtimeDesiredLocalId === localId && previous?.remoteId !== row.id) {
      scheduleCharacterRealtimeRestart(localId);
    }
    return version;
  }

  function currentVersion(localId) {
    return characterSyncVersions.get(localId) || readSyncMetadata(localId);
  }

  function markDirty(localId) {
    if (!metadataWriteAuthorized(localId)) return currentVersion(localId);
    const current = currentVersion(localId);
    if (!current) return null;
    const dirty = { ...current, dirty: true };
    characterSyncVersions.set(localId, dirty);
    writeSyncMetadata(localId, dirty);
    return dirty;
  }

  function markSyncFailure(localId, kind) {
    if (!metadataWriteAuthorized(localId)) return currentVersion(localId);
    const current = currentVersion(localId);
    if (!current) return null;
    const failed = {
      ...current,
      dirty: true,
      lastFailureKind: normalizeFailureKind(kind),
      lastFailureAt: new Date().toISOString()
    };
    characterSyncVersions.set(localId, failed);
    writeSyncMetadata(localId, failed);
    return failed;
  }

  function clearSyncFailure(localId) {
    if (!metadataWriteAuthorized(localId)) return currentVersion(localId);
    const current = currentVersion(localId);
    if (!current || (!current.lastFailureKind && !current.lastFailureAt)) return current;
    const cleared = { ...current, lastFailureKind: '', lastFailureAt: '' };
    characterSyncVersions.set(localId, cleared);
    writeSyncMetadata(localId, cleared);
    return cleared;
  }

  function markConflict(localId, row, reason = 'changed') {
    if (!metadataWriteAuthorized(localId)) {
      setCharacterSyncState(localId, 'conflict', 'Conflito Online · revisão necessária', {
        conflictReason: normalizeConflictReason(reason),
        remoteUpdatedAt: row?.updated_at || ''
      });
      announceCharacterEvent('conflict-discovered', localId, {
        reason: normalizeConflictReason(reason),
        updatedAt: row?.updated_at || ''
      });
      return { ok: false, conflict: true, reason: normalizeConflictReason(reason), readOnly: true };
    }
    const current = currentVersion(localId);
    const normalizedReason = normalizeConflictReason(reason);
    const preservedReason = current?.conflict && normalizedReason === 'unresolved'
      ? current.conflictReason
      : normalizedReason;
    const metadata = {
      remoteId: current?.remoteId || row?.id || '',
      ownerId: current?.ownerId || row?.owner_id || '',
      baseUpdatedAt: current?.baseUpdatedAt || row?.updated_at || '',
      dirty: true,
      conflict: true,
      conflictReason: preservedReason || 'remote-changed',
      conflictDetectedAt: current?.conflictDetectedAt || new Date().toISOString(),
      remoteUpdatedAt: row?.updated_at || current?.remoteUpdatedAt || '',
      backups: normalizeBackupMetadata(current?.backups),
      lastFailureKind: '',
      lastFailureAt: ''
    };
    if (metadata.remoteId && metadata.ownerId && metadata.baseUpdatedAt) {
      characterSyncVersions.set(localId, metadata);
      writeSyncMetadata(localId, metadata);
    }
    characterSyncRetries.delete(localId);
    setCharacterSyncState(localId, 'conflict', 'Conflito Online · revisão necessária', {
      conflictReason: reason,
      remoteUpdatedAt: row?.updated_at || ''
    });
    announceCharacterEvent('conflict-created', localId, {
      reason: metadata.conflictReason,
      remoteId: metadata.remoteId,
      updatedAt: metadata.remoteUpdatedAt
    });
    editAuthority()?.activate?.(localId, { restricted: true });
    return { ok: false, conflict: true, reason: metadata.conflictReason };
  }

  function clearSyncMetadata(localId) {
    if (!metadataWriteAuthorized(localId)) return false;
    characterSyncVersions.delete(localId);
    try {
      if (global.CharacterStorage) {
        const authority = editAuthority();
        const state = authority?.getState?.(localId);
        const supplied = currentAuthorityToken(localId);
        const token = supplied || (state && state.mode !== 'closed' ? authority.beginOperation(localId, 'metadata') : null);
        if (state && state.mode !== 'closed' && !token) return false;
        void global.CharacterStorage.commit({}, [syncMetadataKey(localId)], () => !state || state.mode === 'closed' || authority.authorizeWrite(localId, token, token?.operation || 'metadata'))
          .catch(error => console.error('[Personagem online] Metadata não removido:', error))
          .finally(() => { if (!supplied) authority?.endOperation?.(token); });
      } else global.localStorage?.removeItem(syncMetadataKey(localId));
    } catch (error) {
      console.warn('[Personagem online] Não foi possível remover os metadados de sincronização:', error);
    }
    announceCharacterEvent('publication-removed', localId);
    if (characterRealtimeDesiredLocalId === localId) scheduleCharacterRealtimeRestart(localId);
    return true;
  }

  function characterPayload(localEntry, userId) {
    const character = localEntry.character || {};
    const fields = character.fields || {};
    return {
      owner_id: userId,
      source_local_id: localEntry.id,
      name: text(fields.nome) || localEntry.name || 'Novo personagem',
      level: Math.max(1, Math.min(11, Number.parseInt(fields.nivel, 10) || localEntry.level || 1)),
      class_name: text(fields.classe).slice(0, 120),
      signature: text(fields.assinatura).slice(0, 120),
      thumbnail: text(localEntry.thumbnail).slice(0, 500000),
      snapshot: sanitizeSnapshot(character)
    };
  }

  function rowMatchesPayload(row, payload) {
    return Boolean(row)
      && row.owner_id === payload.owner_id
      && row.source_local_id === payload.source_local_id
      && row.name === payload.name
      && Number(row.level) === Number(payload.level)
      && text(row.class_name) === text(payload.class_name)
      && text(row.signature) === text(payload.signature)
      && text(row.thumbnail) === text(payload.thumbnail)
      && snapshotsEqual(row.snapshot, payload.snapshot);
  }

  async function fetchOwnedOnlineCharacter(auth, userId, localId) {
    const { data, error } = await auth.client
      .from('online_characters')
      .select(ONLINE_CHARACTER_COLUMNS)
      .eq('owner_id', userId)
      .eq('source_local_id', localId)
      .maybeSingle();
    if (error) throw error;
    return data;
  }

  async function createOnlineCharacter(localEntry, expectedUserId = null) {
    const { auth, user } = await requireUser();
    if (expectedUserId && user.id !== expectedUserId) throw new Error('ONLINE_AUTH_CHANGED');
    const payload = characterPayload(localEntry, user.id);
    const existing = await fetchOwnedOnlineCharacter(auth, user.id, localEntry.id);
    if (existing) {
      if (!snapshotsEqual(existing.snapshot, localEntry.character)) {
        markConflict(localEntry.id, existing, 'existing-publication');
        throw new Error('ONLINE_CHARACTER_CONFLICT');
      }
      rememberVersion(localEntry.id, existing);
      return existing;
    }
    const { data, error } = await auth.client
      .from('online_characters')
      .insert(payload)
      .select(ONLINE_CHARACTER_COLUMNS)
      .single();
    if (error?.code === '23505') {
      const concurrent = await fetchOwnedOnlineCharacter(auth, user.id, localEntry.id);
      if (concurrent && snapshotsEqual(concurrent.snapshot, localEntry.character)) {
        rememberVersion(localEntry.id, concurrent);
        return concurrent;
      }
      markConflict(localEntry.id, concurrent, 'concurrent-publication');
      throw new Error('ONLINE_CHARACTER_CONFLICT');
    }
    if (error) throw error;
    rememberVersion(localEntry.id, data);
    announceCharacterEvent('publication-created', localEntry.id, {
      remoteId: data.id,
      updatedAt: data.updated_at
    });
    return data;
  }

  async function performResolveCharacterForOpen(localId, localCharacter) {
    let context;
    try {
      context = await requireUser();
    } catch (_) {
      const metadata = currentVersion(localId);
      if (metadata?.remoteId) {
        if (metadata.conflict) {
          setCharacterSyncState(localId, 'conflict', 'Conflito Online · revisão necessária');
        } else {
          const kind = hasConnectivitySignal() ? 'auth' : 'offline';
          markSyncFailure(localId, kind);
          const feedback = failureFeedback(kind);
          setCharacterSyncState(localId, feedback.state, feedback.message);
        }
      }
      return { character: localCharacter, published: Boolean(metadata?.remoteId), verified: false };
    }

    const metadata = currentVersion(localId);
    if (metadata?.ownerId && metadata.ownerId !== context.user.id) {
      markConflict(localId, null, 'owner-mismatch');
      return { character: localCharacter, published: true, verified: true, conflict: true };
    }

    const row = await fetchOwnedOnlineCharacter(context.auth, context.user.id, localId);
    if (!row) {
      if (metadata?.remoteId && metadata.ownerId === context.user.id) {
        markConflict(localId, null, 'remote-deleted');
        return { character: localCharacter, published: true, verified: true, conflict: true };
      }
      setCharacterSyncState(localId, 'local', 'Apenas Local');
      return { character: localCharacter, published: false, verified: true };
    }

    if (!isConsistentOnlineCharacter(row, localId, context.user.id)) {
      markConflict(localId, row, 'publication-inconsistent');
      return { character: localCharacter, published: true, verified: true, conflict: true };
    }

    if (metadata?.remoteId && metadata.remoteId !== row.id) {
      markConflict(localId, row, 'publication-replaced');
      return { character: localCharacter, published: true, verified: true, conflict: true };
    }
    if (metadata?.conflict) {
      markConflict(localId, row, 'unresolved');
      return { character: localCharacter, published: true, verified: true, conflict: true };
    }

    const sameContent = snapshotsEqual(row.snapshot, localCharacter);
    if (!metadata) {
      if (!sameContent) {
        markConflict(localId, row, 'legacy-divergence');
        return { character: localCharacter, published: true, verified: true, conflict: true };
      }
      rememberVersion(localId, row);
    } else if (metadata.dirty) {
      if (metadata.baseUpdatedAt === row.updated_at) {
        characterSyncVersions.set(localId, metadata);
        setCharacterSyncState(localId, 'pending', 'Alterações Online pendentes', { syncedAt: metadata.baseUpdatedAt });
        schedulePendingRecovery('open');
        return { character: localCharacter, published: true, verified: true, pending: true };
      }
      if (!sameContent) {
        markConflict(localId, row, 'stale-local-copy');
        return { character: localCharacter, published: true, verified: true, conflict: true };
      }
      rememberVersion(localId, row);
    } else {
      rememberVersion(localId, row);
    }

    const character = mergeRemoteSnapshot(row.snapshot, localCharacter);
    setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { syncedAt: row.updated_at });
    return { character, published: true, verified: true, fromServer: true };
  }

  function resolveCharacterForOpen(localId, localCharacter, options = {}) {
    return withCharacterAuthority(
      localId,
      'reconcile',
      () => performResolveCharacterForOpen(localId, localCharacter),
      { authorityToken: options.authorityToken || null, allowDuringReconcile: true }
    );
  }

  async function performCharacterSync(localId, character = null) {
    const epoch = syncEpoch;
    if (!hasConnectivitySignal()) throw new Error('ONLINE_CONNECTIVITY_OFFLINE');
    const { auth, user } = await requireUser();
    const knownMetadata = currentVersion(localId);
    if (knownMetadata?.ownerId && knownMetadata.ownerId !== user.id) {
      return markConflict(localId, null, 'owner-mismatch');
    }
    const local = localCharacters().find(item => item.id === localId);
    if (!local) return { ok: false, missing: true };
    const entry = character ? { ...local, character } : local;
    const attemptedPayload = characterPayload(entry, user.id);
    const row = await fetchOwnedOnlineCharacter(auth, user.id, localId);
    if (epoch !== syncEpoch) return { ok: false, cancelled: true };
    const metadata = currentVersion(localId);

    if (!row) {
      if (metadata?.remoteId) return markConflict(localId, null, 'remote-deleted');
      setCharacterSyncState(localId, 'local', 'Apenas Local');
      return { ok: false, localOnly: true };
    }
    if (!isConsistentOnlineCharacter(row, localId, user.id)) {
      return markConflict(localId, row, 'publication-inconsistent');
    }
    if (metadata?.conflict) return markConflict(localId, row, 'unresolved');
    if (!metadata?.baseUpdatedAt) {
      if (rowMatchesPayload(row, attemptedPayload)) {
        rememberVersion(localId, row);
        setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { syncedAt: row.updated_at });
        return { ok: true, row, acknowledged: true };
      }
      return markConflict(localId, row, 'missing-base-version');
    }
    if (metadata.remoteId !== row.id || metadata.ownerId !== user.id) {
      return markConflict(localId, row, 'publication-changed');
    }
    if (row.updated_at !== metadata.baseUpdatedAt) {
      if (rowMatchesPayload(row, attemptedPayload)) {
        rememberVersion(localId, row);
        setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { syncedAt: row.updated_at });
        return { ok: true, row, acknowledged: true };
      }
      return markConflict(localId, row, 'stale-write');
    }

    if (rowMatchesPayload(row, attemptedPayload)) {
      rememberVersion(localId, row);
      characterSyncRetries.delete(localId);
      setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { syncedAt: row.updated_at });
      return { ok: true, row, acknowledged: true, unchanged: true };
    }

    setCharacterSyncState(localId, 'syncing', 'Sincronizando');
    const { data, error } = await auth.client
      .from('online_characters')
      .update(attemptedPayload)
      .eq('id', row.id)
      .eq('owner_id', user.id)
      .eq('updated_at', metadata.baseUpdatedAt)
      .select(ONLINE_CHARACTER_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    if (epoch !== syncEpoch) return { ok: false, cancelled: true };
    if (data) {
      rememberVersion(localId, data);
      characterSyncRetries.delete(localId);
      setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { syncedAt: data.updated_at });
      return { ok: true, row: data };
    }

    const latest = await fetchOwnedOnlineCharacter(auth, user.id, localId);
    if (!latest) return markConflict(localId, null, 'remote-deleted');
    if (rowMatchesPayload(latest, attemptedPayload)) {
      rememberVersion(localId, latest);
      characterSyncRetries.delete(localId);
      setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { syncedAt: latest.updated_at });
      return { ok: true, row: latest, acknowledged: true };
    }
    return markConflict(localId, latest, 'stale-write');
  }

  function versionSummary(character, row = null) {
    const source = character && typeof character === 'object' ? character : {};
    const fields = source.fields && typeof source.fields === 'object' ? source.fields : {};
    return {
      name: text(fields.nome) || text(row?.name) || 'Novo personagem',
      level: Math.max(1, Math.min(11, Number.parseInt(fields.nivel, 10) || Number(row?.level) || 1)),
      className: text(fields.classe) || text(row?.class_name),
      signature: text(fields.assinatura) || text(row?.signature),
      updatedAt: text(row?.updated_at)
    };
  }

  function conflictActions(reason) {
    if (reason === 'remote-deleted') return ['keep-local-only', 'republish'];
    if (reason === 'owner-mismatch' || reason === 'publication-inconsistent') return [];
    if (reason === 'publication-replaced') return ['use-online'];
    return ['use-online', 'keep-local'];
  }

  async function performGetCharacterConflict(localId) {
    const local = localCharacters().find(item => item.id === localId);
    if (!local) throw new Error('LOCAL_CHARACTER_NOT_FOUND');
    const metadata = currentVersion(localId);
    if (!metadata?.conflict) return null;
    const { auth, user } = await requireUser();

    if (metadata.ownerId !== user.id) {
      markConflict(localId, null, 'owner-mismatch');
      return {
        localId,
        reason: 'owner-mismatch',
        detectedAt: metadata.conflictDetectedAt,
        local: versionSummary(local.character),
        online: null,
        actions: []
      };
    }

    const row = await fetchOwnedOnlineCharacter(auth, user.id, localId);
    let reason = metadata.conflictReason || 'remote-changed';
    if (!row) reason = 'remote-deleted';
    else if (!isConsistentOnlineCharacter(row, localId, user.id)) reason = 'publication-inconsistent';
    else if (metadata.remoteId && metadata.remoteId !== row.id) reason = 'publication-replaced';
    else if (reason === 'unresolved' || reason === 'owner-mismatch' || reason === 'remote-deleted') {
      reason = metadata.baseUpdatedAt ? 'remote-changed' : 'legacy-no-base';
    }
    markConflict(localId, row, reason);
    const current = currentVersion(localId);
    return {
      localId,
      reason,
      detectedAt: current?.conflictDetectedAt || '',
      local: versionSummary(local.character),
      online: row ? versionSummary(row.snapshot, row) : null,
      actions: conflictActions(reason)
    };
  }

  function getCharacterConflict(localId) {
    const authority = editAuthority();
    if (!authority) return performGetCharacterConflict(localId);
    return authority.runExclusive(localId, 'conflict-resolution', authorityToken => (
      withCharacterAuthority(
        localId,
        'conflict-resolution',
        () => performGetCharacterConflict(localId),
        { authorityToken }
      )
    ));
  }

  async function ensureConflictBackup(localId, kind, character, fingerprint) {
    const metadata = currentVersion(localId);
    const existing = metadata?.backups?.[kind];
    if (existing?.fingerprint === fingerprint && localCharacters().some(entry => entry.id === existing.characterId)) {
      return existing;
    }
    const creator = global.ChroniclesLocalCharacters?.createConflictBackup;
    if (typeof creator !== 'function') throw new Error('LOCAL_BACKUP_UNAVAILABLE');
    const createdAt = new Date().toISOString();
    const backup = await creator({ sourceLocalId: localId, kind, character: clone(character), createdAt });
    const latest = currentVersion(localId);
    if (!latest?.conflict) throw new Error('ONLINE_CONFLICT_CHANGED');
    const next = {
      ...latest,
      backups: {
        ...normalizeBackupMetadata(latest.backups),
        [kind]: { fingerprint, characterId: backup.id, createdAt }
      }
    };
    characterSyncVersions.set(localId, next);
    writeSyncMetadata(localId, next);
    return next.backups[kind];
  }

  async function performConflictResolution(localId, action) {
    const local = localCharacters().find(item => item.id === localId);
    if (!local) throw new Error('LOCAL_CHARACTER_NOT_FOUND');
    const metadata = currentVersion(localId);
    if (!metadata?.conflict) return { ok: true, alreadyResolved: true };
    const { auth, user } = await requireUser();

    if (metadata.ownerId !== user.id) {
      markConflict(localId, null, 'owner-mismatch');
      return { ok: false, conflict: true, reason: 'owner-mismatch' };
    }

    const row = await fetchOwnedOnlineCharacter(auth, user.id, localId);
    if (!row) {
      markConflict(localId, null, 'remote-deleted');
      if (action === 'keep-local-only') {
        clearSyncMetadata(localId);
        setCharacterSyncState(localId, 'local', 'Apenas Local');
        return { ok: true, action, character: local.character };
      }
      if (action === 'republish') {
        const published = await createOnlineCharacter(local, user.id);
        setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { syncedAt: published.updated_at });
        return { ok: true, action, character: local.character, row: published };
      }
      return { ok: false, conflict: true, reason: 'remote-deleted' };
    }

    if (!isConsistentOnlineCharacter(row, localId, user.id)) {
      markConflict(localId, row, 'publication-inconsistent');
      return { ok: false, conflict: true, reason: 'publication-inconsistent' };
    }

    if (metadata.remoteId !== row.id) {
      markConflict(localId, row, 'publication-replaced');
      if (action !== 'use-online') return { ok: false, conflict: true, reason: 'publication-replaced' };
    }

    if (action === 'use-online') {
      const localFingerprint = valueFingerprint(local.character);
      const backup = await ensureConflictBackup(localId, 'local', local.character, localFingerprint);
      const resolvedCharacter = mergeRemoteSnapshot(row.snapshot, local.character);
      const replacer = global.ChroniclesLocalCharacters?.replace;
      if (typeof replacer !== 'function') throw new Error('LOCAL_REPLACE_UNAVAILABLE');
      await replacer(localId, resolvedCharacter, {
        authorityToken: currentAuthorityToken(localId),
        operation: 'conflict-resolution'
      });
      rememberVersion(localId, row);
      setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', {
        syncedAt: row.updated_at,
        backupCharacterId: backup.characterId
      });
      return { ok: true, action, character: resolvedCharacter, row, backup };
    }

    if (action !== 'keep-local') return { ok: false, conflict: true, reason: metadata.conflictReason };
    const payload = characterPayload(local, user.id);
    if (rowMatchesPayload(row, payload)) {
      rememberVersion(localId, row);
      setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { syncedAt: row.updated_at });
      return { ok: true, action, character: local.character, row, acknowledged: true };
    }

    const onlineCharacter = { ...sanitizeSnapshot(row.snapshot), photo: '', notes: [] };
    const onlineFingerprint = `${row.id}:${row.updated_at}`;
    const backup = await ensureConflictBackup(localId, 'online', onlineCharacter, onlineFingerprint);
    const { data, error } = await auth.client
      .from('online_characters')
      .update(payload)
      .eq('id', row.id)
      .eq('owner_id', user.id)
      .eq('updated_at', row.updated_at)
      .select(ONLINE_CHARACTER_COLUMNS)
      .maybeSingle();
    if (error) throw error;
    if (data) {
      rememberVersion(localId, data);
      setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', {
        syncedAt: data.updated_at,
        backupCharacterId: backup.characterId
      });
      return { ok: true, action, character: local.character, row: data, backup };
    }

    const latest = await fetchOwnedOnlineCharacter(auth, user.id, localId);
    if (latest && rowMatchesPayload(latest, payload)) {
      rememberVersion(localId, latest);
      setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', {
        syncedAt: latest.updated_at,
        backupCharacterId: backup.characterId
      });
      return { ok: true, action, character: local.character, row: latest, backup, acknowledged: true };
    }
    return markConflict(localId, latest, latest ? 'remote-changed' : 'remote-deleted');
  }

  function enqueueCharacterConflictResolution(localId, action, authorityToken = null) {
    global.clearTimeout(characterSyncTimers.get(localId));
    characterSyncTimers.delete(localId);
    const previous = characterSyncQueues.get(localId) || Promise.resolve();
    const next = previous.catch(() => undefined).then(() => withCharacterAuthority(
      localId,
      'conflict-resolution',
      () => performConflictResolution(localId, action),
      { authorityToken }
    ));
    characterSyncQueues.set(localId, next);
    return next.finally(() => {
      if (characterSyncQueues.get(localId) === next) characterSyncQueues.delete(localId);
    });
  }

  function resolveCharacterConflict(localId, action) {
    const authority = editAuthority();
    if (!authority) return enqueueCharacterConflictResolution(localId, action);
    return authority.runExclusive(localId, 'conflict-resolution', authorityToken => (
      enqueueCharacterConflictResolution(localId, action, authorityToken)
    )).then(result => {
      if (result?.ok) {
        authority.activate?.(localId, { restricted: false });
        announceCharacterEvent('conflict-resolved', localId, { action });
      }
      return result;
    });
  }

  async function synchronizePublishedCharacter(localId, character = null) {
    return queueCharacterSync(localId, character, { immediate: true, manual: true });
  }

  function scheduleSyncRetry(localId, classification) {
    if (!classification?.transient || !hasConnectivitySignal() || !global.CronicasSupabase?.authenticated) return false;
    const attempts = (characterSyncRetries.get(localId) || 0) + 1;
    characterSyncRetries.set(localId, attempts);
    if (attempts > 4) return false;
    const delay = Math.min(30000, 1500 * (2 ** (attempts - 1)));
    global.clearTimeout(characterSyncTimers.get(localId));
    characterSyncTimers.set(localId, global.setTimeout(() => {
      characterSyncTimers.delete(localId);
      void queueCharacterSync(localId, latestCharacterSnapshots.get(localId), { immediate: true, retry: true });
    }, delay));
    return true;
  }

  function flushCharacterSync(localId, epoch) {
    global.clearTimeout(characterSyncTimers.get(localId));
    characterSyncTimers.delete(localId);
    const waiters = characterSyncWaiters.get(localId) || [];
    characterSyncWaiters.set(localId, []);
    const character = latestCharacterSnapshots.get(localId) || null;
    const previous = characterSyncQueues.get(localId) || Promise.resolve();
    const next = previous.catch(() => undefined).then(async () => {
      if (epoch !== syncEpoch) return { ok: false, cancelled: true };
      try {
        return await withCharacterAuthority(
          localId,
          'online-sync',
          () => performCharacterSync(localId, character)
        );
      } catch (error) {
        if (epoch !== syncEpoch) return { ok: false, cancelled: true };
        console.error('[Personagem online] Falha de sincronização:', error);
        const classification = classifySyncError(error);
        markSyncFailure(localId, classification.kind);
        const retryScheduled = scheduleSyncRetry(localId, classification);
        const feedback = failureFeedback(classification.kind, retryScheduled);
        setCharacterSyncState(localId, feedback.state, feedback.message);
        return { ok: false, error, failureKind: classification.kind, retryScheduled };
      }
    });
    characterSyncQueues.set(localId, next);
    void next.then(result => waiters.forEach(resolve => resolve(result))).finally(() => {
      if (characterSyncQueues.get(localId) === next) characterSyncQueues.delete(localId);
    });
  }

  function queueCharacterSync(localId, character = null, options = {}) {
    if (!localId) return Promise.resolve({ ok: false, missing: true });
    const authority = editAuthority();
    const authorityState = authority?.getState?.(localId);
    const suppliedToken = options.authorityToken || null;
    const entryToken = suppliedToken || (
      authorityState && authorityState.mode !== 'closed'
        ? authority?.beginOperation?.(localId, 'online-sync')
        : null
    );
    if (authorityState && authorityState.mode !== 'closed' && !entryToken) {
      return Promise.resolve({ ok: false, cancelled: true, unauthorized: true });
    }
    const stack = authorityTokenStacks.get(localId) || [];
    stack.push(entryToken);
    authorityTokenStacks.set(localId, stack);
    if (character) latestCharacterSnapshots.set(localId, character);
    const metadata = markDirty(localId);
    stack.pop();
    if (!stack.length) authorityTokenStacks.delete(localId);
    if (!suppliedToken) {
      if (global.CharacterStorage) void global.CharacterStorage.flush().catch(error => console.error('[Personagem online] Pendência não persistida:', error)).finally(() => authority?.endOperation?.(entryToken));
      else authority?.endOperation?.(entryToken);
    }
    if (metadata?.conflict) {
      setCharacterSyncState(localId, 'conflict', 'Conflito Online · revisão necessária');
      return Promise.resolve({ ok: false, conflict: true });
    }
    if (options.defer === true) {
      const feedback = hasConnectivitySignal()
        ? { state: 'pending', message: 'Alterações Online pendentes' }
        : failureFeedback('offline');
      setCharacterSyncState(localId, feedback.state, feedback.message);
      return Promise.resolve({ ok: false, deferred: true });
    }
    if (!hasConnectivitySignal()) {
      markSyncFailure(localId, 'offline');
      const feedback = failureFeedback('offline');
      setCharacterSyncState(localId, feedback.state, feedback.message);
      return Promise.resolve({ ok: false, offline: true, failureKind: 'offline' });
    }
    if (!global.CronicasSupabase?.authenticated) {
      if (metadata?.remoteId) markSyncFailure(localId, 'auth');
      setCharacterSyncState(localId, metadata?.remoteId ? 'auth-required' : 'local',
        metadata?.remoteId ? 'Salvo Localmente · entre na conta' : 'Apenas Local');
      return Promise.resolve({ ok: false, authRequired: true });
    }
    const latestMetadata = currentVersion(localId);
    if (
      PERMANENT_SYNC_FAILURES.has(latestMetadata?.lastFailureKind)
      && options.manual !== true
      && !(options.recovery === true && latestMetadata.lastFailureKind === 'auth')
    ) {
      const feedback = failureFeedback(latestMetadata.lastFailureKind);
      setCharacterSyncState(localId, feedback.state, feedback.message);
      return Promise.resolve({ ok: false, permanent: true, failureKind: latestMetadata.lastFailureKind });
    }
    if (latestMetadata?.lastFailureKind) clearSyncFailure(localId);
    global.clearTimeout(characterSyncTimers.get(localId));
    const epoch = syncEpoch;
    setCharacterSyncState(localId, options.recovery ? 'reconnecting' : 'pending',
      options.recovery ? 'Reconectando' : 'Alterações Online pendentes');
    const completion = new Promise(resolve => {
      const waiters = characterSyncWaiters.get(localId) || [];
      waiters.push(resolve);
      characterSyncWaiters.set(localId, waiters);
    });
    characterSyncTimers.set(localId, global.setTimeout(
      () => flushCharacterSync(localId, epoch),
      options.immediate ? 0 : 650
    ));
    return completion;
  }

  function getCharacterSyncState(localId) {
    return characterSyncStates.get(localId) || null;
  }

  async function prepareCharacterTransfer(localId) {
    global.clearTimeout(characterSyncTimers.get(localId));
    characterSyncTimers.delete(localId);
    characterSyncRetries.delete(localId);
    const waiters = characterSyncWaiters.get(localId) || [];
    characterSyncWaiters.delete(localId);
    waiters.forEach(resolve => resolve({ ok: false, cancelled: true, transferred: true }));
    const queue = characterSyncQueues.get(localId);
    if (queue) await queue.catch(() => undefined);
    await global.CharacterStorage?.flush?.();
    return true;
  }

  function pendingPublishedCharacters() {
    return localCharacters().filter(entry => {
      const metadata = currentVersion(entry.id);
      return Boolean(metadata?.remoteId && metadata.dirty);
    });
  }

  function cancelScheduledCharacterSyncs(result = { ok: false, cancelled: true }) {
    characterSyncTimers.forEach(timer => global.clearTimeout(timer));
    characterSyncTimers.clear();
    characterSyncWaiters.forEach(waiters => waiters.forEach(resolve => resolve(result)));
    characterSyncWaiters.clear();
    characterSyncQueues.clear();
    characterSyncRetries.clear();
  }

  function pauseCharacterSyncForOffline() {
    ++syncEpoch;
    if (recoveryTimer) global.clearTimeout(recoveryTimer);
    recoveryTimer = null;
    recoveryRequested = false;
    recoveryTriggers.clear();
    cancelScheduledCharacterSyncs({ ok: false, offline: true, failureKind: 'offline' });
    pendingPublishedCharacters().forEach(entry => {
      const metadata = currentVersion(entry.id);
      if (metadata?.conflict) {
        setCharacterSyncState(entry.id, 'conflict', 'Conflito Online · revisão necessária');
        return;
      }
      markSyncFailure(entry.id, 'offline');
      const feedback = failureFeedback('offline');
      setCharacterSyncState(entry.id, feedback.state, feedback.message);
    });
  }

  async function recoverPendingCharacterSync() {
    if (!hasConnectivitySignal()) {
      pauseCharacterSyncForOffline();
      return false;
    }

    let context;
    try {
      context = await requireUser();
    } catch (_) {
      pendingPublishedCharacters().forEach(entry => {
        const metadata = currentVersion(entry.id);
        if (metadata?.conflict) {
          setCharacterSyncState(entry.id, 'conflict', 'Conflito Online · revisão necessária');
          return;
        }
        markSyncFailure(entry.id, 'auth');
        const feedback = failureFeedback('auth');
        setCharacterSyncState(entry.id, feedback.state, feedback.message);
      });
      return false;
    }

    const recoveries = [];
    pendingPublishedCharacters().forEach(entry => {
      const metadata = currentVersion(entry.id);
      if (!metadata) return;
      if (metadata.conflict) {
        setCharacterSyncState(entry.id, 'conflict', 'Conflito Online · revisão necessária');
        return;
      }
      if (metadata.ownerId && metadata.ownerId !== context.user.id) {
        markConflict(entry.id, null, 'owner-mismatch');
        return;
      }
      if (metadata.lastFailureKind === 'permission' || metadata.lastFailureKind === 'permanent') {
        showPersistedPendingState(entry.id, metadata);
        return;
      }
      characterSyncRetries.delete(entry.id);
      recoveries.push(queueCharacterSync(entry.id, entry.character, {
        immediate: true,
        recovery: true
      }));
    });
    if (!recoveries.length) return true;
    await Promise.allSettled(recoveries);
    return true;
  }

  function startPendingRecovery() {
    const previous = recoveryPromise || Promise.resolve();
    const current = previous.catch(() => undefined).then(recoverPendingCharacterSync);
    const tracked = current.finally(() => {
      if (recoveryPromise === tracked) recoveryPromise = null;
      if (recoveryRequested) schedulePendingRecovery('coalesced');
    });
    recoveryPromise = tracked;
    return tracked;
  }

  function schedulePendingRecovery(trigger = 'manual', options = {}) {
    recoveryTriggers.add(trigger);
    recoveryRequested = true;
    if (!hasConnectivitySignal()) {
      pauseCharacterSyncForOffline();
      return Promise.resolve(false);
    }
    if (recoveryTimer) global.clearTimeout(recoveryTimer);
    recoveryTimer = global.setTimeout(() => {
      recoveryTimer = null;
      recoveryRequested = false;
      recoveryTriggers.clear();
      void startPendingRecovery();
    }, Number.isFinite(options.delay) ? Math.max(0, options.delay) : 80);
    return Promise.resolve(true);
  }

  async function resumePendingCharacterSync(trigger = 'manual') {
    await global.CharacterStorage?.initialize?.();
    recoveryTriggers.add(trigger);
    if (recoveryTimer) global.clearTimeout(recoveryTimer);
    recoveryTimer = null;
    recoveryRequested = false;
    recoveryTriggers.clear();
    return startPendingRecovery();
  }

  async function refreshCharacterSyncStates(localSummaries = {}) {
    if (!hasConnectivitySignal()) {
      Object.keys(localSummaries || {}).forEach(localId => {
        const metadata = currentVersion(localId);
        if (metadata?.remoteId && metadata.dirty) showPersistedPendingState(localId, metadata);
        else if (!metadata?.remoteId) setCharacterSyncState(localId, 'local', 'Apenas Local');
      });
      return false;
    }
    let context;
    try { context = await requireUser(); } catch (_) { return false; }
    const { data, error } = await context.auth.client.from('online_characters')
      .select(ONLINE_CHARACTER_COLUMNS).eq('owner_id', context.user.id);
    if (error) throw error;
    const published = new Map((data || []).map(row => [row.source_local_id, row]));
    const locals = new Map(localCharacters().map(entry => [entry.id, entry]));
    const onlineIds = (data || []).map(row => row.id);
    const chroniclesByCharacter = new Map();
    if (onlineIds.length) {
      const { data: links, error: linksError } = await context.auth.client
        .from('chronicle_cast_members').select('character_id, chronicle_id').in('character_id', onlineIds);
      if (linksError) throw linksError;
      const chronicleIds = [...new Set((links || []).map(row => row.chronicle_id))];
      let names = new Map();
      if (chronicleIds.length) {
        const { data: chronicles, error: chronicleError } = await context.auth.client.from('chronicles').select('id, name').in('id', chronicleIds);
        if (chronicleError) throw chronicleError;
        names = new Map((chronicles || []).map(row => [row.id, text(row.name) || 'Crônica online']));
      }
      (links || []).forEach(link => {
        const list = chroniclesByCharacter.get(link.character_id) || [];
        list.push(names.get(link.chronicle_id) || 'Crônica online');
        chroniclesByCharacter.set(link.character_id, list);
      });
    }
    Object.keys(localSummaries || {}).forEach(localId => {
      const metadata = currentVersion(localId);
      if (!published.has(localId)) {
        if (metadata?.remoteId && metadata.ownerId === context.user.id) markConflict(localId, null, 'remote-deleted');
        else setCharacterSyncState(localId, 'local', 'Apenas Local');
        return;
      }
      const online = published.get(localId);
      const chronicles = [...new Set(chroniclesByCharacter.get(online.id) || [])];
      const local = locals.get(localId);
      if (!isConsistentOnlineCharacter(online, localId, context.user.id)) {
        markConflict(localId, online, 'publication-inconsistent');
        return;
      }
      if (metadata?.conflict) {
        setCharacterSyncState(localId, 'conflict', 'Conflito Online · revisão necessária', { chronicles, syncedAt: metadata.baseUpdatedAt });
        return;
      }
      if (!metadata) {
        if (local && snapshotsEqual(online.snapshot, local.character)) {
          rememberVersion(localId, online);
          setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { chronicles, syncedAt: online.updated_at });
        } else {
          markConflict(localId, online, 'legacy-divergence');
        }
        return;
      }
      if (metadata.dirty) {
        if (metadata.baseUpdatedAt === online.updated_at) {
          setCharacterSyncState(localId, 'reconnecting', 'Reconectando', { chronicles, syncedAt: metadata.baseUpdatedAt });
          void queueCharacterSync(localId, local?.character, { recovery: true });
        } else if (local && snapshotsEqual(online.snapshot, local.character)) {
          rememberVersion(localId, online);
          setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { chronicles, syncedAt: online.updated_at });
        } else {
          markConflict(localId, online, 'stale-local-copy');
        }
        return;
      }
      if (metadata.baseUpdatedAt !== online.updated_at) {
        characterSyncVersions.set(localId, metadata);
        setCharacterSyncState(localId, 'remote', 'Atualização Online disponível', { chronicles, syncedAt: online.updated_at });
        return;
      }
      characterSyncVersions.set(localId, metadata);
      setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { chronicles, syncedAt: online.updated_at });
    });
    return true;
  }

  async function performPublishAndAdd(localId) {
    if (pending) return;
    const entry = localCharacters().find(item => item.id === localId);
    if (!entry) {
      setCastFeedback('Este personagem não está mais disponível neste navegador.', 'error', true);
      return;
    }
    pending = true;
    setCastFeedback('Publicando personagem…', '', true);
    try {
      const { auth, user, chronicle } = await requireContext();
      const online = await createOnlineCharacter(entry, user.id);
      setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { syncedAt: online.updated_at });
      const { error } = await auth.client
        .from('chronicle_cast_members')
        .upsert({
          chronicle_id: chronicle.remoteId,
          character_id: online.id,
          added_by: user.id
        }, { onConflict: 'chronicle_id,character_id', ignoreDuplicates: true });
      if (error) throw error;
      global.showNotification?.(`${entry.name} foi publicado no Elenco online.`);
      await renderManagerList();
      await renderCast(chronicle);
    } catch (error) {
      setCastFeedback(humanizeError(error), 'error', true);
    } finally {
      pending = false;
    }
  }

  async function publishAndAdd(localId) {
    const authority = editAuthority();
    try {
      if (!authority) return await performPublishAndAdd(localId);
      return await authority.runExclusive(localId, 'publish', authorityToken => (
        withCharacterAuthority(
          localId,
          'publish',
          () => performPublishAndAdd(localId),
          { authorityToken }
        )
      ));
    } catch (error) {
      if (['CHARACTER_EDIT_NOT_AUTHORIZED', 'CHARACTER_EDIT_LOCKED_IN_ANOTHER_TAB'].includes(error?.message)) {
        setCastFeedback('Este personagem está sendo editado em outra aba. Assuma a edição antes de publicar.', 'error', true);
        return false;
      }
      throw error;
    }
  }

  async function performSynchronizeCharacter(localId, authorityToken = null) {
    if (pending) return;
    const entry = localCharacters().find(item => item.id === localId);
    if (!entry) return;
    pending = true;
    setCastFeedback('Sincronizando ficha…', '', true);
    try {
      const result = await queueCharacterSync(localId, entry.character, {
        immediate: true,
        manual: true,
        authorityToken
      });
      if (!result?.ok) {
        if (result?.conflict) setCastFeedback('A ficha Online mudou em outro local. Nenhuma versão foi sobrescrita.', 'error', true);
        else setCastFeedback('A sincronização não foi concluída. A cópia local foi preservada.', 'error', true);
        return;
      }
      global.showNotification?.(`${entry.name} foi sincronizado.`);
      await renderManagerList();
      await renderCast(currentChronicle);
    } catch (error) {
      setCastFeedback(humanizeError(error), 'error', true);
    } finally {
      pending = false;
    }
  }

  async function synchronizeCharacter(localId) {
    const authority = editAuthority();
    try {
      if (!authority) return await performSynchronizeCharacter(localId);
      return await authority.runExclusive(localId, 'online-sync', authorityToken => (
        performSynchronizeCharacter(localId, authorityToken)
      ));
    } catch (error) {
      if (['CHARACTER_EDIT_NOT_AUTHORIZED', 'CHARACTER_EDIT_LOCKED_IN_ANOTHER_TAB'].includes(error?.message)) {
        setCastFeedback('Este personagem está sendo editado em outra aba. A sincronização foi cancelada.', 'error', true);
        return false;
      }
      throw error;
    }
  }

  async function removeCastCharacter(characterId) {
    if (pending) return;
    pending = true;
    setCastFeedback('Atualizando Elenco…', '', castManagerOpen);
    try {
      const { auth, chronicle } = await requireContext();
      const { error } = await auth.client
        .from('chronicle_cast_members')
        .delete()
        .eq('chronicle_id', chronicle.remoteId)
        .eq('character_id', characterId);
      if (error) throw error;
      global.showNotification?.('Personagem removido do Elenco online.');
      await renderCast(chronicle);
      if (castManagerOpen) await renderManagerList();
    } catch (error) {
      setCastFeedback(humanizeError(error), 'error', castManagerOpen);
    } finally {
      pending = false;
    }
  }

  function managerOption(local, published, linked) {
    const row = document.createElement('article');
    row.className = 'chronicle-cast-selection-option online-cast-publish-option';
    row.dataset.characterId = local.id;
    row.dataset.selected = String(Boolean(linked));

    const identity = document.createElement('span');
    identity.className = 'chronicle-cast-selection-identity';
    const name = document.createElement('strong');
    name.textContent = local.name;
    const details = document.createElement('span');
    details.textContent = [`Nível ${local.level}`, local.className, local.signature].filter(Boolean).join(' · ');
    const state = document.createElement('small');
    state.className = 'online-cast-publish-state';
    state.textContent = linked ? 'Publicado · No Elenco' : (published ? 'Publicado nesta conta' : 'Somente neste navegador');
    identity.append(name, details, state);

    const actions = document.createElement('span');
    actions.className = 'online-cast-publish-actions';
    if (!linked) {
      const add = document.createElement('button');
      add.type = 'button';
      add.className = 'btn';
      add.textContent = published ? 'Adicionar ao Elenco' : 'Publicar e adicionar';
      add.disabled = pending;
      add.addEventListener('click', event => {
        event.preventDefault();
        void publishAndAdd(local.id);
      });
      actions.appendChild(add);
    } else {
      const sync = document.createElement('button');
      sync.type = 'button';
      sync.className = 'btn secondary';
      sync.textContent = 'Sincronizar ficha';
      sync.disabled = pending;
      sync.addEventListener('click', event => {
        event.preventDefault();
        void synchronizeCharacter(local.id);
      });
      actions.appendChild(sync);
    }

    row.append(portrait(local, 'chronicle-cast-selection-portrait'), identity, actions);
    return row;
  }

  async function fetchOwnedPublishedCharacters(chronicle = currentChronicle) {
    const { auth, user } = await requireContext(chronicle);
    const { data, error } = await auth.client
      .from('online_characters')
      .select('id, source_local_id, name, level, class_name, signature, thumbnail, updated_at')
      .eq('owner_id', user.id);
    if (error) throw error;
    return data || [];
  }

  // Reutiliza publicação, controle de edição e vínculos do Elenco; nenhum snapshot paralelo.
  async function listConfrontationCandidates(chronicle) {
    const published = await fetchOwnedPublishedCharacters(chronicle);
    const byLocalId = new Map(published.map(row => [row.source_local_id, row]));
    const entries = published.map(row => ({
      id: row.id, name: text(row.name) || 'Personagem', level: Number(row.level) || 1,
      className: text(row.class_name), signature: text(row.signature), thumbnail: text(row.thumbnail)
    }));
    localCharacters().filter(entry => !byLocalId.has(entry.id)).forEach(entry => {
      entries.push({ ...entry, id: `local:${entry.id}`, character: undefined });
    });
    return entries;
  }

  async function includeConfrontationCharacters(ids, chronicle) {
    if (pending) throw new Error('ONLINE_OPERATION_PENDING');
    pending = true;
    try {
      const { auth, user } = await requireContext(chronicle);
      const owned = new Set((await fetchOwnedPublishedCharacters(chronicle)).map(row => row.id));
      const { data: cast, error: castError } = await auth.client.from('chronicle_cast_members')
        .select('character_id').eq('chronicle_id', chronicle.remoteId);
      if (castError) throw castError;
      const linked = new Set((cast || []).map(row => row.character_id)), resolved = [];
      for (const id of ids) {
        if (!id.startsWith('local:')) {
          if (!owned.has(id) && !linked.has(id)) throw new Error('CHARACTER_UNAVAILABLE');
          resolved.push(id); continue;
        }
        const localId = id.slice(6);
        const publish = authorityToken => withCharacterAuthority(localId, 'publish', async () => {
          const entry = localCharacters().find(item => item.id === localId);
          if (!entry) throw new Error('CHARACTER_UNAVAILABLE');
          return createOnlineCharacter(entry, user.id);
        }, { authorityToken });
        const authority = editAuthority();
        const online = authority ? await authority.runExclusive(localId, 'publish', publish) : await publish();
        if (!online?.id) throw new Error('CHARACTER_EDIT_NOT_AUTHORIZED');
        resolved.push(online.id);
      }
      const latest = await requireUser();
      if (latest.user.id !== user.id) throw new Error('ONLINE_AUTH_CHANGED');
      const missing = [...new Set(resolved)].filter(id => !linked.has(id));
      if (missing.length) {
        const { error } = await auth.client.from('chronicle_cast_members').upsert(
          missing.map(characterId => ({ chronicle_id: chronicle.remoteId, character_id: characterId, added_by: user.id })),
          { onConflict: 'chronicle_id,character_id', ignoreDuplicates: true }
        );
        if (error) throw error;
      }
      return [...new Set(resolved)];
    } finally { pending = false; }
  }

  async function renderManagerList() {
    if (!castManagerOpen || !isOnlineChronicle()) return false;
    const token = ++managerEpoch, view = viewEpoch;
    const list = document.getElementById('chronicleCastSelectionList');
    const noResults = document.getElementById('chronicleCastNoResults');
    if (!list || !noResults) return true;
    list.replaceChildren();
    setCastFeedback('Carregando seus personagens…', '', true);
    try {
      const [published, cast] = await Promise.all([fetchOwnedPublishedCharacters(), fetchCast()]);
      if (token !== managerEpoch || view !== viewEpoch || !castManagerOpen) return true;
      const publishedByLocal = new Map(published.map(row => [row.source_local_id, row]));
      const linkedIds = new Set(cast.map(entry => entry.id));
      const query = normalizeSearch(castSearch || document.getElementById('chronicleCastSearch')?.value || '');
      const locals = localCharacters().filter(entry => !query || normalizeSearch(entry.name).includes(query));
      locals.forEach(local => {
        const online = publishedByLocal.get(local.id) || null;
        list.appendChild(managerOption(local, online, online && linkedIds.has(online.id)));
      });
      noResults.textContent = query
        ? 'Nenhum personagem local corresponde à busca.'
        : 'Nenhum personagem local está disponível neste navegador.';
      noResults.hidden = locals.length !== 0;
      const selectionCount = document.getElementById('chronicleCastSelectionCount');
      if (selectionCount) selectionCount.textContent = `${cast.length} no Elenco online`;
      setCastFeedback('Publique seus personagens para compartilhá-los com esta Crônica. A ficha local continua preservada neste navegador.', '', true);
    } catch (error) {
      if (token !== managerEpoch || view !== viewEpoch || !castManagerOpen) return true;
      setCastFeedback(humanizeError(error), 'error', true);
    }
    return true;
  }

  async function openCastManager(chronicle = currentChronicle) {
    if (!isOnlineChronicle(chronicle)) return false;
    currentChronicle = chronicle;
    castManagerOpen = true;
    const consult = document.getElementById('chronicleCastConsultView');
    const manager = document.getElementById('chronicleCastManagerView');
    const search = document.getElementById('chronicleCastSearch');
    const save = document.getElementById('saveChronicleCast');
    const cancel = document.getElementById('cancelChronicleCastManagement');
    if (consult) consult.hidden = true;
    if (manager) manager.hidden = false;
    if (search) {
      search.value = '';
      search.disabled = false;
    }
    if (save) {
      save.textContent = 'Concluir';
      save.disabled = false;
    }
    if (cancel) cancel.hidden = true;
    castSearch = '';
    await renderManagerList();
    requestAnimationFrame(() => search?.focus());
    return true;
  }

  async function closeCastManager({ render = true } = {}) {
    if (!castManagerOpen) return false;
    castManagerOpen = false;
    castSearch = '';
    const consult = document.getElementById('chronicleCastConsultView');
    const manager = document.getElementById('chronicleCastManagerView');
    const list = document.getElementById('chronicleCastSelectionList');
    const save = document.getElementById('saveChronicleCast');
    const cancel = document.getElementById('cancelChronicleCastManagement');
    if (consult) consult.hidden = false;
    if (manager) manager.hidden = true;
    if (list) list.replaceChildren();
    if (save) save.textContent = 'Salvar Elenco';
    if (cancel) cancel.hidden = false;
    setCastFeedback('', '', true);
    if (render) await renderCast(currentChronicle);
    return true;
  }

  function handleCastSearch(value) {
    if (!castManagerOpen || !isOnlineChronicle()) return false;
    castSearch = value || '';
    void renderManagerList();
    return true;
  }

  function canOwnCharacterRealtime(localId) {
    const authority = editAuthority();
    if (!authority) return true;
    const state = authority.getState?.(localId);
    if (!state || state.mode === 'closed') return false;
    return ['editor', 'restricted', 'consultative'].includes(state.mode) && state.canMutate !== false;
  }

  function characterRealtimeState() {
    return characterRealtimeSession ? {
      localId: characterRealtimeSession.localId,
      remoteId: characterRealtimeSession.remoteId,
      ownerId: characterRealtimeSession.ownerId,
      epoch: characterRealtimeSession.epoch,
      subscribed: Boolean(characterRealtimeChannel),
      inFlight: characterRealtimeSession.inFlight === true,
      invalidated: characterRealtimeSession.invalidated === true
    } : null;
  }

  function removeCharacterRealtimeChannel() {
    const channel = characterRealtimeChannel;
    characterRealtimeChannel = null;
    if (channel && global.CronicasSupabase?.client) {
      try {
        const removal = global.CronicasSupabase.client.removeChannel(channel);
        if (removal?.catch) void removal.catch(error => {
          console.warn('[Personagem online] Não foi possível remover a subscription Realtime:', error);
        });
      } catch (error) {
        console.warn('[Personagem online] Não foi possível remover a subscription Realtime:', error);
      }
    }
  }

  function stopCharacterRealtime(localId = '', options = {}) {
    if (localId && characterRealtimeSession?.localId && characterRealtimeSession.localId !== localId) return false;
    ++characterRealtimeEpoch;
    global.clearTimeout(characterRealtimeRestartTimer);
    characterRealtimeRestartTimer = null;
    if (characterRealtimeSession?.reconcileTimer) {
      global.clearTimeout(characterRealtimeSession.reconcileTimer);
    }
    removeCharacterRealtimeChannel();
    characterRealtimeSession = null;
    if (options.preserveDesired !== true) characterRealtimeDesiredLocalId = '';
    return true;
  }

  function enqueueCharacterRealtimeReconciliation(localId, sessionEpoch) {
    const previous = characterSyncQueues.get(localId) || Promise.resolve();
    const next = previous.catch(() => undefined).then(() => withCharacterAuthority(
      localId,
      'realtime-reconcile',
      () => performCharacterRealtimeReconciliation(localId, sessionEpoch)
    ));
    characterSyncQueues.set(localId, next);
    return next.finally(() => {
      if (characterSyncQueues.get(localId) === next) characterSyncQueues.delete(localId);
    });
  }

  async function performCharacterRealtimeReconciliation(localId, sessionEpoch) {
    const session = characterRealtimeSession;
    if (!session || session.epoch !== sessionEpoch || session.localId !== localId) {
      return { ok: false, cancelled: true };
    }
    if (!hasConnectivitySignal() || !canOwnCharacterRealtime(localId)) {
      return { ok: false, cancelled: true };
    }

    const local = localCharacters().find(item => item.id === localId);
    if (!local) return { ok: false, missing: true };
    const metadataBeforeRead = currentVersion(localId);
    if (!metadataBeforeRead?.conflict) {
      setCharacterSyncState(localId, 'checking', 'Verificando atualização Online', {
        syncedAt: metadataBeforeRead?.baseUpdatedAt || ''
      });
    }

    const { auth, user } = await requireUser();
    const row = await fetchOwnedOnlineCharacter(auth, user.id, localId);
    if (
      !characterRealtimeSession
      || characterRealtimeSession.epoch !== sessionEpoch
      || syncEpoch !== session.syncEpoch
      || !canOwnCharacterRealtime(localId)
    ) return { ok: false, cancelled: true };

    const metadata = currentVersion(localId);
    if (metadata?.ownerId && metadata.ownerId !== user.id) {
      return markConflict(localId, null, 'owner-mismatch');
    }
    if (!row) {
      if (metadata?.remoteId) return markConflict(localId, null, 'remote-deleted');
      setCharacterSyncState(localId, 'local', 'Apenas Local');
      return { ok: true, localOnly: true };
    }
    if (!isConsistentOnlineCharacter(row, localId, user.id)) {
      return markConflict(localId, row, 'publication-inconsistent');
    }
    if (metadata?.remoteId && metadata.remoteId !== row.id) {
      return markConflict(localId, row, 'publication-replaced');
    }

    const sameContent = snapshotsEqual(row.snapshot, local.character);
    if (metadata?.conflict) {
      if (!sameContent) return markConflict(localId, row, 'unresolved');
      rememberVersion(localId, row);
      characterSyncRetries.delete(localId);
      setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { syncedAt: row.updated_at });
      editAuthority()?.activate?.(localId, { restricted: false });
      announceCharacterEvent('remote-reconciled', localId, {
        remoteId: row.id,
        updatedAt: row.updated_at,
        conflictResolved: true
      });
      return { ok: true, row, conflictResolved: true };
    }

    if (metadata?.dirty) {
      if (rowMatchesPayload(row, characterPayload(local, user.id))) {
        rememberVersion(localId, row);
        characterSyncRetries.delete(localId);
        setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { syncedAt: row.updated_at });
        announceCharacterEvent('remote-reconciled', localId, {
          remoteId: row.id,
          updatedAt: row.updated_at,
          acknowledged: true
        });
        return { ok: true, row, acknowledged: true };
      }
      if (metadata.baseUpdatedAt === row.updated_at) {
        setCharacterSyncState(localId, 'pending', 'Alterações Online pendentes', { syncedAt: metadata.baseUpdatedAt });
        return { ok: true, pending: true };
      }
      return markConflict(localId, row, 'remote-changed');
    }

    if (!metadata) {
      if (!sameContent) return markConflict(localId, row, 'legacy-divergence');
      rememberVersion(localId, row);
      setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { syncedAt: row.updated_at });
      return { ok: true, row, adopted: true };
    }
    if (metadata.baseUpdatedAt === row.updated_at) {
      setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { syncedAt: row.updated_at });
      return { ok: true, row, unchanged: true };
    }

    const merged = mergeRemoteSnapshot(row.snapshot, local.character);
    const replacer = global.ChroniclesLocalCharacters?.replace;
    if (typeof replacer !== 'function') throw new Error('LOCAL_CHARACTER_REPLACE_UNAVAILABLE');
    await replacer(localId, merged, {
      authorityToken: currentAuthorityToken(localId),
      operation: 'realtime-reconcile'
    });
    rememberVersion(localId, row);
    characterSyncRetries.delete(localId);
    setCharacterSyncState(localId, 'synced', 'Publicado Online · Atualizado', { syncedAt: row.updated_at });
    announceCharacterEvent('remote-reconciled', localId, {
      remoteId: row.id,
      updatedAt: row.updated_at
    });
    return { ok: true, row, character: merged, fromServer: true };
  }

  function drainCharacterRealtime(sessionEpoch) {
    const session = characterRealtimeSession;
    if (!session || session.epoch !== sessionEpoch || session.inFlight || !session.invalidated) return;
    session.invalidated = false;
    session.inFlight = true;
    void enqueueCharacterRealtimeReconciliation(session.localId, sessionEpoch)
      .catch(error => {
        if (characterRealtimeSession?.epoch !== sessionEpoch) return;
        const classification = classifySyncError(error);
        const metadata = currentVersion(session.localId);
        if (metadata?.dirty) markSyncFailure(session.localId, classification.kind);
        const feedback = failureFeedback(classification.kind, false);
        setCharacterSyncState(session.localId, feedback.state, feedback.message);
        if (!classification.transient) {
          console.error('[Personagem online] Falha permanente na reconciliação Realtime:', error);
        }
      })
      .finally(() => {
        const current = characterRealtimeSession;
        if (!current || current.epoch !== sessionEpoch) return;
        current.inFlight = false;
        if (current.invalidated) drainCharacterRealtime(sessionEpoch);
      });
  }

  function invalidateCharacterRealtime(sessionEpoch) {
    const session = characterRealtimeSession;
    if (!session || session.epoch !== sessionEpoch) return;
    session.invalidated = true;
    if (session.reconcileTimer) return;
    session.reconcileTimer = global.setTimeout(() => {
      if (!characterRealtimeSession || characterRealtimeSession.epoch !== sessionEpoch) return;
      characterRealtimeSession.reconcileTimer = null;
      drainCharacterRealtime(sessionEpoch);
    }, 60);
  }

  async function startCharacterRealtime(localId) {
    if (!localId) return { started: false, missing: true };
    characterRealtimeDesiredLocalId = localId;
    if (!hasConnectivitySignal() || !canOwnCharacterRealtime(localId)) {
      stopCharacterRealtime(localId, { preserveDesired: true });
      return { started: false, deferred: true };
    }
    let context;
    try { context = await requireUser(); } catch (_) {
      stopCharacterRealtime(localId, { preserveDesired: true });
      return { started: false, authRequired: true };
    }
    if (characterRealtimeDesiredLocalId !== localId || !canOwnCharacterRealtime(localId)) {
      return { started: false, cancelled: true };
    }
    const metadata = currentVersion(localId);
    if (metadata?.ownerId && metadata.ownerId !== context.user.id) {
      markConflict(localId, null, 'owner-mismatch');
      return { started: false, conflict: true };
    }
    const remoteId = metadata?.remoteId || '';
    if (
      characterRealtimeChannel
      && characterRealtimeSession?.localId === localId
      && characterRealtimeSession.remoteId === remoteId
      && characterRealtimeSession.ownerId === context.user.id
    ) return { started: true, reused: true };

    stopCharacterRealtime('', { preserveDesired: true });
    characterRealtimeDesiredLocalId = localId;
    const epoch = ++characterRealtimeEpoch;
    const session = {
      localId,
      remoteId,
      ownerId: context.user.id,
      epoch,
      syncEpoch,
      inFlight: false,
      invalidated: false,
      reconcileTimer: null
    };
    characterRealtimeSession = session;
    const channel = context.auth.client.channel(`online-character:${localId}:${epoch}`);
    channel.on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'online_characters', filter: `source_local_id=eq.${localId}`
    }, () => invalidateCharacterRealtime(epoch));
    if (remoteId) {
      channel.on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'online_characters', filter: `id=eq.${remoteId}`
      }, () => invalidateCharacterRealtime(epoch));
      channel.on('postgres_changes', {
        event: 'DELETE', schema: 'public', table: 'online_characters', filter: `id=eq.${remoteId}`
      }, () => invalidateCharacterRealtime(epoch));
    }
    characterRealtimeChannel = channel;
    channel.subscribe(status => {
      if (characterRealtimeSession?.epoch !== epoch) return;
      if (status === 'SUBSCRIBED') {
        invalidateCharacterRealtime(epoch);
        return;
      }
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        schedulePendingRecovery('realtime-channel');
        setCharacterSyncState(localId, 'reconnecting', 'Reconectando', {
          syncedAt: currentVersion(localId)?.baseUpdatedAt || ''
        });
      }
    });
    return { started: true, remoteId, epoch };
  }

  function scheduleCharacterRealtimeRestart(localId = characterRealtimeDesiredLocalId) {
    if (!localId || characterRealtimeDesiredLocalId !== localId) return false;
    global.clearTimeout(characterRealtimeRestartTimer);
    characterRealtimeRestartTimer = global.setTimeout(() => {
      characterRealtimeRestartTimer = null;
      if (characterRealtimeDesiredLocalId === localId) void startCharacterRealtime(localId);
    }, 0);
    return true;
  }

  function refreshCharacterRealtime(localId = characterRealtimeDesiredLocalId) {
    if (!localId) return Promise.resolve({ started: false, missing: true });
    stopCharacterRealtime('', { preserveDesired: true });
    characterRealtimeDesiredLocalId = localId;
    return startCharacterRealtime(localId);
  }

  function scheduleRealtimeRefresh() {
    global.clearTimeout(refreshTimer);
    const view = viewEpoch;
    refreshTimer = global.setTimeout(async () => {
      if (view !== viewEpoch || !isOnlineChronicle()) return;
      if (currentChronicle.role !== 'owner') {
        try {
          const accessible = await global.ChroniclesOnline?.getChronicle?.(currentChronicle.id);
          if (view !== viewEpoch) return;
          if (!accessible) {
            global.showNotification?.('Seu acesso a esta Crônica foi removido.', 'warning');
            reset();
            await global.showChroniclesIndex?.();
            return;
          }
        } catch (_) {
          // Erros transitórios de rede não expulsam o usuário da tela.
        }
      }
      if (view !== viewEpoch || !isOnlineChronicle()) return;
      const participantsVisible = !document.getElementById('chroniclePanelParticipants')?.hidden;
      const castVisible = !document.getElementById('chroniclePanelCast')?.hidden;
      if (participantsVisible) void renderParticipants(currentChronicle);
      if (castVisible && !castManagerOpen) void renderCast(currentChronicle);
      if (castManagerOpen) void renderManagerList();
    }, 180);
  }

  function stopRealtime() {
    global.clearTimeout(refreshTimer);
    refreshTimer = null;
    if (realtimeChannel && global.CronicasSupabase?.client) {
      global.CronicasSupabase.client.removeChannel(realtimeChannel);
    }
    realtimeChannel = null;
  }

  function startRealtime(chronicle) {
    stopRealtime();
    if (!isOnlineChronicle(chronicle) || !global.CronicasSupabase?.client) return;
    const client = global.CronicasSupabase.client;
    realtimeChannel = client
      .channel(`chronicle-collaboration:${chronicle.remoteId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'chronicle_members', filter: `chronicle_id=eq.${chronicle.remoteId}`
      }, scheduleRealtimeRefresh)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'chronicle_cast_members', filter: `chronicle_id=eq.${chronicle.remoteId}`
      }, scheduleRealtimeRefresh)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'online_roll_records', filter: `chronicle_id=eq.${chronicle.remoteId}`
      }, payload => {
        global.dispatchEvent(new CustomEvent('cronicas:online-rolls-change', {
          detail: { chronicleId: chronicle.remoteId, payload }
        }));
      })
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'online_characters'
      }, payload => {
        const id = payload?.new?.id || payload?.old?.id;
        if (id && currentCastIds.has(id)) scheduleRealtimeRefresh();
      })
      .subscribe();
  }

  function applyDetailMode(chronicle) {
    ++viewEpoch;
    currentChronicle = chronicle || null;
    castManagerOpen = false;
    if (isOnlineChronicle(chronicle)) startRealtime(chronicle);
    else stopRealtime();
  }

  function reset() {
    ++viewEpoch;
    stopRealtime();
    currentChronicle = null;
    castManagerOpen = false;
    castSearch = '';
    pending = false;
    currentCastIds = new Set();
  }

  global.addEventListener('cronicas:auth-change', event => {
    const userId = event.detail?.user?.id || null;
    announceCharacterEvent('auth-context-changed', '', { signedIn: Boolean(userId), accountId: userId || '' });
    if (userId === syncUserId) {
      if (userId) {
        schedulePendingRecovery('auth-refresh');
        scheduleCharacterRealtimeRestart();
      } else {
        stopCharacterRealtime('', { preserveDesired: true });
      }
      return;
    }
    syncUserId = userId;
    ++syncEpoch;
    stopCharacterRealtime('', { preserveDesired: true });
    reset();
    cancelScheduledCharacterSyncs();
    latestCharacterSnapshots.clear();
    characterSyncVersions.clear();
    characterSyncStates.clear();
    if (userId) {
      schedulePendingRecovery('auth-change');
      scheduleCharacterRealtimeRestart();
    }
    else pendingPublishedCharacters().forEach(entry => {
      markSyncFailure(entry.id, 'auth');
      const feedback = failureFeedback('auth');
      setCharacterSyncState(entry.id, feedback.state, feedback.message);
    });
  });

  global.addEventListener('offline', () => {
    stopCharacterRealtime('', { preserveDesired: true });
    pauseCharacterSyncForOffline();
  });
  global.addEventListener('online', () => {
    schedulePendingRecovery('online');
    scheduleCharacterRealtimeRestart();
  });
  global.addEventListener('pageshow', () => {
    schedulePendingRecovery('pageshow');
    scheduleCharacterRealtimeRestart();
  });
  global.document?.addEventListener?.('visibilitychange', () => {
    if (!global.document.hidden) {
      schedulePendingRecovery('visibility');
      scheduleCharacterRealtimeRestart();
    }
  });

  global.addEventListener?.('cronicas:character-storage-refreshed', event => {
    for (const key of event.detail || []) if (key.startsWith(CHARACTER_SYNC_META_PREFIX)) characterSyncVersions.delete(key.slice(CHARACTER_SYNC_META_PREFIX.length));
  });
  global.ChroniclesCollaboration = Object.freeze({
    sanitizeSnapshot,
    applyDetailMode,
    reset,
    renderParticipants,
    renderCast,
    listConfrontationCandidates,
    includeConfrontationCharacters,
    openCastManager,
    closeCastManager,
    renderManagerList,
    handleCastSearch,
    resolveCharacterForOpen,
    getCharacterConflict,
    resolveCharacterConflict,
    queueCharacterSync,
    synchronizePublishedCharacter,
    prepareCharacterTransfer,
    startCharacterRealtime,
    stopCharacterRealtime,
    refreshCharacterRealtime,
    getCharacterRealtimeState: characterRealtimeState,
    resumePendingCharacterSync,
    getCharacterSyncState,
    refreshCharacterSyncStates
  });
})(window);
