// >>> EDIT ANIMATION SPEEDS HERE (ALL VALUES ARE MILLISECONDS) <<<
const ANIMATION_SPEEDS = {
  numberCount: 4000,
  trendCount: 4000,
  chartLineDraw: 4000,
  chartLineStagger: 360,
  donutSweep: 4000,
  numberLift: 4000,
  kpiProgress: 4000,
  miniBarRise: 4000,
  miniBarDelay2: 4000,
  miniBarDelay3: 4000,
  miniBarDelay5: 4000,
  shareBarGrow: 4000
};
const ALERT_LIMITS = {
  expenseIncreasePercent: 30,
  revenueDropPercent: 25,
  marginDropPoints: 5
};

const COLORS = ["#5b91f0", "#41c6a7", "#a18ae8", "#42b6d7", "#d981a0", "#8a9db8"];
const EXPENSE_FIELDS = [
  ["Cost of goods sold", "cogs"],
  ["Payroll", "payroll"],
  ["Rent", "rent"],
  ["Marketing", "marketing"],
  ["Software", "software"],
  ["Travel & other", "other_expenses"]
];
const CSV_COLUMNS = ["date", "revenue", "cogs", "payroll", "rent", "marketing", "software", "other_expenses"];
const CUSTOMER_COLUMNS = ["customer_name", "email", "segment", "lifetime_value", "last_activity", "status"];
const BUDGET_CATEGORY_FIELDS = new Map([
  ["salaries", "payroll"],
  ["salary", "payroll"],
  ["payroll", "payroll"],
  ["rent", "rent"],
  ["marketing", "marketing"],
  ["technology", "software"],
  ["software", "software"],
  ["logistics", "other_expenses"],
  ["travel", "other_expenses"],
  ["utilities", "other_expenses"],
  ["other", "other_expenses"],
  ["other expenses", "other_expenses"]
]);
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const compactMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
let records = [];
let dailyRecords = [];
let dailyDataAvailable = false;
let customers = [];
let sampleCustomers = [];
let customerDataSource = "sample";
let customerDirectoryRevision = 0;
let budgetDataAvailable = false;
let businessDatasetActive = false;
let businessProductData = [];
let businessInvoiceData = [];
let departmentBudgetData = [];
let selectedImportResult = null;
let selectedImportFiles = [];
let sortExpensesByAmount = true;
let sortDetailsByAmount = true;
let toastTimer;
const numberAnimations = new WeakMap();

const $ = (selector) => document.querySelector(selector);
const normalizeHeader = (header) => header.replace(/^\uFEFF/, "").trim().toLowerCase();
function animateNumber(element, target, format, duration = ANIMATION_SPEEDS.numberCount) {
  if (!Number.isFinite(target)) return;
  const previous = numberAnimations.get(element);
  const finalText = format(target);
  if (previous?.target === target && previous.finalText === finalText) return;
  if (previous?.frame) cancelAnimationFrame(previous.frame);
  const start = previous?.current ?? 0;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    element.classList.remove("number-updating");
    element.textContent = finalText;
    numberAnimations.set(element, { current: target, target, finalText, frame: 0 });
    return;
  }
  element.classList.remove("number-updating");
  void element.offsetWidth;
  element.classList.add("number-updating");
  const startedAt = performance.now();
  const state = { current: start, target, finalText, frame: 0 };
  const update = (now) => {
    const progress = Math.min(1, (now - startedAt) / duration);
    const eased = 1 - (1 - progress) ** 3;
    state.current = start + (target - start) * eased;
    element.textContent = progress === 1 ? finalText : format(state.current);
    if (progress < 1) {
      state.frame = requestAnimationFrame(update);
    } else {
      state.current = target;
      state.frame = 0;
    }
  };
  numberAnimations.set(element, state);
  state.frame = requestAnimationFrame(update);
}

function animateChartLines(container, duration = ANIMATION_SPEEDS.chartLineDraw) {
  if (!container.getClientRects().length || container.closest("details:not([open])") || container.closest("[hidden]")) return;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  container.querySelectorAll(".chart-line").forEach((line, index) => {
    const length = line.getTotalLength();
    line.style.transition = "none";
    if (!line.classList.contains("chart-line-projection")) {
      line.style.strokeDasharray = `${length} ${length}`;
    }
    line.style.strokeDashoffset = reducedMotion ? "0" : String(length);
    if (!reducedMotion) {
      requestAnimationFrame(() => {
        line.style.transition = `stroke-dashoffset ${duration + index * ANIMATION_SPEEDS.chartLineStagger}ms cubic-bezier(.22,.8,.25,1)`;
        line.style.strokeDashoffset = "0";
      });
    }
  });
}

function animateDonutFill(donut) {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  donut.style.transition = "none";
  donut.style.setProperty("--donut-progress", "0%");
  void donut.offsetWidth;
  if (reducedMotion) {
    donut.style.setProperty("--donut-progress", "100%");
    return;
  }
  donut.style.transition = `--donut-progress ${ANIMATION_SPEEDS.donutSweep}ms linear`;
  requestAnimationFrame(() => donut.style.setProperty("--donut-progress", "100%"));
}

function applyAnimationSpeedStyles() {
  const root = document.documentElement;
  root.style.setProperty("--motion-number-lift", `${ANIMATION_SPEEDS.numberLift}ms`);
  root.style.setProperty("--motion-kpi-progress", `${ANIMATION_SPEEDS.kpiProgress}ms`);
  root.style.setProperty("--motion-mini-bar-rise", `${ANIMATION_SPEEDS.miniBarRise}ms`);
  root.style.setProperty("--motion-mini-bar-delay-2", `${ANIMATION_SPEEDS.miniBarDelay2}ms`);
  root.style.setProperty("--motion-mini-bar-delay-3", `${ANIMATION_SPEEDS.miniBarDelay3}ms`);
  root.style.setProperty("--motion-mini-bar-delay-5", `${ANIMATION_SPEEDS.miniBarDelay5}ms`);
  root.style.setProperty("--motion-share-bar-grow", `${ANIMATION_SPEEDS.shareBarGrow}ms`);
}

const parseCsvRows = (text) => {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const character = text[i];
    if (quoted && character === '"' && text[i + 1] === '"') {
      field += '"';
      i += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (!quoted && character === ",") {
      row.push(field.trim());
      field = "";
    } else if (!quoted && (character === "\n" || character === "\r")) {
      if (character === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field.trim());
      field = "";
      if (row.some((cell) => cell !== "")) rows.push(row);
      row = [];
    } else {
      field += character;
    }
  }
  if (field || row.length) {
    row.push(field.trim());
    if (row.some((cell) => cell !== "")) rows.push(row);
  }
  return rows;
};

function parseFinancialDate(value, rowNumber) {
  const dateMatch = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value);
  if (!dateMatch) throw new Error(`Invalid date on CSV row ${rowNumber}. Use YYYY-MM or YYYY-MM-DD.`);
  const year = Number(dateMatch[1]);
  const month = Number(dateMatch[2]);
  const day = dateMatch[3] ? Number(dateMatch[3]) : null;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (!daysInMonth || (day !== null && (day < 1 || day > daysInMonth))) {
    throw new Error(`Invalid date on CSV row ${rowNumber}. Use a valid YYYY-MM or YYYY-MM-DD date.`);
  }
  return { period: `${dateMatch[1]}-${dateMatch[2]}`, isDaily: day !== null };
}

function parseCsvAmount(value, column, rowNumber) {
  if (value.trim() === "") throw new Error(`Missing ${column} value on CSV row ${rowNumber}.`);
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) throw new Error(`Invalid ${column} value on CSV row ${rowNumber}.`);
  return amount;
}

function buildCustomerRecords(groupedByCustomer) {
  return [...groupedByCustomer.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((customer, index) => {
      const initials = customer.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
      return {
        ...customer,
        email: "",
        segment: "—",
        status: "In CSV",
        initials,
        color: ["amber", "teal", "violet", "rose", "blue", "gold"][index % 6]
      };
    });
}

const parseCsv = (text) => {
  const rows = parseCsvRows(text);
  const headerIndex = rows.findIndex((candidate) => {
    const candidateHeaders = candidate.map(normalizeHeader);
    return CSV_COLUMNS.every((column) => candidateHeaders.includes(column));
  });
  if (headerIndex === -1) {
    throw new Error(`Could not find a monthly data header. Expected columns: ${CSV_COLUMNS.join(", ")}.`);
  }
  const headers = rows[headerIndex].map(normalizeHeader);
  const missing = CSV_COLUMNS.filter((column) => !headers.includes(column));
  if (missing.length) throw new Error(`Missing required columns: ${missing.join(", ")}.`);
  const dataRows = rows.slice(headerIndex + 1);
  if (!dataRows.length) throw new Error("The CSV header was found, but it contains no monthly data rows.");
  const groupedByMonth = new Map();
  const groupedByDay = new Map();
  const groupedByCustomer = new Map();
  const hasCustomerNames = headers.includes("customer_name");
  let hasDailyDates = false;
  let hasMonthlyDates = false;
  dataRows.forEach((cells, index) => {
    const item = Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ""]));
    const rowNumber = headerIndex + index + 2;
    const { period, isDaily } = parseFinancialDate(item.date, rowNumber);
    if (isDaily) hasDailyDates = true;
    else hasMonthlyDates = true;
    if (!groupedByMonth.has(period)) {
      groupedByMonth.set(period, { date: period, ...Object.fromEntries(CSV_COLUMNS.slice(1).map((column) => [column, 0])) });
    }
    const parsed = groupedByMonth.get(period);
    let dailyRecord;
    if (isDaily) {
      if (!groupedByDay.has(item.date)) groupedByDay.set(item.date, createDailyRecord(item.date));
      dailyRecord = groupedByDay.get(item.date);
    }
    const customerName = hasCustomerNames ? item.customer_name.trim() : "";
    for (const column of CSV_COLUMNS.slice(1)) {
      const value = Number(item[column]);
      if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid ${column} value on CSV row ${rowNumber}.`);
      parsed[column] += value;
      if (dailyRecord) dailyRecord[column] += value;
      if (column === "revenue" && customerName) {
        const key = customerName.toLowerCase();
        if (!groupedByCustomer.has(key)) {
          groupedByCustomer.set(key, { name: customerName, value: 0, activity: item.date });
        }
        const customer = groupedByCustomer.get(key);
        customer.value += value;
        if (item.date > customer.activity) customer.activity = item.date;
      }
    }
  });
  const customerRecords = hasCustomerNames ? buildCustomerRecords(groupedByCustomer) : null;
  return {
    records: [...groupedByMonth.values()].sort((a, b) => a.date.localeCompare(b.date)),
    dailyRecords: hasDailyDates && !hasMonthlyDates ? [...groupedByDay.values()].sort((a, b) => a.date.localeCompare(b.date)) : [],
    sourceRows: dataRows.length,
    sourceGranularity: hasDailyDates ? "daily" : "monthly",
    customerRecords
  };
};

function findCsvHeaderIndex(rows, requiredColumns) {
  return rows.findIndex((candidate) => {
    const headers = candidate.map(normalizeHeader);
    return requiredColumns.every((column) => headers.includes(column));
  });
}

function createMonthlyRecord(date) {
  return {
    date,
    ...Object.fromEntries(CSV_COLUMNS.slice(1).map((column) => [column, 0])),
    budgets: {}
  };
}

function createDailyRecord(date) {
  return {
    date,
    ...Object.fromEntries(CSV_COLUMNS.slice(1).map((column) => [column, 0])),
    budgets: {}
  };
}

function parseSalesTransactionsCsv(text) {
  const rows = parseCsvRows(text);
  const headerIndex = findCsvHeaderIndex(rows, ["date", "revenue", "cogs"]);
  if (headerIndex === -1) throw new Error("Sales CSV must include date, revenue, and cogs columns.");
  const headers = rows[headerIndex].map(normalizeHeader);
  const dataRows = rows.slice(headerIndex + 1);
  if (!dataRows.length) throw new Error("The sales CSV contains no transaction rows.");
  const groupedByMonth = new Map();
  const groupedByDay = new Map();
  const groupedByCustomer = new Map();
  const hasCustomerNames = headers.includes("customer_name");
  let hasDailyDates = false;
  let hasMonthlyDates = false;
  dataRows.forEach((cells, index) => {
    const item = Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ""]));
    const rowNumber = headerIndex + index + 2;
    const { period, isDaily } = parseFinancialDate(item.date, rowNumber);
    const revenue = parseCsvAmount(item.revenue, "revenue", rowNumber);
    const cogs = parseCsvAmount(item.cogs, "cogs", rowNumber);
    if (isDaily) hasDailyDates = true;
    else hasMonthlyDates = true;
    if (!groupedByMonth.has(period)) groupedByMonth.set(period, createMonthlyRecord(period));
    const record = groupedByMonth.get(period);
    record.revenue += revenue;
    record.cogs += cogs;
    if (isDaily) {
      if (!groupedByDay.has(item.date)) groupedByDay.set(item.date, createDailyRecord(item.date));
      groupedByDay.get(item.date).revenue += revenue;
      groupedByDay.get(item.date).cogs += cogs;
    }
    const customerName = hasCustomerNames ? item.customer_name.trim() : "";
    if (customerName) {
      const key = customerName.toLowerCase();
      if (!groupedByCustomer.has(key)) {
        groupedByCustomer.set(key, { name: customerName, value: 0, activity: item.date });
      }
      const customer = groupedByCustomer.get(key);
      customer.value += revenue;
      if (item.date > customer.activity) customer.activity = item.date;
    }
  });
  return {
    kind: "sales",
    label: "Sales transactions",
    sourceRows: dataRows.length,
    sourceGranularity: hasDailyDates ? "daily" : "monthly",
    records: [...groupedByMonth.values()].sort((a, b) => a.date.localeCompare(b.date)),
    dailyRecords: hasDailyDates && !hasMonthlyDates ? [...groupedByDay.values()].sort((a, b) => a.date.localeCompare(b.date)) : [],
    customerRecords: hasCustomerNames ? buildCustomerRecords(groupedByCustomer) : null
  };
}

function parseExpensesBudgetCsv(text) {
  const rows = parseCsvRows(text);
  const headerIndex = findCsvHeaderIndex(rows, ["month", "category", "amount", "budget"]);
  if (headerIndex === -1) throw new Error("Expense CSV must include month, category, amount, and budget columns.");
  const headers = rows[headerIndex].map(normalizeHeader);
  const dataRows = rows.slice(headerIndex + 1);
  if (!dataRows.length) throw new Error("The expense CSV contains no budget rows.");
  const byMonth = new Map();
  dataRows.forEach((cells, index) => {
    const item = Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ""]));
    const rowNumber = headerIndex + index + 2;
    const { period, isDaily } = parseFinancialDate(item.month, rowNumber);
    if (isDaily) throw new Error(`Invalid month on expense CSV row ${rowNumber}. Use YYYY-MM.`);
    const category = item.category.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
    const field = BUDGET_CATEGORY_FIELDS.get(category);
    if (!field) throw new Error(`Unknown expense category "${item.category}" on CSV row ${rowNumber}.`);
    const amount = parseCsvAmount(item.amount, "amount", rowNumber);
    const budget = parseCsvAmount(item.budget, "budget", rowNumber);
    if (!byMonth.has(period)) byMonth.set(period, { actual: {}, budget: {} });
    const month = byMonth.get(period);
    month.actual[field] = (month.actual[field] ?? 0) + amount;
    month.budget[field] = (month.budget[field] ?? 0) + budget;
  });
  return { kind: "expenses", label: "Expenses budget", sourceRows: dataRows.length, byMonth };
}

function cleanDimension(value) {
  return value.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

function parseFinancialDateDetails(value, rowNumber) {
  const parsed = parseFinancialDate(value, rowNumber);
  const [year, month] = parsed.period.split("-").map(Number);
  const day = parsed.isDaily ? Number(value.slice(-2)) : 1;
  return {
    ...parsed,
    date: `${parsed.period}-${String(day).padStart(2, "0")}`,
    dayOrdinal: Date.UTC(year, month - 1, day) / 86400000
  };
}

function parseBusinessSalesCsv(text) {
  const rows = parseCsvRows(text);
  const required = ["order_id", "date", "customer_id", "product_id", "quantity", "unit_price", "discount"];
  const headerIndex = findCsvHeaderIndex(rows, required);
  if (headerIndex === -1) throw new Error(`sales.csv must include ${required.join(", ")}.`);
  const headers = rows[headerIndex].map(normalizeHeader);
  const dataRows = rows.slice(headerIndex + 1);
  if (!dataRows.length) throw new Error("sales.csv contains no order lines.");
  const orders = new Map();
  dataRows.forEach((cells, index) => {
    const item = Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ""]));
    const rowNumber = headerIndex + index + 2;
    const orderId = item.order_id.trim();
    const customerId = item.customer_id.trim();
    const productId = item.product_id.trim();
    if (!orderId || !customerId || !productId) {
      throw new Error(`Missing order_id, customer_id, or product_id on sales.csv row ${rowNumber}.`);
    }
    const { period, date, dayOrdinal, isDaily } = parseFinancialDateDetails(item.date, rowNumber);
    const quantity = parseCsvAmount(item.quantity, "quantity", rowNumber);
    const unitPrice = parseCsvAmount(item.unit_price, "unit_price", rowNumber);
    const discount = parseCsvAmount(item.discount, "discount", rowNumber);
    if (quantity <= 0) throw new Error(`Quantity must be greater than zero on sales.csv row ${rowNumber}.`);
    if (discount > 100) throw new Error(`Discount must be between 0 and 100 on sales.csv row ${rowNumber}.`);
    if (!orders.has(orderId)) orders.set(orderId, { orderId, customerId, lines: [], invoiceRows: [], salesValue: 0 });
    const order = orders.get(orderId);
    if (order.customerId !== customerId) throw new Error(`Order ${orderId} has multiple customer_id values.`);
    const line = {
      orderId,
      customerId,
      productId,
      period,
      date,
      dayOrdinal,
      isDaily,
      quantity,
      unitPrice,
      discount,
      salesValue: quantity * unitPrice * (1 - discount / 100)
    };
    order.salesValue += line.salesValue;
    order.lines.push(line);
  });
  return { kind: "retailSales", label: "Sales transactions", sourceRows: dataRows.length, orders };
}

function parseBusinessCustomersCsv(text) {
  const rows = parseCsvRows(text);
  const required = ["customer_id", "name", "region", "segment", "signup_date"];
  const headerIndex = findCsvHeaderIndex(rows, required);
  if (headerIndex === -1) throw new Error(`customers.csv must include ${required.join(", ")}.`);
  const headers = rows[headerIndex].map(normalizeHeader);
  const dataRows = rows.slice(headerIndex + 1);
  if (!dataRows.length) throw new Error("customers.csv contains no customer records.");
  const customers = new Map();
  dataRows.forEach((cells, index) => {
    const item = Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ""]));
    const rowNumber = headerIndex + index + 2;
    const customerId = item.customer_id.trim();
    const name = item.name.trim();
    const region = item.region.trim();
    const segment = item.segment.trim();
    if (!customerId || !name || !region || !segment) {
      throw new Error(`Missing customer_id, name, region, or segment on customers.csv row ${rowNumber}.`);
    }
    parseFinancialDate(item.signup_date, rowNumber);
    if (customers.has(customerId)) throw new Error(`Duplicate customer_id "${customerId}" in customers.csv.`);
    const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
    customers.set(customerId, {
      customerId,
      name,
      region,
      segment,
      signupDate: item.signup_date.trim(),
      value: 0,
      activity: "—",
      email: "",
      status: "In CSV",
      initials,
      color: ["amber", "teal", "violet", "rose", "blue", "gold"][index % 6]
    });
  });
  return { kind: "customerProfiles", label: "Customer directory", sourceRows: dataRows.length, customers };
}

function parseBusinessProductsCsv(text) {
  const rows = parseCsvRows(text);
  const required = ["product_id", "name", "category", "unit_cost", "list_price"];
  const headerIndex = findCsvHeaderIndex(rows, required);
  if (headerIndex === -1) throw new Error(`products.csv must include ${required.join(", ")}.`);
  const headers = rows[headerIndex].map(normalizeHeader);
  const dataRows = rows.slice(headerIndex + 1);
  if (!dataRows.length) throw new Error("products.csv contains no product records.");
  const products = new Map();
  dataRows.forEach((cells, index) => {
    const item = Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ""]));
    const rowNumber = headerIndex + index + 2;
    const productId = item.product_id.trim();
    const name = item.name.trim();
    const category = item.category.trim();
    if (!productId || !name || !category) {
      throw new Error(`Missing product_id, name, or category on products.csv row ${rowNumber}.`);
    }
    if (products.has(productId)) throw new Error(`Duplicate product_id "${productId}" in products.csv.`);
    products.set(productId, {
      productId,
      name,
      category,
      unitCost: parseCsvAmount(item.unit_cost, "unit_cost", rowNumber),
      listPrice: parseCsvAmount(item.list_price, "list_price", rowNumber),
      periods: new Map()
    });
  });
  return { kind: "productCatalog", label: "Product catalog", sourceRows: dataRows.length, products };
}

function parseBusinessExpensesCsv(text) {
  const rows = parseCsvRows(text);
  const required = ["expense_id", "date", "department", "category", "vendor", "amount"];
  const headerIndex = findCsvHeaderIndex(rows, required);
  if (headerIndex === -1) throw new Error(`expenses.csv must include ${required.join(", ")}.`);
  const headers = rows[headerIndex].map(normalizeHeader);
  const dataRows = rows.slice(headerIndex + 1);
  if (!dataRows.length) throw new Error("expenses.csv contains no expense records.");
  const expenseIds = new Set();
  const byMonth = new Map();
  const byDate = new Map();
  const dimensions = new Map();
  let hasDailyDates = false;
  let hasMonthlyDates = false;
  dataRows.forEach((cells, index) => {
    const item = Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ""]));
    const rowNumber = headerIndex + index + 2;
    const expenseId = item.expense_id.trim();
    const department = item.department.trim();
    const category = item.category.trim();
    if (!expenseId || !department || !category) {
      throw new Error(`Missing expense_id, department, or category on expenses.csv row ${rowNumber}.`);
    }
    if (expenseIds.has(expenseId)) throw new Error(`Duplicate expense_id "${expenseId}" in expenses.csv.`);
    expenseIds.add(expenseId);
    const { period, date, isDaily } = parseFinancialDateDetails(item.date, rowNumber);
    if (isDaily) hasDailyDates = true;
    else hasMonthlyDates = true;
    const amount = parseCsvAmount(item.amount, "amount", rowNumber);
    const field = BUDGET_CATEGORY_FIELDS.get(cleanDimension(category)) ?? "other_expenses";
    if (!byMonth.has(period)) byMonth.set(period, Object.fromEntries(CSV_COLUMNS.slice(1).map((column) => [column, 0])));
    byMonth.get(period)[field] += amount;
    if (isDaily) {
      if (!byDate.has(date)) byDate.set(date, createDailyRecord(date));
      byDate.get(date)[field] += amount;
    }
    const key = `${period}\u0000${cleanDimension(department)}\u0000${cleanDimension(category)}`;
    if (!dimensions.has(key)) dimensions.set(key, { period, department, category, actual: 0, budget: 0, hasBudget: false });
    dimensions.get(key).actual += amount;
  });
  return {
    kind: "detailedExpenses",
    label: "Expense transactions",
    sourceRows: dataRows.length,
    byMonth,
    byDate,
    dailyComplete: hasDailyDates && !hasMonthlyDates,
    dimensions
  };
}

function parseBusinessBudgetsCsv(text) {
  const rows = parseCsvRows(text);
  const required = ["month", "department", "category", "budget_amount"];
  const headerIndex = findCsvHeaderIndex(rows, required);
  if (headerIndex === -1) throw new Error(`budget.csv must include ${required.join(", ")}.`);
  const headers = rows[headerIndex].map(normalizeHeader);
  const dataRows = rows.slice(headerIndex + 1);
  if (!dataRows.length) throw new Error("budget.csv contains no budget records.");
  const byMonth = new Map();
  const dimensions = new Map();
  dataRows.forEach((cells, index) => {
    const item = Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ""]));
    const rowNumber = headerIndex + index + 2;
    const department = item.department.trim();
    const category = item.category.trim();
    if (!department || !category) throw new Error(`Missing department or category on budget.csv row ${rowNumber}.`);
    const { period, isDaily } = parseFinancialDate(item.month, rowNumber);
    if (isDaily) throw new Error(`budget.csv month must use YYYY-MM on row ${rowNumber}.`);
    const budget = parseCsvAmount(item.budget_amount, "budget_amount", rowNumber);
    const field = BUDGET_CATEGORY_FIELDS.get(cleanDimension(category)) ?? "other_expenses";
    if (!byMonth.has(period)) byMonth.set(period, {});
    byMonth.get(period)[field] = (byMonth.get(period)[field] ?? 0) + budget;
    const key = `${period}\u0000${cleanDimension(department)}\u0000${cleanDimension(category)}`;
    if (!dimensions.has(key)) dimensions.set(key, { period, department, category, actual: 0, budget: 0, hasBudget: true });
    dimensions.get(key).budget += budget;
    dimensions.get(key).hasBudget = true;
  });
  return { kind: "detailedBudgets", label: "Monthly budgets", sourceRows: dataRows.length, byMonth, dimensions };
}

function parseBusinessInvoicesCsv(text) {
  const rows = parseCsvRows(text);
  const required = ["invoice_id", "order_id", "issue_date", "due_date", "paid_date", "amount"];
  const headerIndex = findCsvHeaderIndex(rows, required);
  if (headerIndex === -1) throw new Error(`invoices.csv must include ${required.join(", ")}.`);
  const headers = rows[headerIndex].map(normalizeHeader);
  const dataRows = rows.slice(headerIndex + 1);
  if (!dataRows.length) throw new Error("invoices.csv contains no invoice records.");
  const invoiceIds = new Set();
  const invoices = [];
  dataRows.forEach((cells, index) => {
    const item = Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ""]));
    const rowNumber = headerIndex + index + 2;
    const invoiceId = item.invoice_id.trim();
    const orderId = item.order_id.trim();
    if (!invoiceId || !orderId) throw new Error(`Missing invoice_id or order_id on invoices.csv row ${rowNumber}.`);
    if (invoiceIds.has(invoiceId)) throw new Error(`Duplicate invoice_id "${invoiceId}" in invoices.csv.`);
    invoiceIds.add(invoiceId);
    const issue = parseFinancialDateDetails(item.issue_date, rowNumber);
    const due = parseFinancialDateDetails(item.due_date, rowNumber);
    const paidValue = item.paid_date.trim();
    const paid = paidValue ? parseFinancialDateDetails(paidValue, rowNumber) : null;
    if (due.dayOrdinal < issue.dayOrdinal) throw new Error(`Invoice ${invoiceId} is due before its issue date.`);
    if (paid && paid.dayOrdinal < issue.dayOrdinal) throw new Error(`Invoice ${invoiceId} was paid before its issue date.`);
    invoices.push({
      invoiceId,
      orderId,
      issueDate: issue.date,
      issuePeriod: issue.period,
      issueOrdinal: issue.dayOrdinal,
      issueIsDaily: issue.isDaily,
      dueDate: due.date,
      dueOrdinal: due.dayOrdinal,
      paidDate: paid?.date ?? "",
      paidOrdinal: paid?.dayOrdinal ?? null,
      amount: parseCsvAmount(item.amount, "amount", rowNumber)
    });
  });
  return {
    kind: "invoices",
    label: "Invoices",
    sourceRows: dataRows.length,
    invoices,
    dailyComplete: invoices.every((invoice) => invoice.issueIsDaily)
  };
}

function parseMonthlyReportCsv(text) {
  const rows = parseCsvRows(text);
  const headerIndex = findCsvHeaderIndex(rows, ["metric", "value"]);
  if (headerIndex === -1) throw new Error("Monthly report CSV must include Metric and Value columns.");
  const headers = rows[headerIndex].map(normalizeHeader);
  const dataRows = rows.slice(headerIndex + 1);
  const monthlyRevenue = new Map();
  const summary = {};
  let hasRevenueSeriesHeader = false;
  dataRows.forEach((cells, index) => {
    const item = Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ""]));
    const rowNumber = headerIndex + index + 2;
    const metric = item.metric.trim().toLowerCase();
    const value = item.value.trim();
    if (metric === "date" && value.toLowerCase() === "revenue") {
      hasRevenueSeriesHeader = true;
      return;
    }
    if (metric === "revenue" || metric === "total expenses" || metric === "net profit") {
      if (metric === "net profit") {
        const amount = Number(value);
        if (value === "" || !Number.isFinite(amount)) throw new Error(`Invalid ${metric} value on CSV row ${rowNumber}.`);
        summary[metric] = amount;
      } else {
        summary[metric] = parseCsvAmount(value, metric, rowNumber);
      }
      return;
    }
    if (/^\d{4}-\d{2}$/.test(metric)) {
      const { period, isDaily } = parseFinancialDate(metric, rowNumber);
      if (isDaily) throw new Error(`Invalid month on report CSV row ${rowNumber}.`);
      if (monthlyRevenue.has(period)) throw new Error(`Duplicate month ${period} in monthly report CSV.`);
      monthlyRevenue.set(period, parseCsvAmount(value, "revenue", rowNumber));
    }
  });
  if (!hasRevenueSeriesHeader || !monthlyRevenue.size) {
    throw new Error("Monthly report must contain a date,revenue marker followed by YYYY-MM revenue rows.");
  }
  return { kind: "report", label: "Monthly report", sourceRows: monthlyRevenue.size, monthlyRevenue, summary };
}

function parseImportCsv(text) {
  const rows = parseCsvRows(text);
  const headers = rows.map((row) => row.map(normalizeHeader));
  const hasColumns = (columns) => headers.some((candidate) => columns.every((column) => candidate.includes(column)));
  if (hasColumns(["order_id", "date", "customer_id", "product_id", "quantity", "unit_price", "discount"])) {
    return parseBusinessSalesCsv(text);
  }
  if (hasColumns(["customer_id", "name", "region", "segment", "signup_date"])) {
    return parseBusinessCustomersCsv(text);
  }
  if (hasColumns(["product_id", "name", "category", "unit_cost", "list_price"])) {
    return parseBusinessProductsCsv(text);
  }
  if (hasColumns(["expense_id", "date", "department", "category", "vendor", "amount"])) {
    return parseBusinessExpensesCsv(text);
  }
  if (hasColumns(["month", "department", "category", "budget_amount"])) {
    return parseBusinessBudgetsCsv(text);
  }
  if (hasColumns(["invoice_id", "order_id", "issue_date", "due_date", "paid_date", "amount"])) {
    return parseBusinessInvoicesCsv(text);
  }
  if (hasColumns(CSV_COLUMNS)) {
    const reportHeaderIndex = findCsvHeaderIndex(rows, ["metric", "value"]);
    const hasMonthlySeries = reportHeaderIndex !== -1
      && rows.slice(reportHeaderIndex + 1).some((row) => /^\d{4}-\d{2}$/.test((row[0] ?? "").trim()));
    const reportCandidate = hasMonthlySeries ? parseMonthlyReportCsv(text) : null;
    return {
      kind: "financial",
      label: reportCandidate ? "Monthly report / normalized data" : "Normalized financial data",
      ...parseCsv(text),
      reportCandidate
    };
  }
  if (hasColumns(["metric", "value"])) return parseMonthlyReportCsv(text);
  if (hasColumns(["date", "revenue", "cogs"])) return parseSalesTransactionsCsv(text);
  if (hasColumns(["month", "category", "amount", "budget"])) return parseExpensesBudgetCsv(text);
  throw new Error("Unsupported CSV. Select a normalized financial file, sales transactions, expenses budget, or monthly report.");
}

function validateMonthlyReport(report, sales, records) {
  if (!report) return;
  const salesByMonth = new Map(sales.records.map((record) => [record.date, record]));
  if (report.monthlyRevenue.size !== salesByMonth.size) {
    throw new Error("Monthly report and sales transactions cover different numbers of months.");
  }
  for (const [month, reportRevenue] of report.monthlyRevenue) {
    const salesRecord = salesByMonth.get(month);
    if (!salesRecord || Math.abs(reportRevenue - salesRecord.revenue) > 0.02) {
      throw new Error(`Monthly report revenue does not match sales transactions for ${month}.`);
    }
  }
  const salesRevenue = sales.records.reduce((sum, record) => sum + record.revenue, 0);
  if (report.summary.revenue !== undefined && Math.abs(report.summary.revenue - salesRevenue) > 0.02) {
    throw new Error("Monthly report total revenue does not match sales transactions.");
  }
  const combinedTotals = totals(records);
  if (report.summary["total expenses"] !== undefined
    && Math.abs(report.summary["total expenses"] - combinedTotals.expenses) > 0.02) {
    throw new Error("Monthly report total expenses do not match sales and expense actuals.");
  }
  if (report.summary["net profit"] !== undefined
    && Math.abs(report.summary["net profit"] - combinedTotals.profit) > 0.02) {
    throw new Error("Monthly report net profit does not match the merged data.");
  }
}

function addProductPeriod(product, period) {
  if (!product.periods.has(period)) {
    product.periods.set(period, { quantity: 0, revenue: 0, cogs: 0 });
  }
  return product.periods.get(period);
}

function combineBusinessSources(kinds) {
  const sales = kinds.get("retailSales");
  const customerSource = kinds.get("customerProfiles");
  const productSource = kinds.get("productCatalog");
  const expenses = kinds.get("detailedExpenses");
  const budgets = kinds.get("detailedBudgets");
  const invoiceSource = kinds.get("invoices");
  const products = productSource.products;
  const customers = customerSource.customers;
  const invoices = invoiceSource.invoices;
  const byMonth = new Map();
  const byDate = new Map();
  const salesHaveDailyDates = [...sales.orders.values()].every((order) => order.lines.every((line) => line.isDaily));
  const dailyComplete = salesHaveDailyDates && expenses.dailyComplete && invoiceSource.dailyComplete;
  const ensureMonth = (period) => {
    if (!byMonth.has(period)) byMonth.set(period, createMonthlyRecord(period));
    return byMonth.get(period);
  };
  const ensureDay = (date) => {
    if (!byDate.has(date)) byDate.set(date, createDailyRecord(date));
    return byDate.get(date);
  };

  sales.orders.forEach((order) => {
    const customer = customers.get(order.customerId);
    if (!customer) throw new Error(`Unknown customer_id "${order.customerId}" in sales.csv.`);
    order.lines.forEach((line) => {
      const product = products.get(line.productId);
      if (!product) throw new Error(`Unknown product_id "${line.productId}" in sales.csv.`);
      const cogs = line.quantity * product.unitCost;
      line.cogs = cogs;
      ensureMonth(line.period).cogs += cogs;
      if (line.isDaily) ensureDay(line.date).cogs += cogs;
      const productPeriod = addProductPeriod(product, line.period);
      productPeriod.quantity += line.quantity;
      productPeriod.cogs += cogs;
    });
  });

  invoices.forEach((invoice) => {
    const order = sales.orders.get(invoice.orderId);
    if (!order) throw new Error(`Invoice ${invoice.invoiceId} references unknown order_id "${invoice.orderId}".`);
    order.invoiceRows.push(invoice);
  });

  sales.orders.forEach((order) => {
    const customer = customers.get(order.customerId);
    if (!order.invoiceRows.length) {
      order.lines.forEach((line) => {
        ensureMonth(line.period).revenue += line.salesValue;
        if (line.isDaily) ensureDay(line.date).revenue += line.salesValue;
        addProductPeriod(products.get(line.productId), line.period).revenue += line.salesValue;
        customer.value += line.salesValue;
        if (customer.activity === "—" || line.date > customer.activity) customer.activity = line.date;
      });
      return;
    }

    if (order.salesValue === 0 && order.invoiceRows.some((invoice) => invoice.amount > 0)) {
      throw new Error(`Order ${order.orderId} has invoice revenue but no positive sales line value to allocate it across.`);
    }
    order.invoiceRows.forEach((invoice) => {
      ensureMonth(invoice.issuePeriod).revenue += invoice.amount;
      if (invoice.issueIsDaily) ensureDay(invoice.issueDate).revenue += invoice.amount;
      customer.value += invoice.amount;
      const activityDate = invoice.paidDate || invoice.issueDate;
      if (customer.activity === "—" || activityDate > customer.activity) customer.activity = activityDate;
      invoice.customerName = customer.name;
      order.lines.forEach((line) => {
        if (!order.salesValue) return;
        const allocation = invoice.amount * line.salesValue / order.salesValue;
        addProductPeriod(products.get(line.productId), invoice.issuePeriod).revenue += allocation;
      });
    });
  });

  expenses.byMonth.forEach((amounts, period) => {
    const record = ensureMonth(period);
    Object.entries(amounts).forEach(([field, amount]) => {
      record[field] += amount;
    });
    expenses.byDate.forEach((amounts, date) => {
      const record = ensureDay(date);
      Object.entries(amounts).forEach(([field, amount]) => {
        record[field] += amount;
      });
    });
  });
  budgets.byMonth.forEach((amounts, period) => {
    const record = ensureMonth(period);
    Object.entries(amounts).forEach(([field, amount]) => {
      record.budgets[field] = (record.budgets[field] ?? 0) + amount;
    });
  });

  const dimensionRows = new Map();
  [expenses.dimensions, budgets.dimensions].forEach((dimensions) => {
    dimensions.forEach((dimension, key) => {
      if (!dimensionRows.has(key)) {
        dimensionRows.set(key, { ...dimension });
        return;
      }
      const row = dimensionRows.get(key);
      row.actual += dimension.actual;
      row.budget += dimension.budget;
      row.hasBudget ||= dimension.hasBudget;
    });
  });

  const records = [...byMonth.values()].sort((a, b) => a.date.localeCompare(b.date));
  const customerRecords = [...customers.values()].sort((a, b) => a.name.localeCompare(b.name));
  const uninvoicedOrders = [...sales.orders.values()].filter((order) => !order.invoiceRows.length).length;
  const fallbackNote = uninvoicedOrders
    ? ` ${uninvoicedOrders} order${uninvoicedOrders === 1 ? "" : "s"} without invoice${uninvoicedOrders === 1 ? "" : "s"} ${uninvoicedOrders === 1 ? "uses" : "use"} discounted sales-line totals.`
    : "";
  const warnings = uninvoicedOrders
    ? [`${uninvoicedOrders} order${uninvoicedOrders === 1 ? "" : "s"} without invoice${uninvoicedOrders === 1 ? "" : "s"} ${uninvoicedOrders === 1 ? "uses" : "use"} discounted sales-line totals.`]
    : [];
  const sourceRows = sales.sourceRows + customerSource.sourceRows + productSource.sourceRows
    + expenses.sourceRows + budgets.sourceRows + invoiceSource.sourceRows;
  return {
    kind: "business",
    records,
    dailyRecords: dailyComplete ? [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)) : [],
    sourceRows,
    sourceGranularity: "merged",
    customerRecords,
    customerDataSource: "financial",
    budgetDataAvailable: true,
    businessDatasetActive: true,
    products: [...products.values()],
    invoices,
    departmentBudgetRows: [...dimensionRows.values()],
    message: `Evaluated ${sales.orders.size.toLocaleString("en-US")} orders across ${records.length} months using invoice amounts for revenue.${fallbackNote}`,
    warnings
  };
}

function combineImportSources(sources) {
  const businessKinds = ["retailSales", "customerProfiles", "productCatalog", "detailedExpenses", "detailedBudgets", "invoices"];
  if (sources.some((source) => businessKinds.includes(source.kind))) {
    const kinds = new Map();
    sources.forEach((source) => {
      if (kinds.has(source.kind)) throw new Error(`Select only one ${source.label.toLowerCase()} file.`);
      kinds.set(source.kind, source);
    });
    const missing = businessKinds.filter((kind) => !kinds.has(kind)).map((kind) => ({
      retailSales: "sales.csv",
      customerProfiles: "customers.csv",
      productCatalog: "products.csv",
      detailedExpenses: "expenses.csv",
      detailedBudgets: "budget.csv",
      invoices: "invoices.csv"
    })[kind]);
    if (missing.length || sources.length !== businessKinds.length) {
      throw new Error(`For a complete evaluation, select all six required CSVs. Missing: ${missing.length ? missing.join(", ") : "remove unrelated files"}.`);
    }
    return combineBusinessSources(kinds);
  }

  let importSources = sources;
  const financialSources = sources.filter((source) => source.kind === "financial");
  if (financialSources.length) {
    if (sources.length === 1) {
      const source = financialSources[0];
      return {
        ...source,
        budgetDataAvailable: false,
        message: source.sourceGranularity === "daily"
          ? `Loaded ${source.sourceRows.toLocaleString("en-US")} daily rows and grouped them into ${source.records.length} months.`
          : `Loaded ${source.records.length} monthly records.`
      };
    }
    if (financialSources.length !== 1 || sources.length !== 3 || !financialSources[0].reportCandidate) {
      throw new Error("Upload a normalized financial CSV by itself, or use a monthly report with sales and expense CSVs.");
    }
    const reportSource = financialSources[0];
    importSources = sources
      .filter((source) => source !== reportSource)
      .concat({ ...reportSource.reportCandidate, kind: "report", label: "Monthly report" });
  }

  const kinds = new Map();
  importSources.forEach((source) => {
    if (kinds.has(source.kind)) throw new Error(`Select only one ${source.label.toLowerCase()} file.`);
    kinds.set(source.kind, source);
  });
  const sales = kinds.get("sales");
  const expenses = kinds.get("expenses");
  const report = kinds.get("report");
  if (!sales || !expenses) {
    throw new Error("For a complete import, select both the sales transactions and expenses budget CSVs. The monthly report is optional.");
  }

  const byMonth = new Map();
  const ensureMonth = (month) => {
    if (!byMonth.has(month)) byMonth.set(month, createMonthlyRecord(month));
    return byMonth.get(month);
  };
  sales.records.forEach((record) => {
    const merged = ensureMonth(record.date);
    merged.revenue += record.revenue;
    merged.cogs += record.cogs;
  });
  expenses.byMonth.forEach((data, month) => {
    const merged = ensureMonth(month);
    Object.entries(data.actual).forEach(([field, amount]) => {
      merged[field] += amount;
    });
    Object.assign(merged.budgets, data.budget);
  });
  const records = [...byMonth.values()].sort((a, b) => a.date.localeCompare(b.date));
  validateMonthlyReport(report, sales, records);

  const salesMonths = new Set(sales.records.map((record) => record.date));
  const expenseMonths = new Set(expenses.byMonth.keys());
  const unmatchedMonthCount = [...new Set([...salesMonths, ...expenseMonths])]
    .filter((month) => !salesMonths.has(month) || !expenseMonths.has(month)).length;
  const reportNote = report ? " Monthly report reconciled." : "";
  const warning = unmatchedMonthCount
    ? ` ${unmatchedMonthCount} months contain only sales or expense data.`
    : "";
  return {
    kind: "merged",
    records,
    dailyRecords: [],
    sourceRows: sales.sourceRows,
    sourceGranularity: "merged",
    customerRecords: sales.customerRecords,
    budgetDataAvailable: true,
    message: `Merged ${sales.sourceRows.toLocaleString("en-US")} sales rows and ${expenses.sourceRows.toLocaleString("en-US")} expense rows into ${records.length} months.${reportNote}${warning}`,
    warnings: unmatchedMonthCount ? [`${unmatchedMonthCount} months contain only sales or expense data.`] : [],
    sources: importSources
  };
}

function parseCustomerCsv(text) {
  const rows = parseCsvRows(text);
  const headerIndex = rows.findIndex((candidate) =>
    CUSTOMER_COLUMNS.every((column) => candidate.map(normalizeHeader).includes(column))
  );
  if (headerIndex === -1) {
    throw new Error(`Could not find a customer CSV header. Expected columns: ${CUSTOMER_COLUMNS.join(", ")}.`);
  }
  const headers = rows[headerIndex].map(normalizeHeader);
  const dataRows = rows.slice(headerIndex + 1);
  if (!dataRows.length) throw new Error("The customer CSV header was found, but it contains no customer rows.");
  const statuses = new Map(["Active", "At risk", "Prospect"].map((status) => [status.toLowerCase(), status]));
  const avatarColors = ["amber", "teal", "violet", "rose", "blue", "gold"];
  return dataRows.map((cells, index) => {
    const item = Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ""]));
    const rowNumber = headerIndex + index + 2;
    const name = item.customer_name.trim();
    const status = statuses.get(item.status.trim().toLowerCase());
    const value = Number(item.lifetime_value);
    if (!name) throw new Error(`Missing customer_name on customer CSV row ${rowNumber}.`);
    if (!status) throw new Error(`Invalid status on customer CSV row ${rowNumber}. Use Active, At risk, or Prospect.`);
    if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid lifetime_value on customer CSV row ${rowNumber}.`);
    const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
    return {
      name,
      email: item.email.trim(),
      segment: item.segment.trim(),
      value,
      activity: item.last_activity.trim(),
      status,
      initials,
      color: avatarColors[index % avatarColors.length]
    };
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function visibleRecords() {
  const period = $("#period-filter").value;
  if (period === "all") return records;
  return records.slice(-Number(period));
}

function aggregateRecords(items, granularity) {
  const grouped = new Map();
  items.forEach((item) => {
    const period = granularity === "yearly" ? item.date.slice(0, 4) : item.date.slice(0, 7);
    if (!grouped.has(period)) grouped.set(period, createMonthlyRecord(period));
    const aggregate = grouped.get(period);
    CSV_COLUMNS.slice(1).forEach((column) => {
      aggregate[column] += item[column];
    });
  });
  return [...grouped.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function recordsForGranularity(monthlyItems, granularity) {
  if (granularity === "daily") {
    const months = new Set(monthlyItems.map((item) => item.date));
    return dailyRecords.filter((item) => months.has(item.date.slice(0, 7)));
  }
  return granularity === "yearly" ? aggregateRecords(monthlyItems, granularity) : monthlyItems;
}

function granularityLabel(granularity) {
  return { daily: "day", monthly: "month", yearly: "year" }[granularity];
}

function periodAxisLabel(date, granularity, includeYear = false) {
  if (granularity === "yearly") return date.slice(0, 4);
  if (granularity === "daily") {
    const parsedDate = new Date(`${date}T00:00:00`);
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      ...(includeYear ? { year: "2-digit" } : {})
    }).format(parsedDate);
  }
  return monthLabel(date, includeYear);
}

function updateGranularityAvailability() {
  $("#granularity-note").hidden = dailyDataAvailable;
  ["#chart-granularity", "#forecast-granularity"].forEach((selector) => {
    const control = $(selector);
    const dailyOption = control.querySelector('option[value="daily"]');
    dailyOption.disabled = !dailyDataAvailable;
    if (!dailyDataAvailable && control.value === "daily") control.value = "monthly";
  });
}

function totals(items) {
  return items.reduce((sum, record) => {
    const expenses = EXPENSE_FIELDS.reduce((total, [, key]) => total + record[key], 0);
    sum.revenue += record.revenue;
    sum.expenses += expenses;
    sum.profit += record.revenue - expenses;
    return sum;
  }, { revenue: 0, expenses: 0, profit: 0 });
}

function percentChange(current, previous) {
  if (previous === 0) return current > 0 ? 100 : 0;
  return ((current - previous) / Math.abs(previous)) * 100;
}

function formatChange(value) {
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%`;
}

function setTrend(element, change, invert = false) {
  element.className = `trend-pill ${((change >= 0) !== invert) ? "positive" : "negative"}`;
  animateNumber(element, change, formatChange, ANIMATION_SPEEDS.trendCount);
}

function monthLabel(value, includeYear = false) {
  const date = new Date(`${value}-01T00:00:00`);
  return new Intl.DateTimeFormat("en-US", { month: "short", ...(includeYear ? { year: "2-digit" } : {}) }).format(date);
}

function monthOrdinal(value) {
  const [year, month] = value.split("-").map(Number);
  return year * 12 + month - 1;
}

function latestCompleteMonthIndex() {
  if (!records.length) return -1;
  const last = records[records.length - 1];
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  return last.date === currentMonth ? records.length - 2 : records.length - 1;
}

function renderChangeAlerts() {
  const currentIndex = latestCompleteMonthIndex();
  const current = records[currentIndex];
  const previous = records[currentIndex - 1];
  const list = $("#change-alerts");
  if (!current || !previous || monthOrdinal(current.date) - monthOrdinal(previous.date) !== 1) {
    $("#alert-period-label").textContent = "Requires two consecutive complete months.";
    list.innerHTML = '<li class="alert-empty">Not enough consecutive monthly data to evaluate changes.</li>';
    return;
  }

  const currentTotals = totals([current]);
  const previousTotals = totals([previous]);
  const currentMargin = currentTotals.revenue ? currentTotals.profit / currentTotals.revenue * 100 : null;
  const previousMargin = previousTotals.revenue ? previousTotals.profit / previousTotals.revenue * 100 : null;
  const period = `${monthLabel(previous.date, true)} → ${monthLabel(current.date, true)}`;
  $("#alert-period-label").textContent = `Comparing ${period}`;

  const alerts = [];
  if (previousTotals.expenses > 0) {
    const change = percentChange(currentTotals.expenses, previousTotals.expenses);
    if (change >= ALERT_LIMITS.expenseIncreasePercent) {
      alerts.push(`Expenses increased ${change.toFixed(1)}% month over month (limit: +${ALERT_LIMITS.expenseIncreasePercent}%).`);
    }
  }
  if (previousTotals.revenue > 0) {
    const change = percentChange(currentTotals.revenue, previousTotals.revenue);
    if (change <= -ALERT_LIMITS.revenueDropPercent) {
      alerts.push(`Revenue dropped ${Math.abs(change).toFixed(1)}% month over month (limit: −${ALERT_LIMITS.revenueDropPercent}%).`);
    }
  }
  if (currentMargin !== null && previousMargin !== null) {
    const change = currentMargin - previousMargin;
    if (change <= -ALERT_LIMITS.marginDropPoints) {
      alerts.push(`Net margin fell ${Math.abs(change).toFixed(1)} percentage points (limit: −${ALERT_LIMITS.marginDropPoints} pp).`);
    }
  }

  list.innerHTML = alerts.length
    ? alerts.map((alert) => `<li class="change-alert"><span class="alert-mark">!</span><span>${alert}<small>${period}</small></span></li>`).join("")
    : '<li class="alert-empty"><span>✓</span> No changes exceeded the conservative alert limits.</li>';
}

function yearOverYearComparison(mode) {
  const index = latestCompleteMonthIndex();
  if (index < 0) return null;
  const anchor = records[index];
  const [anchorYear, anchorMonth] = anchor.date.split("-").map(Number);
  const recordsByMonth = new Map(records.map((record) => [record.date, record]));

  if (mode === "month") {
    const currentKey = anchor.date;
    const previousKey = `${anchorYear - 1}-${String(anchorMonth).padStart(2, "0")}`;
    const current = recordsByMonth.get(currentKey);
    const previous = recordsByMonth.get(previousKey);
    return current && previous
      ? {
        current: [current],
        previous: [previous],
        currentLabel: monthLabel(currentKey, true),
        previousLabel: monthLabel(previousKey, true)
      }
      : null;
  }

  let year = anchorYear;
  let endMonth = Math.ceil(anchorMonth / 3) * 3;
  if (endMonth > anchorMonth) {
    endMonth -= 3;
    if (endMonth < 1) {
      endMonth = 12;
      year -= 1;
    }
  }
  const firstMonth = records.reduce((earliest, record) => Math.min(earliest, monthOrdinal(record.date)), Infinity);
  const maxAttempts = Math.ceil((monthOrdinal(anchor.date) - firstMonth) / 3) + 1;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const startMonth = endMonth - 2;
    const currentKeys = [startMonth, startMonth + 1, endMonth]
      .map((month) => `${year}-${String(month).padStart(2, "0")}`);
    const previousKeys = currentKeys.map((key) => `${Number(key.slice(0, 4)) - 1}${key.slice(4)}`);
    const current = currentKeys.map((key) => recordsByMonth.get(key));
    const previous = previousKeys.map((key) => recordsByMonth.get(key));
    if (current.every(Boolean) && previous.every(Boolean)) {
      const quarter = Math.ceil(endMonth / 3);
      return {
        current,
        previous,
        currentLabel: `Q${quarter} ${year}`,
        previousLabel: `Q${quarter} ${year - 1}`
      };
    }
    endMonth -= 3;
    if (endMonth < 1) {
      endMonth = 12;
      year -= 1;
    }
  }
  return null;
}

function formatYearOverYearChange(current, previous) {
  if (previous === 0) return current === 0 ? "0.0%" : "New";
  return formatChange(percentChange(current, previous));
}

function renderYearOverYear() {
  const mode = $("#yoy-mode").value;
  const comparison = yearOverYearComparison(mode);
  const rows = $("#yoy-rows");
  if (!comparison) {
    $("#yoy-period-label").textContent = mode === "month"
      ? "No matching month from the previous year is available."
      : "No complete matching quarter from the previous year is available.";
    $("#yoy-current-heading").textContent = "Current";
    $("#yoy-prior-heading").textContent = "Previous";
    rows.innerHTML = '<tr><td class="empty-state" colspan="4">Upload at least one matching year of data to compare.</td></tr>';
    return;
  }

  const current = totals(comparison.current);
  const previous = totals(comparison.previous);
  const currentMargin = current.revenue ? current.profit / current.revenue * 100 : 0;
  const previousMargin = previous.revenue ? previous.profit / previous.revenue * 100 : 0;
  $("#yoy-period-label").textContent = `${comparison.currentLabel} vs ${comparison.previousLabel}`;
  $("#yoy-current-heading").textContent = comparison.currentLabel;
  $("#yoy-prior-heading").textContent = comparison.previousLabel;
  const data = [
    { label: "Revenue", current: current.revenue, previous: previous.revenue, change: formatYearOverYearChange(current.revenue, previous.revenue), favorable: current.revenue >= previous.revenue },
    { label: "Expenses", current: current.expenses, previous: previous.expenses, change: formatYearOverYearChange(current.expenses, previous.expenses), favorable: current.expenses <= previous.expenses },
    { label: "Net profit", current: current.profit, previous: previous.profit, change: formatYearOverYearChange(current.profit, previous.profit), favorable: current.profit >= previous.profit },
    { label: "Net margin", current: currentMargin, previous: previousMargin, change: formatChange(currentMargin - previousMargin).replace("%", " pp"), favorable: currentMargin >= previousMargin, percentage: true }
  ];
  rows.innerHTML = data.map((item) => `
    <tr>
      <td>${item.label}</td>
      <td>${item.percentage ? `${item.current.toFixed(1)}%` : compactMoney.format(item.current)}</td>
      <td>${item.percentage ? `${item.previous.toFixed(1)}%` : compactMoney.format(item.previous)}</td>
      <td class="${item.favorable ? "comparison-positive" : "comparison-negative"}">${item.change}</td>
    </tr>`).join("");
}

function displayMetrics(items) {
  const current = totals(items);
  const midpoint = Math.floor(items.length / 2);
  const previous = totals(items.slice(0, midpoint));
  const recent = totals(items.slice(midpoint));
  animateNumber($("#revenue-value"), current.revenue, (value) => compactMoney.format(value));
  animateNumber($("#profit-value"), current.profit, (value) => compactMoney.format(value));
  animateNumber($("#expense-value"), current.expenses, (value) => compactMoney.format(value));
  animateNumber($("#margin-value"), current.revenue ? current.profit / current.revenue * 100 : 0, (value) => `${value.toFixed(1)}%`);
  $("#margin-progress").style.width = `${Math.max(0, Math.min(100, current.revenue ? current.profit / current.revenue * 100 * 2 : 0))}%`;
  animateNumber($("#expense-ratio"), current.revenue ? current.expenses / current.revenue * 100 : 0, (value) => `${value.toFixed(1)}%`);
  setTrend($("#revenue-trend"), percentChange(recent.revenue, previous.revenue));
  setTrend($("#profit-trend"), percentChange(recent.profit, previous.profit));
  const period = $("#period-filter").value;
  $("#period-label").textContent = period === "all"
    ? `Showing ${items.length} months of data`
    : `Showing the last ${items.length} months`;
  const margin = current.revenue ? current.profit / current.revenue * 100 : 0;
  const revenueChange = percentChange(recent.revenue, previous.revenue);
  $("#momentum-title").textContent = `${revenueChange >= 0 ? "Revenue is growing" : "Revenue is easing"} ${Math.abs(revenueChange).toFixed(1)}%`;
  $("#momentum-copy").textContent = `Comparing the latest ${Math.max(1, items.length - midpoint)} months with the period before.`;
  const topExpense = [...EXPENSE_FIELDS].map(([label, key]) => [label, items.reduce((sum, item) => sum + item[key], 0)])
    .sort((a, b) => b[1] - a[1])[0];
  $("#insight-expense").textContent = `${topExpense[0]} is your largest cost at ${current.expenses ? (topExpense[1] / current.expenses * 100).toFixed(0) : 0}% of expenses.`;
  $("#insight-margin").textContent = `Your net margin is ${margin.toFixed(1)}% across this period.`;
  $("#chart-start").textContent = items.length ? monthLabel(items[0].date, true) : "—";
  $("#chart-end").textContent = items.length ? monthLabel(items[items.length - 1].date, true) : "—";
}

function renderPerformanceChart(items, granularity = "monthly") {
  const chartItems = recordsForGranularity(items, granularity);
  const width = 720;
  const height = 184;
  const left = 5;
  const right = width - 6;
  const top = 7;
  const bottom = height - 23;
  const maxRevenue = Math.max(...chartItems.map((item) => item.revenue), 1) * 1.12;
  const maxProfit = Math.max(...chartItems.map((item) => Math.abs(item.revenue - totals([item]).expenses)), 1) * 1.15;
  const styles = getComputedStyle(document.documentElement);
  const gridColor = styles.getPropertyValue("--chart-grid").trim();
  const labelColor = styles.getPropertyValue("--chart-label").trim();
  const revenueColor = styles.getPropertyValue("--chart-revenue").trim();
  const profitColor = styles.getPropertyValue("--chart-profit").trim();
  const x = (index) => left + (chartItems.length <= 1 ? 0 : (right - left) * index / (chartItems.length - 1));
  const y = (value, max) => bottom - (value / max) * (bottom - top);
  const revenuePoints = chartItems.map((item, index) => `${x(index)},${y(item.revenue, maxRevenue)}`).join(" ");
  const profitPoints = chartItems.map((item, index) => {
    const profit = item.revenue - EXPENSE_FIELDS.reduce((sum, [, key]) => sum + item[key], 0);
    return `${x(index)},${y(Math.max(0, profit), maxProfit)}`;
  }).join(" ");
  const grid = [0, 1, 2, 3].map((index) => {
    const lineY = top + index * (bottom - top) / 3;
    return `<line x1="${left}" y1="${lineY}" x2="${right}" y2="${lineY}" stroke="${gridColor}" stroke-dasharray="${index === 3 ? 0 : "3 5"}"/>`;
  }).join("");
  const tickIndexes = [...new Set([0, Math.floor((chartItems.length - 1) / 3), Math.floor((chartItems.length - 1) * 2 / 3), chartItems.length - 1])];
  const ticks = tickIndexes.map((index) => {
    const showYear = granularity === "daily"
      ? chartItems.length <= 12 || chartItems[index].date.slice(0, 4) !== chartItems[0].date.slice(0, 4)
      : chartItems.length <= 12;
    return `<text x="${x(index)}" y="${height - 4}" fill="${labelColor}" font-size="9" text-anchor="${index === 0 ? "start" : index === chartItems.length - 1 ? "end" : "middle"}">${periodAxisLabel(chartItems[index].date, granularity, showYear)}</text>`;
  }).join("");
  const granularityTitle = `${granularity.charAt(0).toUpperCase()}${granularity.slice(1)}`;
  $("#performance-granularity-copy").textContent = `${granularityTitle} performance over time`;
  $("#performance-chart").setAttribute("aria-label", `${granularityTitle} revenue and net profit chart`);
  $("#chart-start").textContent = chartItems.length ? periodAxisLabel(chartItems[0].date, granularity, true) : "—";
  $("#chart-end").textContent = chartItems.length ? periodAxisLabel(chartItems[chartItems.length - 1].date, granularity, true) : "—";
  $("#performance-chart").innerHTML = `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${grid}<polyline class="chart-line" points="${revenuePoints}" fill="none" stroke="${revenueColor}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/> <polyline class="chart-line" points="${profitPoints}" fill="none" stroke="${profitColor}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>${ticks}</svg>`;
  animateChartLines($("#performance-chart"), granularity === "daily" ? 1200 : undefined);
}

function renderExpenses(items) {
  const values = EXPENSE_FIELDS.map(([label, key]) => [label, items.reduce((sum, item) => sum + item[key], 0)]);
  const ordered = sortExpensesByAmount ? values.sort((a, b) => b[1] - a[1]) : values;
  const total = values.reduce((sum, [, value]) => sum + value, 0);
  let cursor = 0;
  const segments = values.map(([, value], index) => {
    const start = cursor;
    cursor += total ? value / total * 100 : 0;
    return `${COLORS[index]} ${start}% ${cursor}%`;
  });
  $("#expense-donut").style.background = total ? `conic-gradient(${segments.join(",")})` : "#e9edf3";
  animateNumber($("#donut-total"), total, (value) => compactMoney.format(value));
  animateDonutFill($("#expense-donut"));
  $("#expense-legend").innerHTML = ordered.map(([label, value]) => {
    const colorIndex = values.findIndex(([category]) => category === label);
    const share = total ? Math.round(value / total * 100) : 0;
    return `<div class="expense-legend-item"><i style="background:${COLORS[colorIndex]}"></i><span>${label}</span><b data-share="${share}">${share}%</b></div>`;
  }).join("");
  $("#expense-legend").querySelectorAll("[data-share]").forEach((element) => {
    animateNumber(element, Number(element.dataset.share), (value) => `${Math.round(value)}%`, ANIMATION_SPEEDS.trendCount);
  });
  renderExpenseDetails(items);
}

function renderExpenseDetails(items) {
  const values = EXPENSE_FIELDS.map(([label, key], index) => ({
    label,
    key,
    color: COLORS[index],
    total: items.reduce((sum, item) => sum + item[key], 0),
    budget: items.reduce((sum, item) => sum + (item.budgets?.[key] ?? 0), 0),
    hasBudget: items.some((item) => item.budgets && Object.hasOwn(item.budgets, key)),
    latest: items.length ? items[items.length - 1][key] : 0
  }));
  const total = values.reduce((sum, item) => sum + item.total, 0);
  const revenue = items.reduce((sum, item) => sum + item.revenue, 0);
  const monthCount = items.length;
  const ordered = [...values].sort((a, b) => sortDetailsByAmount ? b.total - a.total : a.label.localeCompare(b.label));
  const top = [...values].sort((a, b) => b.total - a.total)[0];
  animateNumber($("#detail-expense-total"), total, (value) => compactMoney.format(value));
  animateNumber($("#detail-expense-average"), monthCount ? total / monthCount : 0, (value) => compactMoney.format(value));
  $("#detail-expense-top").textContent = top?.label ?? "—";
  animateNumber($("#detail-expense-top-share"), total ? top.total / total * 100 : 0, (value) => `${value.toFixed(1)}% of total expenses`);
  animateNumber($("#detail-expense-ratio"), revenue ? total / revenue * 100 : 0, (value) => `${value.toFixed(1)}%`);
  $("#expense-period-label").textContent = monthCount
    ? `Showing ${monthLabel(items[0].date, true)} – ${monthLabel(items[monthCount - 1].date, true)}`
    : "No data available";
  $("#expense-page-note").textContent = budgetDataAvailable
    ? "Actual spend is compared with the imported category budgets. Positive variance means spending is over budget; negative variance means under budget. COGS has no budget unless provided in the source."
    : "Costs are calculated from the expense columns in your uploaded CSV. Import sales and expense budget CSVs together to show actual-versus-budget values.";
  $("#expense-rows").innerHTML = ordered.map((item) => {
    const share = total ? item.total / total * 100 : 0;
    const variance = item.total - item.budget;
    const varianceText = Math.abs(variance) < 0.005
      ? "On budget"
      : `${money.format(Math.abs(variance))} ${variance > 0 ? "over" : "under"}`;
    return `<tr>
      <td><span class="category-name"><i style="--category-color:${item.color}"></i>${item.label}</span></td>
      <td><span class="share-cell"><span class="share-track"><i style="width:${share.toFixed(1)}%;--category-color:${item.color}"></i></span><b>${share.toFixed(1)}%</b></span></td>
      <td class="amount-cell">${compactMoney.format(item.total)}</td>
      <td class="amount-cell">${item.hasBudget ? compactMoney.format(item.budget) : "—"}</td>
      <td class="amount-cell ${item.hasBudget ? (variance > 0.005 ? "budget-variance-over" : "budget-variance-under") : ""}">${item.hasBudget ? varianceText : "—"}</td>
      <td class="amount-cell">${compactMoney.format(monthCount ? item.total / monthCount : 0)}</td>
      <td class="amount-cell">${money.format(item.latest)}</td>
    </tr>`;
  }).join("");
  renderDepartmentBudgets(items);
}

function renderDepartmentBudgets(items) {
  const panel = $("#department-budget-panel");
  panel.hidden = !businessDatasetActive;
  if (!businessDatasetActive) return;
  const selectedMonths = new Set(items.map((item) => item.date));
  const grouped = new Map();
  departmentBudgetData.filter((row) => selectedMonths.has(row.period)).forEach((row) => {
    const key = `${row.department.toLowerCase()}\u0000${row.category.toLowerCase()}`;
    if (!grouped.has(key)) {
      grouped.set(key, { department: row.department, category: row.category, actual: 0, budget: 0, hasBudget: false });
    }
    const totals = grouped.get(key);
    totals.actual += row.actual;
    totals.budget += row.budget;
    totals.hasBudget ||= row.hasBudget;
  });
  const rows = [...grouped.values()].sort((a, b) => b.actual - a.actual);
  $("#department-budget-rows").innerHTML = rows.length ? rows.map((row) => {
    const variance = row.actual - row.budget;
    const varianceText = Math.abs(variance) < 0.005
      ? "On budget"
      : `${money.format(Math.abs(variance))} ${variance > 0 ? "over" : "under"}`;
    return `<tr>
      <td>${escapeHtml(row.department)}</td>
      <td>${escapeHtml(row.category)}</td>
      <td class="amount-cell">${money.format(row.actual)}</td>
      <td class="amount-cell">${row.hasBudget ? money.format(row.budget) : "—"}</td>
      <td class="amount-cell ${row.hasBudget ? (variance > 0.005 ? "budget-variance-over" : "budget-variance-under") : ""}">${row.hasBudget ? varianceText : "—"}</td>
    </tr>`;
  }).join("") : '<tr><td class="empty-state" colspan="5">No department spend or budget in this reporting period.</td></tr>';
}

function renderProducts(items) {
  const months = new Set(items.map((item) => item.date));
  const products = businessProductData.map((product) => {
    const totals = { quantity: 0, revenue: 0, cogs: 0 };
    product.periods.forEach((periodTotals, period) => {
      if (!months.has(period)) return;
      totals.quantity += periodTotals.quantity;
      totals.revenue += periodTotals.revenue;
      totals.cogs += periodTotals.cogs;
    });
    return { ...product, ...totals, grossProfit: totals.revenue - totals.cogs };
  }).sort((a, b) => b.revenue - a.revenue);
  const revenue = products.reduce((sum, product) => sum + product.revenue, 0);
  const cogs = products.reduce((sum, product) => sum + product.cogs, 0);
  animateNumber($("#product-count"), businessProductData.length, (value) => Math.round(value).toLocaleString("en-US"));
  animateNumber($("#product-units"), products.reduce((sum, product) => sum + product.quantity, 0), (value) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value));
  animateNumber($("#product-revenue"), revenue, (value) => compactMoney.format(value));
  animateNumber($("#product-margin"), revenue ? (revenue - cogs) / revenue * 100 : 0, (value) => `${value.toFixed(1)}%`);
  $("#product-source-badge").textContent = businessDatasetActive
    ? `${businessProductData.length.toLocaleString("en-US")} imported products`
    : "Requires all six CSVs";
  $("#product-revenue-note").textContent = businessDatasetActive
    ? "Invoice amounts allocated to products by discounted sales value"
    : "Import the six related CSV files to evaluate products";
  $("#product-rows").innerHTML = businessDatasetActive
    ? products.map((product) => `<tr>
        <td><b>${escapeHtml(product.name)}</b><small class="table-secondary">${escapeHtml(product.productId)}</small></td>
        <td>${escapeHtml(product.category)}</td>
        <td class="amount-cell">${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(product.quantity)}</td>
        <td class="amount-cell">${money.format(product.revenue)}</td>
        <td class="amount-cell">${money.format(product.cogs)}</td>
        <td class="amount-cell">${money.format(product.grossProfit)}</td>
        <td class="amount-cell">${product.revenue ? `${(product.grossProfit / product.revenue * 100).toFixed(1)}%` : "—"}</td>
      </tr>`).join("")
    : '<tr><td class="empty-state" colspan="7">Import all six business CSVs to view product performance.</td></tr>';
}

function renderInvoices(items) {
  const today = new Date();
  const todayOrdinal = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86400000;
  const selectedMonths = new Set(items.map((item) => item.date));
  const invoices = businessInvoiceData.filter((invoice) => selectedMonths.has(invoice.issuePeriod)).map((invoice) => ({
    ...invoice,
    status: invoice.paidDate ? "Paid" : invoice.dueOrdinal < todayOrdinal ? "Overdue" : "Open"
  }));
  const billed = invoices.reduce((sum, invoice) => sum + invoice.amount, 0);
  const collectedInvoices = invoices.filter((invoice) => invoice.paidDate);
  const collected = collectedInvoices.reduce((sum, invoice) => sum + invoice.amount, 0);
  const outstanding = billed - collected;
  const overdue = invoices.filter((invoice) => invoice.status === "Overdue").reduce((sum, invoice) => sum + invoice.amount, 0);
  const averageDays = collectedInvoices.length
    ? collectedInvoices.reduce((sum, invoice) => sum + invoice.paidOrdinal - invoice.issueOrdinal, 0) / collectedInvoices.length
    : 0;
  animateNumber($("#invoice-count"), invoices.length, (value) => Math.round(value).toLocaleString("en-US"));
  animateNumber($("#invoice-collected"), collected, (value) => compactMoney.format(value));
  animateNumber($("#invoice-outstanding"), outstanding, (value) => compactMoney.format(value));
  animateNumber($("#invoice-overdue"), overdue, (value) => compactMoney.format(value));
  $("#invoice-collection-rate").textContent = `${billed ? (collected / billed * 100).toFixed(1) : "0.0"}% collected`;
  $("#invoice-payment-time").textContent = `${averageDays.toFixed(1)} days average to pay`;
  $("#invoice-source-badge").textContent = businessDatasetActive
    ? `${invoices.length.toLocaleString("en-US")} imported invoices`
    : "Requires all six CSVs";
  $("#invoice-rows").innerHTML = businessDatasetActive
    ? [...invoices].sort((a, b) => b.issueDate.localeCompare(a.issueDate)).map((invoice) => `<tr>
        <td>${escapeHtml(invoice.invoiceId)}</td>
        <td>${escapeHtml(invoice.orderId)}</td>
        <td>${escapeHtml(invoice.customerName ?? "—")}</td>
        <td>${escapeHtml(invoice.issueDate)}</td>
        <td>${escapeHtml(invoice.dueDate)}</td>
        <td>${escapeHtml(invoice.paidDate || "—")}</td>
        <td class="amount-cell">${money.format(invoice.amount)}</td>
        <td><span class="status-pill status-${invoice.status.toLowerCase()}"><i></i>${invoice.status}</span></td>
      </tr>`).join("")
    : '<tr><td class="empty-state" colspan="8">Import all six business CSVs to view invoice and collection metrics.</td></tr>';
}

function renderCustomers() {
  const financialSource = customerDataSource === "financial";
  const businessCustomerSource = businessDatasetActive && financialSource;
  const statusOptions = Array.from($("#customer-status").options);
  const importedStatusOption = statusOptions.find((option) => option.value === "In CSV");
  importedStatusOption.hidden = !financialSource;
  if (financialSource && !["all", "In CSV"].includes($("#customer-status").value)) {
    $("#customer-status").value = "all";
  } else if (!financialSource && $("#customer-status").value === "In CSV") {
    $("#customer-status").value = "all";
  }
  $("#customer-source-badge").textContent = businessCustomerSource
    ? "Imported profiles with matched revenue"
    : financialSource ? "Names extracted from uploaded financial CSV"
    : customerDataSource === "customer" ? "Imported customer records" : "Fictional demo records";
  $("#customer-revenue-label").textContent = financialSource ? "Customer revenue" : "Portfolio value";
  $("#customer-active-label").textContent = financialSource ? businessCustomerSource ? "Customers in file" : "Unique named customers" : "Active accounts";
  $("#customer-average-label").textContent = financialSource ? businessCustomerSource ? "Average revenue / customer" : "Average revenue / name" : "Average account value";
  $("#customer-count-note").textContent = businessCustomerSource
    ? "Customer profiles imported with the six-file dataset"
    : financialSource ? "Unique names extracted from uploaded rows" : "Across all account segments";
  $("#customer-active-note").textContent = businessCustomerSource
    ? "Customer profiles provided in customers.csv"
    : financialSource ? "Names found in uploaded rows" : "Current customer status";
  $("#customer-value-note").textContent = businessCustomerSource
    ? "Revenue attributed from matched orders and invoices"
    : financialSource ? "Revenue summed from rows for each name" : "Sample lifetime account value";
  $("#customer-average-note").textContent = financialSource
    ? businessCustomerSource ? "Average attributed customer revenue" : "Average of extracted customer revenue"
    : "Across listed accounts";
  $("#customer-directory-description").textContent = businessCustomerSource
    ? "Customer profiles with revenue attributed from matched invoices and sales"
    : financialSource
      ? "Customer names and revenue attributed from the uploaded financial rows"
    : "Search accounts and review contact details";
  $("#customer-value-heading").textContent = financialSource ? businessCustomerSource ? "Attributed revenue" : "Revenue in CSV" : "Lifetime value";
  $("#customer-source-note").textContent = financialSource
    ? businessCustomerSource
      ? "Revenue is attributed from invoice amounts; uninvoiced orders use discounted sales-line totals."
      : "Revenue is summed from uploaded financial rows by customer name."
    : customerDataSource === "customer"
      ? "Imported directory values are separate from financial totals."
      : "Fictional demo records are separate from financial totals.";
  const value = $("#customer-search").value.trim().toLowerCase();
  const status = $("#customer-status").value;
  const filtered = customers.filter((customer) => {
    const searchText = `${customer.name} ${customer.email} ${customer.segment}`.toLowerCase();
    return (!value || searchText.includes(value)) && (status === "all" || customer.status === status);
  });
  const totalValue = customers.reduce((sum, customer) => sum + customer.value, 0);
  const activeCount = customers.filter((customer) => customer.status === "Active").length;
  animateNumber($("#customer-count"), customers.length, (value) => Math.round(value).toLocaleString("en-US"));
  animateNumber($("#customer-revenue"), totalValue, (value) => compactMoney.format(value));
  animateNumber($("#customer-active"), financialSource ? customers.length : activeCount, (value) => financialSource
    ? Math.round(value).toLocaleString("en-US")
    : `${Math.round(value)} / ${customers.length}`);
  animateNumber($("#customer-average"), customers.length ? totalValue / customers.length : 0, (value) => compactMoney.format(value));
  $("#customer-result-count").textContent = `Showing ${filtered.length} of ${customers.length} accounts`;
  $("#customer-rows").innerHTML = filtered.length ? filtered.map((customer) => `
    <tr>
      <td><span class="customer-identity"><i class="customer-avatar ${customer.color}">${escapeHtml(customer.initials)}</i><span><b>${escapeHtml(customer.name)}</b><small>${escapeHtml(customer.email || "—")}</small></span></span></td>
      <td><span class="segment-label">${escapeHtml(customer.segment)}</span></td>
      <td class="amount-cell">${money.format(customer.value)}</td>
      <td>${escapeHtml(customer.activity)}</td>
      <td><span class="status-pill status-${customer.status.toLowerCase().replace(" ", "-")}"><i></i>${escapeHtml(customer.status)}</span></td>
    </tr>`).join("") : '<tr><td class="empty-state" colspan="5">No customers match your search.</td></tr>';
}

function linearForecast(items, field, horizon, granularity) {
  const sampleSize = granularity === "daily" ? 90 : 12;
  const sample = items.slice(-Math.min(items.length, sampleSize));
  const values = sample.map((item) => field === "profit"
    ? item.revenue - EXPENSE_FIELDS.reduce((sum, [, key]) => sum + item[key], 0)
    : item.revenue);
  const n = values.length;
  if (!n) return Array(horizon).fill(0);
  const xMean = (n - 1) / 2;
  const yMean = values.reduce((sum, value) => sum + value, 0) / n;
  const denominator = values.reduce((sum, _, index) => sum + (index - xMean) ** 2, 0);
  const slope = denominator ? values.reduce((sum, value, index) => sum + (index - xMean) * (value - yMean), 0) / denominator : 0;
  return Array.from({ length: horizon }, (_, index) => Math.max(0, yMean + slope * (n + index - xMean)));
}

function renderForecast(items) {
  const granularity = $("#forecast-granularity").value;
  const horizon = Number($("#forecast-horizon").value);
  const forecastItems = recordsForGranularity(items, granularity);
  const revenueForecast = linearForecast(forecastItems, "revenue", horizon, granularity);
  const profitForecast = linearForecast(forecastItems, "profit", horizon, granularity);
  const periodName = granularityLabel(granularity);
  $("#forecast-horizon").querySelectorAll("option").forEach((option) => {
    const count = Number(option.value);
    option.textContent = `Next ${count} ${periodName}${count === 1 ? "" : "s"}`;
  });
  $("#forecast-description").textContent = `Linear trend projection by ${periodName}`;
  animateNumber($("#forecast-revenue"), revenueForecast.reduce((sum, value) => sum + value, 0), (value) => compactMoney.format(value));
  animateNumber($("#forecast-profit"), profitForecast.reduce((sum, value) => sum + value, 0), (value) => compactMoney.format(value));
  const history = forecastItems.slice(-Math.min(6, forecastItems.length));
  const actualProfit = history.map((item) => item.revenue - EXPENSE_FIELDS.reduce((sum, [, key]) => sum + item[key], 0));
  const combined = [...actualProfit, ...profitForecast];
  const max = Math.max(...combined, 1) * 1.15;
  const width = 470;
  const height = 106;
  const top = 8;
  const bottom = 87;
  const x = (index) => 4 + index * (width - 8) / Math.max(1, combined.length - 1);
  const y = (value) => bottom - Math.max(0, value) / max * (bottom - top);
  const actualPoints = actualProfit.map((value, index) => `${x(index)},${y(value)}`).join(" ");
  const forecastPoints = [actualProfit[actualProfit.length - 1] || 0, ...profitForecast].map((value, index) => `${x(history.length - 1 + index)},${y(value)}`).join(" ");
  const styles = getComputedStyle(document.documentElement);
  const gridColor = styles.getPropertyValue("--chart-grid").trim();
  const labelColor = styles.getPropertyValue("--chart-label").trim();
  const revenueColor = styles.getPropertyValue("--chart-revenue").trim();
  const profitColor = styles.getPropertyValue("--chart-profit").trim();
  const vertical = `<line x1="${x(history.length - 1)}" y1="${top}" x2="${x(history.length - 1)}" y2="${bottom}" stroke="${gridColor}" stroke-dasharray="3 4"/>`;
  const ticks = [0, Math.floor((history.length - 1) / 2), history.length - 1].map((index) =>
    `<text x="${x(index)}" y="103" fill="${labelColor}" font-size="8" text-anchor="middle">${periodAxisLabel(history[index].date, granularity)}</text>`).join("");
  $("#forecast-chart").innerHTML = `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="${bottom}" x2="${width}" y2="${bottom}" stroke="${gridColor}"/>${vertical}<polyline class="chart-line" points="${actualPoints}" fill="none" stroke="${revenueColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><polyline class="chart-line chart-line-projection" points="${forecastPoints}" fill="none" stroke="${profitColor}" stroke-width="2" stroke-dasharray="4 4" stroke-linecap="round" stroke-linejoin="round"/>${ticks}</svg>`;
  animateChartLines($("#forecast-chart"), granularity === "daily" ? 1200 : undefined);
}

function render() {
  const items = visibleRecords();
  if (!items.length) return;
  updateGranularityAvailability();
  displayMetrics(items);
  renderPerformanceChart(items, $("#chart-granularity").value);
  renderExpenses(items);
  renderForecast(items);
  renderCustomers();
  renderProducts(items);
  renderInvoices(items);
  renderChangeAlerts();
  renderYearOverYear();
}

function revealOverviewDetails(hash) {
  if (hash === "#forecast" || hash === "#data") $("#overview-more").open = true;
}

function showView(view) {
  const availableViews = ["overview", "customers", "products", "invoices", "expenses", "import"];
  const selectedView = availableViews.includes(view) ? view : "overview";
  document.querySelectorAll(".view-section").forEach((section) => {
    section.hidden = section.dataset.view !== selectedView;
  });
  document.querySelectorAll("[data-view-link]").forEach((link) => {
    link.classList.toggle("active", link.dataset.viewLink === selectedView);
  });
  if (selectedView === "overview" && $("#overview-more").open) {
    const duration = $("#forecast-granularity").value === "daily" ? 1200 : ANIMATION_SPEEDS.chartLineDraw;
    animateChartLines($("#forecast-chart"), duration);
  }
  $("#breadcrumb-current").textContent = selectedView.charAt(0).toUpperCase() + selectedView.slice(1);
}

function setTheme(theme, persist = false) {
  const selectedTheme = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = selectedTheme;
  const lightMode = selectedTheme === "light";
  document.querySelector('meta[name="theme-color"]').content = lightMode ? "#f3f7fd" : "#0b1424";
  $("#theme-toggle").textContent = lightMode ? "☾" : "☼";
  $("#theme-toggle").setAttribute("aria-label", `Switch to ${lightMode ? "dark" : "light"} mode`);
  $("#theme-toggle").title = `Switch to ${lightMode ? "dark" : "light"} mode`;
  if (persist) localStorage.setItem("bpr-theme", selectedTheme);
  if (records.length) {
    renderPerformanceChart(visibleRecords(), $("#chart-granularity").value);
    renderForecast(visibleRecords());
  }
}

function notify(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2800);
}

function downloadCsv() {
  const content = [CSV_COLUMNS.join(","), ...records.map((item) => CSV_COLUMNS.map((column) => item[column]).join(","))].join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  link.download = "financial_performance_data.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

function downloadReport() {
  const items = visibleRecords();
  const summary = totals(items);
  const lines = [
    ["Metric", "Value"],
    ["Period", items.length ? `${items[0].date} to ${items[items.length - 1].date}` : "No data"],
    ["Revenue", summary.revenue.toFixed(2)],
    ["Total expenses", summary.expenses.toFixed(2)],
    ["Net profit", summary.profit.toFixed(2)],
    ["Net profit margin", `${summary.revenue ? (summary.profit / summary.revenue * 100).toFixed(2) : "0.00"}%`],
    [],
    CSV_COLUMNS,
    ...items.map((item) => CSV_COLUMNS.map((column) => item[column]))
  ].map((line) => line.join(",")).join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([lines], { type: "text/csv;charset=utf-8" }));
  link.download = "financial_performance_report.csv";
  link.click();
  URL.revokeObjectURL(link.href);
  notify("Your report has been downloaded.");
}

function renderImportSelection() {
  const fileList = $("#import-file-list");
  fileList.replaceChildren();
  selectedImportResult = null;
  $("#clear-import").disabled = selectedImportFiles.length === 0;
  $("#apply-import").disabled = true;

  if (!selectedImportFiles.length) {
    const empty = document.createElement("li");
    empty.className = "import-empty";
    empty.textContent = "No files selected yet.";
    fileList.append(empty);
    $("#import-validation").className = "import-validation";
    $("#import-validation").textContent = "Choose one normalized CSV, the sales and expense CSV pair, or all six business CSVs for the expanded evaluation.";
    return;
  }

  selectedImportFiles.forEach(({ file, source, error }) => {
    const row = document.createElement("li");
    row.className = "import-file-row";
    const name = document.createElement("strong");
    name.textContent = file.name;
    const status = document.createElement("small");
    status.textContent = error ? "Needs attention" : source.label;
    row.append(name, status);
    fileList.append(row);
  });

  const failedFiles = selectedImportFiles.filter((entry) => entry.error);
  if (failedFiles.length) {
    $("#import-validation").className = "import-validation is-error";
    $("#import-validation").textContent = failedFiles.map(({ file, error }) => `${file.name}: ${error}`).join(" ");
    return;
  }

  try {
    selectedImportResult = combineImportSources(selectedImportFiles.map((entry) => entry.source));
    $("#apply-import").disabled = false;
    const hasWarnings = selectedImportResult.warnings?.length > 0;
    $("#import-validation").className = `import-validation ${hasWarnings ? "is-warning" : "is-success"}`;
    $("#import-validation").textContent = selectedImportResult.message;
  } catch (error) {
    const incompleteSelection = error.message.startsWith("For a complete import, select both")
      || error.message.startsWith("For a complete evaluation, select all six");
    $("#import-validation").className = `import-validation ${incompleteSelection ? "is-warning" : "is-error"}`;
    $("#import-validation").textContent = error.message;
  }
}

async function loadDefaultData() {
  try {
    const response = await fetch("data/bpr_alert_dataset_5000.csv");
    if (!response.ok) throw new Error(`Could not load the default financial data (${response.status}).`);
    const parsed = parseCsv(await response.text());
    records = parsed.records;
    dailyRecords = parsed.dailyRecords ?? [];
    dailyDataAvailable = dailyRecords.length > 0;
    updateGranularityAvailability();
    render();
  } catch (error) {
    $("#period-label").textContent = "Could not load data";
    notify(`${error.message} Start the local server from the project folder.`);
  }
}

async function loadDefaultCustomers() {
  const loadRevision = customerDirectoryRevision;
  try {
    const response = await fetch("data/customer_data.csv");
    if (!response.ok) throw new Error(`Could not load customer sample data (${response.status}).`);
    if (loadRevision !== customerDirectoryRevision) return;
    const text = await response.text();
    if (loadRevision !== customerDirectoryRevision) return;
    sampleCustomers = parseCustomerCsv(text);
    customers = sampleCustomers;
    customerDataSource = "sample";
    renderCustomers();
  } catch (error) {
    notify(error.message);
  }
}

$("#period-filter").addEventListener("change", render);
$("#forecast-granularity").addEventListener("change", render);
$("#forecast-horizon").addEventListener("change", render);
$("#chart-granularity").addEventListener("change", render);
$("#overview-more").addEventListener("toggle", () => {
  if ($("#overview-more").open) {
    const duration = $("#forecast-granularity").value === "daily" ? 1200 : ANIMATION_SPEEDS.chartLineDraw;
    animateChartLines($("#forecast-chart"), duration);
  }
});
$("#refresh-button").addEventListener("click", () => { render(); notify("Dashboard refreshed."); });
$("#expense-sort").addEventListener("click", () => {
  sortExpensesByAmount = !sortExpensesByAmount;
  $("#expense-sort").innerHTML = `${sortExpensesByAmount ? "By amount" : "By category"} <span>⌄</span>`;
  renderExpenses(visibleRecords());
});
const openImportPage = () => { location.hash = "#import"; };
$("#upload-trigger").addEventListener("click", openImportPage);
$("#upload-inline").addEventListener("click", openImportPage);
$("#select-import-files").addEventListener("click", () => $("#csv-input").click());
$("#clear-import").addEventListener("click", () => {
  selectedImportFiles = [];
  $("#csv-input").value = "";
  renderImportSelection();
});
$("#csv-input").addEventListener("change", async (event) => {
  const files = Array.from(event.target.files);
  event.target.value = "";
  selectedImportFiles = await Promise.all(files.map(async (file) => {
    try {
      return { file, source: parseImportCsv(await file.text()) };
    } catch (error) {
      return { file, error: error.message };
    }
  }));
  renderImportSelection();
});
$("#apply-import").addEventListener("click", () => {
  if (!selectedImportResult) return;
  const parsed = selectedImportResult;
  records = parsed.records;
  dailyRecords = parsed.dailyRecords ?? [];
  dailyDataAvailable = dailyRecords.length > 0;
  updateGranularityAvailability();
  budgetDataAvailable = parsed.budgetDataAvailable;
  businessDatasetActive = parsed.businessDatasetActive ?? false;
  businessProductData = parsed.products ?? [];
  businessInvoiceData = parsed.invoices ?? [];
  departmentBudgetData = parsed.departmentBudgetRows ?? [];
  let restoredSampleCustomers = false;
  if (parsed.customerRecords && parsed.customerRecords.length) {
    customers = parsed.customerRecords;
    customerDataSource = parsed.customerDataSource ?? "financial";
    customerDirectoryRevision += 1;
  } else if (customerDataSource === "financial" && sampleCustomers.length) {
    customers = sampleCustomers;
    customerDataSource = "sample";
    customerDirectoryRevision += 1;
    restoredSampleCustomers = true;
  }
  $("#period-filter").value = "all";
  render();
  const customerMessage = parsed.customerRecords === null
    ? restoredSampleCustomers ? " Demo customer data was restored." : ""
    : parsed.customerRecords.length
      ? ` ${parsed.customerRecords.length} unique customer names are available on the Customers page.`
      : restoredSampleCustomers
        ? " No customer names were found; demo customer data was restored."
        : " No customer names were found, so the customer list was unchanged.";
  location.hash = "#overview";
  notify(parsed.message + customerMessage);
});
$("#download-csv").addEventListener("click", downloadCsv);
$("#export-button").addEventListener("click", downloadReport);
$("#yoy-mode").addEventListener("change", renderYearOverYear);
$("#customer-search").addEventListener("input", renderCustomers);
$("#customer-status").addEventListener("change", renderCustomers);
$("#import-customers").addEventListener("click", () => $("#customers-input").click());
$("#customers-input").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    customers = parseCustomerCsv(await file.text());
    customerDataSource = "customer";
    customerDirectoryRevision += 1;
    renderCustomers();
    notify(`Loaded ${customers.length} customer records.`);
  } catch (error) {
    notify(error.message);
  } finally {
    event.target.value = "";
  }
});
$("#detail-expense-sort").addEventListener("click", () => {
  sortDetailsByAmount = !sortDetailsByAmount;
  $("#detail-expense-sort").innerHTML = `Sort: ${sortDetailsByAmount ? "highest spend" : "category"} <span>⌄</span>`;
  renderExpenseDetails(visibleRecords());
});
$("#expense-export").addEventListener("click", () => {
  const items = visibleRecords();
  const rows = [["Category", "Actual spend", "Budget", "Variance (actual - budget)", "Share of expenses", "Monthly average", "Latest month"]];
  const total = totals(items).expenses;
  for (const [label, key] of EXPENSE_FIELDS) {
    const amount = items.reduce((sum, item) => sum + item[key], 0);
    const hasBudget = items.some((item) => item.budgets && Object.hasOwn(item.budgets, key));
    const budget = items.reduce((sum, item) => sum + (item.budgets?.[key] ?? 0), 0);
    const variance = amount - budget;
    rows.push([
      label,
      amount.toFixed(2),
      hasBudget ? budget.toFixed(2) : "",
      hasBudget ? variance.toFixed(2) : "",
      `${total ? (amount / total * 100).toFixed(2) : "0.00"}%`,
      (items.length ? amount / items.length : 0).toFixed(2),
      items.length ? items[items.length - 1][key].toFixed(2) : "0.00"
    ]);
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([rows.map((row) => row.join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  link.download = "bpr_expense_breakdown.csv";
  link.click();
  URL.revokeObjectURL(link.href);
  notify("Expense breakdown exported.");
});
$("#theme-toggle").addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark", true));
document.querySelectorAll("[data-view-link]").forEach((link) => {
  link.addEventListener("click", () => {
    if (link.hash === "#forecast" || link.hash === "#data") {
      revealOverviewDetails(link.hash);
      showView("overview");
    }
  });
});
document.querySelectorAll('a[href="#forecast"], a[href="#data"]').forEach((link) => {
  link.addEventListener("click", () => revealOverviewDetails(link.hash));
});
window.addEventListener("hashchange", () => {
  revealOverviewDetails(location.hash);
  showView(location.hash.slice(1));
});
applyAnimationSpeedStyles();
setTheme(localStorage.getItem("bpr-theme") || "light");
revealOverviewDetails(location.hash);
showView(location.hash.slice(1));
loadDefaultData();
loadDefaultCustomers();
