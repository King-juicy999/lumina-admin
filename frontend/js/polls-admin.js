const OWNER_POLLS_URL = `${API}/accounts/polls/owner/`;
const POLL_REFRESH_MS = 20000;
const DAY_MS = 86400000;

const OUTCOME_LABELS = {
  planned: 'Planned',
  building: 'Building',
  live: 'Live'
};

let polls = [];
let editingId = null;
let composerBusy = false;
let loading = false;
let refreshing = false;
const outcomeDrafts = new Map();

const elements = {
  form: document.getElementById('composer-form'),
  kindPoll: document.getElementById('kind-poll'),
  kindMessage: document.getElementById('kind-message'),
  postedAs: document.getElementById('posted-as'),
  title: document.getElementById('poll-title'),
  titleCount: document.getElementById('title-count'),
  body: document.getElementById('poll-body'),
  bodyCount: document.getElementById('body-count'),
  optionsField: document.getElementById('options-field'),
  optionList: document.getElementById('option-list'),
  addOption: document.getElementById('add-option'),
  closesPreset: document.getElementById('closes-preset'),
  customWrap: document.getElementById('custom-close-wrap'),
  customClose: document.getElementById('custom-close'),
  liveWarning: document.getElementById('live-warning'),
  editingLabel: document.getElementById('editing-label'),
  cancelEdit: document.getElementById('cancel-edit'),
  saveDraft: document.getElementById('save-draft'),
  publish: document.getElementById('publish'),
  liveSkeleton: document.getElementById('live-skeleton'),
  liveList: document.getElementById('live-list'),
  liveEmpty: document.getElementById('live-empty'),
  draftsSkeleton: document.getElementById('drafts-skeleton'),
  draftsList: document.getElementById('drafts-list'),
  draftsEmpty: document.getElementById('drafts-empty'),
  closedSkeleton: document.getElementById('closed-skeleton'),
  closedList: document.getElementById('closed-list'),
  closedEmpty: document.getElementById('closed-empty'),
  error: document.getElementById('polls-error'),
  retry: document.getElementById('polls-retry')
};

function makeElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatDateTime(value) {
  if (!value) return '';
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatRemaining(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

function toLocalInput(value) {
  const date = new Date(value);
  const pad = (part) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function failureMessage(action, status) {
  if (status === 403) return 'You do not have permission to change polls.';
  if (status === 404) return 'That poll no longer exists. Refresh the list.';
  if (status === 400) return `${action} Check the fields and try again.`;
  return `${action} Try again.`;
}

async function requestPoll(url, options, action) {
  const response = await authorisedFetch(url, options);
  if (!response.ok) {
    const error = new Error(`${action} Request answered ${response.status}.`);
    error.friendly = failureMessage(action, response.status);
    throw error;
  }
  if (response.status === 204) return null;
  return response.json();
}

function hasLivePoll() {
  return polls.some((poll) => poll.status === 'live' && poll.kind === 'poll');
}

function replacePoll(updated) {
  const index = polls.findIndex((poll) => poll.id === updated.id);
  if (index === -1) {
    polls.unshift(updated);
  } else {
    polls[index] = updated;
  }
  renderAll();
}

function updateCounter(input, node, max) {
  node.textContent = `${input.value.length} / ${max}`;
}

function addOptionRow(value) {
  const row = makeElement('div', 'pa-option');
  const input = makeElement('input', 'sh-field__input pa-option__input');
  input.type = 'text';
  input.maxLength = 80;
  input.value = value || '';

  const remove = makeElement('button', 'pa-option__remove', 'Remove');
  remove.type = 'button';
  remove.setAttribute('aria-label', 'Remove option');
  remove.addEventListener('click', () => {
    row.remove();
    syncOptionRows();
  });

  row.append(input, remove);
  elements.optionList.appendChild(row);
  syncOptionRows();
  return input;
}

function syncOptionRows() {
  const rows = [...elements.optionList.children];
  rows.forEach((row, index) => {
    const input = row.querySelector('input');
    if (input) {
      input.placeholder = `Option ${index + 1}`;
      input.setAttribute('aria-label', `Option ${index + 1}`);
    }
    const remove = row.querySelector('button');
    if (remove) remove.hidden = rows.length <= 2;
  });
  elements.addOption.hidden = rows.length >= 6;
}

function resetOptions() {
  elements.optionList.replaceChildren();
  addOptionRow('');
  addOptionRow('');
}

function populateOptions(labels) {
  elements.optionList.replaceChildren();
  const values = labels.length >= 2 ? labels : ['', ''];
  for (const label of values.slice(0, 6)) {
    addOptionRow(label);
  }
  syncOptionRows();
}

function readOptionLabels() {
  return [...elements.optionList.querySelectorAll('input')].map((input) => input.value.trim());
}

function syncKind() {
  elements.optionsField.hidden = !elements.kindPoll.checked;
  syncPublishHint();
}

function syncPublishHint() {
  elements.liveWarning.hidden = !(elements.kindPoll.checked && hasLivePoll());
}

function syncCloseField() {
  const isCustom = elements.closesPreset.value === 'custom';
  elements.customWrap.hidden = !isCustom;
  if (isCustom) {
    elements.customClose.min = toLocalInput(new Date(Date.now() + 60000).toISOString());
  }
}

function readClosesAt() {
  const preset = elements.closesPreset.value;
  if (preset === 'none') return null;
  if (preset === 'custom') {
    const value = elements.customClose.value;
    if (!value) {
      showNotice('Choose a closing date and time.', 'bad');
      elements.customClose.focus();
      return false;
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime()) || date <= new Date()) {
      showNotice('Choose a closing date in the future.', 'bad');
      elements.customClose.focus();
      return false;
    }
    return date.toISOString();
  }
  return new Date(Date.now() + Number(preset) * DAY_MS).toISOString();
}

function readComposer() {
  const title = elements.title.value.trim();
  if (!title) {
    showNotice('Give this a title.', 'bad');
    elements.title.focus();
    return null;
  }

  const postedAs = elements.postedAs.value.trim();
  if (!postedAs) {
    showNotice('Choose a name to post as.', 'bad');
    elements.postedAs.focus();
    return null;
  }

  const kind = elements.kindPoll.checked ? 'poll' : 'message';
  let optionLabels = [];
  if (kind === 'poll') {
    optionLabels = readOptionLabels();
    if (optionLabels.length < 2) {
      showNotice('Add at least two options.', 'bad');
      return null;
    }
    if (optionLabels.length > 6) {
      showNotice('Use no more than six options.', 'bad');
      return null;
    }
    if (optionLabels.some((label) => !label)) {
      showNotice('Fill in every option.', 'bad');
      return null;
    }
    if (new Set(optionLabels).size !== optionLabels.length) {
      showNotice('Option labels must be different.', 'bad');
      return null;
    }
  }

  const closesAt = readClosesAt();
  if (closesAt === false) return null;

  return {
    kind,
    title,
    body: elements.body.value,
    postedAs,
    closesAt,
    optionLabels
  };
}

function composerPayload(draft) {
  return {
    kind: draft.kind,
    title: draft.title,
    body: draft.body,
    posted_as: draft.postedAs,
    closes_at: draft.closesAt,
    options: draft.kind === 'poll' ? draft.optionLabels : []
  };
}

function setComposerBusy(busy, action) {
  composerBusy = busy;
  elements.saveDraft.disabled = busy;
  elements.publish.disabled = busy;
  if (busy) {
    if (action === 'publish') {
      elements.publish.textContent = 'Publishing...';
    } else {
      elements.saveDraft.textContent = 'Saving...';
    }
    return;
  }
  elements.saveDraft.textContent = 'Save as draft';
  elements.publish.textContent = 'Publish to students';
}

function resetComposer() {
  editingId = null;
  elements.kindPoll.checked = true;
  elements.postedAs.value = 'Lumina';
  elements.title.value = '';
  elements.body.value = '';
  elements.closesPreset.value = 'none';
  elements.customClose.value = '';
  elements.customWrap.hidden = true;
  elements.editingLabel.textContent = '';
  elements.editingLabel.hidden = true;
  elements.cancelEdit.hidden = true;
  resetOptions();
  updateCounter(elements.title, elements.titleCount, 120);
  updateCounter(elements.body, elements.bodyCount, 1000);
  syncKind();
}

function startEditing(poll) {
  editingId = poll.id;
  elements.kindPoll.checked = poll.kind === 'poll';
  elements.kindMessage.checked = poll.kind === 'message';
  elements.postedAs.value = poll.posted_as;
  elements.title.value = poll.title;
  elements.body.value = poll.body || '';
  populateOptions((poll.options || []).map((option) => option.label));

  if (poll.closes_at) {
    elements.closesPreset.value = 'custom';
    elements.customClose.value = toLocalInput(poll.closes_at);
  } else {
    elements.closesPreset.value = 'none';
    elements.customClose.value = '';
  }

  elements.editingLabel.textContent = `Editing draft: ${poll.title}`;
  elements.editingLabel.hidden = false;
  elements.cancelEdit.hidden = false;
  updateCounter(elements.title, elements.titleCount, 120);
  updateCounter(elements.body, elements.bodyCount, 1000);
  syncKind();
  syncCloseField();
  elements.title.focus();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  elements.form.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
}

async function saveComposer(shouldPublish) {
  if (composerBusy) return;
  const draft = readComposer();
  if (!draft) return;

  if (shouldPublish && draft.kind === 'poll' && hasLivePoll()) {
    showNotice('Close the live poll before publishing another one.', 'bad');
    return;
  }

  const wasEditing = editingId !== null;
  setComposerBusy(true, shouldPublish ? 'publish' : 'save');

  try {
    const payload = composerPayload(draft);
    let current = wasEditing
      ? await requestPoll(
          `${OWNER_POLLS_URL}${editingId}/`,
          { method: 'PATCH', body: JSON.stringify(payload) },
          'The draft could not be saved.'
        )
      : await requestPoll(
          OWNER_POLLS_URL,
          { method: 'POST', body: JSON.stringify(payload) },
          'The draft could not be saved.'
        );

    if (shouldPublish) {
      try {
        current = await requestPoll(
          `${OWNER_POLLS_URL}${current.id}/publish/`,
          { method: 'POST' },
          'The draft could not be published.'
        );
        showNotice(draft.kind === 'message' ? 'Message is live.' : 'Poll is live.', 'good');
      } catch (error) {
        console.error('The saved draft could not be published.', error);
        const savedLabel = wasEditing ? 'The draft was updated' : 'The draft was saved';
        showNotice(`${savedLabel}, but it could not go live.`, 'bad');
      }
    } else {
      showNotice(wasEditing ? 'Draft updated.' : 'Draft saved.', 'good');
    }

    replacePoll(current);
    resetComposer();
  } catch (error) {
    console.error('The draft could not be saved.', error);
    showNotice(error.friendly || 'The draft could not be saved. Try again.', 'bad');
  } finally {
    setComposerBusy(false);
  }
}

function buildCountdown(poll) {
  if (!poll.closes_at) {
    return makeElement('span', 'pa-countdown', 'No closing time');
  }
  const remaining = new Date(poll.closes_at).getTime() - Date.now();
  const node = makeElement('span', 'pa-countdown');
  node.dataset.countdown = poll.closes_at;
  if (remaining <= 0) {
    node.textContent = 'Closing now';
    node.classList.add('pa-countdown--due');
  } else {
    node.textContent = `Closes in ${formatRemaining(remaining)}`;
  }
  return node;
}

function updateCountdowns() {
  if (document.hidden) return;
  for (const node of document.querySelectorAll('[data-countdown]')) {
    const remaining = new Date(node.dataset.countdown).getTime() - Date.now();
    if (remaining <= 0) {
      node.textContent = 'Closing now';
      node.classList.add('pa-countdown--due');
      continue;
    }
    node.textContent = `Closes in ${formatRemaining(remaining)}`;
    node.classList.remove('pa-countdown--due');
  }
}

function buildResult(option, isWinner) {
  const row = makeElement('div', 'pa-result');
  if (isWinner) row.classList.add('pa-result--winner');

  const top = makeElement('div', 'pa-result__top');
  top.append(
    makeElement('span', 'pa-result__label', option.label),
    makeElement('span', 'pa-result__value', `${option.votes} votes, ${option.percent}%`)
  );

  const track = makeElement('div', 'pa-bar');
  track.setAttribute('role', 'img');
  track.setAttribute('aria-label', `${option.label}: ${option.votes} votes, ${option.percent} percent`);
  const fill = makeElement('span', 'pa-bar__fill');
  const width = Math.max(0, Math.min(100, Number(option.percent) || 0));
  fill.style.width = `${width}%`;
  track.appendChild(fill);

  row.append(top, track);
  return row;
}

function buildResults(poll) {
  const wrap = makeElement('div', 'pa-results');
  for (const option of poll.options || []) {
    wrap.appendChild(buildResult(option, Boolean(poll.winner && poll.winner.id === option.id)));
  }
  return wrap;
}

function buildLiveCard(poll) {
  const card = makeElement('article', 'pa-card pa-card--live');
  const head = makeElement('div', 'pa-card__head');
  const lead = makeElement('div', 'pa-card__lead');

  lead.append(makeElement('span', 'sh-pill sh-pill--ok', 'Live'));
  lead.append(makeElement('h3', 'pa-card__title', poll.title));
  const kindLabel = poll.kind === 'message' ? 'Message' : 'Poll';
  lead.append(makeElement('p', 'pa-byline', `${kindLabel} by ${poll.posted_as}`));

  head.append(lead, buildCountdown(poll));
  card.appendChild(head);

  if (poll.body) {
    card.appendChild(makeElement('p', 'pa-card__body', poll.body));
  }

  if (poll.kind === 'poll') {
    card.appendChild(buildResults(poll));
  }

  const turnout = poll.turnout || { voted: 0, total: 0 };
  const stats = makeElement('div', 'pa-card__stats');
  if (poll.kind === 'message') {
    stats.appendChild(makeElement('span', '', `Seen by ${turnout.voted} of ${turnout.total} students`));
  } else {
    stats.appendChild(makeElement('span', '', `${turnout.voted} of ${turnout.total} students voted`));
  }
  if (poll.closes_at) {
    stats.appendChild(makeElement('span', '', `Closes ${formatDateTime(poll.closes_at)}`));
  }
  card.appendChild(stats);

  const actions = makeElement('div', 'pa-card__actions');

  const closeBtn = makeElement('button', 'sh-btn sh-btn--ghost', 'Close early');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', () => closeEarly(poll));

  const extendBtn = makeElement('button', 'sh-btn', poll.closes_at ? 'Extend deadline' : 'Set deadline');
  extendBtn.type = 'button';
  extendBtn.addEventListener('click', () => extendDeadline(poll));

  actions.append(closeBtn, extendBtn);
  card.appendChild(actions);
  return card;
}

function closeEarly(poll) {
  const isMessage = poll.kind === 'message';
  const noun = isMessage ? 'message' : 'poll';
  openActionModal({
    title: `Close ${noun} early`,
    intro: isMessage
      ? 'Students will not see this message after you close it. Acknowledgment counts are kept.'
      : 'Students will not be able to vote after this. The final counts are kept.',
    confirmLabel: 'Close now',
    hideNote: true,
    onConfirm: async () => {
      try {
        const updated = await requestPoll(
          `${OWNER_POLLS_URL}${poll.id}/close/`,
          { method: 'POST' },
          `The ${noun} could not be closed.`
        );
        return { poll: updated };
      } catch (error) {
        console.error(`The ${noun} could not be closed.`, error);
        return error.friendly || `The ${noun} could not be closed. Try again.`;
      }
    }
  }).then((done) => {
    if (!done || !done.poll) return;
    replacePoll(done.poll);
    showNotice(poll.kind === 'message' ? 'Message closed.' : 'Poll closed.', 'good');
  });
}

function extendDeadline(poll) {
  openActionModal({
    title: poll.closes_at ? 'Extend deadline' : 'Set a deadline',
    intro: poll.closes_at
      ? 'Choose how much longer students should have.'
      : 'Choose how long this should stay open.',
    confirmLabel: poll.closes_at ? 'Extend' : 'Set deadline',
    hideNote: true,
    duration: true,
    onConfirm: async (values) => {
      const base = poll.closes_at
        ? Math.max(Date.now(), new Date(poll.closes_at).getTime())
        : Date.now();
      const next = new Date(base + values.minutes * 60000).toISOString();
      try {
        const updated = await requestPoll(
          `${OWNER_POLLS_URL}${poll.id}/`,
          { method: 'PATCH', body: JSON.stringify({ closes_at: next }) },
          'The deadline could not be changed.'
        );
        return { poll: updated };
      } catch (error) {
        console.error('The deadline could not be changed.', error);
        return error.friendly || 'The deadline could not be changed. Try again.';
      }
    }
  }).then((done) => {
    if (!done || !done.poll) return;
    replacePoll(done.poll);
    showNotice('Deadline extended.', 'good');
  });
}

function buildDraftCard(poll) {
  const card = makeElement('article', 'pa-card pa-card--draft');
  const head = makeElement('div', 'pa-card__head');
  const lead = makeElement('div', 'pa-card__lead');

  lead.append(makeElement('span', 'sh-pill sh-pill--muted', 'Draft'));
  lead.append(makeElement('h3', 'pa-card__title', poll.title));
  const kindLabel = poll.kind === 'message' ? 'Message' : 'Poll';
  lead.append(makeElement('p', 'pa-byline', `${kindLabel}, saved ${formatDate(poll.created_at)}`));
  head.appendChild(lead);
  card.appendChild(head);

  if (poll.body) {
    card.appendChild(makeElement('p', 'pa-card__body', poll.body));
  }

  if (poll.kind === 'poll') {
    const labels = makeElement('p', 'pa-byline', (poll.options || []).map((option) => option.label).join(' / '));
    card.appendChild(labels);
  }

  const stats = makeElement('div', 'pa-card__stats');
  stats.appendChild(makeElement('span', '', poll.closes_at ? `Closes ${formatDateTime(poll.closes_at)}` : 'No closing time'));
  card.appendChild(stats);

  const actions = makeElement('div', 'pa-card__actions');

  const editBtn = makeElement('button', 'sh-btn sh-btn--ghost', 'Edit');
  editBtn.type = 'button';
  editBtn.addEventListener('click', () => startEditing(poll));

  const publishBtn = makeElement('button', 'sh-btn', 'Publish');
  publishBtn.type = 'button';
  publishBtn.addEventListener('click', () => publishDraft(poll, publishBtn));

  const deleteBtn = makeElement('button', 'sh-btn sh-btn--danger', 'Delete');
  deleteBtn.type = 'button';
  deleteBtn.addEventListener('click', () => showDeleteConfirm(poll, actions));

  actions.append(editBtn, publishBtn, deleteBtn);
  card.appendChild(actions);
  return card;
}

async function publishDraft(poll, button) {
  if (poll.kind === 'poll' && hasLivePoll()) {
    showNotice('Close the live poll before publishing another one.', 'bad');
    return;
  }

  const buttons = [...button.parentElement.querySelectorAll('button')];
  buttons.forEach((node) => {
    node.disabled = true;
  });
  button.textContent = 'Publishing...';

  try {
    const updated = await requestPoll(
      `${OWNER_POLLS_URL}${poll.id}/publish/`,
      { method: 'POST' },
      'The draft could not be published.'
    );
    replacePoll(updated);
    showNotice(poll.kind === 'message' ? 'Message is live.' : 'Poll is live.', 'good');
  } catch (error) {
    console.error('The draft could not be published.', error);
    showNotice(error.friendly || 'The draft could not be published. Try again.', 'bad');
    buttons.forEach((node) => {
      node.disabled = false;
    });
    button.textContent = 'Publish';
  }
}

function showDeleteConfirm(poll, actions) {
  const wrapper = makeElement('div', 'pa-inline-confirm');
  wrapper.appendChild(makeElement('span', 'pa-inline-confirm__label', 'Delete this draft?'));

  const removeBtn = makeElement('button', 'sh-btn sh-btn--danger', 'Delete');
  removeBtn.type = 'button';

  const cancelBtn = makeElement('button', 'sh-btn sh-btn--ghost', 'Cancel');
  cancelBtn.type = 'button';
  cancelBtn.addEventListener('click', renderDrafts);

  removeBtn.addEventListener('click', async () => {
    removeBtn.disabled = true;
    cancelBtn.disabled = true;
    removeBtn.textContent = 'Deleting...';

    try {
      await requestPoll(`${OWNER_POLLS_URL}${poll.id}/`, { method: 'DELETE' }, 'The draft could not be deleted.');
      polls = polls.filter((item) => item.id !== poll.id);
      outcomeDrafts.delete(poll.id);
      if (editingId === poll.id) resetComposer();
      showNotice('Draft deleted.', 'good');
      renderAll();
    } catch (error) {
      console.error('The draft could not be deleted.', error);
      showNotice(error.friendly || 'The draft could not be deleted. Try again.', 'bad');
      removeBtn.disabled = false;
      cancelBtn.disabled = false;
      removeBtn.textContent = 'Delete';
    }
  });

  wrapper.append(removeBtn, cancelBtn);
  actions.replaceChildren(wrapper);
}

function getOutcomeDraft(poll) {
  if (!outcomeDrafts.has(poll.id)) {
    outcomeDrafts.set(poll.id, {
      status: poll.outcome_status || '',
      note: poll.outcome_note || '',
      winnerId: poll.winner ? String(poll.winner.id) : ''
    });
  }
  return outcomeDrafts.get(poll.id);
}

function verdictText(poll) {
  if (poll.winner) return `Winner: ${poll.winner.label}`;
  if (poll.is_tie) {
    const options = poll.options || [];
    const max = Math.max(0, ...options.map((option) => Number(option.votes) || 0));
    const tied = options.filter((option) => (Number(option.votes) || 0) === max).map((option) => option.label);
    if (max > 0 && tied.length > 1) return `Tie: ${tied.join(', ')}`;
    return 'Tie';
  }
  return 'No votes were cast';
}

function buildOutcomeEditor(poll) {
  const draft = getOutcomeDraft(poll);
  const panel = makeElement('div', 'pa-outcome');

  const row = makeElement('div', 'pa-outcome__row');
  row.appendChild(makeElement('span', 'sh-field__label', 'Outcome'));

  const chips = makeElement('div', 'pa-chips');
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-label', 'Outcome status');

  for (const [value, label] of Object.entries(OUTCOME_LABELS)) {
    const chip = makeElement('button', 'pa-chip', label);
    chip.type = 'button';
    chip.dataset.status = value;
    chip.setAttribute('aria-pressed', String(draft.status === value));
    chip.addEventListener('click', () => {
      draft.status = draft.status === value ? '' : value;
      for (const sibling of chips.children) {
        sibling.setAttribute('aria-pressed', String(sibling.dataset.status === draft.status));
      }
    });
    chips.appendChild(chip);
  }

  row.appendChild(chips);
  panel.appendChild(row);

  const noteId = `outcome-note-${poll.id}`;
  const noteLabel = makeElement('label', 'sh-field__label', 'Note');
  noteLabel.htmlFor = noteId;
  const note = makeElement('textarea', 'sh-field__textarea');
  note.id = noteId;
  note.maxLength = 300;
  note.rows = 3;
  note.value = draft.note;
  note.addEventListener('input', () => {
    draft.note = note.value;
  });
  panel.append(noteLabel, note);

  let winnerSelect = null;
  if (poll.is_tie) {
    const winnerId = `outcome-winner-${poll.id}`;
    const winnerLabel = makeElement('label', 'sh-field__label', 'Tie breaker');
    winnerLabel.htmlFor = winnerId;

    winnerSelect = makeElement('select', 'sh-field__select');
    winnerSelect.id = winnerId;
    const placeholder = makeElement('option', '', 'Choose the winner');
    placeholder.value = '';
    winnerSelect.appendChild(placeholder);
    for (const option of poll.options || []) {
      const item = makeElement('option', '', option.label);
      item.value = String(option.id);
      if (String(draft.winnerId) === String(option.id)) item.selected = true;
      winnerSelect.appendChild(item);
    }
    winnerSelect.addEventListener('change', () => {
      draft.winnerId = winnerSelect.value;
    });
    panel.append(winnerLabel, winnerSelect);
  }

  const saveBtn = makeElement('button', 'sh-btn pa-outcome__save', 'Save outcome');
  saveBtn.type = 'button';
  saveBtn.addEventListener('click', () => saveOutcome(poll, draft, winnerSelect, saveBtn));
  panel.appendChild(saveBtn);
  return panel;
}

async function saveOutcome(poll, draft, winnerSelect, button) {
  button.disabled = true;
  button.textContent = 'Saving...';

  const payload = {
    outcome_status: draft.status,
    outcome_note: draft.note.trim()
  };
  if (poll.is_tie && winnerSelect && winnerSelect.value) {
    payload.winner_option_id = Number(winnerSelect.value);
  }

  try {
    const updated = await requestPoll(
      `${OWNER_POLLS_URL}${poll.id}/outcome/`,
      { method: 'POST', body: JSON.stringify(payload) },
      'The outcome could not be saved.'
    );
    const index = polls.findIndex((item) => item.id === updated.id);
    if (index !== -1) polls[index] = updated;
    outcomeDrafts.delete(poll.id);
    renderClosed();
    showNotice('Outcome saved.', 'good');
  } catch (error) {
    console.error('The outcome could not be saved.', error);
    showNotice(error.friendly || 'The outcome could not be saved. Try again.', 'bad');
    button.disabled = false;
    button.textContent = 'Save outcome';
  }
}

function buildClosedCard(poll) {
  const card = makeElement('article', 'pa-card pa-card--closed');
  const head = makeElement('div', 'pa-card__head');
  const lead = makeElement('div', 'pa-card__lead');

  lead.append(makeElement('span', 'sh-pill sh-pill--muted', 'Closed'));
  lead.append(makeElement('h3', 'pa-card__title', poll.title));
  lead.append(makeElement('p', 'pa-byline', `Poll by ${poll.posted_as}, closed ${formatDate(poll.closed_at)}`));
  head.appendChild(lead);
  card.appendChild(head);

  const verdict = makeElement('p', 'pa-verdict', verdictText(poll));
  if (poll.is_tie) verdict.classList.add('pa-verdict--tie');
  card.appendChild(verdict);

  if (poll.body) {
    card.appendChild(makeElement('p', 'pa-card__body', poll.body));
  }

  card.appendChild(buildResults(poll));
  card.appendChild(buildOutcomeEditor(poll));
  return card;
}

function renderLive() {
  const live = polls
    .filter((poll) => poll.status === 'live')
    .sort((a, b) => new Date(b.published_at || 0) - new Date(a.published_at || 0));
  elements.liveSkeleton.hidden = true;
  elements.liveList.replaceChildren(...live.map(buildLiveCard));
  elements.liveEmpty.hidden = live.length > 0;
}

function renderDrafts() {
  const drafts = polls
    .filter((poll) => poll.status === 'draft')
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  elements.draftsSkeleton.hidden = true;
  elements.draftsList.replaceChildren(...drafts.map(buildDraftCard));
  elements.draftsEmpty.hidden = drafts.length > 0;
}

function renderClosed() {
  const closed = polls
    .filter((poll) => poll.status === 'closed' && poll.kind === 'poll')
    .sort((a, b) => new Date(b.closed_at || 0) - new Date(a.closed_at || 0));
  elements.closedSkeleton.hidden = true;
  elements.closedList.replaceChildren(...closed.map(buildClosedCard));
  elements.closedEmpty.hidden = closed.length > 0;
}

function renderAll() {
  elements.error.hidden = true;
  renderLive();
  renderDrafts();
  renderClosed();
  syncPublishHint();
}

function showSkeletons() {
  elements.liveSkeleton.hidden = false;
  elements.draftsSkeleton.hidden = false;
  elements.closedSkeleton.hidden = false;
  elements.liveList.replaceChildren();
  elements.draftsList.replaceChildren();
  elements.closedList.replaceChildren();
  elements.liveEmpty.hidden = true;
  elements.draftsEmpty.hidden = true;
  elements.closedEmpty.hidden = true;
}

function pruneOutcomeDrafts() {
  const ids = new Set(polls.map((poll) => poll.id));
  for (const id of outcomeDrafts.keys()) {
    if (!ids.has(id)) outcomeDrafts.delete(id);
  }
}

async function loadPolls() {
  if (loading) return;
  loading = true;

  elements.error.hidden = true;
  showSkeletons();

  try {
    const data = await requestPoll(OWNER_POLLS_URL, {}, 'Polls could not be loaded.');
    polls = Array.isArray(data) ? data : [];
    pruneOutcomeDrafts();
    renderAll();
  } catch (error) {
    console.error('Polls could not be loaded.', error);
    elements.liveSkeleton.hidden = true;
    elements.draftsSkeleton.hidden = true;
    elements.closedSkeleton.hidden = true;
    elements.error.hidden = false;
  } finally {
    loading = false;
  }
}

async function refreshLive() {
  if (refreshing || loading || document.hidden || document.querySelector('dialog[open]')) return;
  const active = document.activeElement;
  if (
    elements.liveList.contains(active) ||
    elements.draftsList.contains(active) ||
    elements.closedList.contains(active)
  ) {
    return;
  }

  refreshing = true;
  try {
    const data = await requestPoll(OWNER_POLLS_URL, {}, 'Live polls could not be refreshed.');
    const next = Array.isArray(data) ? data : [];
    const before = polls
      .filter((poll) => poll.status === 'live')
      .map((poll) => poll.id)
      .join(',');
    polls = next;
    pruneOutcomeDrafts();
    const after = polls
      .filter((poll) => poll.status === 'live')
      .map((poll) => poll.id)
      .join(',');

    if (before === after) {
      renderLive();
    } else {
      renderAll();
    }
  } catch (error) {
    console.error('Live polls could not be refreshed.', error);
  } finally {
    refreshing = false;
  }
}

function bindComposer() {
  elements.kindPoll.addEventListener('change', syncKind);
  elements.kindMessage.addEventListener('change', syncKind);
  elements.closesPreset.addEventListener('change', syncCloseField);
  elements.title.addEventListener('input', () => updateCounter(elements.title, elements.titleCount, 120));
  elements.body.addEventListener('input', () => updateCounter(elements.body, elements.bodyCount, 1000));
  elements.addOption.addEventListener('click', () => {
    if (elements.optionList.children.length < 6) addOptionRow('');
  });
  elements.cancelEdit.addEventListener('click', resetComposer);
  elements.saveDraft.addEventListener('click', () => saveComposer(false));
  elements.publish.addEventListener('click', () => saveComposer(true));
  elements.form.addEventListener('submit', (event) => event.preventDefault());
  elements.retry.addEventListener('click', () => loadPolls());
}

window.profileReady.then(() => {
  if (!window.profileData || !window.profileData.is_owner) {
    window.location.href = 'users.html';
    return;
  }

  bindComposer();
  resetComposer();
  loadPolls();
  updateCountdowns();

  window.setInterval(() => {
    if (!document.hidden) refreshLive();
  }, POLL_REFRESH_MS);
  window.setInterval(updateCountdowns, 1000);

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      updateCountdowns();
      refreshLive();
    }
  });
});
