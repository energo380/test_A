/**
 * Общий модуль данных, авторизации абонентов и администратора,
 * динамических реквизитов компании и надёжной синхронизации с Google Sheets
 * (с индикацией доступности сервера, локальным кэшем и офлайн-буфером отправки
 * по аналогии с проектом AVR) для сайта ООО «Комплексные сети».
 */
const KSApp = (() => {
  const KEYS = {
    gasUrlOverride: 'ks_gas_url_override_v2',
    apiTokenOverride: 'ks_api_token_override_v2',
    session: 'ks_user_session_v2',
    adminSession: 'ks_admin_session_v2',
    cachePublic: 'ks_cache_public_v2',
    cacheAdmin: 'ks_cache_admin_v2',
    queueFallback: 'ks_queue_fallback_v2',
    hasQueuedOps: 'ks_has_queued_ops_v2',
    localUsers: 'ks_demo_users_v2',
    localRequests: 'ks_demo_requests_v2',
    localReviews: 'ks_demo_reviews_v2',
    localMapPoints: 'ks_demo_map_points_v2',
    localSettings: 'ks_demo_settings_v2',
    localStaff: 'ks_demo_staff_v2'
  };

  // Резервные офлайн SHA-256 хеши:
  //   - администратор (marysitacher / Marina77)
  //   - технический настройщик (357357357 / 357357357)
  const ADMIN_SALT = 'ks-salt-2026:';
  const ADMIN_LOGIN_HASH = 'a62ba5da9c5de4b34cc85350058cbb5df3c1cf73bec094b32e06f695422779bc';
  const ADMIN_PASS_HASH = '8235d0b89deb1d5e5fe6d19b43b60c758c0f0be67022bb316c29461450e88f41';
  const CONFIGURATOR_HASH = '2d492441edfbbdab9fc1d9101cb7c24db9da333ebf57299bcc80b428ed690248';

  const RETRY_DELAYS = [20000, 60000, 150000]; // 20 с, 60 с, 150 с (как в AVR)
  const RETRYABLE_CODES = ['network', 'timeout', 'http', 'format', 'server_error', 'busy', 'error'];

  const DEFAULT_SETTINGS = {
    companyName: 'ООО «Комплексные сети»',
    companyTagline: 'Водоподготовка и оборудование',
    phone: '+7 (000) 000-00-00',
    phone2: '',
    email: 'info@kompleksnye-seti.ru',
    workHours: 'Пн–Пт: 09:00 – 18:00',
    address: '',
    legalAddress: '',
    inn: '',
    kpp: '',
    ogrn: '',
    bankName: '',
    bik: '',
    rs: '',
    ks: '',
    director: '',
    whatsapp: '',
    telegram: '',
    footerText: '© 2026 ООО «Комплексные сети». Водоподготовка, технологическое оборудование, очистка стоков и автоматизация.'
  };

  const DEFAULT_MAP_POINTS = [
    { id: 'pt-1', type: 'work', title: 'Грузовой моечный комплекс (4 поста)', location: 'Новосибирск, Россия', lat: 55.0084, lon: 82.9357, year: '2025', description: 'Монтаж АВД высокого давления, система оборотного водоснабжения 6 м³/ч и шкаф автоматики.' },
    { id: 'pt-2', type: 'work', title: 'Автомойка самообслуживания (6 постов)', location: 'Москва, Россия', lat: 55.7558, lon: 37.6173, year: '2025', description: 'Насосная станция Kärcher, обратный осмос, узел дозирования химии и очистка стоков.' },
    { id: 'pt-3', type: 'work', title: 'Прачечный комплекс и локальные очистные', location: 'Екатеринбург, Россия', lat: 56.8389, lon: 60.6057, year: '2026', description: 'Водоподготовка, рекуперация тепла и очистка сточных вод промышленной прачечной.' },
    { id: 'pt-4', type: 'work', title: 'Мойка спецтехники и шасси', location: 'Казань, Россия', lat: 55.7961, lon: 49.1064, year: '2024', description: 'Арочная система мойки шасси, пескоуловитель, нефтеуловитель и автоматизация насосной.' },
    { id: 'pt-5', type: 'work', title: 'Автопарк логистического центра', location: 'Краснодар, Россия', lat: 45.0355, lon: 38.9753, year: '2025', description: 'Двухпостовая грузовая мойка с подогревом воды и возвратом до 85% оборотной воды.' },
    { id: 'pt-6', type: 'work', title: 'Портовый моечный узел спецтехники', location: 'Владивосток, Россия', lat: 43.1155, lon: 131.8855, year: '2026', description: 'Аппараты высокого давления 350 бар в антикоррозийном исполнении и ЛОС.' },
    { id: 'pt-7', type: 'supplier', title: 'Kärcher — аппараты высокого давления', location: 'Винненден, Германия', lat: 48.8769, lon: 9.3977, year: 'Партнёр', description: 'Поставка профессиональных АВД серий HD/HDS, стационарных установок и комплектующих.' },
    { id: 'pt-8', type: 'supplier', title: 'Hawk / Interpump — плунжерные насосы', location: 'Реджо-нель-Эмилия, Италия', lat: 44.6989, lon: 10.6297, year: 'Партнёр', description: 'Помпы высокого давления, регуляторы, форсунки и клапаны для промышленных моек.' },
    { id: 'pt-9', type: 'supplier', title: 'Промышленные комплектующие и фильтрация', location: 'Шанхай, Китай', lat: 31.2304, lon: 121.4737, year: 'Партнёр', description: 'Мембраны обратного осмоса, насосные узлы, датчики уровня и арматура из нержавейки.' },
    { id: 'pt-10', type: 'supplier', title: 'Компоненты автоматизации и ЧРП', location: 'Сеул, Южная Корея', lat: 37.5665, lon: 126.978, year: 'Партнёр', description: 'Частотные преобразователи, контроллеры и панели оператора для шкафов управления.' }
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
      published: true,
      adminReply: 'Алексей Викторович, благодарим за отзыв! Всегда рады сопровождать ваш моечный комплекс.',
      adminReplyAuthor: 'ООО «Комплексные сети»',
      adminReplyAt: '2026-10-14 14:05'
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
      published: true,
      adminReply: '',
      adminReplyAuthor: '',
      adminReplyAt: ''
    }
  ];

  // ===================== КОНФИГУРАЦИЯ (config.js + локальные переопределения) =====================

  function rawConfig() {
    return (typeof window !== 'undefined' && window.KS_CONFIG) ? window.KS_CONFIG : {};
  }

  function getGasUrl() {
    const ov = safeStorageGet(KEYS.gasUrlOverride);
    const fromCfg = String(rawConfig().SCRIPT_URL || '').trim();
    return String(ov || fromCfg || '').trim();
  }

  function getApiToken() {
    const ov = safeStorageGet(KEYS.apiTokenOverride);
    const fromCfg = String(rawConfig().API_TOKEN || '').trim();
    return String(ov || fromCfg || '').trim();
  }

  function isUsingLocalOverride() {
    return !!(safeStorageGet(KEYS.gasUrlOverride) || safeStorageGet(KEYS.apiTokenOverride));
  }

  function setGasConfigOverride(url, token) {
    const u = String(url || '').trim();
    const t = String(token || '').trim();
    if (u) safeStorageSet(KEYS.gasUrlOverride, u);
    else safeStorageDel(KEYS.gasUrlOverride);
    if (t) safeStorageSet(KEYS.apiTokenOverride, t);
    else safeStorageDel(KEYS.apiTokenOverride);
  }

  function clearGasConfigOverride() {
    safeStorageDel(KEYS.gasUrlOverride);
    safeStorageDel(KEYS.apiTokenOverride);
  }

  function getRefreshMs() {
    const n = Number(rawConfig().REFRESH_MIN);
    return Math.max(1, Number.isFinite(n) && n > 0 ? n : 3) * 60000;
  }

  function getTimeoutMs() {
    const n = Number(rawConfig().REQUEST_TIMEOUT_MS);
    return Number.isFinite(n) && n >= 5000 ? n : 30000;
  }

  function safeStorageGet(k) {
    try { return localStorage.getItem(k); } catch { return null; }
  }
  function safeStorageSet(k, v) {
    try { localStorage.setItem(k, v); } catch {}
  }
  function safeStorageDel(k) {
    try { localStorage.removeItem(k); } catch {}
  }

  function readLocal(key, fallback) {
    try {
      const raw = safeStorageGet(key);
      return raw ? JSON.parse(raw) : JSON.parse(JSON.stringify(fallback));
    } catch {
      return JSON.parse(JSON.stringify(fallback));
    }
  }

  function writeLocal(key, value) {
    safeStorageSet(key, JSON.stringify(value));
  }

  function formatNow() {
    const d = new Date();
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function hm(t) {
    const d = new Date(t || Date.now());
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function uid(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ===================== SHA-256 (чистый синхронный для офлайн-проверки админа) =====================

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

  function normalizeDigits(val) {
    return String(val || '').replace(/[\s,.-]+/g, '');
  }

  function verifyConfiguratorCredentials(login, password) {
    const digLogin = normalizeDigits(login);
    const digPass = normalizeDigits(password);
    if (
      digLogin && digPass &&
      sha256(ADMIN_SALT + digLogin) === CONFIGURATOR_HASH &&
      sha256(ADMIN_SALT + digPass) === CONFIGURATOR_HASH
    ) {
      return { login: '357357357', name: 'Настройщик', role: 'configurator' };
    }
    return null;
  }

  function verifyOfflineAdminCredentials(login, password) {
    const cfgMatch = verifyConfiguratorCredentials(login, password);
    if (cfgMatch) return cfgMatch;

    const cleanLogin = String(login || '').trim().toLowerCase();
    const cleanPass = String(password || '').trim();
    if (
      sha256(ADMIN_SALT + cleanLogin) === ADMIN_LOGIN_HASH &&
      sha256(ADMIN_SALT + cleanPass) === ADMIN_PASS_HASH
    ) {
      return { login: 'marysitacher', name: 'Администратор', role: 'admin' };
    }
    const localStaff = readLocal(KEYS.localStaff, []);
    const found = localStaff.find(
      s => String(s.login || '').toLowerCase() === cleanLogin && String(s.password || '') === cleanPass
    );
    if (found) return { login: found.login, name: found.name || found.login, role: found.role || 'staff' };
    return null;
  }

  function isConfiguratorLogin(login) {
    const digLogin = normalizeDigits(login);
    return !!digLogin && sha256(ADMIN_SALT + digLogin) === CONFIGURATOR_HASH;
  }

  function isReservedAdminLogin(login) {
    const cleanLogin = String(login || '').trim().toLowerCase();
    return (
      sha256(ADMIN_SALT + cleanLogin) === ADMIN_LOGIN_HASH ||
      isConfiguratorLogin(login)
    );
  }

  // ===================== СЕССИЯ АДМИНИСТРАТОРА / СОТРУДНИКА =====================

  function getAdminSession() {
    try {
      const raw = sessionStorage.getItem(KEYS.adminSession);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setAdminSession(session) {
    try {
      if (session) sessionStorage.setItem(KEYS.adminSession, JSON.stringify(session));
      else sessionStorage.removeItem(KEYS.adminSession);
    } catch {}
    window.dispatchEvent(new CustomEvent('ks:admin-changed', { detail: session }));
  }

  function isAdminAuthenticated() {
    return !!getAdminSession();
  }

  function isConfigurator() {
    return getAdminSession()?.role === 'configurator';
  }

  function logoutAdmin() {
    setAdminSession(null);
  }

  async function loginAdmin(login, password) {
    const cleanLogin = String(login || '').trim();
    const cleanPass = String(password || '').trim();
    if (!cleanLogin || !cleanPass) throw new Error('Введите логин и пароль.');

    const cfgLocal = verifyConfiguratorCredentials(cleanLogin, cleanPass);
    const sendLogin = cfgLocal ? '357357357' : cleanLogin;
    const sendPass = cfgLocal ? '357357357' : cleanPass;

    if (getGasUrl()) {
      try {
        const res = await callGas('POST', 'adminLogin', { login: sendLogin, password: sendPass });
        const rawStaff = res.staff || (cfgLocal || { login: sendLogin, name: 'Администратор', role: 'admin' });
        const staff = cfgLocal
          ? Object.assign({}, rawStaff, { login: rawStaff.login || cfgLocal.login, name: rawStaff.name || cfgLocal.name, role: 'configurator' })
          : rawStaff;
        setAdminSession({ login: staff.login, pass: sendPass, name: staff.name, role: staff.role });
        setSyncState('live');
        qRun();
        return staff;
      } catch (err) {
        if (cfgLocal) {
          setAdminSession({ login: cfgLocal.login, pass: sendPass, name: cfgLocal.name, role: 'configurator' });
          if (RETRYABLE_CODES.includes(err.code)) {
            setSyncState('error', err.message);
            showToast('Нет связи с сервером — выполнен вход настройщика в автономном режиме.');
          }
          return cfgLocal;
        }
        if (!RETRYABLE_CODES.includes(err.code)) {
          throw err;
        }
        // Сервер временно недоступен — проверяем офлайн-хеш администратора
        const offlineStaff = verifyOfflineAdminCredentials(cleanLogin, cleanPass);
        if (offlineStaff) {
          setAdminSession({ login: offlineStaff.login, pass: sendPass, name: offlineStaff.name, role: offlineStaff.role });
          setSyncState('error', err.message);
          showToast('Нет связи с сервером — выполнен офлайн-вход. Все изменения сохранятся в буфере.');
          return offlineStaff;
        }
        throw new Error('Сервер временно недоступен, а учётные данные не совпали с резервным доступом.');
      }
    }

    const localMatch = verifyOfflineAdminCredentials(cleanLogin, cleanPass);
    if (!localMatch) throw new Error('Неверный логин или пароль.');
    setAdminSession({ login: localMatch.login, pass: sendPass, name: localMatch.name, role: localMatch.role });
    return localMatch;
  }

  function adminCredPayload() {
    const s = getAdminSession();
    return s ? { adminLogin: s.login, adminPass: s.pass } : {};
  }

  // ===================== НИЗКОУРОВНЕВЫЙ ОБМЕН (как call() в AVR) =====================

  class ApiError extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  }

  async function callGas(method, action, payload = {}, timeoutMs) {
    const url = getGasUrl();
    if (!url) throw new ApiError('not_configured', 'Адрес скрипта Google не указан в config.js.');
    const token = getApiToken();
    const timeout = timeoutMs || getTimeoutMs();
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const tm = ctl ? setTimeout(() => { try { ctl.abort(); } catch {} }, timeout) : 0;

    let res;
    try {
      try {
        if (method === 'GET') {
          const q = new URLSearchParams(Object.assign({}, payload, {
            action,
            token,
            _: String(Date.now())
          }));
          res = await fetch(url + (url.includes('?') ? '&' : '?') + q.toString(), {
            method: 'GET',
            redirect: 'follow',
            signal: ctl ? ctl.signal : undefined
          });
        } else {
          res = await fetch(url, {
            method: 'POST',
            redirect: 'follow',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(Object.assign({}, payload, { action, token })),
            signal: ctl ? ctl.signal : undefined
          });
        }
      } catch (e) {
        if (e && e.name === 'AbortError') throw new ApiError('timeout', 'Сервер долго не отвечает.');
        throw new ApiError('network', 'Нет связи с сервером. Проверьте интернет.');
      }

      if (!res.ok) throw new ApiError('http', `Сервер ответил ошибкой HTTP ${res.status}.`);

      let data;
      try {
        data = await res.json();
      } catch (e) {
        if (e && e.name === 'AbortError') throw new ApiError('timeout', 'Сервер долго не отвечает.');
        throw new ApiError('format', 'Сервер вернул некорректный ответ. Проверьте адрес подключения в настройках.');
      }

      if (!data || data.ok !== true) {
        throw new ApiError((data && data.code) || 'error', (data && data.error) || 'Ошибка сервера.');
      }
      return data;
    } finally {
      clearTimeout(tm);
    }
  }

  // ===================== СОСТОЯНИЕ СВЯЗИ И КЭШ =====================

  let syncState = getGasUrl() ? 'loading' : 'local';
  let lastSyncAt = 0;
  let cacheAt = 0;
  let lastSyncError = '';
  let syncInFlight = false;
  let syncPromise = null;
  let toastTimer = 0;

  let memCache = {
    settings: Object.assign({}, DEFAULT_SETTINGS),
    reviews: DEFAULT_REVIEWS.slice(),
    mapPoints: DEFAULT_MAP_POINTS.slice(),
    requests: [],
    users: [],
    accessList: []
  };

  function loadCachesFromDisk() {
    if (getGasUrl()) {
      const pub = readLocal(KEYS.cachePublic, null);
      if (pub && pub.url === getGasUrl()) {
        if (pub.settings) memCache.settings = Object.assign({}, DEFAULT_SETTINGS, pub.settings);
        if (Array.isArray(pub.reviews)) memCache.reviews = pub.reviews;
        if (Array.isArray(pub.mapPoints) && pub.mapPoints.length) memCache.mapPoints = pub.mapPoints;
        cacheAt = pub.at || Date.now();
        syncState = 'cached';
      }
      const adm = readLocal(KEYS.cacheAdmin, null);
      if (adm && adm.url === getGasUrl()) {
        if (Array.isArray(adm.requests)) memCache.requests = adm.requests;
        if (Array.isArray(adm.reviews)) memCache.reviews = adm.reviews;
        if (Array.isArray(adm.users)) memCache.users = adm.users;
        if (Array.isArray(adm.accessList)) memCache.accessList = adm.accessList;
      }
    } else {
      memCache.settings = Object.assign({}, DEFAULT_SETTINGS, readLocal(KEYS.localSettings, {}));
      memCache.reviews = readLocal(KEYS.localReviews, DEFAULT_REVIEWS);
      memCache.mapPoints = readLocal(KEYS.localMapPoints, DEFAULT_MAP_POINTS);
      memCache.requests = readLocal(KEYS.localRequests, []);
      memCache.users = readLocal(KEYS.localUsers, []).map(({ password, ...rest }) => rest);
      const localStaff = readLocal(KEYS.localStaff, []);
      memCache.accessList = [
        { login: 'marysitacher', name: 'Администратор', role: 'admin', note: 'Главный администратор (локальный режим)' },
        ...localStaff.map(({ password, ...rest }) => rest)
      ];
      syncState = 'local';
    }
  }

  function savePublicCache() {
    if (!getGasUrl()) return;
    cacheAt = Date.now();
    writeLocal(KEYS.cachePublic, {
      at: cacheAt,
      url: getGasUrl(),
      settings: memCache.settings,
      reviews: memCache.reviews.filter(r => r.published !== false && r.published !== 'false'),
      mapPoints: memCache.mapPoints
    });
  }

  function saveAdminCache() {
    if (!getGasUrl()) return;
    writeLocal(KEYS.cacheAdmin, {
      at: Date.now(),
      url: getGasUrl(),
      requests: memCache.requests,
      reviews: memCache.reviews,
      users: memCache.users,
      accessList: memCache.accessList
    });
  }

  function setSyncState(state, errMsg = '') {
    syncState = state;
    if (state === 'live') {
      lastSyncAt = Date.now();
      lastSyncError = '';
    } else if (state === 'error') {
      lastSyncError = errMsg || 'Нет связи с сервером';
    }
    renderSyncWidgets();
    window.dispatchEvent(new CustomEvent('ks:sync-changed', {
      detail: { state: syncState, lastSyncAt, cacheAt, error: lastSyncError, queueLen: queue.length }
    }));
  }

  function getSyncStatus() {
    return {
      state: syncState,
      lastSyncAt,
      cacheAt,
      error: lastSyncError,
      configured: !!getGasUrl(),
      hasToken: !!getApiToken(),
      queueCount: queue.length,
      queueErrors: queue.filter(x => x.status === 'error' || x.status === 'rejected').length
    };
  }

  function showToast(msg) {
    let el = document.getElementById('ksToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'ksToast';
      el.className = 'ks-toast';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 4800);
  }

  // ===================== ОФЛАЙН-БУФЕР / ОЧЕРЕДЬ (IndexedDB + localStorage, как в AVR) =====================

  let queue = [];
  let qBusy = false;
  let qTimer = 0;

  const qdb = {
    db: null,
    broken: false,
    open() {
      if (this.db || this.broken || typeof indexedDB === 'undefined') {
        if (typeof indexedDB === 'undefined') this.broken = true;
        return Promise.resolve(this.db);
      }
      return new Promise(resolve => {
        try {
          const req = indexedDB.open('ks-sync-queue', 1);
          req.onupgradeneeded = () => {
            if (!req.result.objectStoreNames.contains('ops')) {
              req.result.createObjectStore('ops', { keyPath: 'opId' });
            }
          };
          req.onsuccess = () => { this.db = req.result; resolve(this.db); };
          req.onerror = req.onblocked = () => { this.broken = true; resolve(null); };
        } catch {
          this.broken = true;
          resolve(null);
        }
      });
    },
    async all() {
      const db = await this.open();
      if (!db) return readLocal(KEYS.queueFallback, []);
      return new Promise(resolve => {
        try {
          const q = db.transaction('ops').objectStore('ops').getAll();
          q.onsuccess = () => resolve(q.result || []);
          q.onerror = () => resolve(readLocal(KEYS.queueFallback, []));
        } catch {
          resolve(readLocal(KEYS.queueFallback, []));
        }
      });
    },
    async put(item) {
      const db = await this.open();
      if (!db) {
        const list = readLocal(KEYS.queueFallback, []).filter(x => x.opId !== item.opId);
        list.push(item);
        writeLocal(KEYS.queueFallback, list);
        return true;
      }
      return new Promise(resolve => {
        try {
          const tx = db.transaction('ops', 'readwrite');
          tx.objectStore('ops').put(item);
          tx.oncomplete = () => resolve(true);
          tx.onerror = tx.onabort = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
    },
    async del(opId) {
      const db = await this.open();
      if (!db) {
        const list = readLocal(KEYS.queueFallback, []).filter(x => x.opId !== opId);
        writeLocal(KEYS.queueFallback, list);
        return true;
      }
      return new Promise(resolve => {
        try {
          const tx = db.transaction('ops', 'readwrite');
          tx.objectStore('ops').delete(opId);
          tx.oncomplete = () => resolve(true);
          tx.onerror = tx.onabort = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
    }
  };

  async function qAdd(op) {
    queue.push(op);
    safeStorageSet(KEYS.hasQueuedOps, '1');
    try {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
    } catch {}
    await qdb.put(op);
    renderSyncWidgets();
    renderQueueModal();
  }

  async function qDrop(opId) {
    queue = queue.filter(x => x.opId !== opId);
    await qdb.del(opId);
    if (!queue.length) safeStorageSet(KEYS.hasQueuedOps, '0');
    renderSyncWidgets();
    renderQueueModal();
  }

  async function qInit() {
    if (!getGasUrl()) return;
    if (safeStorageGet(KEYS.hasQueuedOps) === '0' && !safeStorageGet(KEYS.queueFallback)) {
      return;
    }
    const saved = await qdb.all();
    saved.sort((a, b) => (a.at || 0) - (b.at || 0)).forEach(it => {
      if (!it || !it.opId || queue.some(x => x.opId === it.opId)) return;
      if (it.status !== 'rejected') {
        it.status = 'pending';
        it.attempts = 0;
        it.retryAt = 0;
      }
      queue.push(it);
    });
    safeStorageSet(KEYS.hasQueuedOps, queue.length ? '1' : '0');
    renderSyncWidgets();
    if (queue.length) qRun();
  }

  function qSchedule() {
    clearTimeout(qTimer);
    const waiting = queue.filter(x => x.status === 'wait');
    if (!waiting.length) return;
    const delay = Math.max(400, Math.min(...waiting.map(x => x.retryAt)) - Date.now());
    qTimer = setTimeout(() => {
      const now = Date.now();
      queue.forEach(x => {
        if (x.status === 'wait' && x.retryAt <= now + 300) x.status = 'pending';
      });
      renderSyncWidgets();
      renderQueueModal();
      qRun();
      qSchedule();
    }, delay);
  }

  async function qRun() {
    if (qBusy || !getGasUrl()) return;
    const op = queue.find(x => x.status === 'pending' && (!x.requiresAdmin || isAdminAuthenticated()));
    if (!op) {
      renderSyncWidgets();
      renderQueueModal();
      return;
    }

    qBusy = true;
    op.status = 'sending';
    op.lastError = '';
    await qdb.put(op);
    renderSyncWidgets();
    renderQueueModal();

    try {
      const payload = op.requiresAdmin
        ? Object.assign({}, op.payload, adminCredPayload())
        : op.payload;
      await callGas('POST', op.action, payload);
      qBusy = false;
      await qDrop(op.opId);
      setSyncState('live');
      showToast(`Отправлено из буфера на сервер: ${op.label}.`);
      if (!queue.length) {
        // Когда весь буфер разобран — обновляем свежий снимок с сервера
        syncNow(true);
      } else {
        setTimeout(qRun, 250);
      }
    } catch (err) {
      qBusy = false;
      if (err.code === 'unauthorized') {
        op.status = 'error';
        op.lastError = 'Требуется повторный вход администратора для отправки этой записи.';
      } else if (RETRYABLE_CODES.includes(err.code)) {
        setSyncState('error', err.message);
        op.attempts = (op.attempts || 0) + 1;
        op.lastError = err.message || 'Нет связи с сервером.';
        if (op.attempts <= RETRY_DELAYS.length) {
          const d = RETRY_DELAYS[op.attempts - 1];
          op.status = 'wait';
          op.retryAt = Date.now() + d;
        } else {
          op.status = 'error';
        }
      } else {
        op.status = 'rejected';
        op.lastError = err.message || 'Сервер отклонил запись.';
      }
      await qdb.put(op);
      renderSyncWidgets();
      renderQueueModal();
      qSchedule();
      setTimeout(qRun, 300);
    }
  }

  function qRetryOne(opId) {
    const op = queue.find(x => x.opId === opId);
    if (!op || op.status === 'sending') return;
    op.status = 'pending';
    op.attempts = 0;
    op.retryAt = 0;
    qdb.put(op);
    renderSyncWidgets();
    renderQueueModal();
    qRun();
  }

  function qRetryAll() {
    queue.forEach(op => {
      if (op.status !== 'sending') {
        op.status = 'pending';
        op.attempts = 0;
        op.retryAt = 0;
        qdb.put(op);
      }
    });
    renderSyncWidgets();
    renderQueueModal();
    qRun();
  }

  async function sendOrQueue({ action, payload, label, requiresAdmin = false }) {
    if (!getGasUrl()) return { synced: false, local: true };
    const fullPayload = requiresAdmin ? Object.assign({}, payload, adminCredPayload()) : payload;
    try {
      const res = await callGas('POST', action, fullPayload);
      setSyncState('live');
      return { synced: true, res };
    } catch (err) {
      if (RETRYABLE_CODES.includes(err.code)) {
        setSyncState('error', err.message);
        const op = {
          opId: uid('op'),
          action,
          payload,
          label,
          requiresAdmin,
          at: Date.now(),
          status: 'wait',
          attempts: 1,
          retryAt: Date.now() + RETRY_DELAYS[0],
          lastError: err.message || 'Нет связи с сервером.'
        };
        await qAdd(op);
        qSchedule();
        showToast(`Нет связи с сервером. «${label}» сохранено в буфер — автоповтор через 20 с.`);
        return { synced: false, queued: true, op };
      }
      throw err;
    }
  }

  // ===================== СИНХРОНИЗАЦИЯ С СЕРВЕРОМ =====================

  async function syncNow(silent = false, force = false) {
    if (!getGasUrl()) {
      setSyncState('local');
      applyCompanySettings(memCache.settings);
      return memCache;
    }
    const isAdmPage = /admin\.html/i.test(window.location.pathname) && isAdminAuthenticated();
    // Если публичный кэш совсем свежий (обновлён < 45 с назад при переходе между страницами), не дёргаем сервер повторно
    if (!force && !isAdmPage && cacheAt && (Date.now() - cacheAt < 45000)) {
      lastSyncAt = cacheAt;
      setSyncState('live');
      applyCompanySettings(memCache.settings);
      return memCache;
    }
    if (syncInFlight && syncPromise) {
      if (!force) return syncPromise;
      try { await syncPromise; } catch {}
    }
    syncInFlight = true;
    if (syncState !== 'cached' && syncState !== 'live') setSyncState('loading');

    syncPromise = (async () => {
      try {
        const isAdmPage = /admin\.html/i.test(window.location.pathname) && isAdminAuthenticated();
        if (isAdmPage) {
          try {
            const res = await callGas('POST', 'adminBootstrap', adminCredPayload());
            if (res.settings) memCache.settings = Object.assign({}, DEFAULT_SETTINGS, res.settings);
            if (Array.isArray(res.requests)) memCache.requests = res.requests;
            if (Array.isArray(res.reviews)) memCache.reviews = res.reviews;
            if (Array.isArray(res.mapPoints) && res.mapPoints.length) memCache.mapPoints = res.mapPoints;
            if (Array.isArray(res.users)) memCache.users = res.users;
            if (Array.isArray(res.accessList)) memCache.accessList = res.accessList;
            savePublicCache();
            saveAdminCache();
          } catch (admErr) {
            if (admErr.code === 'unauthorized' && isConfigurator()) {
              const pub = await callGas('GET', 'bootstrap');
              if (pub.settings) memCache.settings = Object.assign({}, DEFAULT_SETTINGS, pub.settings);
              if (Array.isArray(pub.reviews)) memCache.reviews = pub.reviews;
              if (Array.isArray(pub.mapPoints) && pub.mapPoints.length) memCache.mapPoints = pub.mapPoints;
              savePublicCache();
            } else {
              throw admErr;
            }
          }
        } else {
          const res = await callGas('GET', 'bootstrap');
          if (res.settings) memCache.settings = Object.assign({}, DEFAULT_SETTINGS, res.settings);
          if (Array.isArray(res.reviews)) memCache.reviews = res.reviews;
          if (Array.isArray(res.mapPoints) && res.mapPoints.length) memCache.mapPoints = res.mapPoints;
          savePublicCache();
        }
        setSyncState('live');
        applyCompanySettings(memCache.settings);
        window.dispatchEvent(new CustomEvent('ks:data-updated', { detail: memCache }));
        if (queue.length) qRun();
        return memCache;
      } catch (err) {
        if (err.code === 'unauthorized') {
          logoutAdmin();
        }
        setSyncState('error', err.message);
        if (!silent) showToast(err.message || 'Не удалось связаться с сервером.');
        applyCompanySettings(memCache.settings);
        return memCache;
      } finally {
        syncInFlight = false;
      }
    })();
    return syncPromise;
  }

  async function pingGas() {
    if (!getGasUrl()) throw new Error('Адрес Google Apps Script не указан в config.js.');
    const res = await callGas('GET', 'ping');
    setSyncState('live');
    return res;
  }

  // ===================== РЕКВИЗИТЫ И НАСТРОЙКИ КОМПАНИИ =====================

  async function getSettings() {
    return Object.assign({}, DEFAULT_SETTINGS, memCache.settings);
  }

  async function saveSettings(newSettings) {
    const merged = Object.assign({}, DEFAULT_SETTINGS, memCache.settings, newSettings);
    memCache.settings = merged;
    if (!getGasUrl()) {
      writeLocal(KEYS.localSettings, merged);
      applyCompanySettings(merged);
      window.dispatchEvent(new CustomEvent('ks:data-updated', { detail: memCache }));
      return { settings: merged, synced: false, local: true };
    }
    savePublicCache();
    applyCompanySettings(merged);
    const out = await sendOrQueue({
      action: 'saveSettings',
      payload: { settings: merged },
      label: 'Обновление реквизитов компании',
      requiresAdmin: true
    });
    if (out.res && out.res.settings) {
      memCache.settings = Object.assign({}, DEFAULT_SETTINGS, out.res.settings);
      savePublicCache();
      applyCompanySettings(memCache.settings);
    }
    window.dispatchEvent(new CustomEvent('ks:data-updated', { detail: memCache }));
    return Object.assign({ settings: memCache.settings }, out);
  }

  function applyCompanySettings(settings) {
    const s = Object.assign({}, DEFAULT_SETTINGS, settings || memCache.settings);

    document.querySelectorAll('[data-ks-text]').forEach(el => {
      const key = el.getAttribute('data-ks-text');
      const val = String(s[key] || '').trim();
      if (val) el.textContent = val;
    });

    document.querySelectorAll('[data-ks-tel]').forEach(el => {
      const key = el.getAttribute('data-ks-tel');
      const val = String(s[key] || '').trim();
      const wrap = el.closest('[data-ks-optional]');
      if (!val) {
        if (wrap) wrap.style.display = 'none';
        return;
      }
      if (wrap) wrap.style.display = '';
      el.textContent = val;
      if (el.tagName === 'A') {
        el.setAttribute('href', 'tel:' + val.replace(/[^\d+]/g, ''));
      }
    });

    document.querySelectorAll('[data-ks-mailto]').forEach(el => {
      const key = el.getAttribute('data-ks-mailto');
      const val = String(s[key] || '').trim();
      const wrap = el.closest('[data-ks-optional]');
      if (!val) {
        if (wrap) wrap.style.display = 'none';
        return;
      }
      if (wrap) wrap.style.display = '';
      el.textContent = val;
      if (el.tagName === 'A') el.setAttribute('href', 'mailto:' + val);
    });

    document.querySelectorAll('[data-ks-optional-text]').forEach(el => {
      const key = el.getAttribute('data-ks-optional-text');
      const val = String(s[key] || '').trim();
      const wrap = el.closest('[data-ks-optional]');
      if (!val) {
        if (wrap) wrap.style.display = 'none';
      } else {
        if (wrap) wrap.style.display = '';
        el.textContent = val;
      }
    });

    // Блок полных банковских/юридических реквизитов на главной странице
    const reqBox = document.getElementById('companyRequisitesCard');
    if (reqBox) {
      const rows = [
        ['Наименование', s.companyName],
        ['ИНН / КПП', [s.inn ? `ИНН ${s.inn}` : '', s.kpp ? `КПП ${s.kpp}` : ''].filter(Boolean).join(' / ')],
        ['ОГРН', s.ogrn],
        ['Юр. адрес', s.legalAddress],
        ['Факт. адрес', s.address],
        ['Банк', s.bankName],
        ['БИК', s.bik],
        ['Р/с', s.rs],
        ['К/с', s.ks],
        ['Руководитель', s.director]
      ].filter(([, v]) => String(v || '').trim());

      const hasExtraRequisites = !!(s.inn || s.kpp || s.ogrn || s.bankName || s.rs || s.legalAddress || s.director);
      if (!hasExtraRequisites) {
        reqBox.style.display = 'none';
      } else {
        reqBox.style.display = '';
        const dl = reqBox.querySelector('.req-dl');
        if (dl) {
          dl.innerHTML = rows.map(([k, v]) => `
            <div class="req-row"><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>
          `).join('');
        }
        const copyBtn = reqBox.querySelector('#copyRequisitesBtn');
        if (copyBtn) {
          copyBtn.onclick = async () => {
            const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n');
            try {
              await navigator.clipboard.writeText(text);
              showToast('Реквизиты компании скопированы в буфер обмена.');
            } catch {
              showToast('Выделите и скопируйте реквизиты вручную.');
            }
          };
        }
      }
    }

    // Мессенджеры (WhatsApp / Telegram)
    const msgWrap = document.getElementById('companyMessengersBox');
    if (msgWrap) {
      const links = [];
      if (s.whatsapp) {
        const href = /^https?:\/\//i.test(s.whatsapp)
          ? s.whatsapp
          : 'https://wa.me/' + s.whatsapp.replace(/[^\d]/g, '');
        links.push(`<a class="btn btn-outline btn-sm" href="${escapeHtml(href)}" target="_blank" rel="noopener">WhatsApp</a>`);
      }
      if (s.telegram) {
        const href = /^https?:\/\//i.test(s.telegram)
          ? s.telegram
          : 'https://t.me/' + s.telegram.replace(/^@/, '');
        links.push(`<a class="btn btn-outline btn-sm" href="${escapeHtml(href)}" target="_blank" rel="noopener">Telegram</a>`);
      }
      if (links.length) {
        msgWrap.style.display = '';
        const inner = msgWrap.querySelector('.messengers-links');
        if (inner) inner.innerHTML = links.join('');
      } else {
        msgWrap.style.display = 'none';
      }
    }
  }

  // ===================== ПОЛЬЗОВАТЕЛИ (АБОНЕНТЫ) =====================

  function getCurrentUser() {
    try {
      const raw = safeStorageGet(KEYS.session);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setCurrentUser(user) {
    if (user) safeStorageSet(KEYS.session, JSON.stringify(user));
    else safeStorageDel(KEYS.session);
    window.dispatchEvent(new CustomEvent('ks:auth-changed', { detail: user }));
  }

  async function registerUser({ login, password, fio, company, phone, email = '', requisites = '' }) {
    const cleanLogin = String(login || '').trim();
    const cleanPass = String(password || '').trim();
    if (!cleanLogin || !cleanPass || !String(fio || '').trim() || !String(company || '').trim() || !String(phone || '').trim()) {
      throw new Error('Заполните обязательные поля: логин, пароль, ФИО, компания и телефон.');
    }
    if (isReservedAdminLogin(cleanLogin)) {
      throw new Error('Этот логин недоступен для регистрации. Выберите другой логин.');
    }

    const userRecord = {
      id: uid('usr'),
      login: cleanLogin,
      password: cleanPass,
      fio: String(fio).trim(),
      company: String(company).trim(),
      phone: String(phone).trim(),
      email: String(email || '').trim(),
      requisites: String(requisites || '').trim(),
      createdAt: formatNow()
    };

    const { password: _, ...safeUser } = userRecord;

    if (getGasUrl()) {
      const out = await sendOrQueue({
        action: 'registerUser',
        payload: { user: userRecord },
        label: `Регистрация клиента (${cleanLogin})`
      });
      const finalUser = (out.res && out.res.user) ? out.res.user : safeUser;
      setCurrentUser(finalUser);
      return Object.assign({ user: finalUser }, out);
    }

    const users = readLocal(KEYS.localUsers, []);
    if (users.some(u => u.login.toLowerCase() === cleanLogin.toLowerCase())) {
      throw new Error('Пользователь с таким логином уже существует. Войдите или выберите другой логин.');
    }
    users.unshift(userRecord);
    writeLocal(KEYS.localUsers, users);
    setCurrentUser(safeUser);
    return { user: safeUser, synced: false, local: true };
  }

  async function loginUser(login, password) {
    const cleanLogin = String(login || '').trim();
    const cleanPass = String(password || '').trim();
    if (!cleanLogin || !cleanPass) {
      throw new Error('Введите логин и пароль.');
    }

    const cfgLocal = verifyConfiguratorCredentials(cleanLogin, cleanPass);
    const sendLogin = cfgLocal ? '357357357' : cleanLogin;
    const sendPass = cfgLocal ? '357357357' : cleanPass;

    if (getGasUrl()) {
      try {
        const res = await callGas('POST', 'loginUser', { login: sendLogin, password: sendPass });
        setSyncState('live');
        if (res.isAdmin) {
          const rawStaff = res.staff || (cfgLocal || { login: sendLogin, name: 'Администратор', role: 'admin' });
          const staff = cfgLocal
            ? Object.assign({}, rawStaff, { login: rawStaff.login || cfgLocal.login, name: rawStaff.name || cfgLocal.name, role: 'configurator' })
            : rawStaff;
          setAdminSession({ login: staff.login, pass: sendPass, name: staff.name, role: staff.role });
          return { isAdmin: true, staff };
        }
        setCurrentUser(res.user);
        return res.user;
      } catch (err) {
        if (cfgLocal) {
          setAdminSession({ login: cfgLocal.login, pass: sendPass, name: cfgLocal.name, role: 'configurator' });
          return { isAdmin: true, staff: cfgLocal };
        }
        if (!RETRYABLE_CODES.includes(err.code)) {
          throw err;
        }
        // Если сервер недоступен — проверяем резервный вход администратора
        const offlineAdm = verifyOfflineAdminCredentials(cleanLogin, cleanPass);
        if (offlineAdm) {
          setAdminSession({ login: offlineAdm.login, pass: sendPass, name: offlineAdm.name, role: offlineAdm.role });
          setSyncState('error', err.message);
          return { isAdmin: true, staff: offlineAdm };
        }
        throw new Error('Нет связи с сервером для проверки логина. Повторите чуть позже.');
      }
    }

    // Локальный режим
    const adm = verifyOfflineAdminCredentials(cleanLogin, cleanPass);
    if (adm) {
      setAdminSession({ login: adm.login, pass: sendPass, name: adm.name, role: adm.role });
      return { isAdmin: true, staff: adm };
    }
    const users = readLocal(KEYS.localUsers, []);
    const found = users.find(u => u.login.toLowerCase() === cleanLogin.toLowerCase() && u.password === cleanPass);
    if (!found) {
      throw new Error('Неверный логин или пароль. Если вы ещё не регистрировались — перейдите на вкладку «Регистрация».');
    }
    const { password: _, ...safeUser } = found;
    setCurrentUser(safeUser);
    return safeUser;
  }

  async function updateUserProfile(patch) {
    const cur = getCurrentUser();
    if (!cur) throw new Error('Сначала выполните вход в аккаунт.');
    const updated = Object.assign({}, cur, {
      fio: String(patch.fio ?? cur.fio).trim(),
      company: String(patch.company ?? cur.company).trim(),
      phone: String(patch.phone ?? cur.phone).trim(),
      email: String(patch.email ?? cur.email ?? '').trim(),
      requisites: String(patch.requisites ?? cur.requisites ?? '').trim()
    });
    setCurrentUser(updated);

    if (getGasUrl()) {
      return await sendOrQueue({
        action: 'updateUserProfile',
        payload: { login: cur.login, user: updated },
        label: `Обновление профиля (${cur.login})`
      });
    }

    const users = readLocal(KEYS.localUsers, []);
    const idx = users.findIndex(u => u.login.toLowerCase() === cur.login.toLowerCase());
    if (idx >= 0) {
      users[idx] = Object.assign({}, users[idx], updated);
      writeLocal(KEYS.localUsers, users);
    }
    return { synced: false, local: true };
  }

  async function getMyRequests() {
    const cur = getCurrentUser();
    if (!cur) return [];
    if (getGasUrl()) {
      try {
        const res = await callGas('POST', 'getMyRequests', { login: cur.login });
        return res.items || [];
      } catch {
        return memCache.requests.filter(r => String(r.login || '').toLowerCase() === cur.login.toLowerCase());
      }
    }
    return readLocal(KEYS.localRequests, []).filter(r => String(r.login || '').toLowerCase() === cur.login.toLowerCase());
  }

  function logoutUser() {
    setCurrentUser(null);
  }

  async function getUsers() {
    if (getGasUrl()) return memCache.users || [];
    return readLocal(KEYS.localUsers, []).map(({ password, ...rest }) => rest);
  }

  async function deleteUser(id) {
    memCache.users = (memCache.users || []).filter(u => u.id !== id);
    if (!getGasUrl()) {
      const list = readLocal(KEYS.localUsers, []).filter(u => u.id !== id);
      writeLocal(KEYS.localUsers, list);
      return { synced: false, local: true };
    }
    saveAdminCache();
    return await sendOrQueue({
      action: 'deleteUser',
      payload: { id },
      label: 'Удаление абонента',
      requiresAdmin: true
    });
  }

  // ===================== ДОСТУП СОТРУДНИКОВ (Access) =====================

  async function getAccessList() {
    const raw = getGasUrl()
      ? (memCache.accessList || [])
      : [
          { login: 'marysitacher', name: 'Администратор', role: 'admin', note: 'Главный администратор' },
          ...(isConfigurator() ? [{ login: '357357357', name: 'Настройщик', role: 'configurator', note: 'Технический настройщик сайта (URL, токен, полный доступ)' }] : []),
          ...readLocal(KEYS.localStaff, []).map(({ password, ...rest }) => rest)
        ];
    return raw
      .map(s => isConfiguratorLogin(s.login) ? Object.assign({}, s, { role: 'configurator' }) : s)
      .filter(s => isConfigurator() || (s.role !== 'configurator' && !isConfiguratorLogin(s.login)));
  }

  async function saveStaff(staffObj) {
    const reqRole = String(staffObj.role || 'staff').toLowerCase();
    const role = (reqRole === 'configurator' && isConfigurator())
      ? 'configurator'
      : (reqRole === 'admin' ? 'admin' : 'staff');
    const clean = {
      login: String(staffObj.login || '').trim(),
      password: String(staffObj.password || '').trim(),
      name: String(staffObj.name || '').trim() || String(staffObj.login || '').trim(),
      role,
      note: String(staffObj.note || '').trim()
    };
    if (!clean.login) throw new Error('Укажите логин сотрудника.');
    if (!isConfigurator() && isConfiguratorLogin(clean.login)) {
      throw new Error('Недостаточно прав для изменения этой учётной записи.');
    }

    if (!getGasUrl()) {
      const list = readLocal(KEYS.localStaff, []);
      const idx = list.findIndex(x => x.login.toLowerCase() === clean.login.toLowerCase());
      if (idx >= 0) {
        list[idx] = Object.assign({}, list[idx], clean, { password: clean.password || list[idx].password });
      } else {
        if (!clean.password) throw new Error('Укажите пароль для нового сотрудника.');
        list.push(clean);
      }
      writeLocal(KEYS.localStaff, list);
      return { synced: false, local: true };
    }

    const out = await sendOrQueue({
      action: 'saveStaff',
      payload: { staff: clean },
      label: `Сохранение доступа (${clean.login})`,
      requiresAdmin: true
    });
    if (out.res && Array.isArray(out.res.accessList)) {
      memCache.accessList = out.res.accessList;
      saveAdminCache();
    }
    return out;
  }

  async function deleteStaff(login) {
    if (!isConfigurator() && isConfiguratorLogin(login)) {
      throw new Error('Недостаточно прав для удаления этой учётной записи.');
    }
    if (!getGasUrl()) {
      const list = readLocal(KEYS.localStaff, []).filter(x => x.login.toLowerCase() !== String(login).toLowerCase());
      writeLocal(KEYS.localStaff, list);
      return { synced: false, local: true };
    }
    const out = await sendOrQueue({
      action: 'deleteStaff',
      payload: { login },
      label: `Удаление доступа (${login})`,
      requiresAdmin: true
    });
    if (out.res && Array.isArray(out.res.accessList)) {
      memCache.accessList = out.res.accessList;
      saveAdminCache();
    }
    return out;
  }

  // ===================== ЗАЯВКИ =====================

  async function getRequests() {
    if (getGasUrl()) return memCache.requests || [];
    return readLocal(KEYS.localRequests, []);
  }

  async function addRequest({ message, configSummary = '' }) {
    const user = getCurrentUser();
    if (!user) throw new Error('Для отправки заявки необходимо войти или зарегистрироваться.');
    if (!String(message || '').trim()) throw new Error('Опишите вашу задачу.');

    const item = {
      id: uid('req'),
      login: user.login,
      fio: user.fio,
      company: user.company,
      phone: user.phone,
      email: user.email || '',
      requisites: user.requisites || '',
      message: String(message).trim(),
      configSummary: String(configSummary || '').trim(),
      status: 'Новая',
      adminNote: '',
      createdAt: formatNow()
    };

    memCache.requests = [item, ...(memCache.requests || [])];

    if (!getGasUrl()) {
      const list = readLocal(KEYS.localRequests, []);
      list.unshift(item);
      writeLocal(KEYS.localRequests, list);
      return Object.assign({ item }, { synced: false, local: true });
    }

    saveAdminCache();
    const out = await sendOrQueue({
      action: 'addRequest',
      payload: { item },
      label: `Заявка от ${user.fio}`
    });
    return Object.assign({ item }, out);
  }

  async function updateRequest(item) {
    const idx = (memCache.requests || []).findIndex(r => r.id === item.id);
    if (idx >= 0) memCache.requests[idx] = item;

    if (!getGasUrl()) {
      const list = readLocal(KEYS.localRequests, []);
      const i = list.findIndex(r => r.id === item.id);
      if (i >= 0) list[i] = item;
      writeLocal(KEYS.localRequests, list);
      return { item, synced: false, local: true };
    }
    saveAdminCache();
    return await sendOrQueue({
      action: 'updateRequest',
      payload: { item },
      label: `Обновление заявки (${item.fio || item.id})`,
      requiresAdmin: true
    });
  }

  async function deleteRequest(id) {
    memCache.requests = (memCache.requests || []).filter(r => r.id !== id);
    if (!getGasUrl()) {
      const list = readLocal(KEYS.localRequests, []).filter(r => r.id !== id);
      writeLocal(KEYS.localRequests, list);
      return { synced: false, local: true };
    }
    saveAdminCache();
    return await sendOrQueue({
      action: 'deleteRequest',
      payload: { id },
      label: 'Удаление заявки',
      requiresAdmin: true
    });
  }

  // ===================== ОТЗЫВЫ И ОТВЕТЫ АДМИНИСТРАТОРА =====================

  async function getReviews(includeHidden = false) {
    const list = getGasUrl() ? (memCache.reviews || []) : readLocal(KEYS.localReviews, DEFAULT_REVIEWS);
    return includeHidden ? list : list.filter(r => r.published !== false && r.published !== 'false');
  }

  async function addReview({ rating, text }) {
    const user = getCurrentUser();
    if (!user) throw new Error('Для публикации отзыва необходимо войти или зарегистрироваться.');
    if (!String(text || '').trim()) throw new Error('Напишите текст отзыва.');

    const item = {
      id: uid('rev'),
      login: user.login,
      fio: user.fio,
      company: user.company,
      phone: user.phone,
      rating: Math.max(1, Math.min(5, Number(rating) || 5)),
      text: String(text).trim(),
      createdAt: formatNow(),
      published: true,
      adminReply: '',
      adminReplyAuthor: '',
      adminReplyAt: ''
    };

    memCache.reviews = [item, ...(memCache.reviews || [])];

    if (!getGasUrl()) {
      const list = readLocal(KEYS.localReviews, DEFAULT_REVIEWS);
      list.unshift(item);
      writeLocal(KEYS.localReviews, list);
      return { item, synced: false, local: true };
    }

    savePublicCache();
    saveAdminCache();
    const out = await sendOrQueue({
      action: 'addReview',
      payload: { item },
      label: `Отзыв от ${user.fio}`
    });
    return Object.assign({ item }, out);
  }

  async function updateReview(item) {
    const idx = (memCache.reviews || []).findIndex(r => r.id === item.id);
    if (idx >= 0) memCache.reviews[idx] = item;
    else memCache.reviews.unshift(item);

    if (!getGasUrl()) {
      const list = readLocal(KEYS.localReviews, DEFAULT_REVIEWS);
      const i = list.findIndex(r => r.id === item.id);
      if (i >= 0) list[i] = item;
      else list.unshift(item);
      writeLocal(KEYS.localReviews, list);
      return { item, synced: false, local: true };
    }
    savePublicCache();
    saveAdminCache();
    return await sendOrQueue({
      action: 'updateReview',
      payload: { item },
      label: `Модерация / ответ на отзыв (${item.fio || item.id})`,
      requiresAdmin: true
    });
  }

  async function deleteReview(id) {
    memCache.reviews = (memCache.reviews || []).filter(r => r.id !== id);
    if (!getGasUrl()) {
      const list = readLocal(KEYS.localReviews, DEFAULT_REVIEWS).filter(r => r.id !== id);
      writeLocal(KEYS.localReviews, list);
      return { synced: false, local: true };
    }
    savePublicCache();
    saveAdminCache();
    return await sendOrQueue({
      action: 'deleteReview',
      payload: { id },
      label: 'Удаление отзыва',
      requiresAdmin: true
    });
  }

  // ===================== ТОЧКИ 3D-КАРТЫ =====================

  async function getMapPoints() {
    if (getGasUrl()) {
      return memCache.mapPoints && memCache.mapPoints.length ? memCache.mapPoints : DEFAULT_MAP_POINTS;
    }
    return readLocal(KEYS.localMapPoints, DEFAULT_MAP_POINTS);
  }

  async function saveMapPoint(point) {
    const clean = {
      id: point.id || uid('pt'),
      type: point.type === 'supplier' ? 'supplier' : 'work',
      title: String(point.title || '').trim(),
      location: String(point.location || '').trim(),
      lat: Number(point.lat),
      lon: Number(point.lon),
      year: String(point.year || '').trim(),
      description: String(point.description || '').trim()
    };
    if (!clean.title || Number.isNaN(clean.lat) || Number.isNaN(clean.lon)) {
      throw new Error('Укажите название и корректные координаты (широта и долгота).');
    }

    const idx = (memCache.mapPoints || []).findIndex(p => p.id === clean.id);
    if (idx >= 0) memCache.mapPoints[idx] = clean;
    else memCache.mapPoints.unshift(clean);

    if (!getGasUrl()) {
      const list = readLocal(KEYS.localMapPoints, DEFAULT_MAP_POINTS);
      const i = list.findIndex(p => p.id === clean.id);
      if (i >= 0) list[i] = clean;
      else list.unshift(clean);
      writeLocal(KEYS.localMapPoints, list);
      return { item: clean, synced: false, local: true };
    }

    savePublicCache();
    const out = await sendOrQueue({
      action: 'saveMapPoint',
      payload: { item: clean },
      label: `Точка на карте (${clean.title})`,
      requiresAdmin: true
    });
    return Object.assign({ item: clean }, out);
  }

  async function deleteMapPoint(id) {
    memCache.mapPoints = (memCache.mapPoints || []).filter(p => p.id !== id);
    if (!getGasUrl()) {
      const list = readLocal(KEYS.localMapPoints, DEFAULT_MAP_POINTS).filter(p => p.id !== id);
      writeLocal(KEYS.localMapPoints, list);
      return { synced: false, local: true };
    }
    savePublicCache();
    return await sendOrQueue({
      action: 'deleteMapPoint',
      payload: { id },
      label: 'Удаление точки на карте',
      requiresAdmin: true
    });
  }

  // ===================== UI ИНДИКАТОРЫ СВЯЗИ И БУФЕРА (как в AVR) =====================

  function ensureSyncDom(needModal = false) {
    // Для обычных посетителей не создаём лишние DOM-узлы индикатора и модалки буфера
    if (!isAdminAuthenticated() && !needModal) return;

    // 1. Встраиваем индикатор связи и чип буфера в шапку сайта (видны ТОЛЬКО после входа администратора / настройщика)
    const actions = document.querySelector('.header-actions');
    if (actions && !document.getElementById('ksSyncGroup')) {
      const group = document.createElement('div');
      group.id = 'ksSyncGroup';
      group.className = 'ks-sync-group';
      group.hidden = !isAdminAuthenticated();
      group.innerHTML = `
        <button type="button" class="ks-sync-chip ks-qchip" id="ksQueueChip" data-state="wait" hidden title="Записи в локальном буфере отправки">
          <span class="dot"></span>
          <span id="ksQueueText">Буфер: 0</span>
        </button>
        <button type="button" class="ks-sync-chip" id="ksSyncChip" data-state="loading" title="Состояние связи с сервером">
          <span class="dot"></span>
          <span id="ksSyncText">Связь…</span>
        </button>
      `;
      actions.insertBefore(group, actions.firstChild);

      document.getElementById('ksSyncChip').addEventListener('click', () => {
        if (!getGasUrl()) {
          showToast('Сервер ещё не подключён — сайт работает в локальном режиме.');
          return;
        }
        syncNow(false, true);
        if (queue.length) qRetryAll();
      });

      document.getElementById('ksQueueChip').addEventListener('click', openQueueModal);
    }

    // 2. Модальное окно просмотра и управления буфером отправки (создаётся по требованию)
    if (needModal && !document.getElementById('ksQueueModal')) {
      const wrap = document.createElement('div');
      wrap.innerHTML = `
        <div class="modal-backdrop" id="ksQueueModal" role="dialog" aria-modal="true" aria-labelledby="ksQueueModalTitle">
          <div class="modal">
            <button type="button" class="modal-close" id="closeKsQueueModal" aria-label="Закрыть">×</button>
            <h3 id="ksQueueModalTitle">Буфер обмена с сервером</h3>
            <p style="font-size:0.88rem;color:var(--text-muted);margin-top:4px;">
              Если сервер временно недоступен, все заявки, отзывы и правки надёжно хранятся здесь (в памяти браузера) и отправляются автоматически при появлении связи.
            </p>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;">
              <button type="button" class="btn btn-primary btn-sm" id="ksQueueRetryAllBtn">Отправить всё сейчас</button>
              <button type="button" class="btn btn-outline btn-sm" id="ksQueueSyncBtn">Проверить связь</button>
            </div>
            <div class="ks-q-list" id="ksQueueModalList"></div>
          </div>
        </div>
      `;
      document.body.appendChild(wrap.firstElementChild);
      const modal = document.getElementById('ksQueueModal');
      document.getElementById('closeKsQueueModal').addEventListener('click', () => modal.classList.remove('open'));
      modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('open'); });
      document.getElementById('ksQueueRetryAllBtn').addEventListener('click', qRetryAll);
      document.getElementById('ksQueueSyncBtn').addEventListener('click', () => syncNow(false, true));
    }
  }

  function openQueueModal() {
    ensureSyncDom(true);
    renderQueueModal();
    document.getElementById('ksQueueModal').classList.add('open');
  }

  function renderQueueModal() {
    const listEl = document.getElementById('ksQueueModalList');
    if (!listEl) return;
    if (!queue.length) {
      listEl.innerHTML = '<div class="alert alert-success show">Буфер пуст — все данные успешно переданы на сервер.</div>';
      return;
    }
    listEl.innerHTML = queue.map(op => {
      const isBad = op.status === 'error' || op.status === 'rejected';
      let sub = '';
      if (op.status === 'sending') sub = 'Отправляется на сервер…';
      else if (op.status === 'wait') {
        const sec = Math.max(1, Math.ceil((op.retryAt - Date.now()) / 1000));
        sub = `${op.lastError || 'Ожидание связи.'} Автоповтор через ${sec} с (попытка ${op.attempts} из ${RETRY_DELAYS.length}).`;
      } else if (op.status === 'error') {
        sub = `${op.lastError || 'Нет связи.'} Автоповторы завершены — запись сохранёна в памяти браузера, нажмите «Повторить».`;
      } else if (op.status === 'rejected') {
        sub = `Сервер отклонил запись: ${op.lastError || 'ошибка данных'}.`;
      } else {
        sub = op.requiresAdmin && !isAdminAuthenticated()
          ? 'Ожидает входа администратора.'
          : 'Ожидает своей очереди отправки.';
      }
      return `
        <div class="ks-q-item ${isBad ? 'is-err' : ''}">
          <div class="ks-q-head">
            <span>${escapeHtml(op.label)}</span>
            <span style="font-size:0.76rem;color:var(--text-muted);">${hm(op.at)}</span>
          </div>
          <div class="ks-q-sub">${escapeHtml(sub)}</div>
          <div class="ks-q-actions">
            ${op.status !== 'sending' ? `<button type="button" class="btn btn-primary btn-sm" data-q-retry="${escapeHtml(op.opId)}">Отправить сейчас</button>` : ''}
            ${op.status !== 'sending' ? `<button type="button" class="btn btn-outline btn-sm" data-q-del="${escapeHtml(op.opId)}">Удалить</button>` : ''}
          </div>
        </div>
      `;
    }).join('');

    listEl.querySelectorAll('[data-q-retry]').forEach(btn => {
      btn.addEventListener('click', () => qRetryOne(btn.getAttribute('data-q-retry')));
    });
    listEl.querySelectorAll('[data-q-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (confirm('Удалить эту неотправленную запись из буфера?')) {
          qDrop(btn.getAttribute('data-q-del'));
        }
      });
    });
  }

  function renderSyncWidgets() {
    if (isAdminAuthenticated() && !document.getElementById('ksSyncGroup')) {
      ensureSyncDom(false);
    }
    const syncGroup = document.getElementById('ksSyncGroup');
    if (syncGroup) {
      syncGroup.hidden = !isAdminAuthenticated();
    }

    const syncChip = document.getElementById('ksSyncChip');
    const syncText = document.getElementById('ksSyncText');
    if (syncChip && syncText) {
      syncChip.dataset.state = syncState;
      const labels = {
        live: `Связь · ${hm(lastSyncAt || Date.now())}`,
        loading: 'Связь…',
        cached: `Кэш ${hm(cacheAt || Date.now())}`,
        local: 'Локально',
        error: 'Нет связи'
      };
      const tips = {
        live: `Сервер на связи. Обновлено в ${hm(lastSyncAt || Date.now())}. Нажмите, чтобы обновить.`,
        loading: 'Синхронизация с сервером…',
        cached: `Показаны кэшированные данные от ${hm(cacheAt || Date.now())}, идёт обновление…`,
        local: 'Сервер не подключён — данные сохраняются только в этом браузере.',
        error: `${lastSyncError || 'Нет связи с сервером.'} Нажмите, чтобы повторить.`
      };
      syncText.textContent = labels[syncState] || 'Связь';
      syncChip.title = tips[syncState] || '';
    }

    const qChip = document.getElementById('ksQueueChip');
    const qText = document.getElementById('ksQueueText');
    if (qChip && qText) {
      if (!queue.length) {
        qChip.hidden = true;
      } else {
        const bad = queue.filter(x => x.status === 'error' || x.status === 'rejected').length;
        const sending = queue.some(x => x.status === 'sending');
        const st = bad ? 'error' : sending ? 'sending' : 'wait';
        qChip.hidden = false;
        qChip.dataset.state = st;
        qText.textContent = st === 'error'
          ? `Буфер (!): ${bad}`
          : st === 'sending'
            ? `Отправка: ${queue.length}`
            : `В буфере: ${queue.length}`;
        qChip.title = 'Нажмите, чтобы открыть буфер неотправленных записей';
      }
    }
  }

  // ===================== НАВИГАЦИЯ И ОКНО АВТОРИЗАЦИИ / КАБИНЕТА =====================

  function initNavigation() {
    const toggle = document.getElementById('menuToggle');
    const nav = document.getElementById('mainNav');
    if (toggle && nav) {
      toggle.addEventListener('click', () => nav.classList.toggle('open'));
      nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => nav.classList.remove('open')));
    }
    ensureSyncDom();
    renderSyncWidgets();
    applyCompanySettings(memCache.settings);
    updateAdminHeaderLink();
  }

  function updateAdminHeaderLink() {
    const actions = document.querySelector('.header-actions');
    if (!actions || /admin\.html/i.test(window.location.pathname)) return;
    let btn = document.getElementById('headerAdminShortcut');
    if (isAdminAuthenticated()) {
      if (!btn) {
        btn = document.createElement('a');
        btn.id = 'headerAdminShortcut';
        btn.href = 'admin.html';
        btn.className = 'btn btn-primary btn-sm';
        btn.textContent = 'Админ-панель';
        const authBtn = document.getElementById('headerAuthBtn');
        actions.insertBefore(btn, authBtn || actions.firstChild);
      }
    } else if (btn) {
      btn.remove();
    }
  }

  function ensureAuthModalDom() {
    if (!document.getElementById('authModal')) {
      const wrapper = document.createElement('div');
      wrapper.innerHTML = `
        <div class="modal-backdrop" id="authModal" role="dialog" aria-modal="true" aria-labelledby="authModalTitle">
          <div class="modal">
            <button type="button" class="modal-close" id="closeAuthModal" aria-label="Закрыть">×</button>
            <h3 id="authModalTitle">Личный кабинет</h3>
            <p style="font-size:0.88rem;color:var(--text-muted);margin-top:4px;">
              Войдите как клиент (логин и пароль сохраняются на сервере) или под учётной записью администратора.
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
              <button type="submit" class="btn btn-primary" id="loginSubmitBtn">Войти</button>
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
              <div class="form-row">
                <div class="field">
                  <label for="regCompany">4. Компания *</label>
                  <input type="text" id="regCompany" required placeholder="ООО «АвтоТранс»" />
                </div>
                <div class="field">
                  <label for="regPhone">5. Телефон *</label>
                  <input type="tel" id="regPhone" required placeholder="+7 (999) 123-45-67" />
                </div>
              </div>
              <div class="field">
                <label for="regEmail">6. Электронная почта (по желанию)</label>
                <input type="email" id="regEmail" placeholder="client@company.ru" />
              </div>
              <div class="field">
                <label for="regRequisites">7. Реквизиты компании / ИНН (по желанию)</label>
                <textarea id="regRequisites" rows="2" placeholder="ИНН, КПП, адрес или комментарий для счёта/договора..."></textarea>
              </div>
              <button type="submit" class="btn btn-accent" id="regSubmitBtn">Зарегистрироваться и войти</button>
            </form>
            <div class="alert" id="authAlert" style="margin-top:12px;"></div>
          </div>
        </div>
      `;
      document.body.appendChild(wrapper.firstElementChild);
    }

    if (!document.getElementById('profileModal')) {
      const pWrap = document.createElement('div');
      pWrap.innerHTML = `
        <div class="modal-backdrop" id="profileModal" role="dialog" aria-modal="true" aria-labelledby="profileModalTitle">
          <div class="modal">
            <button type="button" class="modal-close" id="closeProfileModal" aria-label="Закрыть">×</button>
            <h3 id="profileModalTitle">Кабинет клиента</h3>
            <p id="profileLoginSub" style="font-size:0.86rem;color:var(--text-muted);margin-top:4px;"></p>
            <form id="profileForm" style="display:grid;gap:10px;margin-top:14px;">
              <div class="field"><label for="profFio">ФИО *</label><input type="text" id="profFio" required /></div>
              <div class="form-row">
                <div class="field"><label for="profCompany">Компания *</label><input type="text" id="profCompany" required /></div>
                <div class="field"><label for="profPhone">Телефон *</label><input type="tel" id="profPhone" required /></div>
              </div>
              <div class="field"><label for="profEmail">Email</label><input type="email" id="profEmail" /></div>
              <div class="field"><label for="profRequisites">Ваши реквизиты (ИНН / КПП / адрес)</label><textarea id="profRequisites" rows="2"></textarea></div>
              <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:4px;">
                <button type="submit" class="btn btn-primary btn-sm">Сохранить данные</button>
                <button type="button" class="btn btn-danger btn-sm" id="profileLogoutBtn">Выйти из аккаунта</button>
              </div>
              <div class="alert" id="profileAlert"></div>
            </form>
            <div style="margin-top:18px;border-top:1px solid var(--border);padding-top:14px;">
              <h4 style="font-size:0.95rem;margin-bottom:8px;">Мои заявки</h4>
              <div id="profileMyRequests" style="display:grid;gap:8px;font-size:0.86rem;"></div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(pWrap.firstElementChild);
    }
  }

  let authDomBound = false;

  function bindAuthModalsOnce() {
    if (authDomBound) return;
    authDomBound = true;
    ensureAuthModalDom();

    const authModal = document.getElementById('authModal');
    const profileModal = document.getElementById('profileModal');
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

    modalTabs.forEach(t => t.addEventListener('click', () => switchTab(t.dataset.tab)));
    closeAuthModal.addEventListener('click', () => authModal.classList.remove('open'));
    authModal.addEventListener('click', e => { if (e.target === authModal) authModal.classList.remove('open'); });
    document.getElementById('closeProfileModal').addEventListener('click', () => profileModal.classList.remove('open'));
    profileModal.addEventListener('click', e => { if (e.target === profileModal) profileModal.classList.remove('open'); });

    document.getElementById('profileLogoutBtn').addEventListener('click', () => {
      logoutUser();
      profileModal.classList.remove('open');
      showToast('Вы вышли из аккаунта клиента.');
    });

    document.getElementById('profileForm').addEventListener('submit', async e => {
      e.preventDefault();
      const alertEl = document.getElementById('profileAlert');
      try {
        const res = await updateUserProfile({
          fio: document.getElementById('profFio').value,
          company: document.getElementById('profCompany').value,
          phone: document.getElementById('profPhone').value,
          email: document.getElementById('profEmail').value,
          requisites: document.getElementById('profRequisites').value
        });
        alertEl.className = `alert ${res.queued ? 'alert-warn' : 'alert-success'} show`;
        alertEl.textContent = res.queued
          ? 'Данные сохранены в буфере и отправятся на сервер при восстановлении связи.'
          : 'Ваши данные и реквизиты обновлены!';
      } catch (err) {
        alertEl.className = 'alert alert-error show';
        alertEl.textContent = err.message;
      }
    });

    window.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        authModal.classList.remove('open');
        profileModal.classList.remove('open');
        const qm = document.getElementById('ksQueueModal');
        if (qm) qm.classList.remove('open');
      }
    });

    loginForm.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = document.getElementById('loginSubmitBtn');
      btn.disabled = true;
      btn.textContent = 'Проверка…';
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
        showToast('Вход выполнен успешно!');
      } catch (err) {
        showAuthAlert('error', err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Войти';
      }
    });

    registerForm.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = document.getElementById('regSubmitBtn');
      btn.disabled = true;
      btn.textContent = 'Сохранение…';
      try {
        const res = await registerUser({
          login: document.getElementById('regLogin').value,
          password: document.getElementById('regPassword').value,
          fio: document.getElementById('regFio').value,
          company: document.getElementById('regCompany').value,
          phone: document.getElementById('regPhone').value,
          email: document.getElementById('regEmail').value,
          requisites: document.getElementById('regRequisites').value
        });
        authModal.classList.remove('open');
        registerForm.reset();
        showToast(res.queued
          ? 'Регистрация сохранена в буфер — отправится на сервер, как только появится связь.'
          : 'Регистрация выполнена! Ваши данные сохранены.');
      } catch (err) {
        showAuthAlert('error', err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Зарегистрироваться и войти';
      }
    });

    bindAuthModalsOnce.switchTab = switchTab;
  }

  function initAuthUI() {
    function openAuthModal(tab = 'login') {
      bindAuthModalsOnce();
      const authModal = document.getElementById('authModal');
      const authAlert = document.getElementById('authAlert');
      authAlert.className = 'alert';
      bindAuthModalsOnce.switchTab(tab);
      authModal.classList.add('open');
      const firstInput = tab === 'login'
        ? document.getElementById('loginUsername')
        : document.getElementById('regLogin');
      if (firstInput) setTimeout(() => firstInput.focus(), 40);
    }

    async function openProfileModal() {
      const user = getCurrentUser();
      if (!user) { openAuthModal('login'); return; }
      bindAuthModalsOnce();
      const profileModal = document.getElementById('profileModal');
      document.getElementById('profileLoginSub').textContent = `Логин: ${user.login}`;
      document.getElementById('profFio').value = user.fio || '';
      document.getElementById('profCompany').value = user.company || '';
      document.getElementById('profPhone').value = user.phone || '';
      document.getElementById('profEmail').value = user.email || '';
      document.getElementById('profRequisites').value = user.requisites || '';
      document.getElementById('profileAlert').className = 'alert';
      profileModal.classList.add('open');

      const box = document.getElementById('profileMyRequests');
      box.innerHTML = '<span style="color:var(--text-muted);">Загрузка ваших заявок…</span>';
      const mine = await getMyRequests();
      if (!mine.length) {
        box.innerHTML = '<span style="color:var(--text-muted);">Вы ещё не отправляли заявок.</span>';
      } else {
        box.innerHTML = mine.map(r => `
          <div style="border:1px solid var(--border);border-radius:10px;padding:10px 12px;background:#f8fafc;">
            <div style="display:flex;justify-content:space-between;gap:8px;margin-bottom:4px;">
              <strong>${escapeHtml(r.createdAt || '')}</strong>
              <span class="pill-status pill-blue">${escapeHtml(r.status || 'Новая')}</span>
            </div>
            <div>${escapeHtml(r.message || '')}</div>
          </div>
        `).join('');
      }
    }

    const headerAuthBtn = document.getElementById('headerAuthBtn');
    if (headerAuthBtn) {
      const updateHeaderBtn = () => {
        const user = getCurrentUser();
        headerAuthBtn.textContent = user ? `${user.login} (Кабинет)` : 'Войти / Регистрация';
      };
      headerAuthBtn.addEventListener('click', () => {
        if (getCurrentUser()) openProfileModal();
        else openAuthModal('login');
      });
      window.addEventListener('ks:auth-changed', updateHeaderBtn);
      updateHeaderBtn();
    }

    window.openAuthModal = openAuthModal;
    window.openProfileModal = openProfileModal;
    return { openAuthModal, openProfileModal };
  }

  // ===================== АВТОЗАПУСК И ФОНОВАЯ СИНХРОНИЗАЦИЯ =====================

  loadCachesFromDisk();

  window.addEventListener('online', () => {
    queue.forEach(op => {
      if (op.status === 'wait' || op.status === 'error') {
        op.status = 'pending';
        op.attempts = 0;
        qdb.put(op);
      }
    });
    renderSyncWidgets();
    qRun();
    syncNow(true);
  });

  window.addEventListener('ks:admin-changed', () => {
    updateAdminHeaderLink();
    renderSyncWidgets();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && getGasUrl()) {
      if (Date.now() - lastSyncAt > 60000) syncNow(true);
      if (queue.length) qRun();
    }
  });

  setInterval(() => {
    if (document.visibilityState === 'visible' && getGasUrl() && Date.now() - lastSyncAt >= getRefreshMs()) {
      syncNow(true);
    }
  }, 30000);

  // Запускаем чтение очереди и фоновую синхронизацию после первой отрисовки страницы, чтобы не задерживать рендер
  function scheduleStartupSync() {
    const run = () => {
      qInit();
      syncNow(true);
    };
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(run, { timeout: 350 });
    } else {
      setTimeout(run, 40);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleStartupSync);
  } else {
    scheduleStartupSync();
  }

  return {
    DEFAULT_SETTINGS,
    getGasUrl,
    getApiToken,
    isUsingLocalOverride,
    setGasConfigOverride,
    clearGasConfigOverride,
    getSyncStatus,
    syncNow,
    pingGas,
    openQueueModal,
    qRetryAll,
    showToast,
    formatNow,
    getCurrentUser,
    registerUser,
    loginUser,
    updateUserProfile,
    getMyRequests,
    logoutUser,
    loginAdmin,
    getAdminSession,
    isAdminAuthenticated,
    isConfigurator,
    logoutAdmin,
    getSettings,
    saveSettings,
    applyCompanySettings,
    getUsers,
    deleteUser,
    getAccessList,
    saveStaff,
    deleteStaff,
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