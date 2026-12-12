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
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const compactMoney = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 });
let records = [];
let customers = [];
let sampleCustomers = [];
let customerDataSource = "sample";
let customerDirectoryRevision = 0;
let sourceRowCount = 0;
let sourceGranularity = "monthly";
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

function animateChartLines(container) {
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
        line.style.transition = `stroke-dashoffset ${ANIMATION_SPEEDS.chartLineDraw + index * ANIMATION_SPEEDS.chartLineStagger}ms cubic-bezier(.22,.8,.25,1)`;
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
  const groupedByCustomer = new Map();
  const hasCustomerNames = headers.includes("customer_name");
  let hasDailyDates = false;
  dataRows.forEach((cells, index) => {
    const item = Object.fromEntries(headers.map((header, i) => [header, cells[i] ?? ""]));
    const rowNumber = headerIndex + index + 2;
    const dateMatch = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(item.date);
    if (!dateMatch) throw new Error(`Invalid date on CSV row ${rowNumber}. Use YYYY-MM or YYYY-MM-DD.`);
    const year = Number(dateMatch[1]);
    const month = Number(dateMatch[2]);
    const day = dateMatch[3] ? Number(dateMatch[3]) : null;
    const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    const daysInMonth = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
    if (!daysInMonth || (day !== null && (day < 1 || day > daysInMonth))) {
      throw new Error(`Invalid date on CSV row ${rowNumber}. Use a valid YYYY-MM or YYYY-MM-DD date.`);
    }
    if (day !== null) hasDailyDates = true;
    const period = `${dateMatch[1]}-${dateMatch[2]}`;
    if (!groupedByMonth.has(period)) {
      groupedByMonth.set(period, { date: period, ...Object.fromEntries(CSV_COLUMNS.slice(1).map((column) => [column, 0])) });
    }
    const parsed = groupedByMonth.get(period);
    const customerName = hasCustomerNames ? item.customer_name.trim() : "";
    for (const column of CSV_COLUMNS.slice(1)) {
      const value = Number(item[column]);
      if (!Number.isFinite(value) || value < 0) throw new Error(`Invalid ${column} value on CSV row ${rowNumber}.`);
      parsed[column] += value;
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
  const customerRecords = hasCustomerNames
    ? [...groupedByCustomer.values()]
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
      })
    : null;
  return {
    records: [...groupedByMonth.values()].sort((a, b) => a.date.localeCompare(b.date)),
    sourceRows: dataRows.length,
    sourceGranularity: hasDailyDates ? "daily" : "monthly",
    customerRecords
  };
};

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
  $("#data-status").textContent = sourceGranularity === "daily"
    ? `${sourceRowCount} daily rows summarized to ${records.length} months`
    : `${records.length} months loaded`;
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

function renderPerformanceChart(items) {
  const width = 720;
  const height = 184;
  const left = 5;
  const right = width - 6;
  const top = 7;
  const bottom = height - 23;
  const maxRevenue = Math.max(...items.map((item) => item.revenue), 1) * 1.12;
  const maxProfit = Math.max(...items.map((item) => Math.abs(item.revenue - totals([item]).expenses)), 1) * 1.15;
  const styles = getComputedStyle(document.documentElement);
  const gridColor = styles.getPropertyValue("--chart-grid").trim();
  const labelColor = styles.getPropertyValue("--chart-label").trim();
  const revenueColor = styles.getPropertyValue("--chart-revenue").trim();
  const profitColor = styles.getPropertyValue("--chart-profit").trim();
  const x = (index) => left + (items.length <= 1 ? 0 : (right - left) * index / (items.length - 1));
  const y = (value, max) => bottom - (value / max) * (bottom - top);
  const revenuePoints = items.map((item, index) => `${x(index)},${y(item.revenue, maxRevenue)}`).join(" ");
  const profitPoints = items.map((item, index) => {
    const profit = item.revenue - EXPENSE_FIELDS.reduce((sum, [, key]) => sum + item[key], 0);
    return `${x(index)},${y(Math.max(0, profit), maxProfit)}`;
  }).join(" ");
  const grid = [0, 1, 2, 3].map((index) => {
    const lineY = top + index * (bottom - top) / 3;
    return `<line x1="${left}" y1="${lineY}" x2="${right}" y2="${lineY}" stroke="${gridColor}" stroke-dasharray="${index === 3 ? 0 : "3 5"}"/>`;
  }).join("");
  const tickIndexes = [...new Set([0, Math.floor((items.length - 1) / 3), Math.floor((items.length - 1) * 2 / 3), items.length - 1])];
  const ticks = tickIndexes.map((index) => `<text x="${x(index)}" y="${height - 4}" fill="${labelColor}" font-size="9" text-anchor="${index === 0 ? "start" : index === items.length - 1 ? "end" : "middle"}">${monthLabel(items[index].date, items.length <= 12)}</text>`).join("");
  $("#performance-chart").innerHTML = `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true">${grid}<polyline class="chart-line" points="${revenuePoints}" fill="none" stroke="${revenueColor}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/> <polyline class="chart-line" points="${profitPoints}" fill="none" stroke="${profitColor}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>${ticks}</svg>`;
  animateChartLines($("#performance-chart"));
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
  $("#expense-rows").innerHTML = ordered.map((item) => {
    const share = total ? item.total / total * 100 : 0;
    return `<tr>
      <td><span class="category-name"><i style="--category-color:${item.color}"></i>${item.label}</span></td>
      <td><span class="share-cell"><span class="share-track"><i style="width:${share.toFixed(1)}%;--category-color:${item.color}"></i></span><b>${share.toFixed(1)}%</b></span></td>
      <td class="amount-cell">${compactMoney.format(item.total)}</td>
      <td class="amount-cell">${compactMoney.format(monthCount ? item.total / monthCount : 0)}</td>
      <td class="amount-cell">${money.format(item.latest)}</td>
    </tr>`;
  }).join("");
}

function renderCustomers() {
  const financialSource = customerDataSource === "financial";
  const statusOptions = Array.from($("#customer-status").options);
  const importedStatusOption = statusOptions.find((option) => option.value === "In CSV");
  importedStatusOption.hidden = !financialSource;
  if (financialSource && !["all", "In CSV"].includes($("#customer-status").value)) {
    $("#customer-status").value = "all";
  } else if (!financialSource && $("#customer-status").value === "In CSV") {
    $("#customer-status").value = "all";
  }
  $("#customer-source-badge").textContent = financialSource
    ? "Names extracted from uploaded financial CSV"
    : customerDataSource === "customer" ? "Imported customer records" : "Fictional demo records";
  $("#customer-revenue-label").textContent = financialSource ? "Customer revenue" : "Portfolio value";
  $("#customer-active-label").textContent = financialSource ? "Unique named customers" : "Active accounts";
  $("#customer-average-label").textContent = financialSource ? "Average revenue / name" : "Average account value";
  $("#customer-count-note").textContent = financialSource ? "Unique names extracted from uploaded rows" : "Across all account segments";
  $("#customer-active-note").textContent = financialSource ? "Names found in uploaded rows" : "Current customer status";
  $("#customer-value-note").textContent = financialSource ? "Revenue summed from rows for each name" : "Sample lifetime account value";
  $("#customer-average-note").textContent = financialSource ? "Average of extracted customer revenue" : "Across listed accounts";
  $("#customer-directory-description").textContent = financialSource
    ? "Customer names and revenue attributed from the uploaded financial rows"
    : "Search accounts and review contact details";
  $("#customer-value-heading").textContent = financialSource ? "Revenue in CSV" : "Lifetime value";
  $("#customer-source-note").textContent = financialSource
    ? "Revenue is summed from uploaded financial rows by customer name."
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

function linearForecast(items, field, horizon) {
  const sample = items.slice(-Math.min(items.length, 12));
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
  const horizon = Number($("#forecast-horizon").value);
  const revenueForecast = linearForecast(items, "revenue", horizon);
  const profitForecast = linearForecast(items, "profit", horizon);
  animateNumber($("#forecast-revenue"), revenueForecast.reduce((sum, value) => sum + value, 0), (value) => compactMoney.format(value));
  animateNumber($("#forecast-profit"), profitForecast.reduce((sum, value) => sum + value, 0), (value) => compactMoney.format(value));
  const history = items.slice(-Math.min(6, items.length));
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
    `<text x="${x(index)}" y="103" fill="${labelColor}" font-size="8" text-anchor="middle">${monthLabel(history[index].date)}</text>`).join("");
  $("#forecast-chart").innerHTML = `<svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="${bottom}" x2="${width}" y2="${bottom}" stroke="${gridColor}"/>${vertical}<polyline class="chart-line" points="${actualPoints}" fill="none" stroke="${revenueColor}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><polyline class="chart-line chart-line-projection" points="${forecastPoints}" fill="none" stroke="${profitColor}" stroke-width="2" stroke-dasharray="4 4" stroke-linecap="round" stroke-linejoin="round"/>${ticks}</svg>`;
  animateChartLines($("#forecast-chart"));
}

function render() {
  const items = visibleRecords();
  if (!items.length) return;
  displayMetrics(items);
  renderPerformanceChart(items);
  renderExpenses(items);
  renderForecast(items);
  renderCustomers();
  renderChangeAlerts();
  renderYearOverYear();
}

function revealOverviewDetails(hash) {
  if (hash === "#forecast" || hash === "#data") $("#overview-more").open = true;
}

function showView(view) {
  const availableViews = ["overview", "customers", "expenses"];
  const selectedView = availableViews.includes(view) ? view : "overview";
  document.querySelectorAll(".view-section").forEach((section) => {
    section.hidden = section.dataset.view !== selectedView;
  });
  document.querySelectorAll("[data-view-link]").forEach((link) => {
    link.classList.toggle("active", link.dataset.viewLink === selectedView);
  });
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
    renderPerformanceChart(visibleRecords());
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

async function loadDefaultData() {
  try {
    const response = await fetch("data/financial_performance_1000_rows.csv");
    if (!response.ok) throw new Error(`Could not load the default financial data (${response.status}).`);
    const parsed = parseCsv(await response.text());
    records = parsed.records;
    sourceRowCount = parsed.sourceRows;
    sourceGranularity = parsed.sourceGranularity;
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
$("#forecast-horizon").addEventListener("change", render);
$("#refresh-button").addEventListener("click", () => { render(); notify("Dashboard refreshed."); });
$("#expense-sort").addEventListener("click", () => {
  sortExpensesByAmount = !sortExpensesByAmount;
  $("#expense-sort").innerHTML = `${sortExpensesByAmount ? "By amount" : "By category"} <span>⌄</span>`;
  renderExpenses(visibleRecords());
});
$("#upload-trigger").addEventListener("click", () => $("#csv-input").click());
$("#upload-inline").addEventListener("click", () => $("#csv-input").click());
$("#csv-input").addEventListener("change", async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const parsed = parseCsv(await file.text());
    records = parsed.records;
    sourceRowCount = parsed.sourceRows;
    sourceGranularity = parsed.sourceGranularity;
    let restoredSampleCustomers = false;
    if (parsed.customerRecords && parsed.customerRecords.length) {
      customers = parsed.customerRecords;
      customerDataSource = "financial";
      customerDirectoryRevision += 1;
    } else if (customerDataSource === "financial" && sampleCustomers.length) {
      customers = sampleCustomers;
      customerDataSource = "sample";
      customerDirectoryRevision += 1;
      restoredSampleCustomers = true;
    }
    $("#period-filter").value = "all";
    render();
    const financialMessage = sourceGranularity === "daily"
      ? `Loaded ${sourceRowCount} daily rows and grouped them into ${records.length} months.`
      : `Loaded ${records.length} monthly records.`;
    const customerMessage = parsed.customerRecords === null
      ? restoredSampleCustomers ? " This file has no customer names; restored the demo customer list." : ""
      : parsed.customerRecords.length
        ? ` Found ${parsed.customerRecords.length} unique customer names; their revenue is grouped on the Customers page.`
        : restoredSampleCustomers
          ? " No non-empty customer names were found; restored the demo customer list."
          : " No non-empty customer names were found, so the customer list was unchanged.";
    notify(financialMessage + customerMessage);
  } catch (error) {
    notify(error.message);
  } finally {
    event.target.value = "";
  }
});
$("#download-csv").addEventListener("click", downloadCsv);
$("#export-button").addEventListener("click", downloadReport);
$("#chart-mode").addEventListener("click", () => notify("Monthly performance is shown for the selected reporting period."));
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
  const rows = [["Category", "Total spend", "Share of expenses", "Monthly average", "Latest month"]];
  const total = totals(items).expenses;
  for (const [label, key] of EXPENSE_FIELDS) {
    const amount = items.reduce((sum, item) => sum + item[key], 0);
    rows.push([label, amount.toFixed(2), `${total ? (amount / total * 100).toFixed(2) : "0.00"}%`, (items.length ? amount / items.length : 0).toFixed(2), items.length ? items[items.length - 1][key].toFixed(2) : "0.00"]);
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
