let deferredPrompt = null;

const checkIOSStandalone = () => {
  return window.navigator.standalone === true ||
         window.matchMedia('(display-mode: standalone)').matches ||
         document.referrer.includes('apple-app-site');
};

const checkAlreadyInstalled = () => {
  if (checkIOSStandalone()) {
    return true;
  }
  if (window.matchMedia('(display-mode: fullscreen)').matches) {
    return true;
  }
  if (window.matchMedia('(display-mode: standalone)').matches) {
    return true;
  }
  return false;
};

const hideInstallPrompt = () => {
  localStorage.setItem('offlinePwaPrompt', 'hidden');
  const banner = document.getElementById('pwa-install-banner');
  if (banner) {
    banner.style.display = 'none';
  }
};

const shouldShowInstall = () => {
  const snoozeUntil = localStorage.getItem('offlinePwaPromptSnooze');
  if (snoozeUntil) {
    const snoozeDate = new Date(snoozeUntil);
    if (snoozeDate > new Date()) {
      return false;
    }
    localStorage.removeItem('offlinePwaPromptSnooze');
  }
  return true;
};

const createInstallBanner = () => {
  if (!shouldShowInstall()) {
    return;
  }

  if (checkAlreadyInstalled()) {
    return;
  }

  if (!deferredPrompt) {
    return;
  }

  const banner = document.createElement('div');
  banner.id = 'pwa-install-banner';
  banner.className = 'pwa-install-banner';
  banner.setAttribute('role', 'status');
  banner.setAttribute('aria-live', 'polite');

  const installBtn = document.createElement('button');
  installBtn.type = 'button';
  installBtn.className = 'pwa-install-btn';
  installBtn.textContent = 'Install App';

  const snoozeBtn = document.createElement('button');
  snoozeBtn.type = 'button';
  snoozeBtn.className = 'pwa-snooze-btn';
  snoozeBtn.textContent = 'Not now';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'pwa-close-btn';
  closeBtn.setAttribute('aria-label', 'Close');

  banner.appendChild(installBtn);
  banner.appendChild(snoozeBtn);
  banner.appendChild(closeBtn);

  document.body.appendChild(banner);

  installBtn.addEventListener('click', async () => {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    if (outcome === 'dismissed' || outcome === 'cancel') {
      setTimeout(() => {
        if (!localStorage.getItem('offlinePwaPromptSnooze')) {
          showInstallPromptLater();
        }
      }, 3000);
    }
  });

  snoozeBtn.addEventListener('click', () => {
    const snoozeUntil = new Date();
    snoozeUntil.setDate(snoozeUntil.getDate() + 7);
    localStorage.setItem('offlinePwaPromptSnooze', snoozeUntil.toISOString());
    banner.style.display = 'none';
  });

  closeBtn.addEventListener('click', () => {
    sessionStorage.setItem('offlinePwaPromptClosed', 'true');
    banner.style.display = 'none';
  });
};

const showInstallPromptLater = () => {
  if (sessionStorage.getItem('offlinePwaPromptClosed')) {
    return;
  }
  if (!shouldShowInstall()) {
    return;
  }
  if (checkAlreadyInstalled()) {
    return;
  }
  if (deferredPrompt && !document.getElementById('pwa-install-banner')) {
    setTimeout(() => {
      createInstallBanner();
    }, 3000);
  }
};

window.addEventListener('load', () => {
  if (sessionStorage.getItem('offlinePwaPromptClosed')) {
    return;
  }
});

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  showInstallPromptLater();
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  hideInstallPrompt();
});

window.addEventListener('DOMContentLoaded', () => {
  if (checkIOSStandalone()) {
    const iosInstallInfo = document.createElement('div');
    iosInstallInfo.className = 'pwa-ios-install-info';
    iosInstallInfo.setAttribute('role', 'status');
    const span = document.createElement('span');
    span.textContent = 'To install: Share button in Safari > "Add to Home Screen"';
    iosInstallInfo.appendChild(span);
    document.body.appendChild(iosInstallInfo);
  }
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}