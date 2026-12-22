/* =====================================================================
   FINORA — interaksi antarmuka (JavaScript murni, tanpa build tools)
   Catatan keamanan: tidak ada password/token/data finansial yang
   disimpan di localStorage. localStorage hanya dipakai untuk menandai
   banner "pasang aplikasi" sudah ditutup.
   ===================================================================== */
(function () {
  'use strict';

  var body = document.body;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var hasBS = typeof window.bootstrap !== 'undefined';
  // Menu titik tiga memakai posisi "fixed" agar tidak pernah terpotong oleh kartu/panel.
  if (hasBS && window.bootstrap.Dropdown && window.bootstrap.Dropdown.Default) {
    window.bootstrap.Dropdown.Default.popperConfig = function (cfg) {
      cfg.strategy = 'fixed';
      // Sisakan ruang untuk menu bawah agar dropdown membuka ke atas bila perlu.
      var nav = document.querySelector('.bottom-nav');
      var bottom = nav && nav.offsetParent !== null ? nav.getBoundingClientRect().height + 8 : 8;
      var pad = { top: 8, bottom: bottom, left: 8, right: 8 };
      cfg.modifiers = (cfg.modifiers || []).concat([
        { name: 'flip', options: { padding: pad } },
        { name: 'preventOverflow', options: { padding: pad } }
      ]);
      return cfg;
    };
  }

  var spriteUrl = '';
  function svgIcon(name) {
    return '<svg class="lucide" aria-hidden="true" focusable="false"><use href="' + spriteUrl + '#' + name + '"></use></svg>';
  }
  function refreshIcons() { /* ikon kini berupa SVG sprite, tidak perlu dirender ulang */ }

  function store(key, value) {
    try {
      if (value === undefined) return window.localStorage.getItem(key);
      window.localStorage.setItem(key, value);
    } catch (e) { return null; }
    return null;
  }

  /* ---------------------------------------------------------------
   *  Toast
   * ------------------------------------------------------------- */
  var toastIcons = { success: 'circle-check', danger: 'circle-x', warning: 'info', info: 'info' };
  function showToast(el) {
    if (hasBS) { window.bootstrap.Toast.getOrCreateInstance(el).show(); }
    else { el.classList.add('show'); }
  }
  function toast(message, type, actionLabel, action) {
    var stack = $('#toastStack');
    if (!stack) return;
    type = type || 'info';
    var el = document.createElement('div');
    el.className = 'toast fin-toast fin-toast-' + type;
    el.setAttribute('role', 'status');
    el.setAttribute('data-bs-delay', action ? '15000' : '4500');
    var ic = document.createElement('span');
    ic.className = 'toast-ic';
    ic.innerHTML = svgIcon(toastIcons[type]);
    var txt = document.createElement('div');
    txt.className = 'toast-body';
    txt.textContent = message;
    el.appendChild(ic);
    el.appendChild(txt);
    if (actionLabel && action) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-primary btn-sm';
      b.textContent = actionLabel;
      b.addEventListener('click', action);
      el.appendChild(b);
    }
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'btn-icon sm';
    close.setAttribute('data-bs-dismiss', 'toast');
    close.setAttribute('aria-label', 'Tutup');
    close.innerHTML = svgIcon('x');
    el.appendChild(close);
    stack.appendChild(el);
    refreshIcons();
    el.addEventListener('hidden.bs.toast', function () { el.remove(); });
    showToast(el);
  }
  window.finoraToast = toast;

  /* ---------------------------------------------------------------
   *  Input nominal (format Rupiah otomatis: 1.250.000,50)
   * ------------------------------------------------------------- */
  function formatMoney(raw) {
    var v = String(raw || '').replace(/[^\d,]/g, '');
    var i = v.indexOf(',');
    var intPart = i >= 0 ? v.slice(0, i) : v;
    var dec = i >= 0 ? v.slice(i + 1).replace(/,/g, '').slice(0, 2) : null;
    intPart = intPart.replace(/^0+(?=\d)/, '').slice(0, 13);
    intPart = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    if (dec !== null) return (intPart || '0') + ',' + dec;
    return intPart;
  }
  function onMoneyInput(e) {
    var el = e.target;
    var caret = el.selectionStart == null ? el.value.length : el.selectionStart;
    var significant = el.value.slice(0, caret).replace(/[^\d,]/g, '').length;
    var formatted = formatMoney(el.value);
    if (formatted === el.value) return;
    el.value = formatted;
    var pos = 0;
    var count = 0;
    while (pos < formatted.length && count < significant) {
      if (/[\d,]/.test(formatted[pos])) count++;
      pos++;
    }
    try { el.setSelectionRange(pos, pos); } catch (err) { /* input tidak mendukung seleksi */ }
  }
  function initMoney(root) {
    $$('.js-money', root).forEach(function (el) {
      if (el.dataset.moneyBound) return;
      el.dataset.moneyBound = '1';
      el.addEventListener('input', onMoneyInput);
      // Titik dari keyboard desimal (iOS/Android berbahasa Inggris) dianggap koma desimal.
      el.addEventListener('beforeinput', function (e) {
        if (e.inputType === 'insertText' && e.data === '.') {
          e.preventDefault();
          if (el.value.indexOf(',') === -1 && typeof el.setRangeText === 'function') {
            el.setRangeText(',', el.selectionStart, el.selectionEnd, 'end');
            el.dispatchEvent(new Event('input', { bubbles: true }));
          }
        }
      });
      if (el.value) el.value = formatMoney(el.value);
    });
  }

  /* ---------------------------------------------------------------
   *  Pengisian form generik (modal tambah/edit)
   * ------------------------------------------------------------- */
  function fillForm(form, data) {
    if (!form || !data) return;
    Object.keys(data).forEach(function (name) {
      var value = data[name] == null ? '' : String(data[name]);
      var field = form.elements[name];
      if (!field) return;
      var list = (typeof field.length === 'number' && !field.tagName) ? Array.prototype.slice.call(field) : [field];
      var hasCheckbox = list.some(function (el) { return el.type === 'checkbox'; });
      list.forEach(function (el) {
        if (el.type === 'radio') {
          el.checked = el.value === value;
        } else if (el.type === 'checkbox') {
          el.checked = value === el.value || value === 'true';
        } else if (el.type === 'hidden' && hasCheckbox) {
          // pasangan hidden untuk checkbox: biarkan
        } else if (el.type === 'file') {
          // tidak dapat diisi
        } else {
          el.value = value;
          if (el.classList.contains('js-money')) el.value = formatMoney(value);
        }
      });
    });
    var color = form.querySelector('input[type="color"]');
    if (color) syncSwatches(color);
    syncReveals(form);
  }

  function syncReveals(root) {
    $$('[data-reveal]', root).forEach(function (cb) {
      var target = $(cb.dataset.reveal);
      if (target) target.hidden = !cb.checked;
    });
  }
  document.addEventListener('change', function (e) {
    if (e.target.matches && e.target.matches('[data-reveal]')) syncReveals(e.target.form || document);
  });

  function resetModalForm(form) {
    form.reset();
    form.classList.remove('was-validated');
    ['id', 'goal_id'].forEach(function (n) {
      var f = form.elements[n];
      if (f && f.type === 'hidden') f.value = '';
    });
  }

  document.addEventListener('show.bs.modal', function (e) {
    var modal = e.target;
    var trigger = e.relatedTarget;
    if (!trigger || modal.id === 'txModal' || modal.id === 'confirmModal') return;
    var form = modal.querySelector('form');
    if (!form) return;
    resetModalForm(form);
    syncReveals(form);
    if (trigger.dataset.fill) {
      try { fillForm(form, JSON.parse(trigger.dataset.fill)); } catch (err) { /* abaikan */ }
    }
    var title = modal.querySelector('[data-modal-title]');
    if (title && trigger.dataset.title) title.textContent = trigger.dataset.title;
  });

  document.addEventListener('shown.bs.modal', function (e) {
    if (window.matchMedia('(pointer: fine)').matches) {
      var first = e.target.querySelector('.js-money, input[type="text"]:not([readonly])');
      if (first) first.focus();
    }
  });

  /* ---------------------------------------------------------------
   *  Modal transaksi
   * ------------------------------------------------------------- */
  var txModalEl = $('#txModal');
  var txForm = $('#txForm');

  /* iPhone tetap menampilkan <option hidden> (abu-abu), jadi opsi yang
     tidak berlaku benar-benar dikeluarkan dari daftar lalu dikembalikan. */
  function filterOptions(sel, keep) {
    if (!sel._allOpts) sel._allOpts = Array.prototype.slice.call(sel.options);
    var val = sel.value;
    sel._allOpts.forEach(function (o) { if (o.parentNode) o.parentNode.removeChild(o); });
    sel._allOpts.forEach(function (o) {
      if (o.value && !keep(o)) return;
      o.hidden = false;
      o.disabled = false;
      sel.appendChild(o);
    });
    sel.value = val;
    if (sel.value !== val) sel.value = '';
  }

  function applyTxType() {
    if (!txForm) return;
    var checked = txForm.querySelector('input[name="type"]:checked');
    var type = checked ? checked.value : 'expense';
    var sel = txForm.elements.category_id;
    filterOptions(sel, function (o) { return o.dataset.type === type; });
    var btn = txForm.querySelector('[data-submit-label]');
    if (btn && !txForm.elements.id.value) btn.textContent = type === 'income' ? 'Simpan Pemasukan' : 'Simpan Pengeluaran';
  }

  function openTx(data) {
    if (!txForm || !hasBS) return;
    resetModalForm(txForm);
    filterOptions(txForm.elements.wallet_id, function (o) { return !o.dataset.inactive; });
    txForm.elements.transaction_date.value = body.dataset.today || '';
    var isEdit = !!(data && data.id);
    txForm.action = isEdit ? txForm.dataset.updateUrl : txForm.dataset.storeUrl;
    $('#txModalTitle').textContent = isEdit ? 'Edit Transaksi' : 'Tambah Transaksi';
    if (data) {
      if (data.wallet_id) {
        var wid = String(data.wallet_id);
        filterOptions(txForm.elements.wallet_id, function (o) { return !o.dataset.inactive || o.value === wid; });
      }
      // atur jenis dulu agar opsi kategori tersedia
      fillForm(txForm, { type: data.type || 'expense' });
      applyTxType();
      var copy = {};
      Object.keys(data).forEach(function (k) { if (k !== 'has_receipt') copy[k] = data[k]; });
      fillForm(txForm, copy);
    }
    applyTxType();
    if (isEdit) txForm.querySelector('[data-submit-label]').textContent = 'Simpan Perubahan';
    window.bootstrap.Modal.getOrCreateInstance(txModalEl).show();
  }

  if (txForm) {
    $$('input[name="type"]', txForm).forEach(function (r) { r.addEventListener('change', applyTxType); });
  }
  document.addEventListener('click', function (e) {
    var add = e.target.closest('[data-tx-new]');
    if (add) { e.preventDefault(); openTx(null); return; }
    var edit = e.target.closest('[data-tx-edit]');
    if (edit) {
      e.preventDefault();
      try { openTx(JSON.parse(edit.dataset.txEdit)); } catch (err) { openTx(null); }
    }
  });

  /* ---------------------------------------------------------------
   *  Konfirmasi sebelum aksi berbahaya
   * ------------------------------------------------------------- */
  var confirmEl = $('#confirmModal');
  var pendingForm = null;
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form.matches('form[data-confirm]') || form.dataset.confirmed === '1') return;
    e.preventDefault();
    if (!confirmEl || !hasBS) {
      if (window.confirm(form.dataset.confirm)) { form.dataset.confirmed = '1'; form.submit(); }
      return;
    }
    pendingForm = form;
    $('#confirmText').textContent = form.dataset.confirm;
    var ok = $('#confirmOk');
    var blocked = form.dataset.confirmBlock === '1';
    ok.classList.toggle('d-none', blocked);
    ok.textContent = form.dataset.confirmOk || 'Hapus';
    ok.className = (form.dataset.confirmOk ? 'btn btn-primary' : 'btn btn-danger') + ' flex-grow-1' + (blocked ? ' d-none' : '');
    confirmEl.querySelector('[data-bs-dismiss="modal"]').textContent = blocked ? 'Mengerti' : 'Batal';
    window.bootstrap.Modal.getOrCreateInstance(confirmEl).show();
  }, true);
  if (confirmEl) {
    $('#confirmOk').addEventListener('click', function () {
      if (!pendingForm) return;
      var f = pendingForm;
      pendingForm = null;
      f.dataset.confirmed = '1';
      window.bootstrap.Modal.getOrCreateInstance(confirmEl).hide();
      var btn = f.querySelector('[type="submit"]');
      if (btn) btn.classList.add('is-loading');
      f.submit();
    });
  }

  /* ---------------------------------------------------------------
   *  Validasi ringan + status loading + cegah kirim ganda
   * ------------------------------------------------------------- */
  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (e.defaultPrevented || form.method.toLowerCase() !== 'post') return;
    if (form.hasAttribute('novalidate') && typeof form.checkValidity === 'function' && !form.checkValidity()) {
      e.preventDefault();
      form.classList.add('was-validated');
      var bad = form.querySelector(':invalid');
      if (bad) bad.focus();
      return;
    }
    if (form.dataset.submitting === '1') { e.preventDefault(); return; }
    form.dataset.submitting = '1';
    var btn = e.submitter || form.querySelector('[type="submit"]');
    if (btn && !btn.classList.contains('dropdown-item') && !btn.classList.contains('btn-icon')) btn.classList.add('is-loading');
  });
  window.addEventListener('pageshow', function () {
    $$('form[data-submitting]').forEach(function (f) { delete f.dataset.submitting; delete f.dataset.confirmed; });
    $$('.is-loading').forEach(function (b) { b.classList.remove('is-loading'); });
  });

  /* ---------------------------------------------------------------
   *  Filter otomatis
   * ------------------------------------------------------------- */
  document.addEventListener('change', function (e) {
    if (e.target.classList && e.target.classList.contains('js-autosubmit') && e.target.form) {
      var f = e.target.form;
      if (typeof f.requestSubmit === 'function') f.requestSubmit(); else f.submit();
    }
  });

  /* ---------------------------------------------------------------
   *  Lain-lain: password, tukar dompet, warna, scroll
   * ------------------------------------------------------------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-toggle-password]');
    if (t) {
      var input = $(t.dataset.togglePassword);
      if (input) {
        input.type = input.type === 'password' ? 'text' : 'password';
        t.innerHTML = svgIcon(input.type === 'password' ? 'eye' : 'eye-off');
        refreshIcons();
      }
      return;
    }
    if (e.target.closest('[data-swap]')) {
      var a = $('#trFrom');
      var b = $('#trTo');
      if (a && b) { var v = a.value; a.value = b.value; b.value = v; }
      return;
    }
    var sw = e.target.closest('.swatch');
    if (sw) {
      var picker = sw.closest('.color-picker').querySelector('input[type="color"]');
      picker.value = sw.dataset.color;
      syncSwatches(picker);
      return;
    }
    if (e.target.closest('[data-print]')) { window.print(); }
  });

  function syncSwatches(picker) {
    var wrap = picker.closest('.color-picker');
    if (!wrap) return;
    $$('.swatch', wrap).forEach(function (s) {
      s.classList.toggle('active', s.dataset.color.toLowerCase() === picker.value.toLowerCase());
    });
  }
  $$('.color-picker input[type="color"]').forEach(function (p) {
    p.addEventListener('input', function () { syncSwatches(p); });
  });

  var topbar = $('.topbar');
  if (topbar) {
    var onScroll = function () { topbar.classList.toggle('scrolled', window.scrollY > 4); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------------------------------------------------------------
   *  Grafik (Chart.js)
   * ------------------------------------------------------------- */
  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || getComputedStyle(body).getPropertyValue(name).trim();
  }
  function initCharts(root) {
    if (typeof window.Chart === 'undefined') return;
    var currency = body.dataset.currency || 'IDR';
    var full, compact;
    try {
      full = new Intl.NumberFormat('id-ID', { style: 'currency', currency: currency, maximumFractionDigits: currency === 'IDR' ? 0 : 2 });
      compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });
    } catch (err) {
      full = { format: function (v) { return v.toLocaleString('id-ID'); } };
      compact = full;
    }
    var palette = { income: '#12A86B', expense: '#E5484D', blue: '#2F6BFF' };
    var line = cssVar('--line') || '#E4E9F1';
    var muted = cssVar('--muted') || '#6B7A90';
    var Chart = window.Chart;
    Chart.defaults.font.family = '"Plus Jakarta Sans", system-ui, sans-serif';
    Chart.defaults.font.size = 12;
    Chart.defaults.color = muted;

    $$('canvas[data-chart]', root).forEach(function (cv) {
      if (window.Chart.getChart && window.Chart.getChart(cv)) return;
      var cfg;
      try { cfg = JSON.parse(cv.dataset.chart); } catch (err) { return; }
      var isDonut = cfg.type === 'doughnut';
      var datasets = cfg.datasets.map(function (d) {
        var color = palette[d.color] || d.color || palette.blue;
        if (isDonut) {
          return { label: d.label, data: d.data, backgroundColor: d.colors, borderWidth: 2, borderColor: cssVar('--surface') || '#fff', hoverOffset: 6 };
        }
        if (cfg.type === 'line') {
          return { label: d.label, data: d.data, borderColor: color, backgroundColor: color, tension: .35, pointRadius: 3, pointHoverRadius: 5, borderWidth: 2.5, fill: false };
        }
        return { label: d.label, data: d.data, backgroundColor: color, borderRadius: 6, borderSkipped: false, maxBarThickness: 26, categoryPercentage: .7, barPercentage: .9 };
      });
      new Chart(cv, {
        type: cfg.type,
        data: { labels: cfg.labels, datasets: datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 500 },
          interaction: { mode: isDonut ? 'nearest' : 'index', intersect: isDonut },
          cutout: isDonut ? '68%' : undefined,
          plugins: {
            legend: { display: !isDonut, position: 'bottom', labels: { usePointStyle: true, pointStyle: 'rectRounded', boxWidth: 10, padding: 16 } },
            tooltip: {
              padding: 10, cornerRadius: 10, boxPadding: 4,
              callbacks: { label: function (ctx) { return ' ' + (ctx.dataset.label && !isDonut ? ctx.dataset.label + ': ' : (ctx.label ? ctx.label + ': ' : '')) + full.format(ctx.parsed.y !== undefined ? ctx.parsed.y : ctx.parsed); } }
            }
          },
          scales: isDonut ? {} : {
            x: { grid: { display: false }, ticks: { autoSkip: true, maxRotation: 0, autoSkipPadding: 8 } },
            y: { beginAtZero: true, grid: { color: line }, border: { display: false }, ticks: { maxTicksLimit: 5, callback: function (v) { return compact.format(v); } } }
          }
        }
      });
    });
  }

  /* ---------------------------------------------------------------
   *  Status online / offline
   * ------------------------------------------------------------- */
  var offlineBar = $('#offlineBar');
  function updateOnline() { if (offlineBar) offlineBar.hidden = navigator.onLine !== false; }
  window.addEventListener('online', updateOnline);
  window.addEventListener('offline', updateOnline);

  /* ---------------------------------------------------------------
   *  Bersihkan service worker & cache dari versi PWA sebelumnya
   * ------------------------------------------------------------- */
  function removeOldServiceWorker() {
    if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
      navigator.serviceWorker.getRegistrations().then(function (regs) { regs.forEach(function (r) { r.unregister(); }); }).catch(function () {});
    }
    if (window.caches && caches.keys) {
      caches.keys().then(function (keys) { keys.forEach(function (k) { if (k.indexOf('finora-') === 0) caches.delete(k); }); }).catch(function () {});
    }
  }

  /* ---------------------------------------------------------------
   *  Buka kembali modal setelah error validasi server
   * ------------------------------------------------------------- */
  function reopenModal() {
    var id = body.dataset.reopen;
    if (!id || !hasBS) return;
    var old = {};
    try { old = JSON.parse(body.dataset.old || '{}'); } catch (err) { old = {}; }
    if (id === 'txModal') {
      var data = old;
      data.has_receipt = false;
      openTx(data);
      return;
    }
    var modal = document.getElementById(id);
    if (!modal || !modal.classList.contains('modal')) return;
    var form = modal.querySelector('form');
    if (form) {
      resetModalForm(form);
      fillForm(form, old);
      var title = modal.querySelector('[data-modal-title]');
      if (title && old.op === 'update') title.textContent = 'Edit';
    }
    window.bootstrap.Modal.getOrCreateInstance(modal).show();
  }

  /* ---------------------------------------------------------------
   *  Indikator perpindahan halaman (respons instan saat menu disentuh)
   * ------------------------------------------------------------- */
  var progress = $('#navProgress');
  function startProgress() { if (progress) { progress.classList.remove('done'); progress.classList.add('run'); } }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank' || a.hasAttribute('download')) return;
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#' || /export=csv/.test(href)) return;
    if (a.origin !== location.origin) return;
    startProgress();
    var sb = $('#sidebar.show');
    if (sb && hasBS) window.bootstrap.Offcanvas.getOrCreateInstance(sb).hide();
  });
  document.addEventListener('submit', function (e) { if (!e.defaultPrevented) startProgress(); });
  window.addEventListener('pageshow', function () { if (progress) { progress.classList.remove('run'); progress.classList.add('done'); } });

  /* ---------------------------------------------------------------
   *  Navigasi instan: hanya isi halaman yang diganti (tanpa memuat
   *  ulang CSS/JS, header & menu bawah tetap di tempat).
   *  Data tetap diambil langsung dari server setiap kali.
   * ------------------------------------------------------------- */
  var mainEl = $('#main');
  var basePath = body.dataset.base || '/';
  var navBusy = null;
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  function isAppPage(url) {
    if (url.origin !== location.origin) return false;
    if (url.pathname !== basePath + 'index.php' && url.pathname !== basePath) return false;
    var q = url.searchParams;
    return !(q.has('export') || q.has('print') || q.has('receipt'));
  }

  function destroyCharts(root) {
    if (!window.Chart || !window.Chart.getChart) return;
    $$('canvas', root).forEach(function (cv) { var c = window.Chart.getChart(cv); if (c) c.destroy(); });
  }

  function swapFrom(doc, url, push) {
    var newMain = doc.getElementById('main');
    if (!newMain) return false;
    destroyCharts(mainEl);
    mainEl.innerHTML = newMain.innerHTML;
    document.title = doc.title;
    var tb = $('.topbar'), ntb = doc.querySelector('.topbar');
    if (tb && ntb) tb.innerHTML = ntb.innerHTML;
    var nav = $('.sidebar-nav'), nnav = doc.querySelector('.sidebar-nav');
    if (nav && nnav) nav.innerHTML = nnav.innerHTML;
    var bn = $('.bottom-nav'), nbn = doc.querySelector('.bottom-nav');
    if (bn && nbn) {
      var items = $$('a, button', bn), nitems = doc.querySelectorAll('.bottom-nav a, .bottom-nav button');
      items.forEach(function (el, i) { if (nitems[i]) el.className = nitems[i].className; });
    }
    var nb = doc.body;
    ['today', 'currency'].forEach(function (k) { if (nb.dataset[k]) body.dataset[k] = nb.dataset[k]; });
    if (push) history.pushState({ finora: 1 }, '', url);
    var path = location.pathname + location.search;
    $$('input[name="return"]').forEach(function (i) { if (!mainEl.contains(i)) i.value = path; });
    $$('.toast', doc.getElementById('toastStack')).forEach(function (t) {
      var el = document.importNode(t, true);
      $('#toastStack').appendChild(el);
      el.addEventListener('hidden.bs.toast', function () { el.remove(); });
      showToast(el);
    });
    var target = url.indexOf('#') > -1 ? document.getElementById(url.split('#')[1]) : null;
    if (target) target.scrollIntoView(); else window.scrollTo(0, 0);
    initMoney(mainEl);
    initCharts(mainEl);
    if (topbar) topbar.classList.remove('scrolled');
    return true;
  }

  function navigate(url, push) {
    if (!mainEl || !window.fetch || !window.DOMParser) { location.href = url; return; }
    if (navBusy) navBusy.abort && navBusy.abort();
    var ctrl = window.AbortController ? new AbortController() : null;
    navBusy = ctrl;
    startProgress();
    var sb = $('#sidebar.show');
    if (sb && hasBS) window.bootstrap.Offcanvas.getOrCreateInstance(sb).hide();
    fetch(url, { credentials: 'same-origin', headers: { 'X-Finora-Nav': '1' }, signal: ctrl ? ctrl.signal : undefined })
      .then(function (res) {
        var finalUrl = new URL(res.url || url, location.href);
        if (!res.ok || !isAppPage(finalUrl) || (res.headers.get('content-type') || '').indexOf('text/html') === -1) {
          throw new Error('full');
        }
        return res.text().then(function (html) { return { html: html, url: finalUrl.href }; });
      })
      .then(function (r) {
        var doc = new DOMParser().parseFromString(r.html, 'text/html');
        var go = function () { if (!swapFrom(doc, r.url, push)) location.href = r.url; };
        if (document.startViewTransition) document.startViewTransition(go); else go();
        if (progress) { progress.classList.remove('run'); progress.classList.add('done'); }
        navBusy = null;
      })
      .catch(function (err) {
        if (err && err.name === 'AbortError') return;
        location.href = url;
      });
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target === '_blank' || a.hasAttribute('download') || a.dataset.full !== undefined) return;
    var url = new URL(a.href, location.href);
    if (!isAppPage(url)) return;
    if (url.hash && url.pathname === location.pathname && url.search === location.search) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    navigate(url.href, true);
  }, true);

  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (e.defaultPrevented || form.method.toLowerCase() !== 'get') return;
    var url = new URL(form.action || location.href, location.href);
    if (!isAppPage(url)) return;
    e.preventDefault();
    var params = new URLSearchParams();
    new FormData(form).forEach(function (v, k) { if (typeof v === 'string') params.append(k, v); });
    url.search = params.toString();
    navigate(url.href, true);
  });

  window.addEventListener('popstate', function () {
    if (isAppPage(new URL(location.href))) navigate(location.href, false);
  });

  /* ---------------------------------------------------------------
   *  Inisialisasi
   * ------------------------------------------------------------- */
  refreshIcons();
  initMoney(document);
  $$('#toastStack .toast').forEach(showToast);
  updateOnline();
  initCharts(document);
  removeOldServiceWorker();
  reopenModal();
  if (body.dataset.autoprint === '1') {
    window.addEventListener('load', function () { setTimeout(function () { window.print(); }, 500); });
  }
})();
