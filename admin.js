/* KHABAR MEAL — Clean Admin Panel */
(() => {
  'use strict';

  const {
    STORAGE_KEY,
    AVATAR_COLORS,
    uid,
    esc,
    fmtMoney,
    fmtRate,
    fmtQty,
    getTodayStr,
    getCurrentMonthKey,
    formatMonthLabel,
    formatDateTime,
    generatePassword,
    createEmptyState,
    createDemoState,
    loadState,
    saveState,
    recordLogin,
    recordActivity,
    isAdminAuthed,
    setAdminAuthed,
    getActiveMembers,
    computeMonthSummary,
    downloadFile
  } = window.KM;

  let state = loadState();
  const ui = {
    tab: 'overview',
    logFilter: 'all',
    logMember: 'all',
    logSearch: '',
    revealedIds: new Set()
  };

  const META = {
    overview: { title: 'Overview', sub: 'Member logins, edit audit trail, and monthly snapshot' },
    members: { title: 'Members & Passwords', sub: 'Assign unique login passwords when adding or editing members' },
    logs: { title: 'Logs', sub: 'Complete history of logins, failed attempts, and edits' },
    settings: { title: 'Settings', sub: 'Admin password, mess config, and backup' }
  };

  const loginScreen = document.getElementById('adminLoginScreen');
  const appShell = document.getElementById('adminAppShell');
  const modalBackdrop = document.getElementById('adminModalBackdrop');
  const modalCard = document.getElementById('adminModalCard');

  function toast(msg) {
    const host = document.getElementById('adminToastContainer');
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

  function syncAuthView() {
    if (isAdminAuthed()) {
      loginScreen.classList.add('hidden');
      appShell.classList.remove('hidden');
      render();
    } else {
      loginScreen.classList.remove('hidden');
      appShell.classList.add('hidden');
    }
  }

  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) {
      state = loadState();
      if (isAdminAuthed()) render();
    }
  });

  /* ---------------- Auth ---------------- */
  const adminPassInput = document.getElementById('adminPassInput');
  document.getElementById('toggleAdminPassBtn').onclick = (e) => {
    const show = adminPassInput.type === 'password';
    adminPassInput.type = show ? 'text' : 'password';
    e.target.textContent = show ? 'Hide' : 'Show';
  };

  document.getElementById('adminLoginForm').onsubmit = (e) => {
    e.preventDefault();
    state = loadState();
    const errEl = document.getElementById('adminLoginError');
    if (adminPassInput.value === String(state.adminAuth?.password || 'admin123')) {
      errEl.classList.add('hidden');
      setAdminAuthed(true);
      recordLogin(state, { type: 'admin_login', actorName: 'Admin', detail: 'Signed in to Admin Panel' });
      saveState(state);
      adminPassInput.value = '';
      syncAuthView();
      toast('Signed in');
    } else {
      recordLogin(state, { type: 'admin_failed', actorName: 'Unknown', detail: 'Wrong password attempt on Admin Panel' });
      saveState(state);
      errEl.textContent = 'Invalid admin password.';
      errEl.classList.remove('hidden');
    }
  };

  function doLogout() {
    setAdminAuthed(false);
    syncAuthView();
  }
  document.getElementById('adminLogoutBtn').onclick = doLogout;
  document.getElementById('adminLogoutBtnMobile').onclick = doLogout;

  /* ---------------- Member Modal ---------------- */
  function openMemberModal(editId = null) {
    const existing = editId ? state.members.find((m) => m.id === editId) : null;
    const usedPasses = new Set(state.members.filter((m) => m.id !== editId && m.password).map((m) => String(m.password)));
    const defaultPass = existing ? existing.password : generatePassword(usedPasses);
    const defaultColor = existing ? existing.color : AVATAR_COLORS[state.members.length % AVATAR_COLORS.length];

    openModal(`
      <div class="modal-head">
        <h3>${existing ? `Edit ${esc(existing.name)}` : 'Add Member'}</h3>
        <button type="button" class="modal-close" data-close-modal>&times;</button>
      </div>
      <form id="adminMemberForm" class="form-grid">
        <div class="field">
          <label for="amName">Name</label>
          <input type="text" id="amName" value="${existing ? esc(existing.name) : ''}" placeholder="Full name" required />
        </div>
        <div class="field">
          <label for="amPass">Login Password</label>
          <div class="pass-wrap">
            <input type="text" id="amPass" value="${esc(defaultPass)}" required />
            <button type="button" class="pass-toggle" id="genPassBtn">Random</button>
          </div>
        </div>
        <div class="form-row-2">
          <div class="field">
            <label for="amPhone">Phone (Optional)</label>
            <input type="tel" id="amPhone" value="${existing ? esc(existing.phone || '') : ''}" placeholder="017..." />
          </div>
          <div class="field">
            <label for="amColor">Color</label>
            <input type="color" id="amColor" value="${esc(defaultColor)}" style="padding:3px;" />
          </div>
        </div>
        <div id="amErr" class="auth-err hidden"></div>
        <div class="modal-foot">
          <button type="button" class="btn btn-ghost" data-close-modal>Cancel</button>
          <button type="submit" class="btn btn-primary">${existing ? 'Save' : 'Add Member'}</button>
        </div>
      </form>
    `);

    modalCard.querySelector('[data-close-modal]').onclick = closeModal;
    modalCard.querySelector('#genPassBtn').onclick = () => {
      document.getElementById('amPass').value = generatePassword(usedPasses);
    };
    modalCard.querySelector('#adminMemberForm').onsubmit = (e) => {
      e.preventDefault();
      const name = document.getElementById('amName').value.trim();
      const password = document.getElementById('amPass').value.trim();
      const phone = document.getElementById('amPhone').value.trim();
      const color = document.getElementById('amColor').value;
      const errEl = document.getElementById('amErr');

      if (!name || !password) {
        errEl.textContent = 'Name and password are required.';
        errEl.classList.remove('hidden');
        return;
      }
      if (password === String(state.adminAuth?.password)) {
        errEl.textContent = 'Password cannot match the admin password.';
        errEl.classList.remove('hidden');
        return;
      }
      if (usedPasses.has(password)) {
        errEl.textContent = 'This password is already assigned to another member.';
        errEl.classList.remove('hidden');
        return;
      }

      if (existing) {
        existing.name = name; existing.password = password; existing.phone = phone; existing.color = color;
        recordActivity(state, { area: 'member', action: 'edit', actorName: 'Admin', summary: `Updated member ${name}` });
      } else {
        state.members.push({ id: uid('m'), name, password, phone, color, active: true });
        recordActivity(state, { area: 'member', action: 'add', actorName: 'Admin', summary: `Added member ${name}` });
      }
      saveState(state);
      closeModal();
      render();
      toast(existing ? 'Member updated' : 'Member added');
    };
  }

  /* ---------------- Logs ---------------- */
  function getCombinedLogs() {
    const out = [];
    (state.loginLogs || []).forEach((l) => out.push({
      id: l.id, kind: 'login', ts: l.ts, type: l.type, actorName: l.actorName,
      summary: l.detail || l.type
    }));
    (state.activityLogs || []).forEach((a) => out.push({
      id: a.id, kind: 'edit', ts: a.ts, area: a.area, action: a.action, actorName: a.actorName,
      summary: a.summary
    }));
    out.sort((a, b) => (a.ts < b.ts ? 1 : -1));
    return out;
  }

  function renderLogBadge(item) {
    if (item.kind === 'login') {
      if (item.type === 'login') return '<span class="badge badge-plus">Login</span>';
      if (item.type === 'logout') return '<span class="badge badge-neutral">Logout</span>';
      if (item.type === 'admin_login') return '<span class="badge badge-dark">Admin Login</span>';
      return '<span class="badge badge-due">Failed</span>';
    }
    if (item.action === 'delete') return `<span class="badge badge-due">${esc(item.area)} delete</span>`;
    if (item.action === 'add') return `<span class="badge badge-plus">${esc(item.area)} add</span>`;
    return `<span class="badge badge-amber">${esc(item.area)} edit</span>`;
  }

  function renderOverview() {
    const today = getTodayStr();
    const summary = computeMonthSummary(state, getCurrentMonthKey());
    const memberLogins = (state.loginLogs || []).filter((l) => l.type === 'login');
    const todayLogins = memberLogins.filter((l) => l.ts && l.ts.startsWith(today)).length;
    const todayEdits = (state.activityLogs || []).filter((a) => a.ts && a.ts.startsWith(today)).length;
    const failedCount = (state.loginLogs || []).filter((l) => l.type === 'login_failed' || l.type === 'admin_failed').length;
    const recentEdits = (state.activityLogs || []).slice(0, 6);
    const recentLogins = (state.loginLogs || []).slice(0, 6);

    return `
      <section class="kpi-row">
        <div class="kpi">
          <div class="kpi-label">Active Members</div>
          <div class="kpi-value">${getActiveMembers(state).length}</div>
          <div class="kpi-meta">${state.members.length} total accounts</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Today Logins</div>
          <div class="kpi-value">${todayLogins}</div>
          <div class="kpi-meta">${memberLogins.length} total</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Today Edits</div>
          <div class="kpi-value">${todayEdits}</div>
          <div class="kpi-meta">${(state.activityLogs || []).length} total</div>
        </div>
        <div class="kpi">
          <div class="kpi-label">Failed Logins</div>
          <div class="kpi-value ${failedCount > 0 ? 'danger' : 'success'}">${failedCount}</div>
          <div class="kpi-meta">Wrong password attempts</div>
        </div>
      </section>

      <div class="two-col">
        <section class="card">
          <div class="card-head">
            <h3 class="card-title">Recent Edits</h3>
            <button class="btn btn-xs btn-outline" data-goto-atab="logs">View All</button>
          </div>
          <div class="table-wrap">
            <table class="ledger-table">
              <tbody>
                ${recentEdits.length ? recentEdits.map((a) => `
                  <tr>
                    <td>
                      <strong>${esc(a.actorName)}</strong>
                      <div style="font-size:0.78rem; color:var(--text-secondary); margin-top:2px;">${esc(a.summary)}</div>
                    </td>
                    <td class="num">
                      ${renderLogBadge({ ...a, kind: 'edit' })}
                      <div style="font-size:0.71rem; color:var(--text-muted); margin-top:3px;">${esc(formatDateTime(a.ts))}</div>
                    </td>
                  </tr>
                `).join('') : `<tr><td class="empty-row">No edits yet.</td></tr>`}
              </tbody>
            </table>
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <h3 class="card-title">Recent Logins</h3>
            <button class="btn btn-xs btn-outline" data-goto-atab="members">Passwords</button>
          </div>
          <div class="table-wrap">
            <table class="ledger-table">
              <tbody>
                ${recentLogins.length ? recentLogins.map((l) => `
                  <tr>
                    <td>
                      <strong>${esc(l.actorName)}</strong>
                      <div style="font-size:0.78rem; color:var(--text-secondary); margin-top:2px;">${esc(l.detail || l.type)}</div>
                    </td>
                    <td class="num">
                      ${renderLogBadge({ ...l, kind: 'login' })}
                      <div style="font-size:0.71rem; color:var(--text-muted); margin-top:3px;">${esc(formatDateTime(l.ts))}</div>
                    </td>
                  </tr>
                `).join('') : `<tr><td class="empty-row">No login records yet.</td></tr>`}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section class="card card-pad" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <span style="font-size:0.84rem; font-weight:600;">${esc(formatMonthLabel(getCurrentMonthKey()))} Snapshot</span>
        <span style="font-size:0.82rem; color:var(--text-secondary);" class="num">
          Meal Rate <strong>${fmtRate(summary.mealRate)}</strong> &nbsp;|&nbsp;
          Bazar <strong>${fmtMoney(summary.totalBazar)}</strong> &nbsp;|&nbsp;
          Meals <strong>${fmtQty(summary.totalMeals)}</strong> &nbsp;|&nbsp;
          Due <strong class="text-due">${fmtMoney(summary.totalDue)}</strong>
        </span>
      </section>
    `;
  }

  function renderMembers() {
    return `
      <section class="card">
        <div class="card-head">
          <div>
            <h3 class="card-title">Members & Passwords (${getActiveMembers(state).length} active)</h3>
            <p class="card-sub">Unique password per member for member page sign in</p>
          </div>
          <button class="btn btn-xs btn-primary" id="adminAddMemberBtn">+ Add Member</button>
        </div>
        <div class="table-wrap">
          <table class="ledger-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Phone</th>
                <th>Password</th>
                <th>Status</th>
                <th class="num">Actions</th>
              </tr>
            </thead>
            <tbody>
              ${state.members.length ? state.members.map((m) => {
                const shown = ui.revealedIds.has(m.id);
                return `
                  <tr>
                    <td>
                      <div class="member-cell">
                        <span class="mini-avatar" style="background:${esc(m.color)}; opacity:${m.active === false ? '0.4' : '1'};">${esc((m.name[0] || '?').toUpperCase())}</span>
                        <span>${esc(m.name)}</span>
                      </div>
                    </td>
                    <td class="text-muted">${m.phone ? esc(m.phone) : '—'}</td>
                    <td>
                      <div style="display:inline-flex; align-items:center; gap:5px;">
                        <code class="pass-code">${shown ? esc(m.password) : '••••'}</code>
                        <button class="btn btn-xs btn-ghost" data-toggle-reveal="${esc(m.id)}">${shown ? 'Hide' : 'Show'}</button>
                        <button class="btn btn-xs btn-outline" data-copy-pass="${esc(m.password)}" data-copy-name="${esc(m.name)}">Copy</button>
                      </div>
                    </td>
                    <td><span class="badge ${m.active === false ? 'badge-due' : 'badge-plus'}">${m.active === false ? 'Blocked' : 'Active'}</span></td>
                    <td class="num">
                      <button class="btn btn-xs btn-ghost" data-edit-member="${esc(m.id)}">Edit</button>
                      <button class="btn btn-xs ${m.active === false ? 'btn-outline' : 'btn-danger-outline'}" data-toggle-active="${esc(m.id)}">${m.active === false ? 'Enable' : 'Block'}</button>
                    </td>
                  </tr>
                `;
              }).join('') : `<tr><td colspan="5" class="empty-row">No members yet.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderLogs() {
    const all = getCombinedLogs();
    const filtered = all.filter((item) => {
      if (ui.logFilter === 'edit' && item.kind !== 'edit') return false;
      if (ui.logFilter === 'login' && !(item.kind === 'login' && (item.type === 'login' || item.type === 'logout' || item.type === 'admin_login'))) return false;
      if (ui.logFilter === 'failed' && !(item.kind === 'login' && (item.type === 'login_failed' || item.type === 'admin_failed'))) return false;
      if (ui.logMember !== 'all' && item.actorName !== ui.logMember) return false;
      if (ui.logSearch) {
        const q = ui.logSearch.toLowerCase();
        if (!`${item.actorName} ${item.summary} ${item.area || ''} ${item.type || ''}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
    const actors = Array.from(new Set(all.map((l) => l.actorName).filter(Boolean))).sort();

    return `
      <section class="card">
        <div class="card-head">
          <div class="filter-bar">
            <button class="chip ${ui.logFilter === 'all' ? 'active' : ''}" data-log-filter="all">All (${all.length})</button>
            <button class="chip ${ui.logFilter === 'edit' ? 'active' : ''}" data-log-filter="edit">Edits</button>
            <button class="chip ${ui.logFilter === 'login' ? 'active' : ''}" data-log-filter="login">Logins</button>
            <button class="chip ${ui.logFilter === 'failed' ? 'active' : ''}" data-log-filter="failed">Failed</button>
          </div>
          <button class="btn btn-xs btn-danger-outline" id="clearLogsBtn">Clear Logs</button>
        </div>

        <div style="padding:12px 18px; border-bottom:1px solid var(--border); display:grid; grid-template-columns:180px 1fr; gap:10px;">
          <div class="field">
            <select id="logMemberSelect">
              <option value="all">All Actors</option>
              ${actors.map((n) => `<option value="${esc(n)}" ${ui.logMember === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <input type="text" id="logSearchInput" value="${esc(ui.logSearch)}" placeholder="Search logs..." />
          </div>
        </div>

        <div class="table-wrap">
          <table class="ledger-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Event</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              ${filtered.length ? filtered.map((l) => `
                <tr>
                  <td class="text-muted">${esc(formatDateTime(l.ts))}</td>
                  <td><strong>${esc(l.actorName)}</strong></td>
                  <td>${renderLogBadge(l)}</td>
                  <td>${esc(l.summary)}</td>
                </tr>
              `).join('') : `<tr><td colspan="4" class="empty-row">No matching logs.</td></tr>`}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderSettings() {
    return `
      <div class="two-col" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr));">
        <section class="card card-pad">
          <h3 class="card-title" style="margin-bottom:12px;">Admin Password</h3>
          <form id="adminPassChangeForm" class="form-grid">
            <div class="field">
              <label for="oldAdminPass">Current Password</label>
              <input type="password" id="oldAdminPass" required />
            </div>
            <div class="field">
              <label for="newAdminPass">New Password</label>
              <input type="password" id="newAdminPass" minlength="4" required />
            </div>
            <div><button type="submit" class="btn btn-sm btn-primary">Update Password</button></div>
          </form>
        </section>

        <section class="card card-pad">
          <h3 class="card-title" style="margin-bottom:12px;">General Settings</h3>
          <form id="adminMessSettingsForm" class="form-grid">
            <div class="field">
              <label for="asMessName">Mess Name</label>
              <input type="text" id="asMessName" value="${esc(state.messName || 'KHABAR MEAL')}" />
            </div>
            <div class="field">
              <label for="asRemindDays">Bazar Reminder (days)</label>
              <input type="number" id="asRemindDays" min="1" max="30" value="${esc(state.settings?.bazarReminderDays || 3)}" />
            </div>
            <div><button type="submit" class="btn btn-sm btn-primary">Save Settings</button></div>
          </form>
        </section>
      </div>

      <section class="card card-pad">
        <h3 class="card-title" style="margin-bottom:4px;">Data Management</h3>
        <p class="card-sub" style="margin-bottom:14px;">Backup, restore, or reset all monthly hisab, members, passwords, and logs.</p>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn btn-sm btn-outline" id="adminExportJsonBtn">Export Backup (JSON)</button>
          <label class="btn btn-sm btn-outline" style="cursor:pointer;">
            Import Backup
            <input type="file" id="adminImportJsonInput" accept="application/json" style="display:none;" />
          </label>
          <button class="btn btn-sm btn-ghost" id="adminLoadDemoBtn">Load Demo Data</button>
          <button class="btn btn-sm btn-danger-outline" id="adminFreshStartBtn">Fresh Start (Reset)</button>
        </div>
      </section>
    `;
  }

  function render() {
    const meta = META[ui.tab] || META.overview;
    document.getElementById('adminPageTitle').textContent = meta.title;
    document.getElementById('adminPageSubtitle').textContent = meta.sub;
    document.getElementById('adminMobileSubtitle').textContent = meta.title;
    document.querySelectorAll('[data-atab]').forEach((b) => b.classList.toggle('active', b.dataset.atab === ui.tab));

    const main = document.getElementById('adminMainContent');
    if (ui.tab === 'overview') main.innerHTML = renderOverview();
    else if (ui.tab === 'members') main.innerHTML = renderMembers();
    else if (ui.tab === 'logs') main.innerHTML = renderLogs();
    else if (ui.tab === 'settings') main.innerHTML = renderSettings();
    bindEvents();
  }

  function bindEvents() {
    document.querySelectorAll('[data-goto-atab]').forEach((b) => { b.onclick = () => { ui.tab = b.dataset.gotoAtab; render(); }; });

    const addMb = document.getElementById('adminAddMemberBtn');
    if (addMb) addMb.onclick = () => openMemberModal();
    document.querySelectorAll('[data-edit-member]').forEach((b) => { b.onclick = () => openMemberModal(b.dataset.editMember); });
    document.querySelectorAll('[data-toggle-reveal]').forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.toggleReveal;
        if (ui.revealedIds.has(id)) ui.revealedIds.delete(id); else ui.revealedIds.add(id);
        render();
      };
    });
    document.querySelectorAll('[data-copy-pass]').forEach((b) => {
      b.onclick = async () => {
        try {
          await navigator.clipboard.writeText(`${b.dataset.copyName} — Password: ${b.dataset.copyPass}`);
          toast('Password copied');
        } catch {
          toast(`Password: ${b.dataset.copyPass}`);
        }
      };
    });
    document.querySelectorAll('[data-toggle-active]').forEach((b) => {
      b.onclick = () => {
        const m = state.members.find((x) => x.id === b.dataset.toggleActive);
        if (!m) return;
        m.active = m.active === false;
        recordActivity(state, { area: 'member', action: 'edit', actorName: 'Admin', summary: `${m.name} ${m.active ? 'enabled' : 'blocked'}` });
        saveState(state);
        render();
        toast(m.active ? `${m.name} enabled` : `${m.name} blocked`);
      };
    });

    document.querySelectorAll('[data-log-filter]').forEach((b) => { b.onclick = () => { ui.logFilter = b.dataset.logFilter; render(); }; });
    const logSel = document.getElementById('logMemberSelect');
    if (logSel) logSel.onchange = () => { ui.logMember = logSel.value; render(); };
    const logSrch = document.getElementById('logSearchInput');
    if (logSrch) logSrch.oninput = () => {
      ui.logSearch = logSrch.value;
      const pos = logSrch.selectionStart;
      render();
      const el = document.getElementById('logSearchInput');
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    };
    const clrLogs = document.getElementById('clearLogsBtn');
    if (clrLogs) clrLogs.onclick = () => {
      if (!confirm('Clear all login and edit logs?')) return;
      state.loginLogs = []; state.activityLogs = [];
      saveState(state);
      render();
      toast('Logs cleared');
    };

    const passForm = document.getElementById('adminPassChangeForm');
    if (passForm) passForm.onsubmit = (e) => {
      e.preventDefault();
      const oldP = document.getElementById('oldAdminPass').value;
      const newP = document.getElementById('newAdminPass').value.trim();
      if (oldP !== String(state.adminAuth?.password)) { toast('Wrong current password'); return; }
      if (state.members.some((m) => String(m.password) === newP)) { toast('Cannot match a member password'); return; }
      state.adminAuth.password = newP;
      recordActivity(state, { area: 'settings', action: 'edit', actorName: 'Admin', summary: 'Admin password changed' });
      saveState(state);
      passForm.reset();
      toast('Admin password updated');
    };

    const messForm = document.getElementById('adminMessSettingsForm');
    if (messForm) messForm.onsubmit = (e) => {
      e.preventDefault();
      state.messName = document.getElementById('asMessName').value.trim() || 'KHABAR MEAL';
      state.settings.bazarReminderDays = Math.max(1, Number(document.getElementById('asRemindDays').value) || 3);
      recordActivity(state, { area: 'settings', action: 'edit', actorName: 'Admin', summary: `Settings updated (${state.messName})` });
      saveState(state);
      toast('Settings saved');
    };

    const expBtn = document.getElementById('adminExportJsonBtn');
    if (expBtn) expBtn.onclick = () => {
      downloadFile(`khabar-meal-backup-${getTodayStr()}.json`, JSON.stringify(state, null, 2), 'application/json');
      toast('Backup exported');
    };
    const impInp = document.getElementById('adminImportJsonInput');
    if (impInp) impInp.onchange = () => {
      const f = impInp.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          const parsed = JSON.parse(String(r.result));
          if (!parsed.members || !parsed.stockItems || !parsed.months) throw new Error('bad');
          state = window.KM.migrateState(parsed);
          recordActivity(state, { area: 'settings', action: 'edit', actorName: 'Admin', summary: 'Backup restored' });
          saveState(state);
          render();
          toast('Backup restored');
        } catch { toast('Invalid JSON file'); }
      };
      r.readAsText(f);
    };
    const demoBtn = document.getElementById('adminLoadDemoBtn');
    if (demoBtn) demoBtn.onclick = () => {
      if (!confirm('Replace current data with demo data?')) return;
      const curAdminPass = state.adminAuth?.password;
      state = createDemoState();
      if (curAdminPass) state.adminAuth.password = curAdminPass;
      saveState(state);
      render();
      toast('Demo data loaded');
    };
    const resetBtn = document.getElementById('adminFreshStartBtn');
    if (resetBtn) resetBtn.onclick = () => {
      if (!confirm('Reset all data and start fresh?')) return;
      const curAdminPass = state.adminAuth?.password;
      state = createEmptyState();
      if (curAdminPass) state.adminAuth.password = curAdminPass;
      recordActivity(state, { area: 'settings', action: 'reset', actorName: 'Admin', summary: 'Full reset performed' });
      saveState(state);
      render();
      toast('Reset complete');
    };
  }

  document.querySelectorAll('[data-atab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ui.tab = btn.dataset.atab;
      window.scrollTo({ top: 0, behavior: 'instant' });
      render();
    });
  });

  syncAuthView();
})();
