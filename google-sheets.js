/* Set these two public identifiers before enabling shared SKU storage. */
window.COSTCO_SKU_SHEET = {
  clientId: "908825527424-ds0o3jo9lmu6632cm1bguokr9ar9ktbo.apps.googleusercontent.com",
  spreadsheetId: "1x-JpDXswYAZ2STQhTkVnNBn3bNGqpsmz0qYxRd4gfIw"
};

(function () {
  "use strict";

  var config = window.COSTCO_SKU_SHEET;
  if (!config.clientId || !config.spreadsheetId) return;

  var identity = document.createElement("script");
  identity.src = "https://accounts.google.com/gsi/client";
  identity.async = true;
  document.head.appendChild(identity);

  var fields = ["channelId", "sku", "name", "note", "priceUntaxed", "priceTaxed"];
  var headers = ["通路ID", "SKU", "商品名稱", "備註", "未稅單價", "含稅單價"];
  var scope = "https://www.googleapis.com/auth/spreadsheets";
  var sheet = "'SKU 對照'!";
  var base = "https://sheets.googleapis.com/v4/spreadsheets/" +
    encodeURIComponent(config.spreadsheetId) + "/values/";
  var token = "";
  var expiresAt = 0;

  function connect() {
    return new Promise(function (resolve, reject) {
      var oauth = window.google && window.google.accounts && window.google.accounts.oauth2;
      if (!oauth) {
        reject(new Error("Google 授權載入失敗，請重新整理頁面後再試。"));
        return;
      }
      var client = oauth.initTokenClient({
        client_id: config.clientId,
        scope: scope,
        include_granted_scopes: false,
        callback: function (response) {
          if (response.error || !response.access_token || !oauth.hasGrantedAllScopes(response, scope)) {
            reject(new Error("Google 未授權讀寫試算表，請重新連線並允許存取。"));
            return;
          }
          token = response.access_token;
          expiresAt = Date.now() + Number(response.expires_in) * 1000;
          resolve();
        },
        error_callback: function () {
          reject(new Error("Google 授權視窗未完成，請重新連線。"));
        }
      });
      client.requestAccessToken({ prompt: "" });
    });
  }

  function connected() {
    return !!token && Date.now() < expiresAt;
  }

  async function request(range, suffix, method, values) {
    if (!connected()) throw new Error("請先按「連線 Google 試算表」。");
    var headers = { Authorization: "Bearer " + token };
    var options = { method: method, headers: headers };
    if (values) {
      headers["Content-Type"] = "application/json";
      options.body = JSON.stringify({ values: values });
    }
    var response;
    try {
      response = await fetch(base + encodeURIComponent(sheet + range) + suffix, options);
    } catch (err) {
      throw new Error("無法連線到 Google 試算表，請確認網路後再試。");
    }
    if (response.status === 401) {
      token = "";
      throw new Error("Google 授權已過期，請重新連線。");
    }
    if (response.status === 403) {
      throw new Error(method === "GET"
        ? "這個 Google 帳號無法讀取共用試算表，請確認分享權限。"
        : "無法寫入試算表，請確認這個 Google 帳號有編輯權限。");
    }
    if (response.status === 404 || response.status === 400) {
      throw new Error("找不到「SKU 對照」工作表或範圍，請確認試算表設定。");
    }
    if (!response.ok) throw new Error("試算表操作未確認，請先重新讀取資料再試。");
    return response.json();
  }

  async function read() {
    var result = await request("A:F", "?valueRenderOption=UNFORMATTED_VALUE", "GET");
    var values = result.values || [];
    if (!values.length || headers.some(function (header, index) {
      return values[0][index] !== header;
    })) {
      throw new Error("請確認「SKU 對照」工作表第一列的六個欄名。");
    }
    var ids = new Set();
    return values.slice(1).flatMap(function (cells, index) {
      if (!cells.some(function (cell) { return String(cell).trim(); })) return [];
      var item = {};
      fields.forEach(function (field, column) {
        item[field] = String(cells[column] == null ? "" : cells[column]).trim();
      });
      if (!item.channelId || !item.sku || ids.has(item.channelId)) {
        throw new Error("試算表第 " + (index + 2) + " 列缺少通路ID 或 SKU，或通路ID 重複。");
      }
      ids.add(item.channelId);
      return [{ number: index + 2, item: item }];
    });
  }

  function sameItem(first, second) {
    if (!first || !second) return first === second;
    return fields.every(function (field) { return first[field] === second[field]; });
  }

  async function write(channelId, expected, item) {
    var rows = await read();
    var current = rows.find(function (row) { return row.item.channelId === channelId; });
    if (!sameItem(current && current.item, expected)) {
      throw new Error("這筆對照已有變更。請重新讀取資料，再帶入最新版本修改。");
    }
    if (current && !item) {
      await request("A" + current.number + ":F" + current.number, ":clear", "POST");
      return rows.filter(function (row) { return row !== current; });
    }

    var values = [fields.map(function (field) { return item[field]; })];
    if (current) {
      var range = "A" + current.number + ":F" + current.number;
      await request(range, "?valueInputOption=RAW", "PUT", values);
      current.item = item;
      return rows;
    }
    var lastRow = rows.length ? rows[rows.length - 1].number : 1;
    await request("A" + lastRow + ":F" + lastRow,
      ":append?valueInputOption=RAW&insertDataOption=INSERT_ROWS", "POST", values);
    return rows.concat({ item: item });
  }

  window.costcoSkuSheet = { connect: connect, connected: connected, read: read, write: write };
})();
