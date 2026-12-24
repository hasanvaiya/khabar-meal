/* KHABAR MEAL — Shared Formatting, Accounting & Live Cloud API Helpers */
(function (global) {
  'use strict';

  const API_URL = (typeof location !== 'undefined' && /khabar-meal(-[a-z0-9-]+)?\.vercel\.app$/i.test(location.hostname))
    ? `${location.origin}/api/state`
    : 'https://khabar-meal.vercel.app/api/state';

  const MEMBER_SESSION_KEY = 'khabar_meal_member_live_v1';
  const ADMIN_SESSION_KEY = 'khabar_meal_admin_live_v1';
  const AVATAR_COLORS = ['#0B6B4F', '#1D4ED8', '#B45309', '#6D28D9', '#B91C1C', '#0E7490', '#3F6212', '#9D174D'];
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const uid = (p = 'id') => `${p}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const toWhole = (n) => Math.max(0, Math.round(Number(n) || 0));
  const fmtMoney = (n) => `৳${Math.abs(Math.round(Number(n) || 0)).toLocaleString('en-US')}`;
  const fmtRate = (n) => `৳${round2(Number(n) || 0).toFixed(2)}`;
  const fmtMeal = (n) => String(Math.max(0, Math.round(Number(n) || 0)));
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

  async function apiGet({ scope = 'member', since = 0, adminPass = '' } = {}) {
    const params = new URLSearchParams();
    if (scope === 'admin') params.set('scope', 'admin');
    if (since) params.set('since', String(since));
    const url = `${API_URL}${params.toString() ? `?${params.toString()}` : ''}`;
    const headers = {};
    if (scope === 'admin' && adminPass) headers['x-km-admin-pass'] = adminPass;
    const res = await fetch(url, { method: 'GET', headers, cache: 'no-store' });
    const data = await res.json().catch(() => ({ ok: false, error: 'Invalid response' }));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function apiPost(body, { memberPass = '', adminPass = '' } = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (memberPass) headers['x-km-member-pass'] = memberPass;
    if (adminPass) headers['x-km-admin-pass'] = adminPass;
    const res = await fetch(API_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      cache: 'no-store'
    });
    const data = await res.json().catch(() => ({ ok: false, error: 'Invalid response' }));
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function getMemberSession() {
    try { const raw = sessionStorage.getItem(MEMBER_SESSION_KEY); return raw ? JSON.parse(raw) : null; } catch { return null; }
  }

  function setMemberSession(sess) {
    if (!sess) { sessionStorage.removeItem(MEMBER_SESSION_KEY); return; }
    sessionStorage.setItem(MEMBER_SESSION_KEY, JSON.stringify(sess));
  }

  function getAdminPass() {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) || '';
  }

  function setAdminPass(pass) {
    if (!pass) { sessionStorage.removeItem(ADMIN_SESSION_KEY); return; }
    sessionStorage.setItem(ADMIN_SESSION_KEY, String(pass));
  }

  function getMonthData(state, mk) {
    if (!state.months) state.months = {};
    if (!state.months[mk]) state.months[mk] = { meals: {}, bazars: [], deposits: [] };
    return state.months[mk];
  }

  function getMember(state, id) {
    return (state.members || []).find((m) => m.id === id) || { id, name: 'Unknown', color: '#64748B', active: false };
  }

  function getActiveMembers(state) {
    return (state.members || []).filter((m) => m.active !== false);
  }

  function computeMonthSummary(state, mk) {
    const md = getMonthData(state, mk);
    const activeMembers = getActiveMembers(state);
    const memberIdsSet = new Set(activeMembers.map((m) => m.id));
    Object.values(md.meals || {}).forEach((dayObj) => Object.keys(dayObj || {}).forEach((mid) => memberIdsSet.add(mid)));
    (md.bazars || []).forEach((b) => memberIdsSet.add(b.memberId));
    (md.deposits || []).forEach((d) => memberIdsSet.add(d.memberId));

    const memberMeals = {}, memberBazar = {}, memberDeposit = {};
    memberIdsSet.forEach((id) => { memberMeals[id] = 0; memberBazar[id] = 0; memberDeposit[id] = 0; });

    let totalMeals = 0;
    Object.entries(md.meals || {}).forEach(([ds, dayObj]) => {
      if (!ds.startsWith(mk)) return;
      Object.entries(dayObj || {}).forEach(([mid, slot]) => {
        const mSum = toWhole(slot?.sokal) + toWhole(slot?.dupur) + toWhole(slot?.raat);
        if (mSum > 0) { memberMeals[mid] = (memberMeals[mid] || 0) + mSum; totalMeals += mSum; }
      });
    });

    let totalBazar = 0, lastBazarDate = null;
    (md.bazars || []).forEach((b) => {
      const amt = Number(b.amount) || 0;
      totalBazar += amt;
      memberBazar[b.memberId] = (memberBazar[b.memberId] || 0) + amt;
      if (!lastBazarDate || b.date > lastBazarDate) lastBazarDate = b.date;
    });

    let totalDeposits = 0;
    (md.deposits || []).forEach((d) => {
      const amt = Number(d.amount) || 0;
      totalDeposits += amt;
      memberDeposit[d.memberId] = (memberDeposit[d.memberId] || 0) + amt;
    });

    const mealRate = totalMeals > 0 ? totalBazar / totalMeals : 0;
    const rows = Array.from(memberIdsSet).map((id) => {
      const m = getMember(state, id);
      const meals = toWhole(memberMeals[id] || 0);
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
    const dueCount = rows.filter((r) => r.balance < -0.5).length;

    return { monthKey: mk, totalMeals, totalBazar: round2(totalBazar), totalDeposits: round2(totalDeposits), mealRate, rows, totalDue, dueCount, lastBazarDate };
  }

  function downloadFile(filename, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  }

  global.KM = {
    API_URL, AVATAR_COLORS, MONTH_NAMES,
    uid, round2, toWhole, fmtMoney, fmtRate, fmtMeal, esc, pad2,
    getTodayStr, getCurrentMonthKey, formatMonthLabel, shiftMonth, shiftDate,
    formatShortDate, formatDateTime, daysInMonth, clampDateToMonth, generatePassword,
    apiGet, apiPost,
    getMemberSession, setMemberSession, getAdminPass, setAdminPass,
    getMonthData, getMember, getActiveMembers, computeMonthSummary, downloadFile
  };
})(window);
