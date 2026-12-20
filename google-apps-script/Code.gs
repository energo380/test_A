/**
 * Google Apps Script backend для сайта ООО «Комплексные сети» (версия 2.0)
 *
 * Возможности:
 *  • Функция setup() автоматически создаёт и оформляет все листы таблицы:
 *      - Settings  (реквизиты, телефоны, почта, адреса и банковские данные компании)
 *      - Access    (учётные записи администраторов и сотрудников + API-токен в ячейке G2)
 *      - Users     (зарегистрированные клиенты: логин, пароль, ФИО, компания, телефон, email, реквизиты)
 *      - Requests  (заявки с сайта: дата, контакты, сообщение, конфигурация, статус, заметка админа)
 *      - Reviews   (отзывы посетителей + официальные ответы администратора/сотрудника)
 *      - MapPoints (точки 3D-карты выполненных работ и поставщиков)
 *  • Защита доступа токеном (API_TOKEN хранится в отдельном файле config.js на сайте).
 *  • Проверка прав администратора / сотрудника на стороне сервера по листу «Access».
 *  • Блокировки LockService при одновременной записи.
 *  • Защита от дублей (идемпотентность по id) для офлайн-очереди/буфера сайта:
 *    если ответ потерялся при обрыве связи и браузер отправил запись повторно, дубля не будет.
 *  • Безопасное экранирование формул (номера телефонов +7... не ломаются).
 *
 * Быстрая установка:
 *  1. Откройте Google Таблицу (или script.google.com → Новый проект).
 *  2. В таблице откройте: Расширения → Apps Script.
 *  3. Удалите шаблонный код, вставьте весь этот файл и сохраните (Ctrl+S).
 *  4. Выберите сверху функцию setup и нажмите «Выполнить» (подтвердите разрешения).
 *  5. Откройте журнал выполнения: скопируйте сгенерированный API_TOKEN.
 *  6. Нажмите: Начать развертывание → Новое развертывание → Веб-приложение
 *     (Запуск от имени: Меня; Доступ: Все) → скопируйте адрес /exec.
 *  7. Вставьте SCRIPT_URL и API_TOKEN в файл config.js в репозитории GitHub.
 */

const API_VERSION = 2;
const SPREADSHEET_NAME = 'Комплексные сети — База сайта';

const SHEETS = {
  Settings: ['key', 'label', 'value'],
  Access: ['login', 'password', 'name', 'role', 'note'],
  Users: ['id', 'login', 'password', 'fio', 'company', 'phone', 'email', 'requisites', 'createdAt'],
  Requests: ['id', 'createdAt', 'login', 'fio', 'company', 'phone', 'email', 'requisites', 'message', 'configSummary', 'status', 'adminNote'],
  Reviews: ['id', 'createdAt', 'login', 'fio', 'company', 'phone', 'rating', 'text', 'published', 'adminReply', 'adminReplyAuthor', 'adminReplyAt'],
  MapPoints: ['id', 'type', 'title', 'location', 'lat', 'lon', 'year', 'description']
};

const DEFAULT_SETTINGS_ROWS = [
  ['companyName', 'Название компании', 'ООО «Комплексные сети»'],
  ['companyTagline', 'Подзаголовок в шапке', 'Водоподготовка и оборудование'],
  ['phone', 'Основной телефон', '+7 (000) 000-00-00'],
  ['phone2', 'Дополнительный телефон', ''],
  ['email', 'Электронная почта', 'info@kompleksnye-seti.ru'],
  ['workHours', 'Режим работы', 'Пн–Пт: 09:00 – 18:00'],
  ['address', 'Фактический адрес', ''],
  ['legalAddress', 'Юридический адрес', ''],
  ['inn', 'ИНН', ''],
  ['kpp', 'КПП', ''],
  ['ogrn', 'ОГРН', ''],
  ['bankName', 'Наименование банка', ''],
  ['bik', 'БИК', ''],
  ['rs', 'Расчётный счёт (р/с)', ''],
  ['ks', 'Корреспондентский счёт (к/с)', ''],
  ['director', 'Руководитель / контактное лицо', ''],
  ['whatsapp', 'WhatsApp (телефон или ссылка)', ''],
  ['telegram', 'Telegram (@username или ссылка)', ''],
  ['footerText', 'Текст в подвале сайта', '© 2026 ООО «Комплексные сети». Водоподготовка, технологическое оборудование, очистка стоков и автоматизация.']
];

const DEFAULT_ACCESS_ROWS = [
  ['marysitacher', 'Marina77', 'Администратор', 'admin', 'Главный администратор сайта (полный доступ)']
];

const DEFAULT_REVIEWS = [
  {
    id: 'rev-1',
    createdAt: '2026-10-14 11:20',
    login: 'avtopark_sib',
    fio: 'Соколов Алексей Викторович',
    company: 'ООО «СибТрансЛогистик»',
    phone: '+7 (913) 000-11-22',
    rating: 5,
    text: 'Установили двухпостовую грузовую мойку и систему оборотного водоснабжения. Расход водопроводной воды снизился почти в 4 раза, инспекция по стокам прошла без замечаний.',
    published: true,
    adminReply: 'Алексей Викторович, благодарим за отзыв! Всегда рады сопровождать ваш моечный комплекс.',
    adminReplyAuthor: 'ООО «Комплексные сети»',
    adminReplyAt: '2026-10-14 14:05'
  },
  {
    id: 'rev-2',
    createdAt: '2026-11-02 15:45',
    login: 'clean_pro',
    fio: 'Морозова Елена Сергеевна',
    company: 'Прачечный комплекс «Чистый Город»',
    phone: '+7 (922) 000-33-44',
    rating: 5,
    text: 'Благодарим инженеров «Комплексных сетей» за модернизацию водоподготовки и шкафа автоматики для прачечной. Всё работает стабильно, давление не проседает даже в пиковые смены.',
    published: true,
    adminReply: '',
    adminReplyAuthor: '',
    adminReplyAt: ''
  }
];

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

// ===================== УСТАНОВКА ТАБЛИЦЫ (setup) =====================

function setup() {
  CREATED_ = false;
  const ss = spreadsheet_(true);
  const fresh = CREATED_;

  const createdSheets = {};
  Object.keys(SHEETS).forEach(function (name) {
    createdSheets[name] = ensureSheet_(ss, name).created;
  });

  ensureSettingsDefaults_(ss);
  const token = ensureAccessAndToken_(ss, createdSheets.Access);

  if (createdSheets.Reviews) {
    DEFAULT_REVIEWS.forEach(function (r) { appendObject_('Reviews', r); });
  }
  if (createdSheets.MapPoints) {
    DEFAULT_MAP_POINTS.forEach(function (p) { appendObject_('MapPoints', p); });
  }

  if (fresh) {
    const ours = Object.keys(SHEETS);
    ss.getSheets().forEach(function (sh) {
      if (ours.indexOf(sh.getName()) < 0) {
        try { ss.deleteSheet(sh); } catch (e) {}
      }
    });
  }

  Logger.log('====================================================');
  Logger.log(fresh ? 'ГОТОВО! Таблица создана с нуля.' : 'ГОТОВО! Все листы проверены и обновлены.');
  Logger.log('Ссылка на Google Таблицу: %s', ss.getUrl());
  Logger.log('Ваш секретный API_TOKEN: %s', token);
  Logger.log('(Токен также сохранён на листе Access в ячейке G2)');
  Logger.log('----------------------------------------------------');
  Logger.log('Дальше нажмите: Начать развертывание → Новое развертывание → Веб-приложение');
  Logger.log('  • Запуск от имени: Меня (Me)');
  Logger.log('  • У кого есть доступ: Все (Anyone)');
  Logger.log('Скопируйте полученный URL (заканчивается на /exec) и вставьте в файл config.js:');
  Logger.log("  SCRIPT_URL: 'ВАШ_URL_ИЗ_РАЗВЕРТЫВАНИЯ',");
  Logger.log("  API_TOKEN: '%s',", token);
  Logger.log('====================================================');
}

// ===================== ХРАНИЛИЩЕ И ЛИСТЫ =====================

let SS_ = null;
let CREATED_ = false;

function spreadsheet_(create) {
  if (SS_) return SS_;
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('SHEET_ID');
  let ss = null;
  if (id) {
    try {
      ss = SpreadsheetApp.openById(id);
    } catch (e) {
      throw fail_('not_configured', 'Не удалось открыть таблицу проекта. Если старую таблицу удалили — удалите свойство SHEET_ID в настройках скрипта и запустите setup().');
    }
  } else {
    try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (e) { ss = null; }
  }
  if (!ss) {
    if (!create) throw fail_('not_configured', 'Таблица не инициализирована. Откройте скрипт и выполните функцию setup().');
    ss = SpreadsheetApp.create(SPREADSHEET_NAME);
    CREATED_ = true;
  }
  if (ss.getId() !== id) props.setProperty('SHEET_ID', ss.getId());
  SS_ = ss;
  return ss;
}

function ensureSheet_(ss, name) {
  const headers = SHEETS[name];
  let sh = ss.getSheetByName(name);
  let created = false;
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setBackground('#e2e8f0');
    sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
    applyColumnWidths_(sh, name);
    created = true;
  } else {
    const lastCol = Math.max(sh.getLastColumn(), 1);
    const existingHeaders = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (v) { return String(v || '').trim(); });
    headers.forEach(function (h) {
      if (existingHeaders.indexOf(h) < 0) {
        const nextCol = existingHeaders.length + 1;
        sh.getRange(1, nextCol).setValue(h).setFontWeight('bold').setBackground('#e2e8f0');
        sh.getRange(1, nextCol, sh.getMaxRows(), 1).setNumberFormat('@');
        existingHeaders.push(h);
      }
    });
  }
  return { sheet: sh, created: created };
}

function applyColumnWidths_(sh, name) {
  try {
    if (name === 'Settings') { sh.setColumnWidth(1, 160); sh.setColumnWidth(2, 260); sh.setColumnWidth(3, 420); }
    if (name === 'Access') { sh.setColumnWidth(1, 160); sh.setColumnWidth(2, 160); sh.setColumnWidth(3, 200); sh.setColumnWidth(4, 110); sh.setColumnWidth(5, 280); sh.setColumnWidth(7, 300); }
    if (name === 'Users') { sh.setColumnWidth(2, 140); sh.setColumnWidth(4, 220); sh.setColumnWidth(5, 220); sh.setColumnWidth(6, 160); sh.setColumnWidth(8, 280); }
    if (name === 'Requests') { sh.setColumnWidth(2, 150); sh.setColumnWidth(4, 200); sh.setColumnWidth(9, 320); sh.setColumnWidth(10, 260); sh.setColumnWidth(12, 240); }
    if (name === 'Reviews') { sh.setColumnWidth(2, 150); sh.setColumnWidth(4, 200); sh.setColumnWidth(8, 340); sh.setColumnWidth(10, 320); sh.setColumnWidth(11, 200); }
    if (name === 'MapPoints') { sh.setColumnWidth(3, 260); sh.setColumnWidth(4, 200); sh.setColumnWidth(8, 340); }
  } catch (e) {}
}

function getSheet_(name) {
  return ensureSheet_(spreadsheet_(false), name).sheet;
}

function ensureSettingsDefaults_(ss) {
  const sh = ensureSheet_(ss, 'Settings').sheet;
  const last = sh.getLastRow();
  const existingKeys = {};
  if (last >= 2) {
    sh.getRange(2, 1, last - 1, 1).getValues().forEach(function (r) {
      const k = String(r[0] || '').trim();
      if (k) existingKeys[k] = true;
    });
  }
  const toAdd = [];
  DEFAULT_SETTINGS_ROWS.forEach(function (row) {
    if (!existingKeys[row[0]]) {
      toAdd.push([row[0], row[1], safe_(row[2])]);
    }
  });
  if (toAdd.length) {
    sh.getRange(sh.getLastRow() + 1, 1, toAdd.length, 3).setValues(toAdd);
  }
}

function ensureAccessAndToken_(ss, justCreated) {
  const sh = ensureSheet_(ss, 'Access').sheet;
  if (justCreated || sh.getLastRow() < 2) {
    DEFAULT_ACCESS_ROWS.forEach(function (r) {
      sh.appendRow(r.map(safe_));
    });
  }
  const props = PropertiesService.getScriptProperties();
  let token = String(sh.getRange(2, 7).getValue() || '').trim();
  if (!token) token = String(props.getProperty('API_TOKEN') || '').trim();
  if (!token) token = generateToken_();

  sh.getRange(1, 7).setValue('API_TOKEN (вставьте в config.js)').setFontWeight('bold').setBackground('#fef3c7');
  sh.getRange(2, 7).setNumberFormat('@').setValue(token).setBackground('#fffbeb');
  sh.getRange(3, 7).setValue('Роли в столбце role: admin (полный доступ) или staff (заявки и отзывы). Пароли действуют сразу после правки.');
  props.setProperty('API_TOKEN', token);
  return token;
}

function generateToken_() {
  const raw = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  return 'ks_' + raw.slice(0, 28);
}

function getExpectedToken_() {
  const props = PropertiesService.getScriptProperties();
  let sheetToken = '';
  try {
    const sh = spreadsheet_(false).getSheetByName('Access');
    if (sh) sheetToken = String(sh.getRange(2, 7).getValue() || '').trim();
  } catch (e) {}
  return sheetToken || String(props.getProperty('API_TOKEN') || '').trim();
}

function checkToken_(token) {
  const expected = getExpectedToken_();
  if (!expected) return;
  if (String(token || '').trim() !== expected) {
    Utilities.sleep(400);
    throw fail_('bad_token', 'Неверный токен подключения к Google Таблице. Проверьте API_TOKEN в config.js.');
  }
}

// ===================== ЧТЕНИЕ И ЗАПИСЬ ОБЪЕКТОВ =====================

function getSheetHeaders_(sh) {
  const lastCol = sh.getLastColumn();
  if (lastCol < 1) return [];
  return sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (v) { return String(v || '').trim(); });
}

function sheetToObjects_(sheetName, reverseOrder) {
  const sh = getSheet_(sheetName);
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  if (lastRow <= 1 || lastCol < 1) return [];
  const values = sh.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = values[0].map(function (v) { return String(v || '').trim(); });
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const obj = {};
    let hasAny = false;
    for (let j = 0; j < headers.length; j++) {
      const h = headers[j];
      if (!h) continue;
      let val = values[i][j];
      if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
        val = Utilities.formatDate(val, timeZone_(), 'yyyy-MM-dd HH:mm');
      }
      obj[h] = val;
      if (val !== '' && val !== null && val !== undefined) hasAny = true;
    }
    if (hasAny && (obj.id || obj.login || obj.key)) rows.push(obj);
  }
  return reverseOrder === false ? rows : rows.reverse();
}

function findRowByField_(sh, fieldName, value) {
  const lastRow = sh.getLastRow();
  if (lastRow <= 1) return -1;
  const headers = getSheetHeaders_(sh);
  const colIdx = headers.indexOf(fieldName);
  if (colIdx < 0) return -1;
  const colVals = sh.getRange(2, colIdx + 1, lastRow - 1, 1).getValues();
  const target = String(value || '').trim();
  for (let i = 0; i < colVals.length; i++) {
    if (String(colVals[i][0] || '').trim() === target) return i + 2;
  }
  return -1;
}

function objectToRow_(headers, obj) {
  return headers.map(function (h) {
    const v = obj[h];
    if (v === undefined || v === null) return '';
    if (typeof v === 'boolean') return v ? 'true' : 'false';
    if (typeof v === 'number') return v;
    return safe_(String(v));
  });
}

function appendObject_(sheetName, obj) {
  const sh = getSheet_(sheetName);
  const headers = getSheetHeaders_(sh);
  const row = objectToRow_(headers, obj);
  sh.appendRow(row);
}

function updateObjectById_(sheetName, obj) {
  const sh = getSheet_(sheetName);
  const rowNum = findRowByField_(sh, 'id', obj.id);
  if (rowNum < 0) return false;
  const headers = getSheetHeaders_(sh);
  const row = objectToRow_(headers, obj);
  sh.getRange(rowNum, 1, 1, headers.length).setValues([row]);
  return true;
}

function deleteByField_(sheetName, fieldName, value) {
  const sh = getSheet_(sheetName);
  const rowNum = findRowByField_(sh, fieldName, value);
  if (rowNum < 0) return false;
  sh.deleteRow(rowNum);
  return true;
}

// ===================== НАСТРОЙКИ КОМПАНИИ (Settings) =====================

function readSettings_() {
  const map = {};
  DEFAULT_SETTINGS_ROWS.forEach(function (r) { map[r[0]] = r[2]; });
  const rows = sheetToObjects_('Settings', false);
  rows.forEach(function (r) {
    const k = String(r.key || '').trim();
    if (k) map[k] = String(r.value == null ? '' : r.value);
  });
  return map;
}

function writeSettings_(settingsObj) {
  const sh = getSheet_('Settings');
  const lastRow = sh.getLastRow();
  const existing = {};
  if (lastRow >= 2) {
    const keys = sh.getRange(2, 1, lastRow - 1, 1).getValues();
    for (let i = 0; i < keys.length; i++) {
      const k = String(keys[i][0] || '').trim();
      if (k) existing[k] = i + 2;
    }
  }
  const labels = {};
  DEFAULT_SETTINGS_ROWS.forEach(function (r) { labels[r[0]] = r[1]; });

  Object.keys(settingsObj || {}).forEach(function (key) {
    const k = clean_(key, 60);
    if (!k) return;
    const val = String(settingsObj[key] == null ? '' : settingsObj[key]).trim().slice(0, 1000);
    if (existing[k]) {
      sh.getRange(existing[k], 3).setNumberFormat('@').setValue(safe_(val));
    } else {
      sh.appendRow([k, labels[k] || k, safe_(val)]);
    }
  });
  return readSettings_();
}

// ===================== ДОСТУП АДМИНИСТРАТОРА И СОТРУДНИКОВ =====================

function readAccessRows_() {
  const rows = sheetToObjects_('Access', false);
  return rows.map(function (r) {
    return {
      login: String(r.login || '').trim(),
      password: String(r.password || '').trim(),
      name: String(r.name || 'Администратор').trim(),
      role: String(r.role || 'staff').trim().toLowerCase() === 'admin' ? 'admin' : 'staff',
      note: String(r.note || '').trim()
    };
  }).filter(function (r) { return r.login && r.password; });
}

function findStaff_(login, password) {
  const l = String(login || '').trim().toLowerCase();
  const p = String(password || '').trim();
  if (!l || !p) return null;
  const list = readAccessRows_();
  for (let i = 0; i < list.length; i++) {
    if (list[i].login.toLowerCase() === l && list[i].password === p) {
      return { login: list[i].login, name: list[i].name, role: list[i].role, note: list[i].note };
    }
  }
  return null;
}

function requireStaff_(body, adminOnly) {
  const staff = findStaff_(body.adminLogin, body.adminPass);
  if (!staff) {
    Utilities.sleep(500);
    throw fail_('unauthorized', 'Нет прав доступа. Выполните повторный вход в панель администратора.');
  }
  if (adminOnly && staff.role !== 'admin') {
    throw fail_('forbidden', 'Это действие доступно только главному администратору.');
  }
  return staff;
}

// ===================== ТОЧКИ ВХОДА HTTP (doGet / doPost) =====================

function doGet(e) {
  return respond_(function () {
    const p = (e && e.parameter) || {};
    const action = String(p.action || 'ping');
    checkToken_(p.token);

    if (action === 'ping') {
      return {
        api: API_VERSION,
        service: 'Kompleksnye Seti API',
        spreadsheet: spreadsheet_(false).getName(),
        serverTime: new Date().toISOString()
      };
    }

    if (action === 'bootstrap') {
      const allReviews = sheetToObjects_('Reviews', true).map(normalizeReviewOut_);
      const publishedReviews = allReviews.filter(function (r) { return r.published; });
      return {
        api: API_VERSION,
        spreadsheet: spreadsheet_(false).getName(),
        serverTime: new Date().toISOString(),
        settings: readSettings_(),
        reviews: publishedReviews,
        mapPoints: sheetToObjects_('MapPoints', true).map(normalizeMapPointOut_)
      };
    }

    throw fail_('bad_request', 'Неизвестное GET-действие: ' + action);
  });
}

function doPost(e) {
  return respond_(function () {
    let body = {};
    try {
      body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    } catch (err) {
      throw fail_('bad_request', 'Некорректный JSON в запросе.');
    }

    checkToken_(body.token);
    const action = String(body.action || '');

    if (action === 'ping') {
      return {
        api: API_VERSION,
        service: 'Kompleksnye Seti API',
        spreadsheet: spreadsheet_(false).getName(),
        serverTime: new Date().toISOString()
      };
    }

    if (action === 'bootstrap') {
      const allReviews = sheetToObjects_('Reviews', true).map(normalizeReviewOut_);
      return {
        api: API_VERSION,
        spreadsheet: spreadsheet_(false).getName(),
        serverTime: new Date().toISOString(),
        settings: readSettings_(),
        reviews: allReviews.filter(function (r) { return r.published; }),
        mapPoints: sheetToObjects_('MapPoints', true).map(normalizeMapPointOut_)
      };
    }

    if (action === 'adminLogin') {
      const staff = findStaff_(body.login || body.adminLogin, body.password || body.adminPass);
      if (!staff) {
        Utilities.sleep(600);
        throw fail_('bad_credentials', 'Неверный логин или пароль администратора.');
      }
      return { ok: true, isAdmin: true, staff: staff };
    }

    if (action === 'adminBootstrap') {
      const staff = requireStaff_(body, false);
      const users = sheetToObjects_('Users', true).map(safeUserOut_);
      const staffList = readAccessRows_().map(function (s) {
        return { login: s.login, name: s.name, role: s.role, note: s.note };
      });
      return {
        api: API_VERSION,
        spreadsheet: spreadsheet_(false).getName(),
        serverTime: new Date().toISOString(),
        staff: staff,
        settings: readSettings_(),
        requests: sheetToObjects_('Requests', true),
        reviews: sheetToObjects_('Reviews', true).map(normalizeReviewOut_),
        mapPoints: sheetToObjects_('MapPoints', true).map(normalizeMapPointOut_),
        users: users,
        accessList: staffList
      };
    }

    if (action === 'registerUser') {
      const u = body.user || {};
      const login = clean_(u.login, 60);
      const password = String(u.password || '').trim();
      if (!login || !password) throw fail_('bad_request', 'Укажите логин и пароль.');

      const staffLogins = readAccessRows_().map(function (s) { return s.login.toLowerCase(); });
      if (staffLogins.indexOf(login.toLowerCase()) >= 0) {
        throw fail_('reserved_login', 'Этот логин зарезервирован. Выберите другой логин.');
      }

      return withLock_(function () {
        const existing = sheetToObjects_('Users', false);
        const sameId = u.id ? existing.filter(function (x) { return String(x.id) === String(u.id); })[0] : null;
        if (sameId) return { user: safeUserOut_(sameId), duplicate: true };

        if (existing.some(function (x) { return String(x.login || '').toLowerCase() === login.toLowerCase(); })) {
          throw fail_('duplicate_login', 'Пользователь с таким логином уже существует. Войдите или выберите другой логин.');
        }

        const record = {
          id: clean_(u.id, 60) || 'usr-' + Utilities.getUuid().slice(0, 8),
          login: login,
          password: password.slice(0, 100),
          fio: clean_(u.fio, 140),
          company: clean_(u.company, 160),
          phone: clean_(u.phone, 60),
          email: clean_(u.email, 120),
          requisites: String(u.requisites || '').trim().slice(0, 1000),
          createdAt: clean_(u.createdAt, 40) || nowStamp_()
        };
        appendObject_('Users', record);
        return { user: safeUserOut_(record) };
      });
    }

    if (action === 'loginUser') {
      const login = String(body.login || '').trim();
      const password = String(body.password || '').trim();
      if (!login || !password) throw fail_('bad_request', 'Введите логин и пароль.');

      const staff = findStaff_(login, password);
      if (staff) {
        return { isAdmin: true, staff: staff };
      }

      const users = sheetToObjects_('Users', false);
      const found = users.filter(function (x) {
        return String(x.login || '').trim().toLowerCase() === login.toLowerCase() &&
               String(x.password || '').trim() === password;
      })[0];
      if (!found) {
        Utilities.sleep(500);
        throw fail_('bad_credentials', 'Неверный логин или пароль.');
      }
      return { user: safeUserOut_(found) };
    }

    if (action === 'updateUserProfile') {
      const u = body.user || {};
      const login = String(body.login || u.login || '').trim();
      const password = String(body.password || '').trim();
      if (!login) throw fail_('bad_request', 'Не указан логин пользователя.');
      return withLock_(function () {
        const users = sheetToObjects_('Users', false);
        const found = users.filter(function (x) {
          return String(x.login || '').trim().toLowerCase() === login.toLowerCase();
        })[0];
        if (!found) throw fail_('not_found', 'Пользователь не найден.');
        if (password && String(found.password || '').trim() !== password) {
          throw fail_('bad_credentials', 'Неверный пароль пользователя.');
        }
        const updated = {
          id: found.id,
          login: found.login,
          password: found.password,
          fio: clean_(u.fio !== undefined ? u.fio : found.fio, 140),
          company: clean_(u.company !== undefined ? u.company : found.company, 160),
          phone: clean_(u.phone !== undefined ? u.phone : found.phone, 60),
          email: clean_(u.email !== undefined ? u.email : found.email, 120),
          requisites: String(u.requisites !== undefined ? u.requisites : (found.requisites || '')).trim().slice(0, 1000),
          createdAt: found.createdAt
        };
        updateObjectById_('Users', updated);
        return { user: safeUserOut_(updated) };
      });
    }

    if (action === 'getMyRequests') {
      const login = String(body.login || '').trim().toLowerCase();
      if (!login) return { items: [] };
      const all = sheetToObjects_('Requests', true);
      const mine = all.filter(function (r) { return String(r.login || '').trim().toLowerCase() === login; });
      return { items: mine };
    }

    if (action === 'addRequest') {
      const it = body.item || {};
      if (!clean_(it.message, 2000)) throw fail_('bad_request', 'Опишите вашу задачу.');
      return withLock_(function () {
        const sh = getSheet_('Requests');
        if (it.id && findRowByField_(sh, 'id', it.id) >= 0) {
          return { item: it, duplicate: true };
        }
        const record = {
          id: clean_(it.id, 60) || 'req-' + Utilities.getUuid().slice(0, 8),
          createdAt: clean_(it.createdAt, 40) || nowStamp_(),
          login: clean_(it.login, 60),
          fio: clean_(it.fio, 140),
          company: clean_(it.company, 160),
          phone: clean_(it.phone, 60),
          email: clean_(it.email, 120),
          requisites: String(it.requisites || '').trim().slice(0, 1000),
          message: String(it.message || '').trim().slice(0, 3000),
          configSummary: String(it.configSummary || '').trim().slice(0, 1000),
          status: clean_(it.status, 40) || 'Новая',
          adminNote: String(it.adminNote || '').trim().slice(0, 1000)
        };
        appendObject_('Requests', record);
        return { item: record };
      });
    }

    if (action === 'updateRequest') {
      requireStaff_(body, false);
      const it = body.item || {};
      if (!it.id) throw fail_('bad_request', 'Не указан ID заявки.');
      return withLock_(function () {
        const ok = updateObjectById_('Requests', it);
        if (!ok) appendObject_('Requests', it);
        return { item: it };
      });
    }

    if (action === 'deleteRequest') {
      requireStaff_(body, false);
      return withLock_(function () {
        deleteByField_('Requests', 'id', body.id);
        return { id: body.id };
      });
    }

    if (action === 'addReview') {
      const it = body.item || {};
      if (!String(it.text || '').trim()) throw fail_('bad_request', 'Напишите текст отзыва.');
      return withLock_(function () {
        const sh = getSheet_('Reviews');
        if (it.id && findRowByField_(sh, 'id', it.id) >= 0) {
          return { item: normalizeReviewOut_(it), duplicate: true };
        }
        const record = {
          id: clean_(it.id, 60) || 'rev-' + Utilities.getUuid().slice(0, 8),
          createdAt: clean_(it.createdAt, 40) || nowStamp_(),
          login: clean_(it.login, 60),
          fio: clean_(it.fio, 140),
          company: clean_(it.company, 160),
          phone: clean_(it.phone, 60),
          rating: Math.max(1, Math.min(5, Number(it.rating) || 5)),
          text: String(it.text || '').trim().slice(0, 3000),
          published: it.published !== false && it.published !== 'false',
          adminReply: String(it.adminReply || '').trim().slice(0, 3000),
          adminReplyAuthor: clean_(it.adminReplyAuthor, 120),
          adminReplyAt: clean_(it.adminReplyAt, 40)
        };
        appendObject_('Reviews', record);
        return { item: normalizeReviewOut_(record) };
      });
    }

    if (action === 'updateReview') {
      requireStaff_(body, false);
      const it = body.item || {};
      if (!it.id) throw fail_('bad_request', 'Не указан ID отзыва.');
      return withLock_(function () {
        const record = {
          id: clean_(it.id, 60),
          createdAt: clean_(it.createdAt, 40) || nowStamp_(),
          login: clean_(it.login, 60),
          fio: clean_(it.fio, 140),
          company: clean_(it.company, 160),
          phone: clean_(it.phone, 60),
          rating: Math.max(1, Math.min(5, Number(it.rating) || 5)),
          text: String(it.text || '').trim().slice(0, 3000),
          published: it.published !== false && it.published !== 'false',
          adminReply: String(it.adminReply || '').trim().slice(0, 3000),
          adminReplyAuthor: clean_(it.adminReplyAuthor, 120),
          adminReplyAt: clean_(it.adminReplyAt, 40)
        };
        const ok = updateObjectById_('Reviews', record);
        if (!ok) appendObject_('Reviews', record);
        return { item: normalizeReviewOut_(record) };
      });
    }

    if (action === 'deleteReview') {
      requireStaff_(body, false);
      return withLock_(function () {
        deleteByField_('Reviews', 'id', body.id);
        return { id: body.id };
      });
    }

    if (action === 'saveSettings') {
      requireStaff_(body, true);
      return withLock_(function () {
        const saved = writeSettings_(body.settings || {});
        return { settings: saved };
      });
    }

    if (action === 'saveMapPoint') {
      requireStaff_(body, false);
      const it = body.item || {};
      if (!it.id) it.id = 'pt-' + Utilities.getUuid().slice(0, 8);
      return withLock_(function () {
        const ok = updateObjectById_('MapPoints', it);
        if (!ok) appendObject_('MapPoints', it);
        return { item: normalizeMapPointOut_(it) };
      });
    }

    if (action === 'deleteMapPoint') {
      requireStaff_(body, false);
      return withLock_(function () {
        deleteByField_('MapPoints', 'id', body.id);
        return { id: body.id };
      });
    }

    if (action === 'deleteUser') {
      requireStaff_(body, true);
      return withLock_(function () {
        deleteByField_('Users', 'id', body.id);
        return { id: body.id };
      });
    }

    if (action === 'saveStaff') {
      requireStaff_(body, true);
      const s = body.staff || {};
      const login = clean_(s.login, 60);
      const password = String(s.password || '').trim();
      const name = clean_(s.name, 120) || login;
      const role = String(s.role || 'staff').toLowerCase() === 'admin' ? 'admin' : 'staff';
      const note = clean_(s.note, 200);
      if (!login) throw fail_('bad_request', 'Укажите логин сотрудника.');
      return withLock_(function () {
        const sh = getSheet_('Access');
        const rowNum = findRowByField_(sh, 'login', login);
        if (rowNum >= 0) {
          const curPass = String(sh.getRange(rowNum, 2).getValue() || '');
          const nextPass = password || curPass;
          sh.getRange(rowNum, 1, 1, 5).setValues([[safe_(login), safe_(nextPass), safe_(name), role, safe_(note)]]);
        } else {
          if (!password) throw fail_('bad_request', 'Укажите пароль для нового сотрудника.');
          sh.appendRow([safe_(login), safe_(password), safe_(name), role, safe_(note)]);
        }
        return {
          accessList: readAccessRows_().map(function (x) {
            return { login: x.login, name: x.name, role: x.role, note: x.note };
          })
        };
      });
    }

    if (action === 'deleteStaff') {
      const me = requireStaff_(body, true);
      const target = String(body.login || '').trim();
      if (!target) throw fail_('bad_request', 'Укажите логин.');
      if (target.toLowerCase() === me.login.toLowerCase()) {
        throw fail_('forbidden', 'Нельзя удалить свою текущую учётную запись администратора.');
      }
      return withLock_(function () {
        deleteByField_('Access', 'login', target);
        return {
          accessList: readAccessRows_().map(function (x) {
            return { login: x.login, name: x.name, role: x.role, note: x.note };
          })
        };
      });
    }

    throw fail_('bad_request', 'Неизвестное действие: ' + action);
  });
}

// ===================== ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ =====================

function respond_(fn) {
  let out;
  try {
    out = Object.assign({ ok: true }, fn());
  } catch (err) {
    out = err && err.code
      ? { ok: false, code: err.code, error: err.message }
      : { ok: false, code: 'server_error', error: 'Ошибка в Google Apps Script: ' + (err && err.message ? err.message : err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function fail_(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (e) {
    throw fail_('busy', 'Сервер таблицы занят другой операцией. Запись повторится автоматически.');
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function safeUserOut_(u) {
  return {
    id: String(u.id || ''),
    login: String(u.login || ''),
    fio: String(u.fio || ''),
    company: String(u.company || ''),
    phone: String(u.phone || ''),
    email: String(u.email || ''),
    requisites: String(u.requisites || ''),
    createdAt: String(u.createdAt || '')
  };
}

function normalizeReviewOut_(r) {
  const pubRaw = String(r.published == null ? 'true' : r.published).trim().toLowerCase();
  const isPub = r.published !== false && pubRaw !== 'false' && pubRaw !== 'нет' && pubRaw !== '0';
  return {
    id: String(r.id || ''),
    createdAt: String(r.createdAt || ''),
    login: String(r.login || ''),
    fio: String(r.fio || ''),
    company: String(r.company || ''),
    phone: String(r.phone || ''),
    rating: Math.max(1, Math.min(5, Number(r.rating) || 5)),
    text: String(r.text || ''),
    published: isPub,
    adminReply: String(r.adminReply || ''),
    adminReplyAuthor: String(r.adminReplyAuthor || ''),
    adminReplyAt: String(r.adminReplyAt || '')
  };
}

function normalizeMapPointOut_(p) {
  return {
    id: String(p.id || ''),
    type: String(p.type || '') === 'supplier' ? 'supplier' : 'work',
    title: String(p.title || ''),
    location: String(p.location || ''),
    lat: Number(String(p.lat || 0).replace(',', '.')) || 0,
    lon: Number(String(p.lon || 0).replace(',', '.')) || 0,
    year: String(p.year || ''),
    description: String(p.description || '')
  };
}

function timeZone_() {
  try { return spreadsheet_(false).getSpreadsheetTimeZone() || Session.getScriptTimeZone(); }
  catch (e) { return Session.getScriptTimeZone(); }
}

function nowStamp_() {
  return Utilities.formatDate(new Date(), timeZone_(), 'yyyy-MM-dd HH:mm');
}

function clean_(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function safe_(s) {
  s = String(s == null ? '' : s);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}
