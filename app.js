/* KHABAR MEAL — Clean TK Hisab Member App */
(() => {
  'use strict';

  const {
    STORAGE_KEY,
    MONTH_NAMES,
    uid,
    round2,
    fmtMoney,
    fmtRate,
    fmtQty,
    esc,
    pad2,
    getTodayStr,
    getCurrentMonthKey,
    formatMonthLabel,
    shiftMonth,
    shiftDate,
    formatShortDate,
    daysInMonth,
    clampDateToMonth,
    loadState,
    saveState,
    recordLogin,
    recordActivity,
    getMemberSession,
    setMemberSession,
    getMonthData,
    getMember,
    getActiveMembers,
    getStockItem,
    getStockStatus,
    computeMonthSummary,
    downloadFile
  } = window.KM;

  const PAGE_META = {
    hisab: { title: 'Monthly TK Hisab', sub: 'Meal rate, bazar, joma, and due balance' },
    meals: { title: 'Daily Meal', sub: 'Add daily breakfast, lunch, and dinner counts' },
    bazar: { title: 'Bazar & Joma', sub: 'Track expenses and cash deposits' },
    stock: { title: 'Chal / Dal / Tel Stock', sub: 'Prices count in bazar; track remaining stock here' }
  };

  let state = loadState();
  let currentSession = getMemberSession();
  const ui = {
    tab: 'hisab',
    monthKey: getCurrentMonthKey(),
    selectedDate: getTodayStr(),
    mealView: 'daily',
    bazarFilter: 'all'
  };

  const loginScreen = document.getElementById('memberLoginScreen');
  const appShell = document.getElementById('memberAppShell');
  const modalBackdrop = document.getElementById('modalBackdrop');
  const modalCard = document.getElementById('modalCard');

  function shortStockName(name) {
    return String(name || '').split('(')[0].trim();
  }

  function getActor() {
    if (currentSession) {
      const m = state.members.find((x) => x.id === currentSession.memberId);
      if (m) return { id: m.id, name: m.name };
      return { id: currentSession.memberId, name: currentSession.name || 'Member' };
    }
    return { id: null, name: 'Member' };
  }

  function logEdit(area, action, summary) {
    const actor = getActor();
    recordActivity(state, { area, action, actorId: actor.id, actorName: actor.name, summary });
  }

  function isValidSession() {
    if (!currentSession) return false;
    const m = state.members.find((x) => x.id === currentSession.memberId);
    return Boolean(m && m.active !== false);
  }

  function syncAuthView() {
    const messName = state.messName || 'KHABAR MEAL';
    document.getElementById('loginMessName').textContent = messName;
    document.getElementById('sidebarMessName').textContent = messName;
    document.getElementById('mobileMessName').textContent = messName;

    if (isValidSession()) {
      loginScreen.classList.add('hidden');
      appShell.classList.remove('hidden');
      render();
    } else {
      if (currentSession) {
        setMemberSession(null);
        currentSession = null;
      }
      loginScreen.classList.remove('hidden');
      appShell.classList.add('hidden');
    }
  }

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      state = loadState();
      syncAuthView();
    }
  });

  /* ---------------- Auth ---------------- */
  const memberPassInput = document.getElementById('memberPassInput');
  document.getElementById('toggleMemberPassBtn').onclick = (e) => {
    const show = memberPassInput.type === 'password';
    memberPassInput.type = show ? 'text' : 'password';
    e.target.textContent = show ? 'Hide' : 'Show';
  };

  document.getElementById('memberLoginForm').onsubmit = (e) => {
    e.preventDefault();
    state = loadState();
    const entered = memberPassInput.value.trim();
    const errEl = document.getElementById('memberLoginError');

    const matched = state.members.find((m) => String(m.password) === entered);
    if (!matched) {
      recordLogin(state, {
        type: 'login_failed',
        actorName: 'Unknown',
        detail: 'Wrong password attempt on member login'
      });
      saveState(state);
      errEl.textContent = 'Password bhul hoyeche. Sothik password din.';
      errEl.classList.remove('hidden');
      return;
    }

    if (matched.active === false) {
      recordLogin(state, {
        type: 'login_failed',
        memberId: matched.id,
        actorName: matched.name,
        detail: `${matched.name} tried to log in while blocked`
      });
      saveState(state);
      errEl.textContent = 'Account blocked. Contact mess manager.';
      errEl.classList.remove('hidden');
      return;
    }

    errEl.classList.add('hidden');
    setMemberSession(matched);
    currentSession = getMemberSession();
    recordLogin(state, {
      type: 'login',
      memberId: matched.id,
      actorName: matched.name,
      detail: 'Logged in to member page'
    });
    saveState(state);
    memberPassInput.value = '';
    syncAuthView();
    toast(`Signed in as ${matched.name}`);
  };

  function doLogout() {
    if (currentSession) {
      const actor = getActor();
      recordLogin(state, {
        type: 'logout',
        memberId: actor.id,
        actorName: actor.name,
        detail: 'Logged out'
      });
      saveState(state);
    }
    setMemberSession(null);
    currentSession = null;
    syncAuthView();
  }

  document.getElementById('mobileLogoutBtn').onclick = doLogout;

  /* ---------------- Toast & Modal ---------------- */
  function toast(msg) {
    const host = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s';
      setTimeout(() => el.remove(), 220);
    }, 2200);
  }

  function openModal(html) {
    modalCard.innerHTML = html;
    modalBackdrop.classList.remove('hidden');
  }

  function closeModal() {
    modalBackdrop.classList.add('hidden');
    modalCard.innerHTML = '';
  }

  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modalBackdrop.classList.contains('hidden')) closeModal();
  });

  /* ---------------- Stock Link Helpers ---------------- */
  function applyStockLinks(links, bazarId, date, memberName) {
    if (!Array.isArray(links)) return;
    links.forEach((lk) => {
      const qty = round2(Number(lk.qty) || 0);
      if (qty <= 0) return;
      const item = getStockItem(state, lk.itemId);
      if (!item) return;
      item.qty = round2((Number(item.qty) || 0) + qty);
      if (item.qty > (item.maxCap || 0)) item.maxCap = Math.ceil(item.qty);
      state.stockLogs.unshift({ id: uid('sl'), date, itemId: item.id, type: 'buy', qty, bazarId, note: `Purchased by ${memberName}` });
    });
  }

  function reverseStockLinks(bazar) {
    if (!bazar) return;
    if (Array.isArray(bazar.stockLinks)) {
      bazar.stockLinks.forEach((lk) => {
        const item = getStockItem(state, lk.itemId);
        if (!item) return;
        item.qty = Math.max(0, round2((Number(item.qty) || 0) - (Number(lk.qty) || 0)));
      });
    }
    state.stockLogs = state.stockLogs.filter((l) => l.bazarId !== bazar.id);
  }

  /* ---------------- Modals ---------------- */
  function openBazarModal(opts = {}) {
    const { editId = null, prefocusItemId = null } = opts;
    const md = getMonthData(state, ui.monthKey);
    const existing = editId ? md.bazars.find((b) => b.id === editId) : null;
    const members = getActiveMembers(state);
    if (!members.length) { toast('No active members found'); return; }

    const defaultDate = existing ? existing.date : clampDateToMonth(ui.selectedDate, ui.monthKey);
    const defaultMember = existing ? existing.memberId : (getActor().id || members[0].id);
    const existingMap = {};
    if (existing && Array.isArray(existing.stockLinks)) {
      existing.stockLinks.forEach((l) => { existingMap[l.itemId] = l.qty; });
    }
    const preItem = prefocusItemId ? getStockItem(state, prefocusItemId) : null;
    const defaultNote = existing ? existing.items : (preItem ? `${shortStockName(preItem.name)} purchase` : '');

    openModal(`
      <div class="modal-head">
        <h3>${existing ? 'Edit Bazar' : 'Add Bazar'}</h3>
        <button class="modal-close" type="button" data-close-modal>&times;</button>
      </div>
      <form id="bazarForm" class="form-grid">
        <div class="form-row-2">
          <div class="field">
            <label for="bzDate">Date</label>
            <input type="date" id="bzDate" value="${esc(defaultDate)}" required />
          </div>
          <div class="field">
            <label for="bzMember">Member</label>
            <select id="bzMember" required>
              ${members.map((m) => `<option value="${esc(m.id)}" ${m.id === defaultMember ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row-2">
          <div class="field">
            <label for="bzAmount">Amount (TK)</label>
            <input type="number" id="bzAmount" step="any" min="1" placeholder="0" value="${existing ? esc(existing.amount) : ''}" required />
          </div>
          <div class="field">
            <label for="bzItems">Description</label>
            <input type="text" id="bzItems" placeholder="Mach, sobji, chal..." value="${esc(defaultNote)}" />
          </div>
        </div>

        <div class="stock-link-panel">
          <div class="stock-link-title">Chal / Dal / Tel quantity (optional)</div>
          <div class="stock-link-sub">Price stays inside the Amount above. Quantity updates stock only.</div>
          <div class="stock-link-grid">
            ${state.stockItems.map((it) => `
              <div class="field">
                <label for="stlink_${esc(it.id)}">${esc(shortStockName(it.name))} (${esc(it.unit)})</label>
                <input type="number" step="any" min="0" placeholder="0" id="stlink_${esc(it.id)}" data-stock-input="${esc(it.id)}" value="${existingMap[it.id] ? esc(existingMap[it.id]) : ''}" />
              </div>
            `).join('')}
          </div>
        </div>

        <div class="modal-foot">
          <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">${existing ? 'Update' : 'Save Bazar'}</button>
        </div>
      </form>
    `);

    if (prefocusItemId) {
      setTimeout(() => {
        const inp = document.getElementById(`stlink_${prefocusItemId}`);
        if (inp) inp.focus();
      }, 50);
    }

    modalCard.querySelector('[data-close-modal]').onclick = closeModal;
    modalCard.querySelector('#bazarForm').onsubmit = (e) => {
      e.preventDefault();
      const date = document.getElementById('bzDate').value;
      const memberId = document.getElementById('bzMember').value;
      const amount = round2(Number(document.getElementById('bzAmount').value));
      const rawItems = document.getElementById('bzItems').value.trim();
      if (!date || !(amount > 0)) { toast('Enter valid date and amount'); return; }

      const targetMonth = date.slice(0, 7);
      const stockLinks = [];
      modalCard.querySelectorAll('[data-stock-input]').forEach((inp) => {
        const q = round2(Number(inp.value) || 0);
        if (q > 0) stockLinks.push({ itemId: inp.dataset.stockInput, qty: q });
      });

      const oldAmount = existing ? existing.amount : null;
      const oldItems = existing ? existing.items : null;
      if (existing) {
        reverseStockLinks(existing);
        const oldMd = getMonthData(state, existing.date.slice(0, 7));
        oldMd.bazars = oldMd.bazars.filter((b) => b.id !== existing.id);
      }

      const itemsLabel = rawItems || (stockLinks.length
        ? stockLinks.map((l) => `${shortStockName(getStockItem(state, l.itemId)?.name)} ${fmtQty(l.qty)}${getStockItem(state, l.itemId)?.unit}`).join(', ')
        : 'Daily bazar');

      const newEntry = { id: existing ? existing.id : uid('bz'), date, memberId, amount, items: itemsLabel, stockLinks };
      const targetMd = getMonthData(state, targetMonth);
      targetMd.bazars.unshift(newEntry);
      targetMd.bazars.sort((a, b) => (a.date < b.date ? 1 : -1));

      const buyerName = getMember(state, memberId).name;
      applyStockLinks(stockLinks, newEntry.id, date, buyerName);

      const stockNote = stockLinks.length
        ? ` (${stockLinks.map((l) => `${shortStockName(getStockItem(state, l.itemId)?.name)} +${fmtQty(l.qty)}${getStockItem(state, l.itemId)?.unit}`).join(', ')})`
        : '';

      if (existing) {
        logEdit('bazar', 'edit', `Bazar edit (${buyerName}, ${formatShortDate(date)}): "${oldItems}" ${fmtMoney(oldAmount)} -> "${itemsLabel}" ${fmtMoney(amount)}${stockNote}`);
      } else {
        logEdit('bazar', 'add', `Bazar add (${buyerName}, ${formatShortDate(date)}): ${fmtMoney(amount)} - "${itemsLabel}"${stockNote}`);
      }

      ui.monthKey = targetMonth;
      saveState(state);
      closeModal();
      render();
      toast(existing ? 'Bazar updated' : 'Bazar saved');
    };
  }

  function openDepositModal(editId = null) {
    const md = getMonthData(state, ui.monthKey);
    const existing = editId ? md.deposits.find((d) => d.id === editId) : null;
    const members = getActiveMembers(state);
    if (!members.length) { toast('No active members found'); return; }

    const defaultDate = existing ? existing.date : clampDateToMonth(ui.selectedDate, ui.monthKey);
    const defaultMember = existing ? existing.memberId : (getActor().id || members[0].id);

    openModal(`
      <div class="modal-head">
        <h3>${existing ? 'Edit Joma' : 'Add Joma (Deposit)'}</h3>
        <button class="modal-close" type="button" data-close-modal>&times;</button>
      </div>
      <form id="depositForm" class="form-grid">
        <div class="form-row-2">
          <div class="field">
            <label for="dpDate">Date</label>
            <input type="date" id="dpDate" value="${esc(defaultDate)}" required />
          </div>
          <div class="field">
            <label for="dpMember">Member</label>
            <select id="dpMember" required>
              ${members.map((m) => `<option value="${esc(m.id)}" ${m.id === defaultMember ? 'selected' : ''}>${esc(m.name)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-row-2">
          <div class="field">
            <label for="dpAmount">Amount (TK)</label>
            <input type="number" id="dpAmount" step="any" min="1" placeholder="0" value="${existing ? esc(existing.amount) : ''}" required />
          </div>
          <div class="field">
            <label for="dpNote">Note</label>
            <input type="text" id="dpNote" placeholder="Cash / bKash" value="${existing ? esc(existing.note || '') : ''}" />
          </div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">${existing ? 'Update' : 'Save Joma'}</button>
        </div>
      </form>
    `);

    modalCard.querySelector('[data-close-modal]').onclick = closeModal;
    modalCard.querySelector('#depositForm').onsubmit = (e) => {
      e.preventDefault();
      const date = document.getElementById('dpDate').value;
      const memberId = document.getElementById('dpMember').value;
      const amount = round2(Number(document.getElementById('dpAmount').value));
      const note = document.getElementById('dpNote').value.trim() || 'Cash joma';
      if (!date || !(amount > 0)) { toast('Enter valid amount'); return; }

      const oldAmt = existing ? existing.amount : null;
      if (existing) {
        const oldMd = getMonthData(state, existing.date.slice(0, 7));
        oldMd.deposits = oldMd.deposits.filter((d) => d.id !== existing.id);
      }

      const targetMonth = date.slice(0, 7);
      const targetMd = getMonthData(state, targetMonth);
      targetMd.deposits.unshift({ id: existing ? existing.id : uid('dp'), date, memberId, amount, note });
      targetMd.deposits.sort((a, b) => (a.date < b.date ? 1 : -1));

      const mName = getMember(state, memberId).name;
      if (existing) logEdit('deposit', 'edit', `Joma edit (${mName}, ${formatShortDate(date)}): ${fmtMoney(oldAmt)} -> ${fmtMoney(amount)}`);
      else logEdit('deposit', 'add', `Joma add (${mName}, ${formatShortDate(date)}): ${fmtMoney(amount)} (${note})`);

      ui.monthKey = targetMonth;
      saveState(state);
      closeModal();
      render();
      toast(existing ? 'Joma updated' : 'Joma saved');
    };
  }

  function openUseStockModal(itemId) {
    const item = getStockItem(state, itemId);
    if (!item) return;

    openModal(`
      <div class="modal-head">
        <h3>Use ${esc(shortStockName(item.name))}</h3>
        <button class="modal-close" type="button" data-close-modal>&times;</button>
      </div>
      <form id="useStockForm" class="form-grid">
        <div class="form-row-2">
          <div class="field">
            <label for="usQty">Used (${esc(item.unit)}) — Available: ${fmtQty(item.qty)}</label>
            <input type="number" id="usQty" step="any" min="0.01" placeholder="0" required />
          </div>
          <div class="field">
            <label for="usDate">Date</label>
            <input type="date" id="usDate" value="${esc(clampDateToMonth(ui.selectedDate, ui.monthKey))}" required />
          </div>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${[0.25, 0.5, 1, 2].map((q) => `<button type="button" class="btn btn-xs btn-outline" data-quick-use="${q}">-${q} ${esc(item.unit)}</button>`).join('')}
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Deduct</button>
        </div>
      </form>
    `);

    modalCard.querySelector('[data-close-modal]').onclick = closeModal;
    modalCard.querySelectorAll('[data-quick-use]').forEach((btn) => {
      btn.onclick = () => { document.getElementById('usQty').value = btn.dataset.quickUse; };
    });
    modalCard.querySelector('#useStockForm').onsubmit = (e) => {
      e.preventDefault();
      const qty = round2(Number(document.getElementById('usQty').value));
      const date = document.getElementById('usDate').value;
      if (!(qty > 0)) return;
      const prevQty = item.qty;
      item.qty = Math.max(0, round2((Number(item.qty) || 0) - qty));
      state.stockLogs.unshift({ id: uid('sl'), date, itemId: item.id, type: 'use', qty, note: 'Used' });
      logEdit('stock', 'edit', `${shortStockName(item.name)} used: -${fmtQty(qty)} ${item.unit} (${fmtQty(prevQty)} -> ${fmtQty(item.qty)} ${item.unit})`);
      saveState(state);
      closeModal();
      render();
      toast(item.qty <= item.threshold ? `Low stock: ${shortStockName(item.name)} (${fmtQty(item.qty)} ${item.unit})` : 'Stock updated');
    };
  }

  function openEditStockModal(itemId = null) {
    const existing = itemId ? getStockItem(state, itemId) : null;
    openModal(`
      <div class="modal-head">
        <h3>${existing ? `Edit ${esc(shortStockName(existing.name))}` : 'Add Stock Item'}</h3>
        <button class="modal-close" type="button" data-close-modal>&times;</button>
      </div>
      <form id="stockEditForm" class="form-grid">
        <div class="form-row-2">
          <div class="field">
            <label for="stName">Item Name</label>
            <input type="text" id="stName" value="${existing ? esc(shortStockName(existing.name)) : ''}" placeholder="e.g. Peyaj" required />
          </div>
          <div class="field">
            <label for="stUnit">Unit</label>
            <input type="text" id="stUnit" value="${existing ? esc(existing.unit) : 'kg'}" required />
          </div>
        </div>
        <div class="form-row-2">
          <div class="field">
            <label for="stQty">Current Stock</label>
            <input type="number" id="stQty" step="any" min="0" value="${existing ? esc(existing.qty) : '0'}" required />
          </div>
          <div class="field">
            <label for="stTh">Low Alert Limit</label>
            <input type="number" id="stTh" step="any" min="0" value="${existing ? esc(existing.threshold) : '1'}" required />
          </div>
        </div>
        <div class="modal-foot">
          ${existing && !existing.core ? `<button type="button" class="btn btn-danger-outline" id="delStockBtn" style="margin-right:auto;">Delete</button>` : ''}
          <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">Save</button>
        </div>
      </form>
    `);

    modalCard.querySelector('[data-close-modal]').onclick = closeModal;
    const delBtn = modalCard.querySelector('#delStockBtn');
    if (delBtn) {
      delBtn.onclick = () => {
        if (!confirm(`Delete ${shortStockName(existing.name)}?`)) return;
        state.stockItems = state.stockItems.filter((s) => s.id !== existing.id);
        state.stockLogs = state.stockLogs.filter((l) => l.itemId !== existing.id);
        logEdit('stock', 'delete', `Stock item deleted: ${shortStockName(existing.name)}`);
        saveState(state);
        closeModal();
        render();
        toast('Item deleted');
      };
    }

    modalCard.querySelector('#stockEditForm').onsubmit = (e) => {
      e.preventDefault();
      const name = document.getElementById('stName').value.trim();
      const unit = document.getElementById('stUnit').value.trim() || 'kg';
      const qty = Math.max(0, round2(Number(document.getElementById('stQty').value) || 0));
      const threshold = Math.max(0, round2(Number(document.getElementById('stTh').value) || 0));
      if (!name) return;

      if (existing) {
        const oldQty = existing.qty;
        existing.name = name; existing.unit = unit; existing.qty = qty; existing.threshold = threshold;
        if (qty > (existing.maxCap || 0)) existing.maxCap = Math.ceil(qty);
        logEdit('stock', 'edit', `Stock adjust: ${name} (${fmtQty(oldQty)} -> ${fmtQty(qty)} ${unit})`);
      } else {
        state.stockItems.push({ id: uid('st'), name, emoji: '', qty, unit, threshold, maxCap: Math.max(qty, threshold * 2, 5), core: false });
        logEdit('stock', 'add', `Stock item added: ${name} (${fmtQty(qty)} ${unit})`);
      }
      saveState(state);
      closeModal();
      render();
      toast('Stock saved');
    };
  }

  /* ---------------- Meal Mutations ---------------- */
  function setMealSlot(dateStr, memberId, slot, val) {
    const md = getMonthData(state, dateStr.slice(0, 7));
    if (!md.meals[dateStr]) md.meals[dateStr] = {};
    if (!md.meals[dateStr][memberId]) md.meals[dateStr][memberId] = { sokal: 0, dupur: 0, raat: 0 };
    const oldVal = Number(md.meals[dateStr][memberId][slot]) || 0;
    const newVal = Math.max(0, round2(val));
    md.meals[dateStr][memberId][slot] = newVal;
    return { oldVal, newVal };
  }

  function stepMeal(dateStr, memberId, slot, delta) {
    const md = getMonthData(state, dateStr.slice(0, 7));
    const cur = Number(md.meals[dateStr]?.[memberId]?.[slot]) || 0;
    const { oldVal, newVal } = setMealSlot(dateStr, memberId, slot, cur + delta);
    if (oldVal !== newVal) {
      const mName = getMember(state, memberId).name;
      const slotLabel = slot[0].toUpperCase() + slot.slice(1);
      logEdit('meal', 'edit', `${mName} ${slotLabel} meal (${formatShortDate(dateStr)}): ${fmtQty(oldVal)} -> ${fmtQty(newVal)}`);
    }
    saveState(state);
    render();
  }

  function bulkSetMealSlot(dateStr, slot, val) {
    getActiveMembers(state).forEach((m) => setMealSlot(dateStr, m.id, slot, val));
    logEdit('meal', 'edit', `All members ${slot} meal (${formatShortDate(dateStr)}) set to ${val}`);
    saveState(state);
    render();
    toast(`All ${slot} = ${val}`);
  }

  /* ---------------- Notices ---------------- */
  function getNotices(summary) {
    const list = [];
    state.stockItems.forEach((it) => {
      if (getStockStatus(it) === 'low') {
        list.push({
          type: 'danger',
          text: `<strong>${esc(shortStockName(it.name))}</strong> stock low (${fmtQty(it.qty)} ${esc(it.unit)} remaining)`,
          action: 'restock',
          itemId: it.id,
          label: 'Restock'
        });
      }
    });
    if (ui.monthKey === getCurrentMonthKey() && summary.totalMeals > 0) {
      const remindDays = Number(state.settings?.bazarReminderDays) || 3;
      if (!summary.lastBazarDate) {
        list.push({ type: 'amber', text: 'No bazar recorded this month yet.', action: 'addBazar', label: 'Add Bazar' });
      } else {
        const diffDays = Math.floor((new Date(getTodayStr()) - new Date(summary.lastBazarDate)) / 86400000);
        if (diffDays >= remindDays) {
          list.push({ type: 'amber', text: `Last bazar was <strong>${diffDays} days ago</strong> (${formatShortDate(summary.lastBazarDate)}).`, action: 'addBazar', label: 'Add Bazar' });
        }
      }
    }
    return list;
  }

  /* ---------------- Header ---------------- */
  function updateHeader() {
    const summary = computeMonthSummary(state, ui.monthKey);
    const lowCount = state.stockItems.filter((i) => getStockStatus(i) === 'low').length;
    const badge = document.getElementById('sidebarStockBadge');
    const dot = document.getElementById('mobileStockDot');
    if (lowCount > 0) {
      badge.textContent = String(lowCount);
      badge.classList.remove('hidden');
      dot.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
      dot.classList.add('hidden');
    }

    const actor = getActor();
    const mObj = state.members.find((x) => x.id === actor.id);
    const userRow = document.getElementById('sidebarUserRow');
    if (userRow) {
      userRow.innerHTML = `
        <div class="user-id">
          <span class="user-dot" style="background:${esc(mObj?.color || '#0B6B4F')}"></span>
          <strong>${esc(actor.name)}</strong>
        </div>
        <button class="link-btn" id="sidebarLogoutBtn" style="color:var(--danger); font-size:0.74rem;">Logout</button>
      `;
      document.getElementById('sidebarLogoutBtn').onclick = doLogout;
    }

    document.getElementById('currentMonthLabel').textContent = formatMonthLabel(ui.monthKey);
    const meta = PAGE_META[ui.tab] || PAGE_META.hisab;
    document.getElementById('desktopTitle').textContent = meta.title;
    document.getElementById('desktopSub').textContent = meta.sub;
    document.getElementById('mobileSubtitle').textContent = `${meta.title} - ${actor.name}`;
    document.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === ui.tab));
    return summary;
  }

  /* ---------------- Views ---------------- */
  function renderHisab(summary) {
    const notices = getNotices(summary);
    const coreStocks = state.stockItems.slice(0, 6);

    return `
      ${notices.length ? `
        <div class="notice-list no-print">
          ${notices.map((n) => `
            <div class="notice ${n.type === 'danger' ? 'notice-danger' : 'notice-amber'}">
              <div class="notice-text">${n.text}</div>
              <button class="btn btn-xs ${n.type === 'danger' ? 'btn-danger-outline' : 'btn-outline'}" data-notice-action="${n.action}" data-notice-item="${esc(n.itemId || '')}">${n.label}</button>
            </div>
          `).join('')}
        </div>
      ` : ''}

      <section class="kpi-row">
        <div class="kpi">
          <div class="kpi-label">Meal Rate</div>
          <div class="kpi-value primary">${fmtRate(summary.mealRate)}</div>
          <div class="kpi-meta">Per meal</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Total Bazar</div>
          <div class="kpi-value">${fmtMoney(summary.totalBazar)}</div>
          <div class="kpi-meta">${getMonthData(state, ui.monthKey).bazars.length} entries${summary.totalDeposits > 0 ? ` • ${fmtMoney(summary.totalDeposits)} joma` : ''}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Total Meals</div>
          <div class="kpi-value">${fmtQty(summary.totalMeals)}</div>
          <div class="kpi-meta">${getActiveMembers(state).length} members</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Total Vora Lagbe</div>
          <div class="kpi-value ${summary.totalDue > 0 ? 'danger' : 'success'}">${fmtMoney(summary.totalDue)}</div>
          <div class="kpi-meta">${summary.dueCount > 0 ? `${summary.dueCount} member minus` : 'All settled'}</div>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div>
            <h3 class="card-title">Member Balance — ${esc(formatMonthLabel(ui.monthKey))}</h3>
            <p class="card-sub">Bazar + Joma minus Meal Cost</p>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;" class="no-print">
            <button class="btn btn-xs btn-outline" id="copyReportBtn">Copy</button>
            <button class="btn btn-xs btn-outline" id="printReportBtn">Print</button>
            <button class="btn btn-xs btn-outline" id="exportCsvBtn">CSV</button>
            <button class="btn btn-xs btn-primary" id="topAddBazarBtn">+ Bazar</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="ledger-table">
            <thead>
              <tr>
                <th>Member</th>
                <th class="num">Meals</th>
                <th class="num">Bazar</th>
                <th class="num">Joma</th>
                <th class="num">Meal Cost</th>
                <th class="num">Balance</th>
                <th class="num">Status</th>
              </tr>
            </thead>
            <tbody>
              ${summary.rows.length ? summary.rows.map((r) => `
                <tr>
                  <td>
                    <div class="member-cell">
                      <span class="mini-avatar" style="background:${esc(r.member.color)}">${esc((r.member.name[0] || '?').toUpperCase())}</span>
                      <span>${esc(r.member.name)}</span>
                    </div>
                  </td>
                  <td class="num">${fmtQty(r.meals)}</td>
                  <td class="num">${fmtMoney(r.bazar)}</td>
                  <td class="num">${r.deposit > 0 ? fmtMoney(r.deposit) : '—'}</td>
                  <td class="num">${fmtMoney(r.mealCost)}</td>
                  <td class="num ${r.status === 'due' ? 'text-due' : r.status === 'plus' ? 'text-plus' : 'text-muted'}">
                    ${r.status === 'due' ? `-${fmtMoney(r.balance)}` : r.status === 'plus' ? `+${fmtMoney(r.balance)}` : '৳0'}
                  </td>
                  <td class="num">
                    ${r.status === 'due'
                      ? `<span class="badge badge-due">Vora Lagbe</span>`
                      : r.status === 'plus'
                        ? `<span class="badge badge-plus">Pabe</span>`
                        : `<span class="badge badge-neutral">Settled</span>`}
                  </td>
                </tr>
              `).join('') : `<tr><td colspan="7" class="empty-row">No members yet.</td></tr>`}
            </tbody>
            ${summary.rows.length ? `
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td class="num">${fmtQty(summary.totalMeals)}</td>
                  <td class="num">${fmtMoney(summary.totalBazar)}</td>
                  <td class="num">${summary.totalDeposits > 0 ? fmtMoney(summary.totalDeposits) : '—'}</td>
                  <td class="num">${fmtMoney(summary.totalBazar)}</td>
                  <td class="num text-muted">Due: ${fmtMoney(summary.totalDue)}</td>
                  <td></td>
                </tr>
              </tfoot>
            ` : ''}
          </table>
        </div>
      </section>

      <section>
        <div class="stock-strip">
          ${coreStocks.map((it) => {
            const isLow = getStockStatus(it) === 'low';
            return `
              <div class="stock-tile ${isLow ? 'is-low' : ''}">
                <div class="stock-tile-head">
                  <span class="stock-tile-name">${esc(shortStockName(it.name))}</span>
                  ${isLow ? '<span class="badge badge-due">Low</span>' : ''}
                </div>
                <div class="stock-tile-qty num">${fmtQty(it.qty)} <span>${esc(it.unit)}</span></div>
                <div class="stock-tile-foot">
                  <span>Min ${fmtQty(it.threshold)} ${esc(it.unit)}</span>
                  <button class="link-btn no-print" data-restock-item="${esc(it.id)}">Restock</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>
    `;
  }

  function renderMeals(summary) {
    ui.selectedDate = clampDateToMonth(ui.selectedDate, ui.monthKey);
    const md = getMonthData(state, ui.monthKey);
    const members = getActiveMembers(state);
    const dayObj = md.meals[ui.selectedDate] || {};
    const daySum = round2(members.reduce((acc, m) => {
      const s = dayObj[m.id] || {};
      return acc + (Number(s.sokal) || 0) + (Number(s.dupur) || 0) + (Number(s.raat) || 0);
    }, 0));

    return `
      <div class="toolbar">
        <div class="segmented">
          <button class="seg-btn ${ui.mealView === 'daily' ? 'active' : ''}" data-meal-view="daily">Daily Entry</button>
          <button class="seg-btn ${ui.mealView === 'matrix' ? 'active' : ''}" data-meal-view="matrix">Month Grid</button>
        </div>
        <div style="font-size:0.8rem; color:var(--text-secondary);" class="num">
          Meal Rate: <strong>${fmtRate(summary.mealRate)}</strong> &nbsp;|&nbsp; Month Total: <strong>${fmtQty(summary.totalMeals)}</strong>
        </div>
      </div>

      ${ui.mealView === 'daily' ? `
        <section class="card">
          <div class="card-head">
            <div class="date-nav">
              <button class="btn btn-xs btn-outline" id="prevDayBtn">&larr;</button>
              <input type="date" class="date-input" id="mealDateInput" value="${esc(ui.selectedDate)}" />
              <button class="btn btn-xs btn-outline" id="nextDayBtn">&rarr;</button>
              <button class="btn btn-xs btn-ghost" id="todayMealBtn">Today</button>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
              <button class="btn btn-xs btn-outline" data-bulk-slot="sokal" data-bulk-val="1">All Sokal 1</button>
              <button class="btn btn-xs btn-outline" data-bulk-slot="dupur" data-bulk-val="1">All Dupur 1</button>
              <button class="btn btn-xs btn-outline" data-bulk-slot="raat" data-bulk-val="1">All Raat 1</button>
              <button class="btn btn-xs btn-danger-outline" id="clearDayMealsBtn">Zero Day</button>
            </div>
          </div>

          <div class="table-wrap">
            <table class="ledger-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th class="num">Sokal</th>
                  <th class="num">Dupur</th>
                  <th class="num">Raat</th>
                  <th class="num">Day Total</th>
                  <th class="num">Month</th>
                </tr>
              </thead>
              <tbody>
                ${members.map((m) => {
                  const s = dayObj[m.id] || { sokal: 0, dupur: 0, raat: 0 };
                  const tot = round2((Number(s.sokal) || 0) + (Number(s.dupur) || 0) + (Number(s.raat) || 0));
                  const mTot = summary.rows.find((r) => r.member.id === m.id)?.meals || 0;
                  return `
                    <tr>
                      <td>
                        <div class="member-cell">
                          <span class="mini-avatar" style="background:${esc(m.color)}">${esc((m.name[0] || '?').toUpperCase())}</span>
                          <span>${esc(m.name)}</span>
                        </div>
                      </td>
                      ${['sokal', 'dupur', 'raat'].map((sl) => {
                        const v = Number(s[sl]) || 0;
                        return `
                          <td class="num">
                            <div class="stepper">
                              <button type="button" class="step-btn" data-step-member="${esc(m.id)}" data-step-slot="${sl}" data-step-delta="-0.5">&minus;</button>
                              <span class="step-val ${v === 0 ? 'zero' : ''}">${fmtQty(v)}</span>
                              <button type="button" class="step-btn" data-step-member="${esc(m.id)}" data-step-slot="${sl}" data-step-delta="0.5">+</button>
                            </div>
                          </td>
                        `;
                      }).join('')}
                      <td class="num"><strong>${fmtQty(tot)}</strong></td>
                      <td class="num text-muted">${fmtQty(mTot)}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
              <tfoot>
                <tr>
                  <td colspan="4">Day Total (${esc(formatShortDate(ui.selectedDate))})</td>
                  <td class="num">${fmtQty(daySum)}</td>
                  <td class="num">${fmtQty(summary.totalMeals)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      ` : `
        <section class="card">
          <div class="card-head">
            <h3 class="card-title">Month Grid — ${esc(formatMonthLabel(ui.monthKey))}</h3>
            <span class="card-sub">Click any date to edit</span>
          </div>
          <div class="table-wrap">
            <table class="matrix-table">
              <thead>
                <tr>
                  <th class="sticky-col">Date</th>
                  ${members.map((m) => `<th>${esc(m.name)}</th>`).join('')}
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                ${Array.from({ length: daysInMonth(ui.monthKey) }, (_, i) => `${ui.monthKey}-${pad2(i + 1)}`).map((ds) => {
                  const rowObj = md.meals[ds] || {};
                  const rTot = round2(members.reduce((acc, m) => {
                    const s = rowObj[m.id] || {};
                    return acc + (Number(s.sokal) || 0) + (Number(s.dupur) || 0) + (Number(s.raat) || 0);
                  }, 0));
                  return `
                    <tr>
                      <td class="sticky-col"><button class="link-btn" data-jump-date="${ds}">${formatShortDate(ds)}</button></td>
                      ${members.map((m) => {
                        const s = rowObj[m.id] || {};
                        const v = round2((Number(s.sokal) || 0) + (Number(s.dupur) || 0) + (Number(s.raat) || 0));
                        return `<td class="${v === 0 ? 'text-muted' : ''}">${v > 0 ? fmtQty(v) : '—'}</td>`;
                      }).join('')}
                      <td><strong>${rTot > 0 ? fmtQty(rTot) : '—'}</strong></td>
                    </tr>
                  `;
                }).join('')}
                <tr class="total-row">
                  <td class="sticky-col">Total</td>
                  ${members.map((m) => `<td>${fmtQty(summary.rows.find((r) => r.member.id === m.id)?.meals || 0)}</td>`).join('')}
                  <td>${fmtQty(summary.totalMeals)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      `}
    `;
  }

  function renderBazar(summary) {
    const md = getMonthData(state, ui.monthKey);
    const items = [];
    md.bazars.forEach((b) => items.push({ kind: 'bazar', date: b.date, hasStock: Array.isArray(b.stockLinks) && b.stockLinks.length > 0, data: b }));
    md.deposits.forEach((d) => items.push({ kind: 'deposit', date: d.date, hasStock: false, data: d }));
    items.sort((a, b) => (a.date < b.date ? 1 : -1));

    const filtered = items.filter((it) => {
      if (ui.bazarFilter === 'bazar') return it.kind === 'bazar';
      if (ui.bazarFilter === 'staple') return it.kind === 'bazar' && it.hasStock;
      if (ui.bazarFilter === 'deposit') return it.kind === 'deposit';
      return true;
    });

    return `
      <section class="kpi-row" style="grid-template-columns: repeat(3, 1fr);">
        <div class="kpi">
          <div class="kpi-label">Total Bazar</div>
          <div class="kpi-value">${fmtMoney(summary.totalBazar)}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Total Joma</div>
          <div class="kpi-value">${fmtMoney(summary.totalDeposits)}</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Meal Rate</div>
          <div class="kpi-value primary">${fmtRate(summary.mealRate)}</div>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <div class="filter-bar">
            <button class="chip ${ui.bazarFilter === 'all' ? 'active' : ''}" data-bz-filter="all">All (${items.length})</button>
            <button class="chip ${ui.bazarFilter === 'bazar' ? 'active' : ''}" data-bz-filter="bazar">Bazar</button>
            <button class="chip ${ui.bazarFilter === 'staple' ? 'active' : ''}" data-bz-filter="staple">Chal / Dal / Tel</button>
            <button class="chip ${ui.bazarFilter === 'deposit' ? 'active' : ''}" data-bz-filter="deposit">Joma</button>
          </div>
          <div style="display:flex; gap:6px;">
            <button class="btn btn-xs btn-outline" id="bzAddDepositBtn">+ Joma</button>
            <button class="btn btn-xs btn-primary" id="bzAddBazarBtn">+ Bazar</button>
          </div>
        </div>

        <div class="table-wrap">
          <table class="ledger-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Member</th>
                <th>Type</th>
                <th>Details</th>
                <th class="num">Amount</th>
                <th class="num">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length ? filtered.map((it) => {
                const m = getMember(state, it.data.memberId);
                if (it.kind === 'bazar') {
                  const b = it.data;
                  const stockNote = (b.stockLinks || []).map((lk) => {
                    const st = getStockItem(state, lk.itemId);
                    return st ? `${shortStockName(st.name)} +${fmtQty(lk.qty)}${st.unit}` : '';
                  }).filter(Boolean).join(', ');
                  return `
                    <tr>
                      <td class="text-muted">${esc(formatShortDate(b.date))}</td>
                      <td><strong>${esc(m.name)}</strong></td>
                      <td><span class="badge ${it.hasStock ? 'badge-plus' : 'badge-neutral'}">${it.hasStock ? 'Bazar + Stock' : 'Bazar'}</span></td>
                      <td>${esc(b.items)}${stockNote ? ` <span class="text-muted">(${esc(stockNote)})</span>` : ''}</td>
                      <td class="num"><strong>${fmtMoney(b.amount)}</strong></td>
                      <td class="num">
                        <button class="btn btn-xs btn-ghost" data-edit-bazar="${esc(b.id)}">Edit</button>
                        <button class="btn btn-xs btn-danger-outline" data-del-bazar="${esc(b.id)}">Del</button>
                      </td>
                    </tr>
                  `;
                }
                const d = it.data;
                return `
                  <tr>
                    <td class="text-muted">${esc(formatShortDate(d.date))}</td>
                    <td><strong>${esc(m.name)}</strong></td>
                    <td><span class="badge badge-amber">Joma</span></td>
                    <td>${esc(d.note || 'Cash joma')}</td>
                    <td class="num text-plus">+${fmtMoney(d.amount)}</td>
                    <td class="num">
                      <button class="btn btn-xs btn-ghost" data-edit-deposit="${esc(d.id)}">Edit</button>
                      <button class="btn btn-xs btn-danger-outline" data-del-deposit="${esc(d.id)}">Del</button>
                    </td>
                  </tr>
                `;
              }).join('') : `<tr><td colspan="6" class="empty-row">No records found.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderStock() {
    return `
      <div class="toolbar">
        <span style="font-size:0.82rem; color:var(--text-secondary);">Purchase prices are counted inside Bazar. Only stock levels are tracked here.</span>
        <button class="btn btn-xs btn-outline" id="addStockItemBtn">+ Add Item</button>
      </div>

      <section class="stock-grid-full">
        ${state.stockItems.map((it) => {
          const isLow = getStockStatus(it) === 'low';
          return `
            <div class="stock-tile ${isLow ? 'is-low' : ''}">
              <div class="stock-tile-head">
                <span class="stock-tile-name">${esc(shortStockName(it.name))}</span>
                <span class="badge ${isLow ? 'badge-due' : 'badge-plus'}">${isLow ? 'Low Stock' : 'In Stock'}</span>
              </div>
              <div class="stock-tile-qty num">${fmtQty(it.qty)} <span>${esc(it.unit)}</span></div>
              <div class="stock-tile-foot">
                <span>Alert limit: ${fmtQty(it.threshold)} ${esc(it.unit)}</span>
              </div>
              <div style="display:flex; gap:6px; margin-top:6px;">
                <button class="btn btn-xs btn-primary" data-restock-item="${esc(it.id)}" style="flex:1;">+ Restock</button>
                <button class="btn btn-xs btn-outline" data-use-item="${esc(it.id)}" style="flex:1;">Use</button>
                <button class="btn btn-xs btn-ghost" data-edit-item="${esc(it.id)}">Edit</button>
              </div>
            </div>
          `;
        }).join('')}
      </section>
    `;
  }

  function buildShareText(summary) {
    const lines = [
      `${state.messName || 'KHABAR MEAL'} — ${formatMonthLabel(summary.monthKey)}`,
      `Meal Rate: ${fmtRate(summary.mealRate)} | Total Bazar: ${fmtMoney(summary.totalBazar)} | Total Meals: ${fmtQty(summary.totalMeals)}`,
      `--------------------------------`
    ];
    summary.rows.forEach((r) => {
      const st = r.status === 'due' ? `Vora Lagbe ${fmtMoney(r.balance)}` : r.status === 'plus' ? `Pabe ${fmtMoney(r.balance)}` : 'Settled';
      lines.push(`${r.member.name}: ${fmtQty(r.meals)}m | Paid ${fmtMoney(r.paid)} | Cost ${fmtMoney(r.mealCost)} | ${st}`);
    });
    return lines.join('\n');
  }

  /* ---------------- Main Render ---------------- */
  function render() {
    const summary = updateHeader();
    const main = document.getElementById('mainContent');
    if (ui.tab === 'hisab') main.innerHTML = renderHisab(summary);
    else if (ui.tab === 'meals') main.innerHTML = renderMeals(summary);
    else if (ui.tab === 'bazar') main.innerHTML = renderBazar(summary);
    else if (ui.tab === 'stock') main.innerHTML = renderStock();
    bindEvents(summary);
  }

  function bindEvents(summary) {
    document.querySelectorAll('[data-notice-action]').forEach((b) => {
      b.onclick = () => {
        if (b.dataset.noticeAction === 'restock') openBazarModal({ prefocusItemId: b.dataset.noticeItem });
        else openBazarModal();
      };
    });

    const topBz = document.getElementById('topAddBazarBtn');
    if (topBz) topBz.onclick = () => openBazarModal();

    const copyBtn = document.getElementById('copyReportBtn');
    if (copyBtn) copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(buildShareText(summary));
        toast('Report copied');
      } catch {
        toast('Copy failed');
      }
    };
    const printBtn = document.getElementById('printReportBtn');
    if (printBtn) printBtn.onclick = () => window.print();
    const csvBtn = document.getElementById('exportCsvBtn');
    if (csvBtn) csvBtn.onclick = () => {
      const header = ['Member', 'Meals', 'Bazar', 'Joma', 'Total Paid', 'Meal Cost', 'Balance', 'Status'];
      const rows = summary.rows.map((r) => [
        `"${r.member.name.replace(/"/g, '""')}"`,
        r.meals, r.bazar, r.deposit, r.paid, r.mealCost, r.balance,
        r.status === 'due' ? 'Vora Lagbe' : r.status === 'plus' ? 'Pabe' : 'Settled'
      ].join(','));
      downloadFile(`khabar-meal-${summary.monthKey}.csv`, [header.join(','), ...rows].join('\n'), 'text/csv');
      toast('CSV exported');
    };

    document.querySelectorAll('[data-restock-item]').forEach((b) => {
      b.onclick = () => openBazarModal({ prefocusItemId: b.dataset.restockItem });
    });
    document.querySelectorAll('[data-use-item]').forEach((b) => {
      b.onclick = () => openUseStockModal(b.dataset.useItem);
    });
    document.querySelectorAll('[data-edit-item]').forEach((b) => {
      b.onclick = () => openEditStockModal(b.dataset.editItem);
    });
    const addStock = document.getElementById('addStockItemBtn');
    if (addStock) addStock.onclick = () => openEditStockModal();

    document.querySelectorAll('[data-meal-view]').forEach((b) => { b.onclick = () => { ui.mealView = b.dataset.mealView; render(); }; });
    const mealDateInput = document.getElementById('mealDateInput');
    if (mealDateInput) mealDateInput.onchange = () => {
      if (mealDateInput.value) { ui.selectedDate = mealDateInput.value; ui.monthKey = mealDateInput.value.slice(0, 7); render(); }
    };
    const prevDay = document.getElementById('prevDayBtn');
    if (prevDay) prevDay.onclick = () => { ui.selectedDate = shiftDate(ui.selectedDate, -1); ui.monthKey = ui.selectedDate.slice(0, 7); render(); };
    const nextDay = document.getElementById('nextDayBtn');
    if (nextDay) nextDay.onclick = () => { ui.selectedDate = shiftDate(ui.selectedDate, 1); ui.monthKey = ui.selectedDate.slice(0, 7); render(); };
    const todayMeal = document.getElementById('todayMealBtn');
    if (todayMeal) todayMeal.onclick = () => { ui.selectedDate = getTodayStr(); ui.monthKey = getCurrentMonthKey(); render(); };

    document.querySelectorAll('[data-step-member]').forEach((b) => {
      b.onclick = () => stepMeal(ui.selectedDate, b.dataset.stepMember, b.dataset.stepSlot, Number(b.dataset.stepDelta));
    });
    document.querySelectorAll('[data-bulk-slot]').forEach((b) => {
      b.onclick = () => bulkSetMealSlot(ui.selectedDate, b.dataset.bulkSlot, Number(b.dataset.bulkVal));
    });
    const clrDay = document.getElementById('clearDayMealsBtn');
    if (clrDay) clrDay.onclick = () => {
      const md = getMonthData(state, ui.monthKey);
      if (md.meals[ui.selectedDate]) {
        delete md.meals[ui.selectedDate];
        logEdit('meal', 'delete', `Cleared all meals for ${formatShortDate(ui.selectedDate)}`);
        saveState(state);
      }
      render();
      toast('Day cleared');
    };
    document.querySelectorAll('[data-jump-date]').forEach((b) => {
      b.onclick = () => { ui.selectedDate = b.dataset.jumpDate; ui.mealView = 'daily'; render(); };
    });

    document.querySelectorAll('[data-bz-filter]').forEach((b) => { b.onclick = () => { ui.bazarFilter = b.dataset.bzFilter; render(); }; });
    const bzAdd = document.getElementById('bzAddBazarBtn');
    if (bzAdd) bzAdd.onclick = () => openBazarModal();
    const dpAdd = document.getElementById('bzAddDepositBtn');
    if (dpAdd) dpAdd.onclick = () => openDepositModal();

    document.querySelectorAll('[data-edit-bazar]').forEach((b) => { b.onclick = () => openBazarModal({ editId: b.dataset.editBazar }); });
    document.querySelectorAll('[data-del-bazar]').forEach((b) => {
      b.onclick = () => {
        const md = getMonthData(state, ui.monthKey);
        const bz = md.bazars.find((x) => x.id === b.dataset.delBazar);
        if (!bz || !confirm(`Delete "${bz.items}" (${fmtMoney(bz.amount)})?`)) return;
        reverseStockLinks(bz);
        md.bazars = md.bazars.filter((x) => x.id !== bz.id);
        logEdit('bazar', 'delete', `Bazar deleted (${formatShortDate(bz.date)}): "${bz.items}" (${fmtMoney(bz.amount)})`);
        saveState(state);
        render();
        toast('Bazar deleted');
      };
    });
    document.querySelectorAll('[data-edit-deposit]').forEach((b) => { b.onclick = () => openDepositModal(b.dataset.editDeposit); });
    document.querySelectorAll('[data-del-deposit]').forEach((b) => {
      b.onclick = () => {
        const md = getMonthData(state, ui.monthKey);
        const dp = md.deposits.find((x) => x.id === b.dataset.delDeposit);
        if (!dp || !confirm(`Delete ${fmtMoney(dp.amount)} joma?`)) return;
        md.deposits = md.deposits.filter((x) => x.id !== dp.id);
        logEdit('deposit', 'delete', `Joma deleted (${getMember(state, dp.memberId).name}): ${fmtMoney(dp.amount)}`);
        saveState(state);
        render();
        toast('Joma deleted');
      };
    });
  }

  /* ---------------- Static Wiring ---------------- */
  document.querySelectorAll('[data-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.tab = btn.dataset.tab;
      window.scrollTo({ top: 0, behavior: 'instant' });
      render();
    });
  });

  document.getElementById('prevMonthBtn').onclick = () => {
    ui.monthKey = shiftMonth(ui.monthKey, -1);
    ui.selectedDate = clampDateToMonth(ui.selectedDate, ui.monthKey);
    render();
  };
  document.getElementById('nextMonthBtn').onclick = () => {
    ui.monthKey = shiftMonth(ui.monthKey, 1);
    ui.selectedDate = clampDateToMonth(ui.selectedDate, ui.monthKey);
    render();
  };
  document.getElementById('currentMonthLabel').onclick = () => {
    ui.monthKey = getCurrentMonthKey();
    ui.selectedDate = getTodayStr();
    render();
  };
  document.getElementById('sidebarAddBazarBtn').onclick = () => openBazarModal();
  document.getElementById('sidebarAddDepositBtn').onclick = () => openDepositModal();

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  syncAuthView();
})();
