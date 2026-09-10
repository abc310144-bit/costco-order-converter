(function () {
  "use strict";

  var STORAGE_KEY = "costco-sku-map-v2";
  var STORAGE_KEY_LEGACY = "costco-sku-map-v1";
  var OUTPUT_HEADERS = [
    "出庫倉庫*",
    "通路平台*",
    "收件人姓名*",
    "郵遞區號*",
    "地址*",
    "電話*",
    "運送方式*",
    "訂單總金額",
    "平台訂單編號*",
    "預計出貨日",
    "預計到貨日",
    "備註",
    "SKU(品號)*",
    "數量*",
    "單品總金額",
    "倉別*",
    "商品效期",
    "批號",
    "商品平台訂單編號"
  ];

  var DEFAULT_SKU_MAP = [
    { channelId: "151752", sku: "4713025604998", name: "Tryall 分離大豆蛋白(2.5kg/袋)(Costco)", note: "", priceUntaxed: "1050", priceTaxed: "1103" },
    { channelId: "155638", sku: "4713025605124", name: "Tryall分離豌豆植物蛋白-烏龍奶茶風味 (2.5kg/袋)", note: "", priceUntaxed: "1050", priceTaxed: "1103" },
    { channelId: "155639", sku: "4713025605476", name: "Tryall高鈣高纖大豆植物蛋白-燕麥奶風味 (2.5kg/袋)", note: "", priceUntaxed: "1050", priceTaxed: "1103" },
    { channelId: "155640", sku: "4713025605483", name: "Tryall高鈣高纖大豆植物蛋白-蕎麥奶風味 (2.5kg/袋)", note: "售完下架", priceUntaxed: "1050", priceTaxed: "1103" },
    { channelId: "155642", sku: "4713025605490", name: "Tryall機能豌豆植物蛋白-芝麻奶風味 (2.5kg/袋)", note: "", priceUntaxed: "1150", priceTaxed: "1208" },
    { channelId: "155643", sku: "4713025605506", name: "Tryall機能豌豆植物蛋白-深可可奶風味 (2.5kg/袋)", note: "", priceUntaxed: "1150", priceTaxed: "1208" },
    { channelId: "155644", sku: "4713025605513", name: "Tryall機能豌豆植物蛋白-焙茶奶風味 (2.5kg/袋)", note: "售完下架", priceUntaxed: "1150", priceTaxed: "1208" },
    { channelId: "155645", sku: "4713025605520", name: "Tryall濃縮乳清蛋白- 鐵觀音奶茶風味 (2.5kg/袋)", note: "", priceUntaxed: "1453", priceTaxed: "1526" },
    { channelId: "155646", sku: "4713025605537", name: "Tryall濃縮乳清蛋白-靜岡抹茶風味 (2.5kg/袋)", note: "停售，無在途", priceUntaxed: "1453", priceTaxed: "1526" },
    { channelId: "155647", sku: "4713025605544", name: "Tryall無添加水解乳清蛋白(2.5kg/袋)", note: "", priceUntaxed: "1998", priceTaxed: "2098" },
    { channelId: "155648", sku: "4713025605551", name: "Tryall無添加分離乳清蛋白(2kg/袋)", note: "停售，無在途", priceUntaxed: "1804", priceTaxed: "1894" }
  ];

  var SOURCE_ALIASES = {
    memberOrder: ["會員訂單", "purchaseOrder.customerOrder"],
    costcoSku: ["好市多產品編號", "vendorItem.retailerSKU"],
    name: ["姓名", "purchaseOrder.shipTo.maskedName"],
    postCode: ["郵遞區號", "purchaseOrder.shipTo.address.postCode"],
    road: ["道路或街名", "purchaseOrder.shipTo.address.additionalLine1"],
    streetNo: ["街號", "purchaseOrder.shipTo.address.additionalLine2"],
    line3: ["Line 3", "purchaseOrder.shipTo.address.additionalLine3"],
    phone: ["連絡電話1", "purchaseOrder.shipTo.phoneNumber"],
    qty: ["Total", "quantity"]
  };

  var state = {
    skuMap: [],
    sourceRows: [],
    sourceName: "",
    resultRows: []
  };

  function $(id) {
    return document.getElementById(id);
  }

  function priceText(value) {
    if (value == null || value === "") return "";
    var n = Number(cellText(value));
    if (!Number.isFinite(n)) return "";
    return String(n);
  }

  function cloneSkuMap(list) {
    return list.map(function (item) {
      return {
        channelId: String(item.channelId || "").trim(),
        sku: String(item.sku || "").trim(),
        name: String(item.name || "").trim(),
        note: String(item.note || "").trim(),
        priceUntaxed: priceText(item.priceUntaxed),
        priceTaxed: priceText(item.priceTaxed)
      };
    }).filter(function (item) {
      return item.channelId;
    });
  }

  function mergeDefaultPrices(list) {
    var defaults = {};
    DEFAULT_SKU_MAP.forEach(function (item) {
      defaults[item.channelId] = item;
    });
    list.forEach(function (item) {
      var fallback = defaults[item.channelId];
      if (!fallback) return;
      if (!item.priceUntaxed) item.priceUntaxed = fallback.priceUntaxed;
      if (!item.priceTaxed) item.priceTaxed = fallback.priceTaxed;
    });
    return list;
  }

  function loadSkuMap() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(STORAGE_KEY_LEGACY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) {
          state.skuMap = mergeDefaultPrices(cloneSkuMap(parsed));
          saveSkuMap();
          return;
        }
      }
    } catch (err) {}
    state.skuMap = cloneSkuMap(DEFAULT_SKU_MAP);
  }

  function saveSkuMap() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.skuMap));
  }

  function skuLookup() {
    var map = {};
    state.skuMap.forEach(function (item) {
      map[item.channelId] = item;
    });
    return map;
  }

  function todayYmd() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return d.getFullYear() + "-" + m + "-" + day;
  }

  function cellText(value) {
    if (value == null || value === "") return "";
    if (typeof value === "number") {
      if (!Number.isFinite(value)) return "";
      if (Math.abs(value - Math.round(value)) < 1e-6) return String(Math.round(value));
      return String(value);
    }
    var text = String(value).trim();
    if (text === "") return "";
    if (/^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(text)) {
      var n = Number(text);
      if (Number.isFinite(n) && Math.abs(n - Math.round(n)) < 1e-6) {
        return String(Math.round(n));
      }
    }
    return text;
  }

  function padPhone(value) {
    var digits = cellText(value).replace(/[^\d]/g, "");
    if (!digits) return "";
    if (digits.charAt(0) !== "0") digits = "0" + digits;
    return digits;
  }

  function csvEscape(value) {
    var text = value == null ? "" : String(value);
    if (/[",\r\n]/.test(text)) {
      return '"' + text.replace(/"/g, '""') + '"';
    }
    return text;
  }

  function csvPhoneCell(value) {
    var phone = padPhone(value);
    if (!phone) return "";
    return "\"'" + phone + "\"";
  }

  function toCsv(headers, rows) {
    var lines = [headers.map(csvEscape).join(",")];
    rows.forEach(function (row) {
      lines.push(headers.map(function (key) {
        if (key === "電話*") return csvPhoneCell(row[key]);
        return csvEscape(row[key] || "");
      }).join(","));
    });
    return "\uFEFF" + lines.join("\r\n");
  }

  function downloadBlob(filename, blob) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function colIndex(ref) {
    var letters = String(ref).match(/^[A-Z]+/i);
    if (!letters) return 0;
    var n = 0;
    letters[0].toUpperCase().split("").forEach(function (ch) {
      n = n * 26 + (ch.charCodeAt(0) - 64);
    });
    return n - 1;
  }

  function decodeUtf8(bytes) {
    return new TextDecoder("utf-8").decode(bytes);
  }

  function inflateRaw(bytes) {
    var ds = new DecompressionStream("deflate-raw");
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    return new Response(stream).arrayBuffer().then(function (buf) {
      return new Uint8Array(buf);
    });
  }

  function findEocd(view, bytes) {
    var min = Math.max(0, bytes.length - 22 - 65535);
    for (var i = bytes.length - 22; i >= min; i--) {
      if (view.getUint32(i, true) === 0x06054b50) return i;
    }
    throw new Error("不是有效的 Excel 檔");
  }

  function readZip(arrayBuffer) {
    var view = new DataView(arrayBuffer);
    var bytes = new Uint8Array(arrayBuffer);
    var eocd = findEocd(view, bytes);
    var totalEntries = view.getUint16(eocd + 10, true);
    var offset = view.getUint32(eocd + 16, true);
    var entries = [];

    for (var i = 0; i < totalEntries; i++) {
      if (view.getUint32(offset, true) !== 0x02014b50) {
        throw new Error("Excel 檔結構無法解析");
      }
      var method = view.getUint16(offset + 10, true);
      var compSize = view.getUint32(offset + 20, true);
      var nameLen = view.getUint16(offset + 28, true);
      var extraLen = view.getUint16(offset + 30, true);
      var commentLen = view.getUint16(offset + 32, true);
      var localOffset = view.getUint32(offset + 42, true);
      var name = decodeUtf8(bytes.subarray(offset + 46, offset + 46 + nameLen));
      entries.push({
        name: name,
        method: method,
        compSize: compSize,
        localOffset: localOffset
      });
      offset += 46 + nameLen + extraLen + commentLen;
    }

    return entries.reduce(function (promise, entry) {
      return promise.then(function (files) {
        if (/\/$/.test(entry.name)) return files;
        var lo = entry.localOffset;
        var nameLen = view.getUint16(lo + 26, true);
        var extraLen = view.getUint16(lo + 28, true);
        var dataStart = lo + 30 + nameLen + extraLen;
        var data = bytes.subarray(dataStart, dataStart + entry.compSize);
        var ready = entry.method === 0
          ? Promise.resolve(data)
          : entry.method === 8
            ? inflateRaw(data)
            : Promise.reject(new Error("不支援的壓縮格式：" + entry.method));
        return ready.then(function (content) {
          files[entry.name] = content;
          return files;
        });
      });
    }, Promise.resolve({}));
  }

  function parseSharedStrings(xml) {
    var doc = new DOMParser().parseFromString(xml, "application/xml");
    var items = doc.getElementsByTagName("si");
    var list = [];
    for (var i = 0; i < items.length; i++) {
      var texts = items[i].getElementsByTagName("t");
      var parts = [];
      for (var j = 0; j < texts.length; j++) {
        parts.push(texts[j].textContent || "");
      }
      list.push(parts.join(""));
    }
    return list;
  }

  function parseSheetXml(xml, shared) {
    var doc = new DOMParser().parseFromString(xml, "application/xml");
    var rows = [];
    var rowNodes = doc.getElementsByTagName("row");
    for (var i = 0; i < rowNodes.length; i++) {
      var rowNode = rowNodes[i];
      var rAttr = parseInt(rowNode.getAttribute("r") || String(i + 1), 10);
      while (rows.length < rAttr) rows.push([]);
      var line = rows[rAttr - 1];
      var cells = rowNode.getElementsByTagName("c");
      for (var j = 0; j < cells.length; j++) {
        var cell = cells[j];
        var ref = cell.getAttribute("r") || "A1";
        var idx = colIndex(ref);
        while (line.length <= idx) line.push("");
        var type = cell.getAttribute("t");
        var value = "";
        if (type === "inlineStr") {
          var tNode = cell.getElementsByTagName("t")[0];
          value = tNode ? tNode.textContent : "";
        } else {
          var vNode = cell.getElementsByTagName("v")[0];
          var raw = vNode ? vNode.textContent : "";
          if (type === "s") {
            value = shared[parseInt(raw, 10)] || "";
          } else {
            value = raw;
          }
        }
        line[idx] = cellText(value);
      }
    }
    return rows;
  }

  function parseXlsx(arrayBuffer) {
    return readZip(arrayBuffer).then(function (files) {
      var sharedXml = files["xl/sharedStrings.xml"] ? decodeUtf8(files["xl/sharedStrings.xml"]) : "";
      var shared = sharedXml ? parseSharedStrings(sharedXml) : [];
      var sheetName = Object.keys(files).find(function (name) {
        return /^xl\/worksheets\/sheet\d+\.xml$/i.test(name);
      });
      if (!sheetName) throw new Error("找不到工作表");
      return parseSheetXml(decodeUtf8(files[sheetName]), shared);
    });
  }

  function parseCsvText(text) {
    var rows = [];
    var row = [];
    var cell = "";
    var quoted = false;
    var i = 0;
    while (i < text.length) {
      var ch = text.charAt(i);
      if (quoted) {
        if (ch === '"') {
          if (text.charAt(i + 1) === '"') {
            cell += '"';
            i += 1;
          } else {
            quoted = false;
          }
        } else {
          cell += ch;
        }
      } else if (ch === '"') {
        quoted = true;
      } else if (ch === ",") {
        row.push(cell);
        cell = "";
      } else if (ch === "\n") {
        if (cell.charAt(cell.length - 1) === "\r") cell = cell.slice(0, -1);
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += ch;
      }
      i += 1;
    }
    if (cell !== "" || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows;
  }

  function normalizeHeader(value) {
    return cellText(value).replace(/\s+/g, " ").trim();
  }

  function findHeaderRow(rows) {
    for (var i = 0; i < Math.min(rows.length, 8); i++) {
      var joined = (rows[i] || []).map(normalizeHeader).join("|");
      if (joined.indexOf("會員訂單") !== -1 && joined.indexOf("好市多產品編號") !== -1) {
        return i;
      }
    }
    return 0;
  }

  function headerIndex(headers, aliases) {
    for (var i = 0; i < aliases.length; i++) {
      var idx = headers.indexOf(aliases[i]);
      if (idx !== -1) return idx;
    }
    return -1;
  }

  function getCell(row, idx) {
    if (idx < 0) return "";
    return cellText(row[idx]);
  }

  function isEnglishMetaRow(row, headers) {
    var text = (row || []).join(" ");
    return /purchaseOrder\.|vendorItem\./.test(text);
  }

  function convertRows(sourceRows, lookup) {
    var headerRowIndex = findHeaderRow(sourceRows);
    var headers = (sourceRows[headerRowIndex] || []).map(normalizeHeader);
    var indexes = {};
    Object.keys(SOURCE_ALIASES).forEach(function (key) {
      indexes[key] = headerIndex(headers, SOURCE_ALIASES[key]);
    });

    var shipDate = todayYmd();
    var results = [];
    var missing = 0;

    for (var i = headerRowIndex + 1; i < sourceRows.length; i++) {
      var row = sourceRows[i] || [];
      if (isEnglishMetaRow(row, headers)) continue;
      var memberOrder = getCell(row, indexes.memberOrder);
      var costcoSku = getCell(row, indexes.costcoSku);
      var road = getCell(row, indexes.road);
      var streetNo = getCell(row, indexes.streetNo);
      var qty = getCell(row, indexes.qty);
      if (!memberOrder && !costcoSku && !road && !streetNo && !qty) continue;

      var mapped = lookup[costcoSku];
      var sku = mapped ? mapped.sku : "";
      if (!sku) missing += 1;
      var qtyNum = Number(qty);
      var unitTaxed = mapped ? Number(mapped.priceTaxed) : NaN;
      var lineAmt = mapped && mapped.priceTaxed !== "" && Number.isFinite(qtyNum) && Number.isFinite(unitTaxed)
        ? String(Math.round(qtyNum * unitTaxed))
        : "";

      results.push({
        "出庫倉庫*": "藍田",
        "通路平台*": "B2C-好市多",
        "收件人姓名*": getCell(row, indexes.name),
        "郵遞區號*": getCell(row, indexes.postCode),
        "地址*": road + streetNo,
        "電話*": padPhone(getCell(row, indexes.phone)),
        "運送方式*": "黑貓",
        "訂單總金額": "",
        "平台訂單編號*": memberOrder,
        "預計出貨日": shipDate,
        "預計到貨日": "",
        "備註": getCell(row, indexes.line3),
        "SKU(品號)*": sku,
        "數量*": qty,
        "單品總金額": lineAmt,
        "倉別*": "JY2",
        "商品效期": "",
        "批號": "",
        "商品平台訂單編號": "",
        _missingSku: !sku
      });
    }

    var groups = {};
    results.forEach(function (item) {
      var orderId = item["平台訂單編號*"];
      if (!groups[orderId]) groups[orderId] = { rows: [], complete: true, sum: 0 };
      groups[orderId].rows.push(item);
      if (item["單品總金額"] === "") groups[orderId].complete = false;
      else groups[orderId].sum += Number(item["單品總金額"]);
    });
    Object.keys(groups).forEach(function (orderId) {
      var group = groups[orderId];
      if (!group.complete) return;
      group.rows.forEach(function (item) {
        item["訂單總金額"] = String(group.sum);
      });
    });

    return { rows: results, missing: missing };
  }

  function renderPreview() {
    var head = $("previewHead");
    var body = $("previewBody");
    var stats = $("stats");
    head.innerHTML = "";
    body.innerHTML = "";
    stats.innerHTML = "";

    if (!state.resultRows.length) {
      $("downloadBtn").disabled = true;
      return;
    }

    var trh = document.createElement("tr");
    OUTPUT_HEADERS.forEach(function (name) {
      var th = document.createElement("th");
      th.textContent = name;
      trh.appendChild(th);
    });
    head.appendChild(trh);

    state.resultRows.forEach(function (row) {
      var tr = document.createElement("tr");
      if (row._missingSku) tr.className = "missing";
      OUTPUT_HEADERS.forEach(function (name) {
        var td = document.createElement("td");
        td.textContent = row[name] || "";
        td.title = row[name] || "";
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });

    var missing = state.resultRows.filter(function (row) { return row._missingSku; }).length;
    stats.innerHTML =
      '<span class="pill">轉出 ' + state.resultRows.length + " 列</span>" +
      (missing
        ? '<span class="pill warn">未對到 SKU ' + missing + " 列（該欄留空）</span>"
        : '<span class="pill ok">SKU 皆已對到</span>');
    $("downloadBtn").disabled = false;
  }

  function renderSkuTable() {
    var q = ($("skuSearch").value || "").trim().toLowerCase();
    var body = $("skuBody");
    body.innerHTML = "";
    state.skuMap.forEach(function (item, index) {
      var hay = (item.channelId + " " + item.sku + " " + item.name + " " + item.note).toLowerCase();
      if (q && hay.indexOf(q) === -1) return;
      var tr = document.createElement("tr");
      tr.innerHTML =
        "<td>" + escapeHtml(item.channelId) + "</td>" +
        "<td>" + escapeHtml(item.sku) + "</td>" +
        "<td>" + escapeHtml(item.name) + "</td>" +
        "<td>" + escapeHtml(item.note) + "</td>" +
        "<td>" + escapeHtml(item.priceUntaxed) + "</td>" +
        "<td>" + escapeHtml(item.priceTaxed) + "</td>" +
        "<td></td>";
      var actions = tr.lastChild;
      var editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.textContent = "帶入修改";
      editBtn.addEventListener("click", function () {
        $("skuChannelId").value = item.channelId;
        $("skuCode").value = item.sku;
        $("skuName").value = item.name;
        $("skuNote").value = item.note;
        $("skuPriceUntaxed").value = item.priceUntaxed;
        $("skuPriceTaxed").value = item.priceTaxed;
      });
      var delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "danger";
      delBtn.textContent = "刪除";
      delBtn.addEventListener("click", function () {
        if (!confirm("確定刪除通路ID " + item.channelId + "？")) return;
        state.skuMap.splice(index, 1);
        saveSkuMap();
        renderSkuTable();
        setSkuMsg("已刪除。");
      });
      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      body.appendChild(tr);
    });
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function setFileMsg(text, isError) {
    var el = $("fileMsg");
    el.textContent = text;
    el.className = "msg" + (isError ? " error" : "");
  }

  function setSkuMsg(text, isError) {
    var el = $("skuMsg");
    el.textContent = text;
    el.className = "msg" + (isError ? " error" : "");
  }

  function switchTab(name) {
    document.querySelectorAll(".tab").forEach(function (btn) {
      btn.classList.toggle("active", btn.getAttribute("data-tab") === name);
    });
    $("panel-convert").classList.toggle("hidden", name !== "convert");
    $("panel-sku").classList.toggle("hidden", name !== "sku");
  }

  function handleFile(file) {
    if (!file) return;
    state.sourceName = file.name;
    state.resultRows = [];
    renderPreview();
    $("convertBtn").disabled = true;
    var ext = file.name.toLowerCase();
    var reader = new FileReader();
    reader.onerror = function () {
      setFileMsg("讀取檔案失敗。", true);
    };
    if (ext.endsWith(".csv")) {
      reader.onload = function () {
        try {
          state.sourceRows = parseCsvText(String(reader.result || ""));
          $("convertBtn").disabled = false;
          setFileMsg("已載入 " + file.name + "，請按開始轉檔。");
        } catch (err) {
          setFileMsg(err.message || "CSV 解析失敗。", true);
        }
      };
      reader.readAsText(file);
      return;
    }
    reader.onload = function () {
      parseXlsx(reader.result).then(function (rows) {
        state.sourceRows = rows;
        $("convertBtn").disabled = false;
        setFileMsg("已載入 " + file.name + "，請按開始轉檔。");
      }).catch(function (err) {
        setFileMsg(err.message || "Excel 解析失敗。", true);
      });
    };
    reader.readAsArrayBuffer(file);
  }

  function bind() {
    document.querySelectorAll(".tab").forEach(function (btn) {
      btn.addEventListener("click", function () {
        switchTab(btn.getAttribute("data-tab"));
      });
    });

    var drop = $("dropzone");
    var input = $("fileInput");
    drop.addEventListener("dragover", function (ev) {
      ev.preventDefault();
      drop.classList.add("dragover");
    });
    drop.addEventListener("dragleave", function () {
      drop.classList.remove("dragover");
    });
    drop.addEventListener("drop", function (ev) {
      ev.preventDefault();
      drop.classList.remove("dragover");
      handleFile(ev.dataTransfer.files[0]);
    });
    input.addEventListener("change", function () {
      handleFile(input.files[0]);
    });

    $("convertBtn").addEventListener("click", function () {
      var converted = convertRows(state.sourceRows, skuLookup());
      state.resultRows = converted.rows;
      renderPreview();
      if (!converted.rows.length) {
        setFileMsg("沒有可轉的資料列。", true);
      } else {
        setFileMsg("轉檔完成：" + converted.rows.length + " 列。");
      }
    });

    $("downloadBtn").addEventListener("click", function () {
      var rows = state.resultRows.map(function (row) {
        var copy = Object.assign({}, row);
        copy["電話*"] = padPhone(copy["電話*"]);
        return copy;
      });
      var csv = toCsv(OUTPUT_HEADERS, rows);
      var stamp = todayYmd();
      downloadBlob("好市多轉檔_" + stamp + ".csv", new Blob([csv], { type: "text/csv;charset=utf-8" }));
    });

    $("skuSaveBtn").addEventListener("click", function () {
      var item = {
        channelId: $("skuChannelId").value.trim(),
        sku: $("skuCode").value.trim(),
        name: $("skuName").value.trim(),
        note: $("skuNote").value.trim(),
        priceUntaxed: priceText($("skuPriceUntaxed").value.trim()),
        priceTaxed: priceText($("skuPriceTaxed").value.trim())
      };
      if (!item.channelId || !item.sku) {
        setSkuMsg("通路ID 與 SKU 必填。", true);
        return;
      }
      var idx = state.skuMap.findIndex(function (row) { return row.channelId === item.channelId; });
      if (idx === -1) state.skuMap.push(item);
      else state.skuMap[idx] = item;
      saveSkuMap();
      renderSkuTable();
      setSkuMsg(idx === -1 ? "已新增對照。" : "已更新對照。");
    });

    $("skuSearch").addEventListener("input", renderSkuTable);

    $("skuExportBtn").addEventListener("click", function () {
      downloadBlob(
        "sku-map.json",
        new Blob([JSON.stringify(state.skuMap, null, 2)], { type: "application/json" })
      );
    });

    $("skuImportInput").addEventListener("change", function () {
      var file = $("skuImportInput").files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var parsed = JSON.parse(String(reader.result || "[]"));
          if (!Array.isArray(parsed)) throw new Error("JSON 需為陣列");
          state.skuMap = cloneSkuMap(parsed);
          saveSkuMap();
          renderSkuTable();
          setSkuMsg("已匯入 " + state.skuMap.length + " 筆對照。");
        } catch (err) {
          setSkuMsg(err.message || "匯入失敗。", true);
        }
        $("skuImportInput").value = "";
      };
      reader.readAsText(file);
    });

    $("skuResetBtn").addEventListener("click", function () {
      if (!confirm("還原成原始 SKU 對照表？目前自訂內容會被覆蓋。")) return;
      state.skuMap = cloneSkuMap(DEFAULT_SKU_MAP);
      saveSkuMap();
      renderSkuTable();
      setSkuMsg("已還原預設對照。");
    });
  }

  loadSkuMap();
  bind();
  renderSkuTable();
})();
