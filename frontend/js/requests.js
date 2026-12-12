const REQUESTS_URL = `${API}/accounts/ban-requests/`;

let banRequests = [];
let lastRequestSignature = '';
let banRequestsLoaded = false;

const requestElements = {
  records: document.getElementById('records'),
  count: document.getElementById('results-count'),
  empty: document.getElementById('empty-state'),
  logout: document.getElementById('logout-btn'),
  menuToggle: document.getElementById('menu-toggle'),
  menuDot: document.getElementById('menu-dot')
};

function makeElement(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function formatDate(value) {
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

function initials(name) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

function avatarTint(matricNumber) {
  const tints = [
    '#f6c6c2',
    '#cdeccf',
    '#cfd6f7',
    '#f5dfb5',
    '#e5d3f5',
    '#c9ebf0'
  ];
  let hash = 0;
  for (let i = 0; i < matricNumber.length; i++) {
    hash = (hash * 31 + matricNumber.charCodeAt(i)) % tints.length;
  }
  return tints[Math.abs(hash)];
}

function populateRequestList(requests) {
  const signature = JSON.stringify(requests);
  if (signature === lastRequestSignature) {
    return;
  }
  lastRequestSignature = signature;
  requestElements.records.replaceChildren(...requests.map(buildRequestCard));
  const total = requests.length;
  requestElements.count.textContent = `${total} waiting`;
  requestElements.empty.hidden = total > 0;
}

function dropRequest(id) {
  banRequests = banRequests.filter((entry) => entry.id !== id);
  populateRequestList(banRequests);
}

function runAction(url, body) {
  const messages = {
    400: 'Check the details and try again.',
    403: 'You are not allowed to do that.',
    404: 'That record no longer exists.',
    other: 'That action did not go through.'
  };
  return new Promise((resolve) => {
    const btn = document.querySelector('.action-modal__foot .sh-btn:not(.sh-btn--ghost)');
    const confirmText = btn ? btn.textContent : 'Confirm';
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Working...';
    }
    authorisedFetch(url, { method: 'POST', body: JSON.stringify(body) })
      .then(async (response) => {
        if (btn) {
          btn.disabled = false;
          btn.textContent = confirmText;
        }
        if (!response.ok) {
          if (response.status === 409) {
            const data = await response.json().catch(() => ({}));
            console.error('The ban request was already decided.', response.status, data);
            showNotice(`Already decided by ${data.decided_by_name || 'someone else'}`, 'bad');
            loadBanRequests();
            resolve('decided');
            return;
          }
          console.error('The ban decision was refused.', response.status);
          showNotice(messages[response.status] || messages.other, 'bad');
          resolve(false);
          return;
        }
        resolve(true);
      })
      .catch((error) => {
        if (btn) {
          btn.disabled = false;
          btn.textContent = confirmText;
        }
        console.error('The ban decision did not complete.', error);
        showNotice(messages.other, 'bad');
        resolve(false);
      });
  });
}

async function decideRequest(entry, decision) {
  const names = { approve: 'approve', deny: 'deny' };
  const url = `${REQUESTS_URL}${entry.id}/${names[decision]}/`;
  const ok = await runAction(url, { decision_note: entry.decision_note || '' });
  if (ok === 'decided') {
    return true;
  }
  if (ok) {
    dropRequest(entry.id);
    showNotice(decision === 'approve' ? `${entry.target.full_name} is banned.` : 'The ban request was refused.', 'good');
  }
}

function buildRequestCard(entry) {
  const card = makeElement('article', 'request-card');

  const header = makeElement('div', 'request-header');
  const avatar = makeElement('span', 'request-avatar');
  const tint = avatarTint(entry.target.matric_number);
  avatar.style.background = tint;
  avatar.textContent = initials(entry.target.full_name);

  const info = makeElement('div', 'request-info');
  const name = makeElement('h3', 'request-name', entry.target.full_name);
  const matric = makeElement('p', 'request-matric', entry.target.matric_number);

  info.append(name, matric);
  header.appendChild(avatar);
  header.appendChild(info);
  card.appendChild(header);

  const details = makeElement('div', 'request-details');

  const requestedBy = makeElement('div', 'detail-row');
  const label1 = makeElement('span', 'detail-label', 'Requested by');
  const value1 = makeElement('span', 'detail-value', entry.requested_by_name || 'an admin');
  requestedBy.append(label1, value1);
  details.appendChild(requestedBy);

  const reasonRow = makeElement('div', 'detail-row');
  const label2 = makeElement('span', 'detail-label', 'Reason');
  const reasonValue = makeElement('span', 'detail-value reason-label', entry.reason_label || 'not given');
  reasonValue.classList.add('reason-pending');
  reasonRow.append(label2, reasonValue);
  details.appendChild(reasonRow);

  const dateRow = makeElement('div', 'detail-row');
  const label3 = makeElement('span', 'detail-label', 'Date');
  const value3 = makeElement('span', 'detail-value', formatDate(entry.created_at));
  dateRow.append(label3, value3);
  details.appendChild(dateRow);

  const noteRow = makeElement('div', 'detail-row');
  const label4 = makeElement('span', 'detail-label', 'Note');
  const value4 = makeElement('span', 'detail-value', entry.note || 'none');
  noteRow.append(label4, value4);
  details.appendChild(noteRow);

  card.appendChild(details);

  const actions = makeElement('div', 'request-actions');
  const approve = makeElement('button', 'btn-approve record-action record-action--approve', 'Approve ban');
  approve.type = 'button';
  approve.dataset.action = 'approve';
  approve.dataset.id = String(entry.id);

  const deny = makeElement('button', 'btn-deny record-action record-action--deny', 'Deny');
  deny.type = 'button';
  deny.dataset.action = 'deny';
  deny.dataset.id = String(entry.id);

  actions.append(approve, deny);
  card.appendChild(actions);

  return card;
}

function handleRequestAction(event) {
  const button = event.target.closest('.record-action');
  if (!button || !button.dataset.action) {
    return;
  }
  const id = Number(button.dataset.id);
  const entry = banRequests.find((item) => item.id === id);
  if (!entry) {
    return;
  }
  const decision = button.dataset.action;
  const title =
    decision === 'approve' ? `Approve the ban on ${entry.target.full_name}` : `Deny the ban request`;
  const intro =
    decision === 'approve'
      ? 'The account will show as deleted to the user. The record is kept.'
      : 'The request is refused and the account keeps access.';
  openActionModal({
    title,
    intro,
    confirmLabel: decision === 'approve' ? 'Approve ban' : 'Deny',
    onConfirm: (values) => {
      entry.decision_note = values.note || '';
      return decideRequest(entry, decision);
    }
  });
}

async function loadBanRequests() {
  const token = sessionStorage.getItem('lumina_access_token');
  if (!token) {
    window.location.href = '/login.html';
    return;
  }
  if (!isSuperAdmin()) {
    window.location.href = 'users.html';
    return;
  }
  try {
    const response = await fetch(REQUESTS_URL, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`
      }
    });
    if (response.status === 401 || response.status === 403) {
      clearSession();
      window.location.href = '/login.html';
      return;
    }
    if (!response.ok) {
      throw new Error(`status ${response.status}`);
    }
    banRequests = await response.json();
    banRequestsLoaded = true;
  } catch (error) {
    console.error('The ban requests could not be loaded.', error);
    if (banRequestsLoaded) {
      return;
    }
    banRequests = [];
  }
  populateRequestList(banRequests);
}

function signOut() {
  endSession();
}

requestElements.records.addEventListener('click', handleRequestAction);
requestElements.logout.addEventListener('click', signOut);

loadBanRequests();
startPolling(loadBanRequests);