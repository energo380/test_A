/**
 * Google Apps Script backend для сайта ООО «Комплексные сети»
 * Автоматически создаёт 4 листа в вашей Google Таблице:
 *   - Users      (абоненты: логин, пароль, ФИО, компания, телефон, дата)
 *   - Requests   (заявки: дата/время, логин, ФИО, компания, телефон, сообщение, конфигурация, статус)
 *   - Reviews    (отзывы: дата/время, логин, ФИО, компания, телефон, оценка, текст, опубликован)
 *   - MapPoints  (точки 3D-карты: id, тип work/supplier, название, локация, широта, долгота, год, описание)
 */

const SHEETS = {
  Users: ['id', 'login', 'password', 'fio', 'company', 'phone', 'createdAt'],
  Requests: ['id', 'createdAt', 'login', 'fio', 'company', 'phone', 'message', 'configSummary', 'status'],
  Reviews: ['id', 'createdAt', 'login', 'fio', 'company', 'phone', 'rating', 'text', 'published'],
  MapPoints: ['id', 'type', 'title', 'location', 'lat', 'lon', 'year', 'description']
};

function getOrCreateSheet(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(SHEETS[name]);
    sheet.getRange(1, 1, 1, SHEETS[name].length).setFontWeight('bold');
  }
  return sheet;
}

function sheetToObjects(sheetName) {
  const sheet = getOrCreateSheet(sheetName);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  const headers = values[0];
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      obj[headers[j]] = values[i][j];
    }
    if (obj.id) rows.push(obj);
  }
  return rows.reverse();
}

function appendObject(sheetName, obj) {
  const sheet = getOrCreateSheet(sheetName);
  const headers = SHEETS[sheetName];
  const row = headers.map(h => (obj[h] !== undefined && obj[h] !== null ? obj[h] : ''));
  sheet.appendRow(row);
}

function updateObjectById(sheetName, obj) {
  const sheet = getOrCreateSheet(sheetName);
  const values = sheet.getDataRange().getValues();
  const headers = SHEETS[sheetName];
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(obj.id)) {
      const row = headers.map(h => (obj[h] !== undefined && obj[h] !== null ? obj[h] : ''));
      sheet.getRange(i + 1, 1, 1, headers.length).setValues([row]);
      return true;
    }
  }
  return false;
}

function deleteById(sheetName, id) {
  const sheet = getOrCreateSheet(sheetName);
  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === String(id)) {
      sheet.deleteRow(i + 1);
      return true;
    }
  }
  return false;
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({
    ok: true,
    service: 'Kompleksnye Seti API',
    spreadsheet: SpreadsheetApp.getActiveSpreadsheet().getName()
  });
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    const action = body.action;

    if (action === 'ping') {
      Object.keys(SHEETS).forEach(getOrCreateSheet);
      return jsonResponse({
        ok: true,
        spreadsheet: SpreadsheetApp.getActiveSpreadsheet().getName()
      });
    }

    // --- Users ---
    if (action === 'registerUser') {
      const u = body.user;
      const existing = sheetToObjects('Users');
      if (existing.some(x => String(x.login).toLowerCase() === String(u.login).toLowerCase())) {
        return jsonResponse({ ok: false, error: 'Пользователь с таким логином уже существует.' });
      }
      appendObject('Users', u);
      const safe = { id: u.id, login: u.login, fio: u.fio, company: u.company, phone: u.phone, createdAt: u.createdAt };
      return jsonResponse({ ok: true, user: safe });
    }

    if (action === 'loginUser') {
      const users = sheetToObjects('Users');
      const found = users.find(
        x => String(x.login).toLowerCase() === String(body.login).toLowerCase() && String(x.password) === String(body.password)
      );
      if (!found) {
        return jsonResponse({ ok: false, error: 'Неверный логин или пароль.' });
      }
      const safe = { id: found.id, login: found.login, fio: found.fio, company: found.company, phone: found.phone, createdAt: found.createdAt };
      return jsonResponse({ ok: true, user: safe });
    }

    if (action === 'getUsers') {
      const items = sheetToObjects('Users').map(u => ({
        id: u.id, login: u.login, fio: u.fio, company: u.company, phone: u.phone, createdAt: u.createdAt
      }));
      return jsonResponse({ ok: true, items });
    }

    // --- Requests ---
    if (action === 'getRequests') {
      return jsonResponse({ ok: true, items: sheetToObjects('Requests') });
    }
    if (action === 'addRequest') {
      appendObject('Requests', body.item);
      return jsonResponse({ ok: true, item: body.item });
    }
    if (action === 'updateRequest') {
      updateObjectById('Requests', body.item);
      return jsonResponse({ ok: true });
    }
    if (action === 'deleteRequest') {
      deleteById('Requests', body.id);
      return jsonResponse({ ok: true });
    }

    // --- Reviews ---
    if (action === 'getReviews') {
      return jsonResponse({ ok: true, items: sheetToObjects('Reviews') });
    }
    if (action === 'addReview') {
      appendObject('Reviews', body.item);
      return jsonResponse({ ok: true, item: body.item });
    }
    if (action === 'updateReview') {
      updateObjectById('Reviews', body.item);
      return jsonResponse({ ok: true });
    }
    if (action === 'deleteReview') {
      deleteById('Reviews', body.id);
      return jsonResponse({ ok: true });
    }

    // --- MapPoints ---
    if (action === 'getMapPoints') {
      return jsonResponse({ ok: true, items: sheetToObjects('MapPoints') });
    }
    if (action === 'saveMapPoint') {
      const updated = updateObjectById('MapPoints', body.item);
      if (!updated) appendObject('MapPoints', body.item);
      return jsonResponse({ ok: true });
    }
    if (action === 'deleteMapPoint') {
      deleteById('MapPoints', body.id);
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, error: 'Неизвестное действие: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message });
  }
}
