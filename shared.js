/* KHABAR MEAL — Shared State, Accounting & Audit Logging Helpers */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'khabar_meal_state_v1';
  const MEMBER_SESSION_KEY = 'khabar_meal_member_session_v1';
  const ADMIN_SESSION_KEY = 'khabar_meal_admin_session_v1';
  const AVATAR_COLORS = ['#0F6B4B', '#C97A06', '#2563EB', '#9333EA', '#C8372D', '#0E7490', '#4D7C0F', '#BE185D'];
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DEFAULT_MEMBER_PASSES = ['1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888'];
  const DEFAULT_ADMIN_PASS = 'admin123';

  const uid = (p = 'id') => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const fmtMoney = (n) => `৳${Math.abs(Math.round(Number(n) || 0)).toLocaleString('en-US')}`;
  const fmtRate = (n) => `৳${round2(Number(n) || 0).toFixed(2)}`;
  const fmtQty = (n) => {
    const r = round2(Number(n) || 0);
    return Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/0$/, '');
  };
  const esc = (s) => String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const pad2 = (n) => String(n).padStart(2, '0');
  const toDateStr = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const toMonthKey = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
  const getTodayStr = () => toDateStr(new Date());
  const getCurrentMonthKey = () => toMonthKey(new Date());

  function formatMonthLabel(monthKey) {
    const [y, m] = monthKey.split('-').map(Number);
    return `${MONTH_NAMES[m - 1]} ${y}`;
  }

  function shiftMonth(monthKey, delta) {
    const [y, m] = monthKey.split('-').map(Number);
    return toMonthKey(new Date(y, m - 1 + delta, 1));
  }

  function shiftDate(dateStr, delta) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return toDateStr(new Date(y, m - 1, d + delta));
  }

  function formatShortDate(dateStr) {
    if (!dateStr) return '';
    const [, m, d] = dateStr.split('-').map(Number);
    return `${d} ${MONTH_NAMES[m - 1]}`;
  }

  function formatDateTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    const hrs = d.getHours();
    const mins = pad2(d.getMinutes());
    const ampm = hrs >= 12 ? 'PM' : 'AM';
    const h12 = hrs % 12 || 12;
    return `${d.getDate()} ${MONTH_NAMES[d.getMonth()]}, ${h12}:${mins} ${ampm}`;
  }

  function daysInMonth(monthKey) {
    const [y, m] = monthKey.split('-').map(Number);
    return new Date(y, m, 0).getDate();
  }

  function clampDateToMonth(dateStr, monthKey) {
    if (dateStr && dateStr.startsWith(monthKey)) return dateStr;
    const today = getTodayStr();
    if (today.startsWith(monthKey)) return today;
    return `${monthKey}-01`;
  }

  function generatePassword(existingSet) {
    for (let i = 0; i < 40; i++) {
      const code = String(Math.floor(1000 + Math.random() * 9000));
      if (!existingSet || !existingSet.has(code)) return code;
    }
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  function createEmptyState() {
    return {
      isDemo: false,
      demoDismissed: true,
      messName: 'KHABAR MEAL',
      adminAuth: {
        password: DEFAULT_ADMIN_PASS
      },
      settings: {
        bazarReminderDays: 3,
        lowBalanceAlert: 200
      },
      members: [
        { id: 'm1', name: 'Tarek', color: AVATAR_COLORS[0], phone: '', password: DEFAULT_MEMBER_PASSES[0], active: true },
        { id: 'm2', name: 'Rafiq', color: AVATAR_COLORS[1], phone: '', password: DEFAULT_MEMBER_PASSES[1], active: true },
        { id: 'm3', name: 'Sajid', color: AVATAR_COLORS[2], phone: '', password: DEFAULT_MEMBER_PASSES[2], active: true },
        { id: 'm4', name: 'Naim', color: AVATAR_COLORS[3], phone: '', password: DEFAULT_MEMBER_PASSES[3], active: true }
      ],
      stockItems: [
        { id: 'chal', name: 'Chal (Rice)', unit: 'kg', emoji: '🍚', qty: 0, threshold: 5, maxCap: 25, core: true },
        { id: 'dal', name: 'Dal (Lentil)', unit: 'kg', emoji: '🍲', qty: 0, threshold: 1, maxCap: 5, core: true },
        { id: 'tel', name: 'Tel (Oil)', unit: 'L', emoji: '🛢️', qty: 0, threshold: 1, maxCap: 5, core: true }
      ],
      stockLogs: [],
      loginLogs: [],
      activityLogs: [],
      months: {}
    };
  }

  function createDemoState() {
    const today = new Date();
    const mk = toMonthKey(today);
    const maxDay = Math.min(Math.max(today.getDate(), 6), daysInMonth(mk));
    const dayStr = (d) => `${mk}-${pad2(Math.min(Math.max(d, 1), daysInMonth(mk)))}`;

    const meals = {};
    for (let d = 1; d <= maxDay; d++) {
      const ds = dayStr(d);
      meals[ds] = {
        m1: { sokal: d % 3 === 0 ? 0.5 : 1, dupur: 1, raat: 1 },
        m2: { sokal: 1, dupur: d % 4 === 0 ? 0 : 1, raat: 1 },
        m3: { sokal: 0.5, dupur: 1, raat: 1 },
        m4: { sokal: 1, dupur: 1, raat: d % 5 === 0 ? 0 : 1 }
      };
    }

    const d1 = dayStr(1);
    const d2 = dayStr(Math.max(2, Math.floor(maxDay * 0.35)));
    const d3 = dayStr(Math.max(3, Math.floor(maxDay * 0.65)));
    const d4 = dayStr(Math.max(4, maxDay - 1));
    const now = Date.now();

    return {
      isDemo: true,
      demoDismissed: false,
      messName: 'KHABAR MEAL',
      adminAuth: {
        password: DEFAULT_ADMIN_PASS
      },
      settings: {
        bazarReminderDays: 3,
        lowBalanceAlert: 200
      },
      members: [
        { id: 'm1', name: 'Tarek', color: AVATAR_COLORS[0], phone: '', password: DEFAULT_MEMBER_PASSES[0], active: true },
        { id: 'm2', name: 'Rafiq', color: AVATAR_COLORS[1], phone: '', password: DEFAULT_MEMBER_PASSES[1], active: true },
        { id: 'm3', name: 'Sajid', color: AVATAR_COLORS[2], phone: '', password: DEFAULT_MEMBER_PASSES[2], active: true },
        { id: 'm4', name: 'Naim', color: AVATAR_COLORS[3], phone: '', password: DEFAULT_MEMBER_PASSES[3], active: true }
      ],
      stockItems: [
        { id: 'chal', name: 'Chal (Rice)', unit: 'kg', emoji: '🍚', qty: 11.5, threshold: 5, maxCap: 25, core: true },
        { id: 'dal', name: 'Dal (Lentil)', unit: 'kg', emoji: '🍲', qty: 1.2, threshold: 1, maxCap: 5, core: true },
        { id: 'tel', name: 'Tel (Oil)', unit: 'L', emoji: '🛢️', qty: 0.7, threshold: 1, maxCap: 5, core: true }
      ],
      stockLogs: [
        { id: 'sl_1', date: d1, itemId: 'chal', type: 'buy', qty: 20, bazarId: 'bz_demo_1', note: 'Bazar theke kena (Tarek)' },
        { id: 'sl_2', date: d1, itemId: 'dal', type: 'buy', qty: 2, bazarId: 'bz_demo_1', note: 'Bazar theke kena (Tarek)' },
        { id: 'sl_3', date: d1, itemId: 'tel', type: 'buy', qty: 2, bazarId: 'bz_demo_1', note: 'Bazar theke kena (Tarek)' },
        { id: 'sl_4', date: d2, itemId: 'chal', type: 'use', qty: 4.5, note: 'Rannay use hoyeche' },
        { id: 'sl_5', date: d3, itemId: 'chal', type: 'use', qty: 4, note: 'Rannay use hoyeche' },
        { id: 'sl_6', date: d3, itemId: 'dal', type: 'use', qty: 0.8, note: 'Rannay use hoyeche' },
        { id: 'sl_7', date: d4, itemId: 'tel', type: 'use', qty: 1.3, note: 'Rannay use hoyeche' }
      ],
      loginLogs: [
        { id: 'll_demo_1', ts: new Date(now - 3600000 * 5).toISOString(), type: 'login', memberId: 'm1', actorName: 'Tarek', detail: 'Member page e login korechen' },
        { id: 'll_demo_2', ts: new Date(now - 3600000 * 2).toISOString(), type: 'login', memberId: 'm2', actorName: 'Rafiq', detail: 'Member page e login korechen' }
      ],
      activityLogs: [
        { id: 'al_demo_1', ts: new Date(now - 3600000 * 4).toISOString(), area: 'bazar', action: 'add', actorId: 'm1', actorName: 'Tarek', summary: 'Bazar add: ৳2,150 — Miniket Chal 20kg + Dal 2kg + Tel 2L' },
        { id: 'al_demo_2', ts: new Date(now - 3600000 * 1.8).toISOString(), area: 'meal', action: 'edit', actorId: 'm2', actorName: 'Rafiq', summary: `Rafiq er Dupur meal (${formatShortDate(d4)}): 1 → 0` }
      ],
      months: {
        [mk]: {
          meals,
          bazars: [
            {
              id: 'bz_demo_1',
              date: d1,
              memberId: 'm1',
              amount: 2150,
              items: 'Miniket Chal 20kg + Musur Dal 2kg + Soyabin Tel 2L',
              stockLinks: [
                { itemId: 'chal', qty: 20 },
                { itemId: 'dal', qty: 2 },
                { itemId: 'tel', qty: 2 }
              ]
            },
            { id: 'bz_demo_2', date: d2, memberId: 'm2', amount: 1180, items: 'Rui Mach, Murgi, Peyaj, Sobji, Alu', stockLinks: [] },
            { id: 'bz_demo_3', date: d3, memberId: 'm1', amount: 940, items: 'Dim, Sobji, Kacha Morich, Ada-Rosun', stockLinks: [] },
            { id: 'bz_demo_4', date: d4, memberId: 'm3', amount: 520, items: 'Alu, Begun, Pui Shak, Mach', stockLinks: [] }
          ],
          deposits: [
            { id: 'dp_demo_1', date: d1, memberId: 'm4', amount: 400, note: 'Cash joma' }
          ]
        }
      }
    };
  }

  function migrateState(s) {
    if (!s || typeof s !== 'object') return createDemoState();
    if (!Array.isArray(s.members)) s.members = [];
    if (!Array.isArray(s.stockItems)) s.stockItems = [];
    if (!Array.isArray(s.stockLogs)) s.stockLogs = [];
    if (!Array.isArray(s.loginLogs)) s.loginLogs = [];
    if (!Array.isArray(s.activityLogs)) s.activityLogs = [];
    if (!s.months || typeof s.months !== 'object') s.months = {};
    if (!s.settings) s.settings = { bazarReminderDays: 3, lowBalanceAlert: 200 };
    if (!s.adminAuth || !s.adminAuth.password) {
      s.adminAuth = { password: DEFAULT_ADMIN_PASS };
    }

    // Ensure Dal emoji & unique member passwords on older saved states
    s.stockItems.forEach((it) => {
      if (it.emoji === '🫘') it.emoji = '🍲';
    });

    const usedPasses = new Set();
    s.members.forEach((m, idx) => {
      if (m.password && !usedPasses.has(String(m.password))) {
        m.password = String(m.password);
        usedPasses.add(m.password);
      } else {
        const fallback = DEFAULT_MEMBER_PASSES[idx];
        const pass = (fallback && !usedPasses.has(fallback)) ? fallback : generatePassword(usedPasses);
        m.password = pass;
        usedPasses.add(pass);
      }
      if (m.active === undefined) m.active = true;
    });
    return s;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.members) && Array.isArray(parsed.stockItems)) {
          const migrated = migrateState(parsed);
          saveState(migrated);
          return migrated;
        }
      }
    } catch (e) {
      console.warn('Could not read localStorage:', e);
    }
    const demo = createDemoState();
    saveState(demo);
    return demo;
  }

  function saveState(s) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    } catch (e) {
      console.warn('Could not save localStorage:', e);
    }
  }

  function recordLogin(state, { type, memberId = null, actorName = 'Unknown', detail = '' }) {
    if (!Array.isArray(state.loginLogs)) state.loginLogs = [];
    state.loginLogs.unshift({
      id: uid('ll'),
      ts: new Date().toISOString(),
      type, // 'login' | 'logout' | 'login_failed' | 'admin_login' | 'admin_failed'
      memberId,
      actorName,
      detail
    });
    if (state.loginLogs.length > 500) state.loginLogs = state.loginLogs.slice(0, 500);
  }

  function recordActivity(state, { area, action, actorId = null, actorName = 'Unknown', summary }) {
    if (!Array.isArray(state.activityLogs)) state.activityLogs = [];
    state.activityLogs.unshift({
      id: uid('al'),
      ts: new Date().toISOString(),
      area, // 'meal' | 'bazar' | 'deposit' | 'stock' | 'member' | 'settings'
      action, // 'add' | 'edit' | 'delete' | 'reset'
      actorId,
      actorName,
      summary
    });
    if (state.activityLogs.length > 800) state.activityLogs = state.activityLogs.slice(0, 800);
  }

  function getMemberSession() {
    try {
      const raw = sessionStorage.getItem(MEMBER_SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setMemberSession(member) {
    if (!member) {
      sessionStorage.removeItem(MEMBER_SESSION_KEY);
      return;
    }
    sessionStorage.setItem(MEMBER_SESSION_KEY, JSON.stringify({
      memberId: member.id,
      name: member.name,
      loginAt: new Date().toISOString()
    }));
  }

  function isAdminAuthed() {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === '1';
  }

  function setAdminAuthed(val) {
    if (val) sessionStorage.setItem(ADMIN_SESSION_KEY, '1');
    else sessionStorage.removeItem(ADMIN_SESSION_KEY);
  }

  function getMonthData(state, mk) {
    if (!state.months[mk]) state.months[mk] = { meals: {}, bazars: [], deposits: [] };
    return state.months[mk];
  }

  function getMember(state, id) {
    return state.members.find((m) => m.id === id) || { id, name: 'Unknown', color: '#64748B', active: false };
  }

  function getActiveMembers(state) {
    return state.members.filter((m) => m.active !== false);
  }

  function getStockItem(state, id) {
    return state.stockItems.find((s) => s.id === id);
  }

  function getStockStatus(item) {
    const qty = Number(item.qty) || 0;
    const th = Number(item.threshold) || 0;
    if (qty <= 0 || qty <= th) return 'low';
    if (qty <= th * 1.5) return 'warn';
    return 'good';
  }

  function computeMonthSummary(state, mk) {
    const md = getMonthData(state, mk);
    const activeMembers = getActiveMembers(state);
    const memberIdsSet = new Set(activeMembers.map((m) => m.id));
    Object.values(md.meals).forEach((dayObj) => Object.keys(dayObj).forEach((mid) => memberIdsSet.add(mid)));
    md.bazars.forEach((b) => memberIdsSet.add(b.memberId));
    md.deposits.forEach((d) => memberIdsSet.add(d.memberId));

    const memberMeals = {};
    const memberBazar = {};
    const memberDeposit = {};
    const dailyTotals = {};

    memberIdsSet.forEach((id) => {
      memberMeals[id] = 0;
      memberBazar[id] = 0;
      memberDeposit[id] = 0;
    });

    let totalMeals = 0;
    Object.entries(md.meals).forEach(([ds, dayObj]) => {
      if (!ds.startsWith(mk)) return;
      let dt = 0;
      Object.entries(dayObj).forEach(([mid, slot]) => {
        const mSum = round2((Number(slot.sokal) || 0) + (Number(slot.dupur) || 0) + (Number(slot.raat) || 0));
        if (mSum > 0) {
          memberMeals[mid] = round2((memberMeals[mid] || 0) + mSum);
          dt = round2(dt + mSum);
        }
      });
      if (dt > 0) {
        dailyTotals[ds] = { meals: dt, bazar: 0 };
        totalMeals = round2(totalMeals + dt);
      }
    });

    let totalBazar = 0;
    let lastBazarDate = null;
    md.bazars.forEach((b) => {
      const amt = Number(b.amount) || 0;
      totalBazar += amt;
      memberBazar[b.memberId] = (memberBazar[b.memberId] || 0) + amt;
      if (!dailyTotals[b.date]) dailyTotals[b.date] = { meals: 0, bazar: 0 };
      dailyTotals[b.date].bazar += amt;
      if (!lastBazarDate || b.date > lastBazarDate) lastBazarDate = b.date;
    });

    let totalDeposits = 0;
    md.deposits.forEach((d) => {
      const amt = Number(d.amount) || 0;
      totalDeposits += amt;
      memberDeposit[d.memberId] = (memberDeposit[d.memberId] || 0) + amt;
    });

    const mealRate = totalMeals > 0 ? totalBazar / totalMeals : 0;
    const rows = Array.from(memberIdsSet).map((id) => {
      const m = getMember(state, id);
      const meals = round2(memberMeals[id] || 0);
      const bazar = round2(memberBazar[id] || 0);
      const deposit = round2(memberDeposit[id] || 0);
      const paid = round2(bazar + deposit);
      const mealCost = round2(meals * mealRate);
      const balance = round2(paid - mealCost);
      const status = balance < -0.5 ? 'due' : balance > 0.5 ? 'plus' : 'even';
      return { member: m, meals, bazar, deposit, paid, mealCost, balance, status };
    });

    rows.sort((a, b) => {
      if (a.member.active !== false && b.member.active === false) return -1;
      if (a.member.active === false && b.member.active !== false) return 1;
      return a.balance - b.balance;
    });

    const totalDue = round2(rows.reduce((acc, r) => (r.balance < -0.5 ? acc + Math.abs(r.balance) : acc), 0));
    const totalPlus = round2(rows.reduce((acc, r) => (r.balance > 0.5 ? acc + r.balance : acc), 0));
    const dueCount = rows.filter((r) => r.balance < -0.5).length;

    return {
      monthKey: mk,
      totalMeals,
      totalBazar: round2(totalBazar),
      totalDeposits: round2(totalDeposits),
      totalPaid: round2(totalBazar + totalDeposits),
      mealRate,
      rows,
      totalDue,
      totalPlus,
      dueCount,
      dailyTotals,
      lastBazarDate
    };
  }

  function downloadFile(filename, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  global.KM = {
    STORAGE_KEY,
    AVATAR_COLORS,
    MONTH_NAMES,
    DEFAULT_ADMIN_PASS,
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
    formatDateTime,
    daysInMonth,
    clampDateToMonth,
    generatePassword,
    createEmptyState,
    createDemoState,
    migrateState,
    loadState,
    saveState,
    recordLogin,
    recordActivity,
    getMemberSession,
    setMemberSession,
    isAdminAuthed,
    setAdminAuthed,
    getMonthData,
    getMember,
    getActiveMembers,
    getStockItem,
    getStockStatus,
    computeMonthSummary,
    downloadFile
  };
})(window);
