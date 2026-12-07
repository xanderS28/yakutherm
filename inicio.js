(() => {
  const entry = document.getElementById('yt-entry');
  const splash = entry.querySelector('#yt-splash');
  const welcome = entry.querySelector('#yt-welcome');
  const menu = entry.querySelector('#yt-menu');
  const form = entry.querySelector('#yt-name-form');
  const input = entry.querySelector('#yt-name');
  const preview = entry.querySelector('#yt-preview');
  const profile = entry.querySelector('#yt-profile');
  const profileName = entry.querySelector('#yt-profile-name');
  const avatarFields = form.elements.avatar;
  const avatars = [...entry.querySelectorAll('[data-avatar]')];
  const avatarArt = entry.querySelector('#yt-avatar-art');
  for (const avatar of avatars) avatar.append(avatarArt.content.cloneNode(true));
  const simulatorWorkspace = document.getElementById('yt-simulator-workspace');
  const cancel = entry.querySelector('#yt-cancel');
  const themeButton = entry.querySelector('#yt-theme');
  const railToggle = entry.querySelector('#yt-rail-toggle');
  const assistantPage = entry.querySelector('#yaku-page');
  const assistantTheme = entry.querySelector('#yaku-page-theme');
  const about = entry.querySelector('#yt-about');
  const back = document.getElementById('yt-back');
  const simulatorTheme = document.getElementById('theme');
  const simulator = document.querySelectorAll('body > header, #app, #tabbar');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const systemTheme = matchMedia('(prefers-color-scheme: dark)');
  const nameKey = 'yakutherm.name';
  const avatarKey = 'yakutherm.avatar';
  const themeKey = 'yakutherm.theme';

  function readPreference(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function savePreference(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Las preferencias siguen activas durante esta visita.
    }
  }

  let name = (readPreference(nameKey) || '').trim().slice(0, input.maxLength);
  const savedAvatar = readPreference(avatarKey);
  let avatarColor = [...avatarFields].some(field => field.value === savedAvatar) ? savedAvatar : 'oceano';
  const motionEase = 'cubic-bezier(.22, 1, .36, 1)';
  let panelAnimations = [];
  let openingSimulator = false;
  let assistantRoute = location.pathname === '/yaku-ai';
  const defaultTitle = document.title;

  function setAssistantRoute(active, fromHistory = false) {
    assistantRoute = active;
    if (fromHistory || !/^https?:$/.test(location.protocol)) return;
    const path = active ? '/yaku-ai' : '/';
    if (location.pathname !== path) history.pushState(null, '', path);
  }

  function setAssistantPage(visible) {
    if (assistantPage.hidden === !visible) return;
    assistantPage.hidden = !visible;
    if (visible) assistantPage.dataset.name = name;
    entry.toggleAttribute('data-yaku-page', visible);
    document.title = visible ? 'Yaku AI · YAKUTHERM' : defaultTitle;
    document.dispatchEvent(new CustomEvent('yaku:page', { detail: { visible, name } }));
  }

  function setEntryVisible(visible) {
    entry.hidden = !visible;
    document.body.toggleAttribute('data-yt-entry', visible);
    simulator.forEach(element => { element.inert = visible; });
    back.hidden = visible;
  }

  function showPanel(panel) {
    setAssistantPage(false);
    panelAnimations.forEach(animation => animation.cancel());
    panelAnimations = [];
    welcome.hidden = panel !== welcome;
    menu.hidden = panel !== menu;
    entry.scrollTop = 0;
    panel.querySelector('h1').focus({ preventScroll: true });
    if (reducedMotion.matches) return;

    panelAnimations = Array.from(panel.children, (element, index) => {
      const frames = element.classList.contains('yt-menu-rail')
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' }];
      return element.animate(frames, { duration: 420, delay: index * 55, easing: motionEase, fill: 'backwards' });
    });
  }

  function renderNamePreview(value, animate = false) {
    preview.getAnimations().forEach(animation => animation.cancel());
    preview.textContent = value || 'Tu perfil';
    if (!value || !animate || reducedMotion.matches) return;

    preview.animate(
      [{ opacity: .55, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { duration: 230, easing: motionEase }
    );
  }

  function applyAvatar(color) {
    for (const avatar of avatars) avatar.dataset.tone = color;
  }

  function showWelcome() {
    input.value = name;
    input.setCustomValidity('');
    cancel.hidden = !name;
    entry.querySelector('#yt-submit').textContent = name ? 'Guardar' : 'Comenzar';
    avatarFields.value = avatarColor;
    applyAvatar(avatarColor);
    renderNamePreview(name);
    showPanel(welcome);
  }

  function updateWorkspace() {
    profileName.textContent = name;
    profile.title = name;
    applyAvatar(avatarColor);
    simulatorWorkspace.textContent = name ? `${name}Therm` : '';
    simulatorWorkspace.title = simulatorWorkspace.textContent;
    simulatorWorkspace.hidden = false;
  }

  function showMenu() {
    updateWorkspace();
    showPanel(menu);
  }

  function showAssistant() {
    updateWorkspace();
    setEntryVisible(true);
    entry.scrollTop = 0;
    setAssistantPage(true);
    assistantPage.querySelector('h1').focus({ preventScroll: true });
  }

  function updateThemeLabel() {
    const dark = curTheme() === 'dark';
    themeButton.toggleAttribute('data-dark', dark);
    themeButton.querySelector('span').textContent = dark ? 'Modo claro' : 'Modo oscuro';
    assistantTheme.textContent = dark ? 'Modo claro' : 'Modo oscuro';
    simulatorTheme.setAttribute('aria-label', assistantTheme.textContent);
  }

  const savedTheme = readPreference(themeKey);
  if (savedTheme === 'light' || savedTheme === 'dark') setTheme(savedTheme);
  updateThemeLabel();
  systemTheme.addEventListener('change', updateThemeLabel);
  simulatorTheme.addEventListener('click', () => {
    savePreference(themeKey, curTheme());
    updateThemeLabel();
  });
  themeButton.addEventListener('click', () => simulatorTheme.click());
  assistantTheme.addEventListener('click', () => simulatorTheme.click());

  input.addEventListener('input', () => {
    input.setCustomValidity('');
    renderNamePreview(input.value.trim(), true);
  });
  form.querySelector('.yt-avatar-colors').addEventListener('change', () => applyAvatar(avatarFields.value));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const value = input.value.trim();
    if (!value) {
      input.setCustomValidity('Escribe tu nombre.');
      input.reportValidity();
      return;
    }
    name = value;
    avatarColor = avatarFields.value;
    savePreference(nameKey, name);
    savePreference(avatarKey, avatarColor);
    if (assistantRoute) showAssistant();
    else showMenu();
  });

  entry.querySelector('#yt-edit').addEventListener('click', showWelcome);
  profile.addEventListener('click', showWelcome);
  cancel.addEventListener('click', showMenu);
  entry.querySelector('#yt-about-open').addEventListener('click', () => about.showModal());

  const tabList = menu.querySelector('.yt-directory-tabs');
  const directoryTabs = [...tabList.querySelectorAll('[role="tab"]')];
  const compactMenu = matchMedia('(max-width: 740px)');
  const orientTabs = () => tabList.setAttribute('aria-orientation', compactMenu.matches ? 'horizontal' : 'vertical');
  orientTabs();
  compactMenu.addEventListener('change', orientTabs);
  railToggle.addEventListener('click', () => {
    const collapsed = menu.toggleAttribute('data-rail-collapsed');
    const label = collapsed ? 'Expandir menú' : 'Plegar menú';
    railToggle.setAttribute('aria-expanded', String(!collapsed));
    railToggle.setAttribute('aria-label', label);
    railToggle.title = label;
  });

  const simOptions = document.getElementById('sim-options');
  const compactSimulator = matchMedia('(max-width: 900px)');
  const syncSimulatorOptions = () => { simOptions.open = !compactSimulator.matches; };
  syncSimulatorOptions();
  compactSimulator.addEventListener('change', syncSimulatorOptions);
  const simulatorTabs = [...document.querySelectorAll('#tabbar [data-pane]')];
  function updateSimulatorTabs() {
    for (const tab of simulatorTabs) {
      if (tab.dataset.pane === document.body.dataset.pane) tab.setAttribute('aria-current', 'location');
      else tab.removeAttribute('aria-current');
    }
  }
  updateSimulatorTabs();
  new MutationObserver(updateSimulatorTabs).observe(document.body, {
    attributes: true, attributeFilter: ['data-pane']
  });

  for (const options of [simOptions, entry.querySelector('#yaku-page-options')]) {
    const isDropdown = () => options !== simOptions || compactSimulator.matches;
    options.addEventListener('click', event => {
      const action = event.target.closest('button');
      if (!isDropdown() || !action) return;
      const returnFocus = document.activeElement === action;
      options.open = false;
      if (returnFocus) options.querySelector('summary').focus();
    });
    options.addEventListener('keydown', event => {
      if (!isDropdown() || !options.open || event.key !== 'Escape') return;
      event.preventDefault();
      options.open = false;
      options.querySelector('summary').focus();
    });
    document.addEventListener('pointerdown', event => {
      if (isDropdown() && options.open && !options.contains(event.target)) options.open = false;
    });
  }

  function selectCategory(selected, focus = false) {
    if (selected.getAttribute('aria-selected') === 'true') return;
    for (const tab of directoryTabs) {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      const panel = document.getElementById(tab.getAttribute('aria-controls'));
      panel.hidden = !active;
      panel.getAnimations().forEach(animation => animation.cancel());
      if (active && !reducedMotion.matches) {
        panel.animate([{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }],
          { duration: 200, easing: motionEase });
      }
    }
    entry.scrollTop = 0;
    if (focus) selected.focus({ preventScroll: true });
  }

  directoryTabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectCategory(tab));
    tab.addEventListener('keydown', event => {
      const previous = compactMenu.matches ? 'ArrowLeft' : 'ArrowUp';
      const next = compactMenu.matches ? 'ArrowRight' : 'ArrowDown';
      const positions = { [previous]: index - 1, [next]: index + 1, Home: 0, End: directoryTabs.length - 1 };
      if (!Object.hasOwn(positions, event.key)) return;
      event.preventDefault();
      const target = (positions[event.key] + directoryTabs.length) % directoryTabs.length;
      selectCategory(directoryTabs[target], true);
    });
  });

  async function enterSimulator(kind) {
    if (openingSimulator) return;
    openingSimulator = true;
    entry.toggleAttribute('data-direct-simulation', !assistantPage.hidden);
    if (kind !== undefined) window.equipos?.select(kind);
    let departure;
    if (!reducedMotion.matches) {
      const duration = 210;
      entry.inert = true;
      back.hidden = false;
      document.body.removeAttribute('data-yt-entry');
      departure = entry.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration, easing: 'ease-in', fill: 'forwards'
      });
      await new Promise(resolve => setTimeout(resolve, duration));
    }
    setAssistantRoute(false);
    setAssistantPage(false);
    setEntryVisible(false);
    ensureDiagram();
    if (kind !== undefined && isMob()) showPane('params');
    else draw();
    departure?.cancel();
    entry.inert = false;
    back.focus();
    openingSimulator = false;
  }
  entry.querySelector('#yt-start').addEventListener('click', () => enterSimulator(null));
  for (const button of entry.querySelectorAll('[data-equipment]')) {
    button.addEventListener('click', () => enterSimulator(button.dataset.equipment));
  }
  entry.querySelector('#yt-open-assistant').addEventListener('click', () => {
    setAssistantRoute(true);
    showAssistant();
  });
  document.addEventListener('yakutherm:open-simulator', event => {
    if (assistantPage.hidden) return;
    enterSimulator().then(() => {
      if (event.detail?.exercise) showPane('plot');
    });
  });
  entry.querySelector('#yaku-page-menu').addEventListener('click', () => {
    setAssistantRoute(false);
    showMenu();
  });
  window.addEventListener('popstate', () => {
    setAssistantRoute(location.pathname === '/yaku-ai', true);
    setEntryVisible(true);
    showLanding();
  });
  back.addEventListener('click', () => {
    pause();
    setEntryVisible(true);
    showMenu();
  });

  setEntryVisible(true);
  function showLanding() {
    if (!name) showWelcome();
    else if (assistantRoute) showAssistant();
    else showMenu();
  }
  if (reducedMotion.matches) {
    showLanding();
  } else {
    splash.hidden = false;
    setTimeout(() => {
      splash.classList.add('yt-leaving');
      splash.setAttribute('aria-hidden', 'true');
      showLanding();
      setTimeout(() => { splash.hidden = true; }, 380);
    }, 1620);
  }
})();
