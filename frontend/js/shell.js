const ICONS = {
  overview: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="7" height="7" rx="1"/><rect x="11" y="2" width="7" height="7" rx="1"/><rect x="2" y="11" width="7" height="7" rx="1"/><rect x="11" y="11" width="7" height="7" rx="1"/></svg>',
  materials: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/></svg>',
  users: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  polls: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="16" height="12" rx="2"/><path d="M6 10h12M6 14h8"/></svg>',
  inbox: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z"/><polyline points="22 6 12 13 2 6"/></svg>',
  requests: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H5.5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4"/><path d="M16 3.5V5a2.5 2.5 0 0 1-5 0V3.5"/><path d="M7 10h10"/><path d="M7 14h6"/></svg>',
  recycle: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
  admins: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M14 3.5V5a2.5 2.5 0 0 1-5 0V3.5"/></svg>',
  activity: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v2M12 16v2M4.93 4.93l1.41 1.41M13.66 13.66l1.41 1.41M2 12h2M16 12h2M4.93 15.07l1.41-1.41M13.66 6.34l1.41-1.41"/></svg>'
};

const NAV = [
  { key: 'overview', label: 'Overview', href: 'index.html', icon: 'overview', role: null, primary: true },
  { key: 'materials', label: 'Materials', href: 'materials.html', icon: 'materials', role: null, primary: true },
  { key: 'users', label: 'Users', href: 'users.html', icon: 'users', role: null, primary: true },
  { key: 'polls', label: 'Polls', href: 'polls.html', icon: 'polls', role: 'owner', primary: true },
  { key: 'inbox', label: 'Inbox', href: 'inbox.html', icon: 'inbox', role: 'owner', primary: false, badge: true },
  { key: 'requests', label: 'Ban requests', href: 'requests.html', icon: 'requests', role: 'super', primary: false },
  { key: 'recycle', label: 'Recycle bin', href: 'recycle.html', icon: 'recycle', role: 'super', primary: false },
  { key: 'admins', label: 'Admins', href: 'admins.html', icon: 'admins', role: 'super', primary: false },
  { key: 'activity', label: 'Activity', href: 'activity.html', icon: 'activity', role: 'owner', primary: false }
];

function getActiveKey() {
  const page = document.body.dataset.page;
  if (page) {
    return page;
  }
  const path = window.location.pathname.split('/').pop() || 'index.html';
  const match = NAV.find(n => n.href === path);
  return match ? match.key : 'overview';
}

function createIcon(iconKey) {
  const span = document.createElement('span');
  span.className = 'sh-link__icon';
  span.innerHTML = ICONS[iconKey] || '';
  return span;
}

function createLink(navItem, isActive, forSheet) {
  const a = document.createElement('a');
  a.className = 'sh-link';
  if (forSheet) {
    a.className = 'sh-sheet__item';
  }
  a.href = navItem.href;
  a.appendChild(createIcon(navItem.icon));

  const text = document.createElement('span');
  text.className = forSheet ? '' : 'sh-link__text';
  text.textContent = navItem.label;
  a.appendChild(text);

  if (navItem.badge && !forSheet) {
    const badge = document.createElement('span');
    badge.id = 'inbox-badge';
    badge.className = 'sh-badge';
    badge.hidden = true;
    badge.textContent = '0';
    a.appendChild(badge);
  }
  if (navItem.badge && forSheet) {
    const badge = document.createElement('span');
    badge.id = 'inbox-badge-menu';
    badge.className = 'sh-badge';
    badge.hidden = true;
    badge.textContent = '0';
    a.appendChild(badge);
  }

  if (navItem.role) {
    a.dataset.role = navItem.role;
    a.hidden = true;
  }

  if (isActive) {
    a.classList.add('is-active');
    a.setAttribute('aria-current', 'page');
  }

  return a;
}

function createSidebar() {
  const aside = document.createElement('aside');
  aside.className = 'sh-side';

  const brand = document.createElement('a');
  brand.className = 'sh-brand';
  brand.href = 'index.html';
  const brandName = document.createElement('span');
  brandName.className = 'sh-brand__name';
  brandName.textContent = 'Lumina';
  const brandTag = document.createElement('span');
  brandTag.className = 'sh-brand__tag';
  brandTag.textContent = 'Admin console';
  brand.append(brandName, brandTag);

  const nav = document.createElement('nav');
  nav.className = 'sh-nav';
  nav.setAttribute('aria-label', 'Admin sections');

  const activeKey = getActiveKey();

  for (const item of NAV) {
    nav.appendChild(createLink(item, item.key === activeKey, false));
  }

  const foot = document.createElement('div');
  foot.className = 'sh-side__foot';

  const roleLabel = document.createElement('span');
  roleLabel.className = 'sh-role';
  foot.appendChild(roleLabel);

  const alerts = document.createElement('div');
  alerts.className = 'sh-alerts';
  foot.appendChild(alerts);

  const logout = document.createElement('button');
  logout.id = 'logout-btn';
  logout.type = 'button';
  logout.className = 'sh-btn sh-btn--ghost';
  logout.textContent = 'Sign out';
  foot.appendChild(logout);

  aside.append(brand, nav, foot);
  return aside;
}

function createTopBar(activeKey) {
  const header = document.createElement('header');
  header.className = 'sh-top';

  const crumb = document.createElement('span');
  crumb.className = 'sh-top__crumb';
  const activeItem = NAV.find(n => n.key === activeKey);
  crumb.textContent = activeItem ? activeItem.label : 'Overview';

  const roleLabel = document.createElement('span');
  roleLabel.className = 'sh-role';

  header.append(crumb, roleLabel);
  return header;
}

function createTabBar(activeKey) {
  const nav = document.createElement('nav');
  nav.className = 'sh-tabs';
  nav.setAttribute('aria-label', 'Primary');

  for (const item of NAV) {
    if (!item.primary) continue;
    const a = document.createElement('a');
    a.className = 'sh-tab';
    a.href = item.href;
    a.appendChild(createIcon(item.icon));
    const label = document.createElement('span');
    label.textContent = item.label;
    a.appendChild(label);

    if (item.role) {
      a.dataset.role = item.role;
      a.hidden = true;
    }

    if (item.key === activeKey) {
      a.setAttribute('aria-current', 'page');
    }
    nav.appendChild(a);
  }

  const menuToggle = document.createElement('button');
  menuToggle.id = 'menu-toggle';
  menuToggle.type = 'button';
  menuToggle.className = 'sh-tab';
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-controls', 'menu-panel');
  menuToggle.setAttribute('aria-label', 'More');

  const menuDot = document.createElement('span');
  menuDot.id = 'menu-dot';
  menuDot.className = 'sh-dot';
  menuDot.hidden = true;
  menuToggle.appendChild(menuDot);

  nav.appendChild(menuToggle);
  return nav;
}

function createSheet() {
  const sheet = document.createElement('nav');
  sheet.id = 'menu-panel';
  sheet.className = 'sh-sheet';
  sheet.hidden = true;
  sheet.setAttribute('aria-label', 'All sections');

  const activeKey = getActiveKey();

  for (const item of NAV) {
    sheet.appendChild(createLink(item, item.key === activeKey, true));
  }

  const logout = document.createElement('div');
  logout.className = 'menu-logout';
  const logoutBtn = document.createElement('button');
  logoutBtn.id = 'logout-btn-menu';
  logoutBtn.type = 'button';
  logoutBtn.textContent = 'Sign out';
  logout.appendChild(logoutBtn);
  sheet.appendChild(logout);

  return sheet;
}

function setRoleLabel(roleElement) {
  const profile = window.profileData || {};
  if (profile.is_owner) {
    roleElement.textContent = 'Owner';
  } else if (getRole() === 'super_admin') {
    roleElement.textContent = 'Super admin';
  } else if (getRole() === 'admin') {
    roleElement.textContent = 'Admin';
  } else {
    roleElement.textContent = 'Student';
  }
  roleElement.setAttribute('aria-label', 'Your role');
}

function mountFrame() {
  if (document.body.classList.contains('sh')) {
    return;
  }
  const main = document.querySelector('main');
  if (main) {
    main.classList.add('sh-main');
    if (!document.querySelector('.sh-body')) {
      const body = document.createElement('div');
      body.className = 'sh-body';
      document.body.insertBefore(body, main);
    }
    const body = document.querySelector('.sh-body');
    if (body && !body.contains(main)) {
      body.appendChild(main);
    }
    const existingHeader = document.querySelector('header.plate-nav');
    if (existingHeader) {
      existingHeader.remove();
    }
    document.body.classList.add('sh');
    const sidebar = createSidebar();
    const app = document.querySelector('.sh-app');
    if (!app) {
      const app = document.createElement('div');
      app.className = 'sh-app';
      document.body.insertBefore(app, document.body.firstChild);
    }
    document.querySelector('.sh-app').append(createSidebar(), document.querySelector('.sh-body') || (function() {
      const body = document.createElement('div');
      body.className = 'sh-body';
      return body;
    })());
    const topBar = createTopBar(getActiveKey());
    document.querySelector('.sh-body').appendChild(topBar);
    const tabBar = createTabBar(getActiveKey());
    document.querySelector('.sh-app').appendChild(tabBar);
    const sheet = (function() {
      const s = document.createElement('nav');
      s.id = 'menu-panel';
      s.className = 'sh-sheet';
      s.hidden = true;
      s.setAttribute('aria-label', 'All sections');
      return s;
    })();
    document.querySelector('.sh-app').appendChild(sheet);
    revealSuperAdminControls();
    revealOwnerControls();
    const sidebarRole = document.querySelector('.sh-side .sh-role');
    const topRole = document.querySelector('.sh-top .sh-role');
    if (sidebarRole) setRoleLabel(sidebarRole);
    if (topRole) setRoleLabel(topRole);
    if (window.profileReady) {
      window.profileReady.then(() => {
        revealSuperAdminControls();
        revealOwnerControls();
        const sidebarRole = document.querySelector('.sh-side .sh-role');
        const topRole = document.querySelector('.sh-top .sh-role');
        if (sidebarRole) setRoleLabel(sidebarRole);
        if (topRole) setRoleLabel(topRole);
      });
    }
    return;
  }
  if (!main) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', mountFrame);
    } else {
      mountFrame();
    }
    return;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountFrame);
} else {
  mountFrame();
}