const expressionNode = document.getElementById("expression");
const resultNode = document.getElementById("result");
const statusPillNode = document.getElementById("status-pill");
const historyListNode = document.getElementById("history-list");
const historyEmptyNode = document.getElementById("history-empty");
const historyCountNode = document.getElementById("history-count");
const clearHistoryButton = document.getElementById("clear-history");
const historyPanelNode = document.getElementById("history-panel");
const historyToggleButton = document.getElementById("history-toggle");
const openHistoryInlineButton = document.getElementById("open-history-inline");
const closeHistoryButton = document.getElementById("close-history");
const historyBackdropNode = document.getElementById("history-backdrop");
const historyFabButton = document.getElementById("history-fab");
const keypadNode = document.querySelector(".keypad");
const themeToggleButton = document.getElementById("theme-toggle");

const HISTORY_KEY = "prism-calculator-history";
const THEME_KEY = "prism-calculator-theme";
const MAX_HISTORY = 20;
const svgNamespace = "http://www.w3.org/2000/svg";
const operatorPattern = /[+\-*/%]/;
const trailingOperatorPattern = /[+\-*/%.]$/;
const displayOperators = {
  "*": "\u00d7",
  "/": "\u00f7",
  "-": "\u2212",
};

let expression = "";
let currentResult = "0";
let history = loadHistory();
let theme = loadTheme();

applyTheme();
renderDisplay();
renderHistory();

keypadNode.addEventListener("click", (event) => {
  const target = event.target.closest("button");
  if (!target) {
    return;
  }

  const { action, value } = target.dataset;
  if (action) {
    handleAction(action);
    return;
  }

  if (value) {
    appendValue(value);
  }
});

document.addEventListener("keydown", (event) => {
  const { key } = event;

  if (/^[0-9]$/.test(key) || key === ".") {
    appendValue(key);
    return;
  }

  if (["+", "-", "*", "/", "%"].includes(key)) {
    appendValue(key);
    return;
  }

  if (key === "Enter" || key === "=") {
    event.preventDefault();
    evaluateExpression();
    return;
  }

  if (key === "Backspace") {
    handleAction("delete");
    return;
  }

  if (key === "Escape") {
    if (isHistoryOpen()) {
      closeHistory();
      return;
    }
    handleAction("clear");
  }
});

historyListNode.addEventListener("click", (event) => {
  const target = event.target.closest("button");
  if (!target) {
    return;
  }

  const itemNode = target.closest(".history-item");
  if (!itemNode) {
    return;
  }

  const index = Number(itemNode.dataset.index);
  const item = history[index];
  if (!item) {
    return;
  }

  if (target.dataset.action === "remove-item") {
    removeHistoryItem(index);
    return;
  }

  if (target.dataset.action === "reuse-result") {
    expression = item.result;
    currentResult = formatNumber(item.result);
    setStatus("Loaded result");
    renderDisplay();
    closeHistoryOnCompactLayout();
    return;
  }

  if (target.dataset.action === "reuse-expression") {
    expression = item.expression;
    updatePreview();
    setStatus("Loaded expression");
    renderDisplay();
    closeHistoryOnCompactLayout();
  }
});

clearHistoryButton.addEventListener("click", clearHistory);
themeToggleButton.addEventListener("click", toggleTheme);
historyToggleButton.addEventListener("click", openHistory);
openHistoryInlineButton.addEventListener("click", openHistory);
closeHistoryButton.addEventListener("click", closeHistory);
historyBackdropNode.addEventListener("click", closeHistory);
historyFabButton.addEventListener("click", openHistory);

function appendValue(value) {
  if (value === ".") {
    const currentSegment = getCurrentSegment();
    if (currentSegment.includes(".")) {
      return;
    }
    if (!currentSegment || currentSegment === "-") {
      expression += "0";
    }
  }

  if (operatorPattern.test(value)) {
    if (!expression) {
      if (value === "-") {
        expression = "-";
        updatePreview();
        renderDisplay();
      }
      return;
    }

    if (trailingOperatorPattern.test(expression)) {
      expression = expression.slice(0, -1) + value;
    } else {
      expression += value;
    }
  } else {
    expression += value;
  }

  updatePreview();
  renderDisplay();
}

function handleAction(action) {
  if (action === "clear") {
    expression = "";
    currentResult = "0";
    setStatus("Cleared");
    renderDisplay();
    return;
  }

  if (action === "delete") {
    expression = expression.slice(0, -1);
    updatePreview();
    renderDisplay();
    return;
  }

  if (action === "toggle-sign") {
    toggleSign();
    updatePreview();
    renderDisplay();
    return;
  }

  if (action === "evaluate") {
    evaluateExpression();
  }
}

function toggleSign() {
  if (!expression) {
    expression = "-";
    return;
  }

  const match = expression.match(/(-?\d*\.?\d+)$/);
  if (!match) {
    expression += "-";
    return;
  }

  const currentSegment = match[0];
  const start = match.index;
  const prefix = expression.slice(0, start);

  if (currentSegment.startsWith("-")) {
    expression = `${prefix}${currentSegment.slice(1)}`;
  } else {
    expression = `${prefix}-${currentSegment}`;
  }
}

function updatePreview() {
  if (!expression || trailingOperatorPattern.test(expression)) {
    currentResult = "0";
    setStatus(expression ? "Continue typing" : "Ready");
    return;
  }

  try {
    const evaluated = evaluate(expression);
    currentResult = formatNumber(evaluated);
    setStatus("Preview");
  } catch {
    currentResult = "0";
    setStatus("Invalid");
  }
}

function evaluateExpression() {
  if (!expression || trailingOperatorPattern.test(expression)) {
    setStatus("Incomplete");
    renderDisplay();
    return;
  }

  try {
    const evaluated = evaluate(expression);
    const resultString = String(evaluated);
    addHistoryItem(expression, resultString);
    expression = resultString;
    currentResult = formatNumber(resultString);
    setStatus("Calculated");
    renderDisplay();
    renderHistory();
  } catch {
    currentResult = "0";
    setStatus("Invalid expression");
    renderDisplay();
  }
}

function evaluate(rawExpression) {
  const sanitized = rawExpression.replace(/%/g, "/100");
  const result = Function(`"use strict"; return (${sanitized})`)();

  if (!Number.isFinite(result)) {
    throw new Error("Non-finite result");
  }

  return Number(result.toFixed(10));
}

function addHistoryItem(rawExpression, result) {
  history.unshift({
    expression: rawExpression,
    result,
    timestamp: new Date().toLocaleString(),
  });
  history = history.slice(0, MAX_HISTORY);
  persistHistory();
}

function clearHistory() {
  history = [];
  persistHistory();
  setStatus("History cleared");
  renderDisplay();
  renderHistory();
}

function openHistory() {
  if (!isCompactLayout()) {
    return;
  }

  document.body.classList.add("history-open");
  historyPanelNode.setAttribute("aria-modal", "true");
}

function closeHistory() {
  document.body.classList.remove("history-open");
  historyPanelNode.removeAttribute("aria-modal");
}

function isHistoryOpen() {
  return document.body.classList.contains("history-open");
}

function isCompactLayout() {
  return window.matchMedia("(max-width: 960px)").matches;
}

function closeHistoryOnCompactLayout() {
  if (isCompactLayout()) {
    closeHistory();
  }
}

function removeHistoryItem(index) {
  history.splice(index, 1);
  persistHistory();
  setStatus("History item removed");
  renderHistory();
}

function persistHistory() {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

function loadHistory() {
  try {
    const saved = localStorage.getItem(HISTORY_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

function toggleTheme() {
  theme = theme === "light" ? "dark" : "light";
  applyTheme();
  persistTheme();
}

function applyTheme() {
  document.documentElement.dataset.theme = theme;
  themeToggleButton.setAttribute("aria-label", theme === "light" ? "Switch to dark theme" : "Switch to light theme");
  themeToggleButton.setAttribute("title", theme === "light" ? "Switch to dark theme" : "Switch to light theme");
}

function persistTheme() {
  localStorage.setItem(THEME_KEY, theme);
}

function loadTheme() {
  const savedTheme = localStorage.getItem(THEME_KEY);
  return savedTheme === "light" ? "light" : "dark";
}

window.addEventListener("resize", () => {
  if (!isCompactLayout()) {
    closeHistory();
  }
});

function renderDisplay() {
  expressionNode.textContent = expression ? formatExpression(expression) : "0";
  resultNode.textContent = currentResult;
}

function renderHistory() {
  historyCountNode.textContent = `${history.length} ${history.length === 1 ? "item" : "items"}`;
  historyEmptyNode.hidden = history.length > 0;
  historyListNode.replaceChildren();

  history.forEach((item, index) => {
    const article = document.createElement("article");
    article.className = "history-item";
    article.dataset.index = String(index);

    const top = document.createElement("div");
    top.className = "history-item-top";

    const meta = document.createElement("div");
    meta.className = "history-item-meta";

    const expressionSpan = document.createElement("span");
    expressionSpan.className = "history-expression";
    expressionSpan.textContent = formatExpression(item.expression);

    const timestampSpan = document.createElement("span");
    timestampSpan.className = "summary-label";
    timestampSpan.textContent = item.timestamp;

    meta.append(expressionSpan, timestampSpan);

    const removeButton = document.createElement("button");
    removeButton.className = "icon-button";
    removeButton.type = "button";
    removeButton.dataset.action = "remove-item";
    removeButton.setAttribute("aria-label", "Remove history item");
    removeButton.setAttribute("title", "Remove history item");

    const icon = document.createElementNS(svgNamespace, "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");

    const use = document.createElementNS(svgNamespace, "use");
    use.setAttribute("href", "#icon-trash");

    icon.append(use);
    removeButton.append(icon);

    top.append(meta, removeButton);

    const result = document.createElement("div");
    result.className = "history-result";
    result.textContent = formatNumber(item.result);

    const actions = document.createElement("div");
    actions.className = "history-actions";

    const reuseExpressionButton = document.createElement("button");
    reuseExpressionButton.className = "mini-button";
    reuseExpressionButton.type = "button";
    reuseExpressionButton.dataset.action = "reuse-expression";
    reuseExpressionButton.textContent = "Reuse expression";

    const reuseResultButton = document.createElement("button");
    reuseResultButton.className = "mini-button";
    reuseResultButton.type = "button";
    reuseResultButton.dataset.action = "reuse-result";
    reuseResultButton.textContent = "Reuse result";

    actions.append(reuseExpressionButton, reuseResultButton);
    article.append(top, result, actions);
    historyListNode.append(article);
  });
}

function formatExpression(rawExpression) {
  return rawExpression.replace(/[*/-]/g, (token) => displayOperators[token] || token);
}

function formatNumber(value) {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) {
    return String(value);
  }

  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 10,
  }).format(numericValue);
}

function getCurrentSegment() {
  const segments = expression.split(/[+\-*/%]/);
  return segments[segments.length - 1] ?? "";
}

function setStatus(label) {
  statusPillNode.textContent = label;
}
