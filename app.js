/**
 * Общий модуль данных, авторизации абонентов, скрытого входа администратора
 * и синхронизации с Google Sheets для сайта ООО «Комплексные сети».
 */
const KSApp = (() => {
  const DEFAULT_GAS_URL = '';

  const KEYS = {
    gasUrl: 'ks_gas_url_v1',
    session: 'ks_user_session_v1',
    adminAuth: 'ks_admin_logged_v2',
    users: 'ks_demo_users_v1',
    requests: 'ks_demo_requests_v1',
    reviews: 'ks_demo_reviews_v1',
    mapPoints: 'ks_demo_map_points_v1'
  };

  // SHA-256 хеши учётных данных администратора (с солью)
  const ADMIN_SALT = 'ks-salt-2026:';
  const ADMIN_LOGIN_HASH = '300a8c417e445dd21eb4dd6ad9998b208f8c38435178e70a72f6905345e0f2dc';
  const ADMIN_PASS_HASH = '2d492441edfbbdab9fc1d9101cb7c24db9da333ebf57299bcc80b428ed690248';

  const DEFAULT_MAP_POINTS = [
    {
      id: 'pt-1',
      type: 'work',
      title: 'Грузовой моечный комплекс (4 поста)',
      location: 'Новосибирск, Россия',
      lat: 55.0084,
      lon: 82.9357,
      year: '2025',
      description: 'Монтаж АВД высокого давления, система оборотного водоснабжения 6 м³/ч и шкаф автоматики.'
    },
    {
      id: 'pt-2',
      type: 'work',
      title: 'Автомойка самообслуживания (6 постов)',
      location: 'Москва, Россия',
      lat: 55.7558,
      lon: 37.6173,
      year: '2025',
      description: 'Насосная станция Kärcher, обратный осмос, узел дозирования химии и очистка стоков.'
    },
    {
      id: 'pt-3',
      type: 'work',
      title: 'Прачечный комплекс и локальные очистные',
      location: 'Екатеринбург, Россия',
      lat: 56.8389,
      lon: 60.6057,
      year: '2026',
      description: 'Водоподготовка, рекуперация тепла и очистка сточных вод промышленной прачечной.'
    },
    {
      id: 'pt-4',
      type: 'work',
      title: 'Мойка спецтехники и шасси',
      location: 'Казань, Россия',
      lat: 55.7961,
      lon: 49.1064,
      year: '2024',
      description: 'Арочная система мойки шасси, пескоуловитель, нефтеуловитель и автоматизация насосной.'
    },
    {
      id: 'pt-5',
      type: 'work',
      title: 'Автопарк логистического центра',
      location: 'Краснодар, Россия',
      lat: 45.0355,
      lon: 38.9753,
      year: '2025',
      description: 'Двухпостовая грузовая мойка с подогревом воды и возвратом до 85% оборотной воды.'
    },
    {
      id: 'pt-6',
      type: 'work',
      title: 'Портовый моечный узел спецтехники',
      location: 'Владивосток, Россия',
      lat: 43.1155,
      lon: 131.8855,
      year: '2026',
      description: 'Аппараты высокого давления 350 бар в антикоррозийном исполнении и ЛОС.'
    },
    {
      id: 'pt-7',
      type: 'supplier',
      title: 'Kärcher — аппараты высокого давления',
      location: 'Винненден, Германия',
      lat: 48.8769,
      lon: 9.3977,
      year: 'Партнёр',
      description: 'Поставка профессиональных АВД серий HD/HDS, стационарных установок и комплектующих.'
    },
    {
      id: 'pt-8',
      type: 'supplier',
      title: 'Hawk / Interpump — плунжерные насосы',
      location: 'Реджо-нель-Эмилия, Италия',
      lat: 44.6989,
      lon: 10.6297,
      year: 'Партнёр',
      description: 'Помпы высокого давления, регуляторы, форсунки и клапаны для промышленных моек.'
    },
    {
      id: 'pt-9',
      type: 'supplier',
      title: 'Промышленные комплектующие и фильтрация',
      location: 'Шанхай, Китай',
      lat: 31.2304,
      lon: 121.4737,
      year: 'Партнёр',
      description: 'Мембраны обратного осмоса, насосные узлы, датчики уровня и арматура из нержавейки.'
    },
    {
      id: 'pt-10',
      type: 'supplier',
      title: 'Компоненты автоматизации и ЧРП',
      location: 'Сеул, Южная Корея',
      lat: 37.5665,
      lon: 126.978,
      year: 'Партнёр',
      description: 'Частотные преобразователи, контроллеры и панели оператора для шкафов управления.'
    }
  ];

  const DEFAULT_REVIEWS = [
    {
      id: 'rev-1',
      login: 'avtopark_sib',
      fio: 'Соколов Алексей Викторович',
      company: 'ООО «СибТрансЛогистик»',
      phone: '+7 (913) 000-11-22',
      rating: 5,
      text: 'Установили двухпостовую грузовую мойку и систему оборотного водоснабжения. Расход водопроводной воды снизился почти в 4 раза, инспекция по стокам прошла без замечаний.',
      createdAt: '2026-10-14 11:20',
      published: true
    },
    {
      id: 'rev-2',
      login: 'clean_pro',
      fio: 'Морозова Елена Сергеевна',
      company: 'Прачечный комплекс «Чистый Город»',
      phone: '+7 (922) 000-33-44',
      rating: 5,
      text: 'Благодарим инженеров «Комплексных сетей» за модернизацию водоподготовки и шкафа автоматики для прачечной. Всё работает стабильно, давление не проседает даже в пиковые смены.',
      createdAt: '2026-11-02 15:45',
      published: true
    }
  ];

  // Чистый синхронный SHA-256 (работает и на HTTPS, и на localhost, и на file://)
  function sha256(ascii) {
    function rightRotate(v, amount) {
      return (v >>> amount) | (v << (32 - amount));
    }
    const maxWord = 4294967296;
    const words = [];
    const bytes = new TextEncoder().encode(ascii);
    const bitLen = bytes.length * 8;

    let hash = sha256.h || (sha256.h = []);
    const k = sha256.k || (sha256.k = []);
    let primeCounter = k.length;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    hash = hash.slice(0, 8);

    const padded = new Uint8Array(bytes.length + 1);
    padded.set(bytes);
    padded[bytes.length] = 0x80;
    for (let i = 0; i < padded.length; i++) {
      words[i >> 2] |= padded[i] << ((3 - (i & 3)) * 8);
    }
    while ((words.length % 16) !== 14) words.push(0);
    words.push(Math.floor(bitLen / maxWord));
    words.push(bitLen & 0xffffffff);

    for (let j = 0; j < words.length; ) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const temp1 = (hash[7]
          + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25))
          + ((e & hash[5]) ^ ((~e) & hash[6]))
          + k[i]
          + (w[i] = (i < 16) ? w[i] : (
            w[i - 16]
            + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3))
            + w[i - 7]
            + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))
          ) | 0)) | 0;
        const temp2 = ((rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22))
          + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]))) | 0;
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }

    let result = '';
    for (let i = 0; i < 8; i++) {
      result += (hash[i] >>> 0).toString(16).padStart(8, '0');
    }
    return result;
  }

  function normalizeAdminDigits(val) {
    return String(val || '').replace(/[\s,.-]+/g, '');
  }

  function isReservedAdminLogin(login) {
    const norm = normalizeAdminDigits(login);
    return sha256(ADMIN_SALT + norm) === ADMIN_LOGIN_HASH;
  }

  function verifyAdminCredentials(login, password) {
    const normLogin = normalizeAdminDigits(login);
    const normPass = normalizeAdminDigits(password);
    return (
      sha256(ADMIN_SALT + normLogin) === ADMIN_LOGIN_HASH &&
      sha256(ADMIN_SALT + normPass) === ADMIN_PASS_HASH
    );
  }

  function isAdminAuthenticated() {
    try {
      return sessionStorage.getItem(KEYS.adminAuth) === '1';
    } catch {
      return false;
    }
  }

  function setAdminAuthenticated(ok) {
    try {
      if (ok) sessionStorage.setItem(KEYS.adminAuth, '1');
      else sessionStorage.removeItem(KEYS.adminAuth);
    } catch {}
  }

  function logoutAdmin() {
    setAdminAuthenticated(false);
  }

  function getGasUrl() {
    return (localStorage.getItem(KEYS.gasUrl) || DEFAULT_GAS_URL || '').trim();
  }

  function setGasUrl(url) {
    const clean = (url || '').trim();
    if (clean) localStorage.setItem(KEYS.gasUrl, clean);
    else localStorage.removeItem(KEYS.gasUrl);
  }

  function formatNow() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  function readLocal(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(fallback));
    } catch {
      return JSON.parse(JSON.stringify(fallback));
    }
  }

  function writeLocal(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  async function callGas(action, payload = {}) {
    const url = getGasUrl();
    if (!url) return null;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action, ...payload })
    });
    const data = await res.json();
    if (data && data.ok === false) {
      throw new Error(data.error || 'Ошибка Google Apps Script');
    }
    return data;
  }

  // --- Auth (Subscribers + Hidden Admin Redirect) ---
  function getCurrentUser() {
    try {
      const raw = localStorage.getItem(KEYS.session);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setCurrentUser(user) {
    if (user) localStorage.setItem(KEYS.session, JSON.stringify(user));
    else localStorage.removeItem(KEYS.session);
    window.dispatchEvent(new CustomEvent('ks:auth-changed', { detail: user }));
  }

  async function registerUser({ login, password, fio, company, phone }) {
    const cleanLogin = login.trim();
    if (!cleanLogin || !password || !fio.trim() || !company.trim() || !phone.trim()) {
      throw new Error('Заполните все обязательные поля: логин, пароль, ФИО, компания и телефон.');
    }
    if (isReservedAdminLogin(cleanLogin)) {
      throw new Error('Этот логин недоступен для регистрации. Выберите другой логин.');
    }

    const userRecord = {
      id: uid('usr'),
      login: cleanLogin,
      password,
      fio: fio.trim(),
      company: company.trim(),
      phone: phone.trim(),
      createdAt: formatNow()
    };

    if (getGasUrl()) {
      const res = await callGas('registerUser', { user: userRecord });
      const safeUser = res.user;
      setCurrentUser(safeUser);
      return safeUser;
    }

    const users = readLocal(KEYS.users, []);
    if (users.some(u => u.login.toLowerCase() === cleanLogin.toLowerCase())) {
      throw new Error('Пользователь с таким логином уже существует. Войдите или выберите другой логин.');
    }
    users.push(userRecord);
    writeLocal(KEYS.users, users);
    const { password: _, ...safeUser } = userRecord;
    setCurrentUser(safeUser);
    return safeUser;
  }

  async function loginUser(login, password) {
    const cleanLogin = (login || '').trim();
    if (!cleanLogin || !password) {
      throw new Error('Введите логин и пароль.');
    }

    if (verifyAdminCredentials(cleanLogin, password)) {
      setAdminAuthenticated(true);
      return { isAdmin: true };
    }

    if (getGasUrl()) {
      const res = await callGas('loginUser', { login: cleanLogin, password });
      setCurrentUser(res.user);
      return res.user;
    }

    const users = readLocal(KEYS.users, []);
    const found = users.find(u => u.login.toLowerCase() === cleanLogin.toLowerCase() && u.password === password);
    if (!found) {
      throw new Error('Неверный логин или пароль. Если забыли данные — зарегистрируйтесь заново под новым логином.');
    }
    const { password: _, ...safeUser } = found;
    setCurrentUser(safeUser);
    return safeUser;
  }

  function logoutUser() {
    setCurrentUser(null);
  }

  async function getUsers() {
    if (getGasUrl()) {
      const res = await callGas('getUsers');
      return res.items || [];
    }
    return readLocal(KEYS.users, []).map(({ password, ...rest }) => rest);
  }

  // --- Requests ---
  async function getRequests() {
    if (getGasUrl()) {
      const res = await callGas('getRequests');
      return res.items || [];
    }
    return readLocal(KEYS.requests, []);
  }

  async function addRequest({ message, configSummary = '' }) {
    const user = getCurrentUser();
    if (!user) throw new Error('Для отправки заявки необходимо войти или зарегистрироваться.');
    if (!message.trim()) throw new Error('Опишите вашу задачу.');

    const item = {
      id: uid('req'),
      login: user.login,
      fio: user.fio,
      company: user.company,
      phone: user.phone,
      message: message.trim(),
      configSummary,
      status: 'Новая',
      createdAt: formatNow()
    };

    if (getGasUrl()) {
      const res = await callGas('addRequest', { item });
      return res.item || item;
    }

    const list = readLocal(KEYS.requests, []);
    list.unshift(item);
    writeLocal(KEYS.requests, list);
    return item;
  }

  async function updateRequest(item) {
    if (getGasUrl()) {
      await callGas('updateRequest', { item });
      return item;
    }
    const list = readLocal(KEYS.requests, []);
    const idx = list.findIndex(r => r.id === item.id);
    if (idx >= 0) list[idx] = item;
    writeLocal(KEYS.requests, list);
    return item;
  }

  async function deleteRequest(id) {
    if (getGasUrl()) {
      await callGas('deleteRequest', { id });
      return;
    }
    const list = readLocal(KEYS.requests, []).filter(r => r.id !== id);
    writeLocal(KEYS.requests, list);
  }

  // --- Reviews ---
  async function getReviews(includeHidden = false) {
    let list;
    if (getGasUrl()) {
      const res = await callGas('getReviews');
      list = res.items || [];
    } else {
      list = readLocal(KEYS.reviews, DEFAULT_REVIEWS);
    }
    return includeHidden ? list : list.filter(r => r.published !== false && r.published !== 'false');
  }

  async function addReview({ rating, text }) {
    const user = getCurrentUser();
    if (!user) throw new Error('Для публикации отзыва необходимо войти или зарегистрироваться.');
    if (!text.trim()) throw new Error('Напишите текст отзыва.');

    const item = {
      id: uid('rev'),
      login: user.login,
      fio: user.fio,
      company: user.company,
      phone: user.phone,
      rating: Number(rating) || 5,
      text: text.trim(),
      createdAt: formatNow(),
      published: true
    };

    if (getGasUrl()) {
      const res = await callGas('addReview', { item });
      return res.item || item;
    }

    const list = readLocal(KEYS.reviews, DEFAULT_REVIEWS);
    list.unshift(item);
    writeLocal(KEYS.reviews, list);
    return item;
  }

  async function updateReview(item) {
    if (getGasUrl()) {
      await callGas('updateReview', { item });
      return item;
    }
    const list = readLocal(KEYS.reviews, DEFAULT_REVIEWS);
    const idx = list.findIndex(r => r.id === item.id);
    if (idx >= 0) list[idx] = item;
    writeLocal(KEYS.reviews, list);
    return item;
  }

  async function deleteReview(id) {
    if (getGasUrl()) {
      await callGas('deleteReview', { id });
      return;
    }
    const list = readLocal(KEYS.reviews, DEFAULT_REVIEWS).filter(r => r.id !== id);
    writeLocal(KEYS.reviews, list);
  }

  // --- Map Points ---
  async function getMapPoints() {
    if (getGasUrl()) {
      const res = await callGas('getMapPoints');
      return res.items && res.items.length ? res.items : DEFAULT_MAP_POINTS;
    }
    return readLocal(KEYS.mapPoints, DEFAULT_MAP_POINTS);
  }

  async function saveMapPoint(point) {
    const clean = {
      id: point.id || uid('pt'),
      type: point.type === 'supplier' ? 'supplier' : 'work',
      title: (point.title || '').trim(),
      location: (point.location || '').trim(),
      lat: Number(point.lat),
      lon: Number(point.lon),
      year: (point.year || '').trim(),
      description: (point.description || '').trim()
    };

    if (!clean.title || Number.isNaN(clean.lat) || Number.isNaN(clean.lon)) {
      throw new Error('Укажите название и корректные координаты (широта и долгота).');
    }

    if (getGasUrl()) {
      await callGas('saveMapPoint', { item: clean });
      return clean;
    }

    const list = readLocal(KEYS.mapPoints, DEFAULT_MAP_POINTS);
    const idx = list.findIndex(p => p.id === clean.id);
    if (idx >= 0) list[idx] = clean;
    else list.unshift(clean);
    writeLocal(KEYS.mapPoints, list);
    return clean;
  }

  async function deleteMapPoint(id) {
    if (getGasUrl()) {
      await callGas('deleteMapPoint', { id });
      return;
    }
    const list = readLocal(KEYS.mapPoints, DEFAULT_MAP_POINTS).filter(p => p.id !== id);
    writeLocal(KEYS.mapPoints, list);
  }

  async function pingGas() {
    if (!getGasUrl()) throw new Error('URL Google Apps Script не указан.');
    return await callGas('ping');
  }

  function initNavigation() {
    const toggle = document.getElementById('menuToggle');
    const nav = document.getElementById('mainNav');
    if (toggle && nav) {
      toggle.addEventListener('click', () => nav.classList.toggle('open'));
      nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => nav.classList.remove('open')));
    }
  }

  function ensureAuthModalDom() {
    if (document.getElementById('authModal')) return;
    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
      <div class="modal-backdrop" id="authModal" role="dialog" aria-modal="true" aria-labelledby="authModalTitle">
        <div class="modal">
          <button type="button" class="modal-close" id="closeAuthModal" aria-label="Закрыть">×</button>
          <h3 id="authModalTitle">Личный кабинет абонента</h3>
          <p style="font-size:0.88rem;color:var(--text-muted);margin-top:4px;">
            Логин и пароль запоминаются — при следующем визите вы сможете сразу отправлять заявки и отзывы.
          </p>
          <div class="modal-tabs">
            <button type="button" class="modal-tab active" data-tab="login">Вход</button>
            <button type="button" class="modal-tab" data-tab="register">Регистрация</button>
          </div>
          <form id="loginForm" style="display:grid;gap:12px;">
            <div class="field">
              <label for="loginUsername">Логин *</label>
              <input type="text" id="loginUsername" autocomplete="username" required placeholder="Ваш логин" />
            </div>
            <div class="field">
              <label for="loginPassword">Пароль *</label>
              <input type="password" id="loginPassword" autocomplete="current-password" required placeholder="Ваш пароль" />
            </div>
            <button type="submit" class="btn btn-primary">Войти</button>
          </form>
          <form id="registerForm" style="display:none;gap:12px;">
            <div class="form-row">
              <div class="field">
                <label for="regLogin">1. Логин *</label>
                <input type="text" id="regLogin" required placeholder="ivan_petrov" />
              </div>
              <div class="field">
                <label for="regPassword">2. Пароль *</label>
                <input type="password" id="regPassword" required placeholder="Придумайте пароль" />
              </div>
            </div>
            <div class="field">
              <label for="regFio">3. Фамилия, Имя, Отчество *</label>
              <input type="text" id="regFio" required placeholder="Иванов Иван Иванович" />
            </div>
            <div class="field">
              <label for="regCompany">4. Компания *</label>
              <input type="text" id="regCompany" required placeholder="ООО «АвтоТранс»" />
            </div>
            <div class="field">
              <label for="regPhone">5. Номер телефона *</label>
              <input type="tel" id="regPhone" required placeholder="+7 (999) 123-45-67" />
            </div>
            <button type="submit" class="btn btn-accent">Зарегистрироваться и войти</button>
          </form>
          <div class="alert" id="authAlert" style="margin-top:12px;"></div>
        </div>
      </div>
    `;
    document.body.appendChild(wrapper.firstElementChild);
  }

  function initAuthUI() {
    ensureAuthModalDom();
    const authModal = document.getElementById('authModal');
    const headerAuthBtn = document.getElementById('headerAuthBtn');
    const closeAuthModal = document.getElementById('closeAuthModal');
    const loginForm = document.getElementById('loginForm');
    const registerForm = document.getElementById('registerForm');
    const authAlert = document.getElementById('authAlert');
    const modalTabs = authModal.querySelectorAll('.modal-tab');

    function showAuthAlert(type, msg) {
      authAlert.className = `alert alert-${type} show`;
      authAlert.textContent = msg;
    }

    function switchTab(tab) {
      modalTabs.forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
      loginForm.style.display = tab === 'login' ? 'grid' : 'none';
      registerForm.style.display = tab === 'register' ? 'grid' : 'none';
    }

    function openAuthModal(tab = 'login') {
      authAlert.className = 'alert';
      switchTab(tab);
      authModal.classList.add('open');
      const firstInput = tab === 'login'
        ? document.getElementById('loginUsername')
        : document.getElementById('regLogin');
      if (firstInput) setTimeout(() => firstInput.focus(), 40);
    }

    modalTabs.forEach(t => t.addEventListener('click', () => switchTab(t.dataset.tab)));
    closeAuthModal.addEventListener('click', () => authModal.classList.remove('open'));
    authModal.addEventListener('click', e => {
      if (e.target === authModal) authModal.classList.remove('open');
    });
    window.addEventListener('keydown', e => {
      if (e.key === 'Escape' && authModal.classList.contains('open')) {
        authModal.classList.remove('open');
      }
    });

    if (headerAuthBtn) {
      const updateHeaderBtn = () => {
        const user = getCurrentUser();
        headerAuthBtn.textContent = user ? `${user.login} (Выйти)` : 'Войти / Регистрация';
      };
      headerAuthBtn.addEventListener('click', () => {
        const user = getCurrentUser();
        if (user) {
          if (confirm(`Вы вошли как ${user.fio} (${user.login}). Выйти из аккаунта?`)) {
            logoutUser();
          }
        } else {
          openAuthModal('login');
        }
      });
      window.addEventListener('ks:auth-changed', updateHeaderBtn);
      updateHeaderBtn();
    }

    loginForm.addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const result = await loginUser(
          document.getElementById('loginUsername').value,
          document.getElementById('loginPassword').value
        );
        if (result && result.isAdmin) {
          authModal.classList.remove('open');
          loginForm.reset();
          window.location.href = 'admin.html';
          return;
        }
        authModal.classList.remove('open');
        loginForm.reset();
      } catch (err) {
        showAuthAlert('error', err.message);
      }
    });

    registerForm.addEventListener('submit', async e => {
      e.preventDefault();
      try {
        await registerUser({
          login: document.getElementById('regLogin').value,
          password: document.getElementById('regPassword').value,
          fio: document.getElementById('regFio').value,
          company: document.getElementById('regCompany').value,
          phone: document.getElementById('regPhone').value
        });
        authModal.classList.remove('open');
        registerForm.reset();
      } catch (err) {
        showAuthAlert('error', err.message);
      }
    });

    window.openAuthModal = openAuthModal;
    return { openAuthModal };
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  return {
    getGasUrl,
    setGasUrl,
    pingGas,
    formatNow,
    getCurrentUser,
    registerUser,
    loginUser,
    logoutUser,
    verifyAdminCredentials,
    isAdminAuthenticated,
    setAdminAuthenticated,
    logoutAdmin,
    getUsers,
    getRequests,
    addRequest,
    updateRequest,
    deleteRequest,
    getReviews,
    addReview,
    updateReview,
    deleteReview,
    getMapPoints,
    saveMapPoint,
    deleteMapPoint,
    initNavigation,
    initAuthUI,
    escapeHtml
  };
})();
