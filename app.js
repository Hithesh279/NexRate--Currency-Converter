/**
 * NexRate — Main Application Logic
 * Real-time currency conversion using ExchangeRate-API (free tier)
 */

'use strict';

/* ── State ─────────────────────────────────────────────────────────────── */
const state = {
  rates: {},
  base: 'USD',
  fromCurrency: 'USD',
  toCurrency: 'EUR',
  amount: 1,
  lastFetch: null,
  loading: false,
  modalTarget: null,
  modalCategory: 'all',
  sortCol: 'code',
  sortDir: 1,
  rateHistory: {},
};

/* ── DOM refs ──────────────────────────────────────────────────────────── */
const $ = id => document.getElementById(id);

const els = {
  statusDot:      $('statusDot'),
  statusText:     $('statusText'),
  lastUpdated:    $('lastUpdatedText'),
  lastUpdatedBtn: $('lastUpdatedBtn'),
  fromCurrencyBtn:$('fromCurrencyBtn'),
  toCurrencyBtn:  $('toCurrencyBtn'),
  fromFlag:       $('fromFlag'),
  fromCode:       $('fromCode'),
  fromName:       $('fromName'),
  toFlag:         $('toFlag'),
  toCode:         $('toCode'),
  toName:         $('toName'),
  fromAmount:     $('fromAmount'),
  toAmount:       $('toAmount'),
  swapBtn:        $('swapBtn'),
  convertBtn:     $('convertBtn'),
  rateValue:      $('rateValue'),
  rateChange:     $('rateChange'),
  rateChangeText: $('rateChangeText'),
  popularGrid:    $('popularGrid'),
  ratesTableBody: $('ratesTableBody'),
  ratesSearch:    $('ratesSearch'),
  baseSelect:     $('baseSelect'),
  modal:          $('currencyModal'),
  modalSearch:    $('modalSearch'),
  modalList:      $('modalList'),
  modalClose:     $('modalClose'),
  marketStatus:   $('marketStatus'),
  currencyCount:  $('currencyCount'),
  toast:          $('toast'),
  toastMessage:   $('toastMessage'),
  toastIcon:      $('toastIcon'),
  bgParticles:    $('bgParticles'),
};

/* ── API ────────────────────────────────────────────────────────────────── */
const API_URLS = [
  base => `https://open.er-api.com/v6/latest/${base}`,
  base => `https://api.exchangerate-api.com/v4/latest/${base}`,
];

async function fetchRates(base = 'USD') {
  for (const urlFn of API_URLS) {
    try {
      const res = await fetch(urlFn(base), { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const json = await res.json();
      const rates = json.rates || json.conversion_rates;
      if (rates) return rates;
    } catch {}
  }
  throw new Error('All API endpoints failed');
}

/* ── Init ─────────────────────────────────────────────────────────────── */
async function init() {
  createParticles();
  populateBaseSelect();
  renderModalList();
  setStatus('loading');
  await loadRates();
  setupEventListeners();
  convert();
  renderPopularPairs();
  renderRatesTable();

  // Auto-refresh every 60 seconds
  setInterval(async () => {
    await loadRates(true);
    convert();
    renderPopularPairs();
    renderRatesTable();
  }, 60_000);
}

async function loadRates(silent = false) {
  if (!silent) setStatus('loading');
  state.loading = true;
  try {
    // Save previous rates for change indicator
    if (Object.keys(state.rates).length) {
      Object.entries(state.rates).forEach(([k, v]) => {
        state.rateHistory[k] = v;
      });
    }
    state.rates = await fetchRates(state.base);
    
    state.lastFetch = new Date();
    els.lastUpdated.textContent = `Updated ${formatTime(state.lastFetch)}`;
    els.currencyCount.textContent = Object.keys(state.rates).length + '+';
    setStatus('live');
    if (silent) showToast('Rates refreshed', '🔄');
  } catch (e) {
    setStatus('error');
    showToast('Failed to fetch rates — check connection', '⚠️');
  } finally {
    state.loading = false;
  }
}

/* ── Conversion ─────────────────────────────────────────────────────────── */
function convert() {
  const from = state.fromCurrency;
  const to   = state.toCurrency;
  const amt  = parseFloat(els.fromAmount.value) || 0;

  if (!state.rates[from] || !state.rates[to]) {
    els.toAmount.value = '';
    els.rateValue.textContent = '-- = --';
    return;
  }

  const fromRate = state.rates[from];
  const toRate   = state.rates[to];
  const rate     = toRate / fromRate;
  const result   = amt * rate;

  els.toAmount.value = formatNum(result, to);

  // Rate display
  els.rateValue.textContent =
    `1 ${from} = ${formatNum(rate, to)} ${to}`;

  // Change indicator
  updateRateChange(to, rate);

  // Animate result
  els.toAmount.classList.remove('flash');
  void els.toAmount.offsetWidth;
  els.toAmount.classList.add('flash');
}

function updateRateChange(toCode, currentRate) {
  const el  = els.rateChange;
  const txt = els.rateChangeText;
  const prev = state.rateHistory[toCode];

  if (!prev) { txt.textContent = 'Live rate'; el.className = 'rate-change'; return; }

  const prevRate = (state.rates[toCode] || 1) / (state.rates[state.fromCurrency] || 1);
  const diff = currentRate - prevRate;
  const pct  = ((diff / prevRate) * 100).toFixed(3);

  if (Math.abs(diff) < 0.000001) {
    txt.textContent = 'No change'; el.className = 'rate-change';
  } else if (diff > 0) {
    txt.textContent = `▲ +${pct}%`; el.className = 'rate-change up';
  } else {
    txt.textContent = `▼ ${pct}%`; el.className = 'rate-change down';
  }
}

/* ── UI helpers ─────────────────────────────────────────────────────────── */
function formatNum(n, code) {
  if (isNaN(n)) return '0';
  const opts = { maximumFractionDigits: n < 0.01 ? 6 : n < 1 ? 4 : 2, minimumFractionDigits: 2 };
  return n.toLocaleString('en-US', opts);
}

function formatTime(d) {
  return d.toLocaleTimeString('en-US', { hour:'2-digit', minute:'2-digit', second:'2-digit' });
}

function setStatus(state) {
  const dot  = els.statusDot;
  const text = els.statusText;
  dot.className = 'status-dot';
  if (state === 'live')    { dot.classList.add('live');  text.textContent = 'Live'; }
  else if (state === 'error') { dot.classList.add('error'); text.textContent = 'Offline'; }
  else                    { text.textContent = 'Loading…'; }
}

function showToast(msg, icon = 'ℹ️', duration = 3000) {
  els.toastMessage.textContent = msg;
  els.toastIcon.textContent = icon;
  els.toast.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => els.toast.classList.remove('show'), duration);
}

function updateCurrencySelector(target) {
  const code = target === 'from' ? state.fromCurrency : state.toCurrency;
  const info = CURRENCY_DATA[code] || { name: code, flag: '🌐' };
  if (target === 'from') {
    els.fromFlag.textContent = info.flag;
    els.fromCode.textContent = code;
    els.fromName.textContent = info.name;
  } else {
    els.toFlag.textContent = info.flag;
    els.toCode.textContent = code;
    els.toName.textContent = info.name;
  }
}

/* ── Popular Pairs ─────────────────────────────────────────────────────── */
function renderPopularPairs() {
  els.popularGrid.innerHTML = '';
  POPULAR_PAIRS.forEach(({ from, to }) => {
    const card = document.createElement('div');
    card.className = 'pair-card';
    card.id = `pair-${from}-${to}`;
    const fromInfo = CURRENCY_DATA[from] || { flag: '🌐', name: from };
    const toInfo   = CURRENCY_DATA[to]   || { flag: '🌐', name: to };
    const fromRate = state.rates[from] || 1;
    const toRate   = state.rates[to]   || 1;
    const rate     = toRate / fromRate;
    const rateStr  = state.rates[to] ? formatNum(rate, to) : '–';

    card.innerHTML = `
      <div class="pair-header">
        <span class="pair-flags">${fromInfo.flag} ${toInfo.flag}</span>
        <span class="pair-code">${from} / ${to}</span>
      </div>
      <div class="pair-rate${!state.rates[to] ? ' pair-skeleton' : ''}">${rateStr}</div>
      <div class="pair-label">1 ${from} = ${rateStr} ${to}</div>
    `;
    card.addEventListener('click', () => {
      state.fromCurrency = from;
      state.toCurrency   = to;
      updateCurrencySelector('from');
      updateCurrencySelector('to');
      els.fromAmount.value = 1;
      convert();
      renderModalList();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    els.popularGrid.appendChild(card);
  });
}

/* ── Rates Table ──────────────────────────────────────────────────────── */
function populateBaseSelect() {
  const codes = Object.keys(CURRENCY_DATA).sort();
  codes.forEach(code => {
    const opt = document.createElement('option');
    opt.value = code;
    opt.textContent = `Base: ${code}`;
    if (code === 'USD') opt.selected = true;
    els.baseSelect.appendChild(opt);
  });
}

function renderRatesTable() {
  const query   = (els.ratesSearch.value || '').toLowerCase();
  const rates   = state.rates;
  if (!Object.keys(rates).length) return;

  let entries = Object.entries(CURRENCY_DATA)
    .filter(([code]) => rates[code])
    .map(([code, info]) => ({
      code,
      name: info.name,
      flag: info.flag,
      rate: (rates[code] / (rates[state.base] || 1)),
    }));

  // Search filter
  if (query) {
    entries = entries.filter(e =>
      e.code.toLowerCase().includes(query) ||
      e.name.toLowerCase().includes(query)
    );
  }

  // Sort
  entries.sort((a, b) => {
    let va = a[state.sortCol], vb = b[state.sortCol];
    if (typeof va === 'string') return state.sortDir * va.localeCompare(vb);
    return state.sortDir * (va - vb);
  });

  els.ratesTableBody.innerHTML = '';
  entries.forEach(({ code, name, flag, rate }) => {
    const tr = document.createElement('tr');
    tr.id = `row-${code}`;
    tr.innerHTML = `
      <td><span class="rate-flag">${flag}</span></td>
      <td><span class="rate-code">${code}</span></td>
      <td style="color:var(--text2)">${name}</td>
      <td><span class="rate-num">${formatNum(rate, code)}</span></td>
      <td>
        <button class="use-btn" data-code="${code}" aria-label="Use ${code}">Use</button>
      </td>
    `;
    els.ratesTableBody.appendChild(tr);
  });

  // Attach use-btn handlers
  document.querySelectorAll('.use-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.toCurrency = btn.dataset.code;
      updateCurrencySelector('to');
      convert();
      renderModalList();
      showToast(`Switched to ${btn.dataset.code}`, '✅');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

/* ── Modal ────────────────────────────────────────────────────────────── */
function openModal(target) {
  state.modalTarget = target;
  state.modalCategory = 'all';
  els.modalSearch.value = '';
  document.querySelectorAll('.category-btn').forEach(b => b.classList.remove('active'));
  $('catAll').classList.add('active');
  renderModalList();
  els.modal.classList.add('open');
  els.modalSearch.focus();
}

function closeModal() {
  els.modal.classList.remove('open');
}

function renderModalList() {
  const query    = (els.modalSearch.value || '').toLowerCase();
  const cat      = state.modalCategory;
  const current  = state.modalTarget === 'from' ? state.fromCurrency : state.toCurrency;

  let entries = Object.entries(CURRENCY_DATA);

  if (cat === 'popular') entries = entries.filter(([, v]) => v.popular);
  else if (cat !== 'all') entries = entries.filter(([, v]) => v.region === cat);

  if (query) {
    entries = entries.filter(([code, v]) =>
      code.toLowerCase().includes(query) ||
      v.name.toLowerCase().includes(query)
    );
  }

  entries.sort(([a], [b]) => a.localeCompare(b));

  els.modalList.innerHTML = '';
  entries.forEach(([code, info]) => {
    const div = document.createElement('div');
    div.className = 'currency-option' + (code === current ? ' selected' : '');
    div.setAttribute('role', 'option');
    div.setAttribute('aria-selected', code === current);
    div.innerHTML = `
      <span class="option-flag">${info.flag}</span>
      <span class="option-code">${code}</span>
      <span class="option-name">${info.name}</span>
      <span class="option-region">${info.region || ''}</span>
    `;
    div.addEventListener('click', () => {
      if (state.modalTarget === 'from') state.fromCurrency = code;
      else state.toCurrency = code;
      updateCurrencySelector(state.modalTarget);
      convert();
      renderPopularPairs();
      renderRatesTable();
      closeModal();
    });
    els.modalList.appendChild(div);
  });

  if (!entries.length) {
    els.modalList.innerHTML = `<p style="color:var(--text3);text-align:center;padding:24px;font-size:.85rem;">No currencies found</p>`;
  }
}

/* ── Particles ────────────────────────────────────────────────────────── */
function createParticles() {
  const container = els.bgParticles;
  container.innerHTML = '';
  for (let i = 0; i < 18; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    const size = Math.random() * 180 + 40;
    p.style.cssText = `
      width:${size}px; height:${size}px;
      left:${Math.random() * 100}%;
      animation-duration:${Math.random() * 30 + 20}s;
      animation-delay:${Math.random() * -40}s;
    `;
    container.appendChild(p);
  }
}

/* ── Themes ───────────────────────────────────────────────────────────── */
function applyTheme(name) {
  document.documentElement.setAttribute('data-theme', name);
  document.querySelectorAll('.theme-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.theme === name);
  });
  localStorage.setItem('nexrate-theme', name);
  createParticles(); // Recreate with new theme color
}

/* ── Sort ─────────────────────────────────────────────────────────────── */
function setSortCol(col) {
  if (state.sortCol === col) state.sortDir *= -1;
  else { state.sortCol = col; state.sortDir = 1; }
  document.querySelectorAll('.sort-icon').forEach(e => e.classList.remove('active'));
  const header = document.querySelector(`[data-sort="${col}"] .sort-icon`);
  if (header) { header.classList.add('active'); header.textContent = state.sortDir > 0 ? '↑' : '↓'; }
  renderRatesTable();
}

/* ── Event Listeners ──────────────────────────────────────────────────── */
function setupEventListeners() {
  // Currency selectors
  els.fromCurrencyBtn.addEventListener('click', () => openModal('from'));
  els.toCurrencyBtn.addEventListener('click', () => openModal('to'));

  // Amount input
  els.fromAmount.addEventListener('input', convert);

  // Refresh btn
  els.lastUpdatedBtn.addEventListener('click', () => {
    if (state.loading) return;
    els.lastUpdatedBtn.classList.add('spinning');
    loadRates(true).then(() => {
      convert();
      renderPopularPairs();
      renderRatesTable();
      els.lastUpdatedBtn.classList.remove('spinning');
    }).catch(() => {
      els.lastUpdatedBtn.classList.remove('spinning');
    });
  });

  // Swap
  els.swapBtn.addEventListener('click', () => {
    [state.fromCurrency, state.toCurrency] = [state.toCurrency, state.fromCurrency];
    updateCurrencySelector('from');
    updateCurrencySelector('to');
    convert();
    renderPopularPairs();
    renderRatesTable();
  });

  // Convert button
  els.convertBtn.addEventListener('click', () => {
    if (state.loading) return;
    loadRates(true).then(() => { convert(); renderPopularPairs(); renderRatesTable(); });
  });

  // Modal close
  els.modalClose.addEventListener('click', closeModal);
  els.modal.addEventListener('click', e => { if (e.target === els.modal) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });

  // Modal search
  els.modalSearch.addEventListener('input', renderModalList);

  // Category buttons
  document.querySelectorAll('.category-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      state.modalCategory = btn.dataset.cat;
      document.querySelectorAll('.category-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderModalList();
    });
  });

  // Rates search
  els.ratesSearch.addEventListener('input', renderRatesTable);

  // Base currency change
  els.baseSelect.addEventListener('change', async () => {
    state.base = els.baseSelect.value;
    state.fromCurrency = state.base;
    updateCurrencySelector('from');
    setStatus('loading');
    await loadRates();
    convert();
    renderPopularPairs();
    renderRatesTable();
  });

  // Sortable table headers
  document.querySelectorAll('.sortable').forEach(th => {
    th.addEventListener('click', () => setSortCol(th.dataset.sort));
  });

  // Themes
  document.querySelectorAll('.theme-btn').forEach(btn => {
    btn.addEventListener('click', () => applyTheme(btn.dataset.theme));
  });

  // Restore saved theme
  const saved = localStorage.getItem('nexrate-theme');
  if (saved) applyTheme(saved);

  // Market status clock
  updateMarketStatus();
  setInterval(updateMarketStatus, 60_000);
}

/* ── Market status ────────────────────────────────────────────────────── */
function updateMarketStatus() {
  const now  = new Date();
  const day  = now.getUTCDay();
  const hour = now.getUTCHours();
  const open = day >= 1 && day <= 5 && (hour >= 7 && hour < 22);
  els.marketStatus.textContent = open ? 'Active 🟢' : 'Closed 🔴';
  els.marketStatus.style.color = open ? 'var(--success)' : 'var(--danger)';
}

/* ── Flash animation ─────────────────────────────────────────────────── */
const style = document.createElement('style');
style.textContent = `
  @keyframes flashAnim {
    0%   { opacity: 1; }
    20%  { opacity: 0.4; }
    100% { opacity: 1; }
  }
  .flash { animation: flashAnim 0.35s ease; }
`;
document.head.appendChild(style);

/* ── Boot ─────────────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  updateCurrencySelector('from');
  updateCurrencySelector('to');
  init();
});
