const API = 'http://localhost:8080';
let token        = localStorage.getItem('tm_token');
let username     = localStorage.getItem('tm_username');
let allTasks     = [];
let editingId    = null;
let searchTimer  = null;
let calYear      = new Date().getFullYear();
let calMonth     = new Date().getMonth();
let viewMode     = 'list';
let selectedIds  = new Set();
let charts       = {};
let currentView  = 'dashboard';

document.addEventListener('DOMContentLoaded', () => {
    updateGreeting();
    if (token) {
        showApp();
    } else {
        document.getElementById('auth-screen').style.display = 'flex';
    }
    setupPasswordStrength();
    setTimeout(() => {
        const hint = document.getElementById('kbd-hint');
        if (hint) { hint.classList.add('visible'); setTimeout(() => hint.classList.remove('visible'), 3000); }
    }, 2000);
});

function updateGreeting() {
    const h = new Date().getHours();
    const el = document.getElementById('greeting-time');
    if (!el) return;
    el.textContent = h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
}

const savedTheme = localStorage.getItem('tm_theme');
if (savedTheme === 'light') document.body.classList.add('light');

function toggleTheme() {
    document.body.classList.toggle('light');
    const isLight = document.body.classList.contains('light');
    localStorage.setItem('tm_theme', isLight ? 'light' : 'dark');
    document.getElementById('theme-btn').textContent = isLight ? '☀️' : '🌙';
    if (charts['status']) rebuildCharts();
}

let sidebarOpen = true;
let overlay = null;

function toggleSidebar() {
    const sidebar = document.getElementById('sidebar');
    const main    = document.querySelector('.main-content');
    const isMobile = window.innerWidth <= 680;

    if (isMobile) {
        sidebar.classList.toggle('mobile-open');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.className = 'sidebar-overlay';
            overlay.onclick = toggleSidebar;
            document.body.appendChild(overlay);
        }
        overlay.classList.toggle('active', sidebar.classList.contains('mobile-open'));
    } else {
        sidebarOpen = !sidebarOpen;
        sidebar.classList.toggle('hidden', !sidebarOpen);
        main.classList.toggle('expanded', !sidebarOpen);
    }
}

function showView(name) {
    currentView = name;
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

    const view = document.getElementById(`view-${name}`);
    const nav  = document.getElementById(`nav-${name}`);
    if (view) view.classList.add('active');
    if (nav)  nav.classList.add('active');

    const titles = { dashboard: 'Dashboard', tasks: 'My Tasks', analytics: 'Analytics', calendar: 'Calendar' };
    const el = document.getElementById('topbar-title');
    if (el) el.textContent = titles[name] || name;

    if (name === 'analytics') buildAnalytics();
    if (name === 'calendar')  buildCalendar();

    if (window.innerWidth <= 680) {
        document.getElementById('sidebar').classList.remove('mobile-open');
        if (overlay) overlay.classList.remove('active');
    }
}

function switchTab(tab) {
    document.getElementById('tab-login').classList.toggle('active', tab === 'login');
    document.getElementById('tab-register').classList.toggle('active', tab === 'register');
    document.getElementById('login-form').style.display    = tab === 'login' ? 'block' : 'none';
    document.getElementById('register-form').style.display = tab === 'register' ? 'block' : 'none';
    clearAuthMsg();
}

function setAuthMsg(msg, type) {
    const el = document.getElementById('auth-msg');
    el.textContent = msg;
    el.className = `auth-msg ${type}`;
}
function clearAuthMsg() {
    const el = document.getElementById('auth-msg');
    el.textContent = ''; el.className = 'auth-msg';
}

function togglePwd(inputId, btn) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const show = inp.type === 'password';
    inp.type = show ? 'text' : 'password';
    btn.textContent = show ? '🙈' : '👁';
}

function setupPasswordStrength() {
    const inp = document.getElementById('reg-password');
    if (!inp) return;
    inp.addEventListener('input', () => {
        const v = inp.value;
        const strength = document.getElementById('pwd-strength');
        const fill     = document.getElementById('pwd-fill');
        const label    = document.getElementById('pwd-label');
        if (!v) { if (strength) strength.style.display = 'none'; return; }
        if (strength) strength.style.display = 'flex';
        let score = 0;
        if (v.length >= 6)  score++;
        if (v.length >= 10) score++;
        if (/[A-Z]/.test(v)) score++;
        if (/[0-9]/.test(v)) score++;
        if (/[^A-Za-z0-9]/.test(v)) score++;
        const levels = [
            { w: '20%', bg: '#f87171', lbl: 'Weak' },
            { w: '40%', bg: '#fb923c', lbl: 'Fair' },
            { w: '60%', bg: '#fbbf24', lbl: 'Good' },
            { w: '80%', bg: '#34d399', lbl: 'Strong' },
            { w: '100%',bg: '#10b981', lbl: 'Very Strong' },
        ];
        const lvl = levels[Math.min(score - 1, 4)] || levels[0];
        if (fill) { fill.style.width = lvl.w; fill.style.background = lvl.bg; }
        if (label) { label.textContent = lvl.lbl; label.style.color = lvl.bg; }
    });
}

async function register() {
    const u = document.getElementById('reg-username').value.trim();
    const p = document.getElementById('reg-password').value;
    if (!u || !p) { setAuthMsg('Please fill all fields', 'error'); return; }
    if (u.length < 3) { setAuthMsg('Username must be at least 3 characters', 'error'); return; }
    if (p.length < 6) { setAuthMsg('Password must be at least 6 characters', 'error'); return; }

    try {
        const res  = await fetch(`${API}/auth/register`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: u, password: p })
        });
        const data = await res.json();
        if (!res.ok) { setAuthMsg(data.error || 'Registration failed', 'error'); return; }
        setAuthMsg('Account created! Please sign in.', 'success');
        switchTab('login');
        document.getElementById('login-username').value = u;
    } catch { setAuthMsg('Connection error. Is the server running?', 'error'); }
}

async function login() {
    const u = document.getElementById('login-username').value.trim();
    const p = document.getElementById('login-password').value;
    if (!u || !p) { setAuthMsg('Please fill all fields', 'error'); return; }

    try {
        const res  = await fetch(`${API}/auth/login`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: u, password: p })
        });
        const data = await res.json();
        if (!res.ok) { setAuthMsg(data.error || 'Invalid credentials', 'error'); return; }
        token    = data.token;
        username = data.username;
        localStorage.setItem('tm_token', token);
        localStorage.setItem('tm_username', username);
        showApp();
    } catch { setAuthMsg('Connection error. Is the server running?', 'error'); }
}

function logout() {
    localStorage.removeItem('tm_token');
    localStorage.removeItem('tm_username');
    token = null; username = null; allTasks = [];
    document.getElementById('app-screen').classList.remove('active');
    document.getElementById('app-screen').style.display = 'none';
    document.getElementById('auth-screen').style.display = 'flex';
    clearAuthMsg();
}

function showApp() {
    document.getElementById('auth-screen').style.display = 'none';
    const app = document.getElementById('app-screen');
    app.style.display = 'flex';
    app.classList.add('active');

    const initial = username ? username[0].toUpperCase() : 'U';
    ['sidebar-avatar','profile-avatar'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = initial;
    });
    ['sidebar-username','topbar-username','profile-name'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = username || 'User';
    });

    loadAllTasks();
}

async function apiFetch(path, opts = {}) {
    opts.headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        ...opts.headers
    };
    const res = await fetch(`${API}${path}`, opts);
    if (res.status === 401) { logout(); return null; }
    return res;
}

async function loadAllTasks() {
    try {
        const res = await apiFetch('/tasks');
        if (!res) return;
        allTasks = await res.json();
        if (!Array.isArray(allTasks)) allTasks = [];
        renderDashboard();
        renderTaskList();
        updateNavBadge();
    } catch { showToast('Failed to load tasks', 'error'); }
}

async function loadStats() {
    try {
        const res = await apiFetch('/tasks/stats');
        if (!res) return;
        return await res.json();
    } catch { return null; }
}

function renderDashboard() {
    const total    = allTasks.length;
    const pending  = allTasks.filter(t => t.status === 'pending').length;
    const progress = allTasks.filter(t => t.status === 'in_progress').length;
    const done     = allTasks.filter(t => t.status === 'completed').length;
    const pct      = total > 0 ? Math.round((done / total) * 100) : 0;

    animateNum('kpi-total',   total);
    animateNum('kpi-pending',  pending);
    animateNum('kpi-progress', progress);
    animateNum('kpi-done',     done);

    const bar = document.getElementById('progress-bar');
    const pctEl = document.getElementById('progress-pct');
    if (bar) bar.style.width = pct + '%';
    if (pctEl) pctEl.textContent = pct + '%';

    const recent = [...allTasks]
        .sort((a,b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, 5);
    const el = document.getElementById('dashboard-tasks');
    if (el) el.innerHTML = recent.length ? recent.map(renderTaskCard).join('') : emptyState('No tasks yet');
}

function animateNum(id, target) {
    const el = document.getElementById(id);
    if (!el) return;
    const start = parseInt(el.textContent) || 0;
    const diff  = target - start;
    if (diff === 0) return;
    const steps = 20;
    let i = 0;
    const interval = setInterval(() => {
        i++;
        el.textContent = Math.round(start + diff * (i / steps));
        if (i >= steps) { el.textContent = target; clearInterval(interval); }
    }, 16);
}

function updateNavBadge() {
    const active = allTasks.filter(t => t.status === 'pending' || t.status === 'in_progress').length;
    const el = document.getElementById('nav-badge');
    if (el) el.textContent = active;
}

function renderTaskList() {
    let tasks = [...allTasks];

    const q = (document.getElementById('search-input') || {}).value || '';
    if (q.trim()) {
        const lq = q.toLowerCase();
        tasks = tasks.filter(t =>
            t.title.toLowerCase().includes(lq) ||
            (t.description || '').toLowerCase().includes(lq)
        );
    }

    const sf = (document.getElementById('status-filter') || {}).value || '';
    if (sf) tasks = tasks.filter(t => t.status === sf);

    const pf = (document.getElementById('priority-filter') || {}).value || '';
    if (pf) tasks = tasks.filter(t => String(t.priority) === pf);

    const sort = (document.getElementById('sort-select') || {}).value || 'newest';
    tasks.sort((a, b) => {
        if (sort === 'newest')        return new Date(b.created_at) - new Date(a.created_at);
        if (sort === 'oldest')        return new Date(a.created_at) - new Date(b.created_at);
        if (sort === 'priority-high') return (b.priority || 1) - (a.priority || 1);
        if (sort === 'priority-low')  return (a.priority || 1) - (b.priority || 1);
        if (sort === 'due')           return new Date(a.due_date||'9999') - new Date(b.due_date||'9999');
        return 0;
    });

    const container = document.getElementById('tasks-container');
    if (!container) return;
    container.className = 'task-list' + (viewMode === 'grid' ? ' grid-mode' : '');
    container.innerHTML = tasks.length
        ? tasks.map(renderTaskCard).join('')
        : emptyState('No tasks match your filters', true);
}

function renderTaskCard(t) {
    const priorityLabels = ['','Low','Normal','Medium','High','Critical'];
    const isSelected = selectedIds.has(t.id);
    const dueStr = t.due_date
        ? `<span class="badge badge-due">📅 ${new Date(t.due_date).toLocaleDateString('en-US',{month:'short',day:'numeric'})}</span>`
        : '';

    return `
  <div class="task-card ${t.status === 'completed' ? 'completed' : ''} ${isSelected ? 'selected' : ''}" id="tc-${t.id}">
    <div class="task-checkbox" onclick="toggleSelect(${t.id})">${isSelected ? '✓' : ''}</div>
    <div class="priority-strip p${t.priority || 1}"></div>
    <div class="task-body">
      <div class="task-title">${escHtml(t.title)}</div>
      ${t.description ? `<div class="task-desc">${escHtml(t.description)}</div>` : ''}
      <div class="task-meta">
        <span class="badge badge-${t.status}">${t.status.replace('_',' ')}</span>
        <span class="badge badge-priority" onclick="quickPriority(${t.id},${t.priority||1})" title="Click to cycle priority">
          P${t.priority||1} ${priorityLabels[t.priority||1]}
        </span>
        ${dueStr}
        <span class="task-date">${new Date(t.created_at).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</span>
      </div>
    </div>
    <div class="task-actions">
      <button class="icon-btn" onclick="editTask(${t.id})" title="Edit">✏️</button>
      <button class="icon-btn" onclick="quickStatus(${t.id},'${t.status}')" title="Next status">🔄</button>
      <button class="icon-btn danger" onclick="deleteTask(${t.id})" title="Delete">🗑️</button>
    </div>
  </div>`;
}

function emptyState(msg, showBtn = false) {
    return `
  <div class="empty-state">
    <div class="empty-icon">📋</div>
    <p>${msg}</p>
    ${showBtn ? '<button class="btn-new" onclick="openModal()">+ New Task</button>' : ''}
  </div>`;
}

function escHtml(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function applyFilters() { renderTaskList(); }

function handleSearch(q) {
    clearTimeout(searchTimer);
    const clear = document.getElementById('clear-search');
    if (clear) clear.style.display = q ? 'block' : 'none';
    searchTimer = setTimeout(renderTaskList, 250);
}

function clearSearch() {
    const inp = document.getElementById('search-input');
    if (inp) inp.value = '';
    const clear = document.getElementById('clear-search');
    if (clear) clear.style.display = 'none';
    renderTaskList();
}

function setViewMode(mode) {
    viewMode = mode;
    document.getElementById('vt-list').classList.toggle('active', mode === 'list');
    document.getElementById('vt-grid').classList.toggle('active', mode === 'grid');
    renderTaskList();
}

function toggleSelect(id) {
    if (selectedIds.has(id)) selectedIds.delete(id);
    else selectedIds.add(id);
    renderTaskList();
    updateBulkBar();
}

function updateBulkBar() {
    const bar = document.getElementById('bulk-bar');
    const cnt = document.getElementById('bulk-count');
    if (!bar) return;
    if (selectedIds.size > 0) {
        bar.style.display = 'flex';
        if (cnt) cnt.textContent = `${selectedIds.size} selected`;
    } else {
        bar.style.display = 'none';
    }
}

function clearSelection() { selectedIds.clear(); renderTaskList(); updateBulkBar(); }

async function bulkComplete() {
    const ids = [...selectedIds];
    await Promise.all(ids.map(id => apiFetch(`/tasks/${id}/status`, {
        method: 'PATCH', body: JSON.stringify({ status: 'completed' })
    })));
    selectedIds.clear();
    await loadAllTasks();
    updateBulkBar();
    showToast(`${ids.length} tasks marked complete`, 'success');
}

async function bulkDelete() {
    if (!confirm(`Delete ${selectedIds.size} selected tasks?`)) return;
    const ids = [...selectedIds];
    await Promise.all(ids.map(id => apiFetch(`/tasks/${id}`, { method: 'DELETE' })));
    selectedIds.clear();
    await loadAllTasks();
    updateBulkBar();
    showToast(`${ids.length} tasks deleted`, 'success');
}

async function quickStatus(id, current) {
    const next = { pending:'in_progress', in_progress:'completed', completed:'pending', cancelled:'pending' }[current] || 'pending';
    const res = await apiFetch(`/tasks/${id}/status`, { method:'PATCH', body: JSON.stringify({ status: next }) });
    if (res && res.ok) {
        await loadAllTasks();
        showToast(`Status → ${next.replace('_',' ')}`, 'success');
    }
}

async function quickPriority(id, current) {
    const next = current >= 5 ? 1 : current + 1;
    const res = await apiFetch(`/tasks/${id}/priority`, { method:'PATCH', body: JSON.stringify({ priority: next }) });
    if (res && res.ok) {
        await loadAllTasks();
        showToast(`Priority → P${next}`, 'success');
    }
}

async function deleteTask(id) {
    if (!confirm('Delete this task?')) return;
    const res = await apiFetch(`/tasks/${id}`, { method: 'DELETE' });
    if (res && res.ok) {
        await loadAllTasks();
        showToast('Task deleted', 'success');
    }
}

async function editTask(id) {
    const task = allTasks.find(t => t.id === id);
    if (task) openModal(task);
}

function openModal(task = null) {
    editingId = task ? task.id : null;
    document.getElementById('modal-title').textContent = task ? 'Edit Task' : 'New Task';
    document.getElementById('task-title').value    = task ? task.title : '';
    document.getElementById('task-desc').value     = task ? task.description || '' : '';
    document.getElementById('task-priority').value = task ? task.priority || 2 : 2;
    document.getElementById('task-status').value   = task ? task.status : 'pending';
    document.getElementById('task-due').value      = task && task.due_date ? task.due_date.split('T')[0] : '';
    document.getElementById('task-modal').classList.add('open');
    setTimeout(() => document.getElementById('task-title').focus(), 100);
}

function closeModal() { document.getElementById('task-modal').classList.remove('open'); }

async function saveTask() {
    const title = document.getElementById('task-title').value.trim();
    if (!title) { showToast('Title is required', 'error'); return; }

    const dueVal = document.getElementById('task-due').value;
    const body = {
        title,
        description: document.getElementById('task-desc').value.trim(),
        priority:    parseInt(document.getElementById('task-priority').value),
        status:      document.getElementById('task-status').value,
        due_date:    dueVal ? new Date(dueVal).toISOString() : null
    };

    const url    = editingId ? `/tasks/${editingId}` : '/tasks';
    const method = editingId ? 'PUT' : 'POST';
    const res    = await apiFetch(url, { method, body: JSON.stringify(body) });
    if (!res) return;

    if (res.ok) {
        closeModal();
        await loadAllTasks();
        showToast(editingId ? 'Task updated!' : 'Task created!', 'success');
        if (currentView === 'analytics') buildAnalytics();
        if (currentView === 'calendar')  buildCalendar();
    } else {
        const data = await res.json();
        showToast(data.error || 'Error saving task', 'error');
    }
}

function openPasswordModal() {
    document.getElementById('old-password').value = '';
    document.getElementById('new-password').value = '';
    document.getElementById('password-modal').classList.add('open');
}
function closePasswordModal() { document.getElementById('password-modal').classList.remove('open'); }

async function submitChangePassword() {
    const oldPwd = document.getElementById('old-password').value;
    const newPwd = document.getElementById('new-password').value;
    if (!oldPwd || !newPwd) { showToast('Fill in both fields', 'error'); return; }
    if (newPwd.length < 6)  { showToast('Min 6 characters', 'error'); return; }

    const res = await apiFetch('/profile/password', {
        method: 'PATCH', body: JSON.stringify({ old_password: oldPwd, new_password: newPwd })
    });
    if (!res) return;
    if (res.ok) { closePasswordModal(); showToast('Password updated!', 'success'); }
    else { const d = await res.json(); showToast(d.error || 'Failed', 'error'); }
}

async function openProfileModal() {
    document.getElementById('profile-modal').classList.add('open');
    ['ps-total','ps-done','ps-pending','ps-days'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = '…';
    });

    try {
        const res = await apiFetch('/profile/stats');
        if (res && res.ok) {
            const d = await res.json();
            setEl('ps-total',   d.total_tasks_created || allTasks.length);
            setEl('ps-done',    allTasks.filter(t=>t.status==='completed').length);
            setEl('ps-pending', allTasks.filter(t=>t.status==='pending').length);
            setEl('ps-days',    d.days_active || '—');
            setEl('profile-since', d.account_created_at
                ? 'Member since ' + new Date(d.account_created_at).toLocaleDateString('en-US',{month:'long',year:'numeric'})
                : '');
        } else {
            setEl('ps-total',   allTasks.length);
            setEl('ps-done',    allTasks.filter(t=>t.status==='completed').length);
            setEl('ps-pending', allTasks.filter(t=>t.status==='pending').length);
            setEl('ps-days',    '—');
        }
    } catch {
        setEl('ps-total',   allTasks.length);
        setEl('ps-done',    allTasks.filter(t=>t.status==='completed').length);
        setEl('ps-pending', allTasks.filter(t=>t.status==='pending').length);
        setEl('ps-days',    '—');
    }
}
function setEl(id, val) { const el = document.getElementById(id); if (el) el.textContent = val; }
function closeProfileModal() { document.getElementById('profile-modal').classList.remove('open'); }

async function deleteAccount() {
    if (!confirm('⚠️ Delete your account permanently? All tasks will be erased. This cannot be undone.')) return;
    const res = await apiFetch('/profile', { method: 'DELETE' });
    if (res && res.ok) { showToast('Account deleted', 'success'); setTimeout(logout, 1500); }
    else showToast('Failed to delete account', 'error');
}

function buildAnalytics() {
    const tasks = allTasks;
    const total = tasks.length;

    const statuses = ['pending','in_progress','completed','cancelled'];
    const statusCounts = statuses.map(s => tasks.filter(t => t.status === s).length);
    const done  = tasks.filter(t => t.status === 'completed').length;
    const pct   = total > 0 ? Math.round((done/total)*100) : 0;
    setEl('completion-pct', pct + '%');

    const priCounts = [1,2,3,4,5].map(p => tasks.filter(t => (t.priority||1) === p).length);

    const days = [];
    const dayCounts = [];
    for (let i = 13; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split('T')[0];
        days.push(d.toLocaleDateString('en-US',{month:'short',day:'numeric'}));
        dayCounts.push(tasks.filter(t => t.created_at && t.created_at.startsWith(dateStr)).length);
    }

    const isDark  = !document.body.classList.contains('light');
    const textCol = isDark ? '#9ca3c0' : '#4b5280';
    const gridCol = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';

    const chartDefaults = {
        plugins: { legend: { labels: { color: textCol, font: { family: "'Space Grotesk'" } } } }
    };

    Object.values(charts).forEach(c => { try { c.destroy(); } catch {} });
    charts = {};

    const ctxS = document.getElementById('chart-status');
    if (ctxS) {
        charts['status'] = new Chart(ctxS, {
            type: 'doughnut',
            data: {
                labels: ['Pending','In Progress','Completed','Cancelled'],
                datasets: [{
                    data: statusCounts,
                    backgroundColor: ['rgba(251,191,36,0.8)','rgba(56,189,248,0.8)','rgba(52,211,153,0.8)','rgba(156,163,192,0.4)'],
                    borderColor: ['#fbbf24','#38bdf8','#34d399','#9ca3c0'],
                    borderWidth: 2
                }]
            },
            options: {
                ...chartDefaults,
                cutout: '65%',
                plugins: { ...chartDefaults.plugins, legend: { position: 'bottom', labels: { color: textCol, padding: 12, font: { family: "'Space Grotesk'", size: 12 } } } }
            }
        });
    }

    const ctxP = document.getElementById('chart-priority');
    if (ctxP) {
        charts['priority'] = new Chart(ctxP, {
            type: 'bar',
            data: {
                labels: ['P1 Low','P2 Normal','P3 Medium','P4 High','P5 Critical'],
                datasets: [{
                    data: priCounts,
                    backgroundColor: ['rgba(156,163,192,0.6)','rgba(52,211,153,0.7)','rgba(251,191,36,0.7)','rgba(249,115,22,0.7)','rgba(248,113,113,0.7)'],
                    borderRadius: 6,
                    borderSkipped: false,
                }]
            },
            options: {
                ...chartDefaults,
                plugins: { ...chartDefaults.plugins, legend: { display: false } },
                scales: {
                    x: { ticks: { color: textCol, font: { family: "'Space Grotesk'" } }, grid: { color: gridCol } },
                    y: { ticks: { color: textCol, font: { family: "'Space Grotesk'" } }, grid: { color: gridCol }, beginAtZero: true }
                }
            }
        });
    }

    const ctxT = document.getElementById('chart-timeline');
    if (ctxT) {
        charts['timeline'] = new Chart(ctxT, {
            type: 'line',
            data: {
                labels: days,
                datasets: [{
                    label: 'Tasks Created',
                    data: dayCounts,
                    borderColor: '#7c6dff',
                    backgroundColor: 'rgba(124,109,255,0.1)',
                    fill: true,
                    tension: 0.4,
                    pointBackgroundColor: '#7c6dff',
                    pointRadius: 4,
                    borderWidth: 2,
                }]
            },
            options: {
                ...chartDefaults,
                plugins: { ...chartDefaults.plugins, legend: { display: false } },
                scales: {
                    x: { ticks: { color: textCol, font: { family: "'Space Grotesk'", size: 11 } }, grid: { color: gridCol } },
                    y: { ticks: { color: textCol, font: { family: "'Space Grotesk'" } }, grid: { color: gridCol }, beginAtZero: true }
                }
            }
        });
    }

    const ctxC = document.getElementById('chart-completion');
    if (ctxC) {
        charts['completion'] = new Chart(ctxC, {
            type: 'doughnut',
            data: {
                datasets: [{
                    data: [done, Math.max(0, total - done)],
                    backgroundColor: ['rgba(52,211,153,0.85)','rgba(156,163,192,0.15)'],
                    borderColor: ['#34d399','transparent'],
                    borderWidth: 2,
                }]
            },
            options: {
                cutout: '78%',
                plugins: { legend: { display: false }, tooltip: { enabled: false } }
            }
        });
    }

    const tbody = document.getElementById('stats-tbody');
    if (tbody) {
        const colors = { pending:'#fbbf24', in_progress:'#38bdf8', completed:'#34d399', cancelled:'#9ca3c0' };
        tbody.innerHTML = statuses.map((s,i) => {
            const count = statusCounts[i];
            const p     = total > 0 ? Math.round((count/total)*100) : 0;
            return `
      <tr>
        <td><span class="badge badge-${s}">${s.replace('_',' ')}</span></td>
        <td style="font-weight:600;font-variant-numeric:tabular-nums">${count}</td>
        <td style="color:var(--text2)">${p}%</td>
        <td>
          <div class="table-bar-wrap">
            <div class="table-bar-fill" style="width:${p}%;background:${colors[s]||'var(--accent)'}"></div>
          </div>
        </td>
      </tr>`;
        }).join('');
    }
}

function exportCSV() {
    const headers = ['ID','Title','Description','Status','Priority','Due Date','Created At'];
    const rows = allTasks.map(t => [
        t.id,
        `"${(t.title||'').replace(/"/g,'""')}"`,
        `"${(t.description||'').replace(/"/g,'""')}"`,
        t.status,
        t.priority,
        t.due_date ? t.due_date.split('T')[0] : '',
        t.created_at ? t.created_at.split('T')[0] : ''
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = `tasks_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('CSV exported!', 'success');
}

function buildCalendar() {
    const now   = new Date();
    const label = document.getElementById('cal-month-label');
    if (label) label.textContent = new Date(calYear, calMonth).toLocaleDateString('en-US',{month:'long',year:'numeric'});

    const grid = document.getElementById('calendar-grid');
    if (!grid) return;

    // Header row
    const dayNames = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    const firstDay = new Date(calYear, calMonth, 1).getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const prevDays = new Date(calYear, calMonth, 0).getDate();

    let html = `<div class="cal-header-row">${dayNames.map(d=>`<div class="cal-day-name">${d}</div>`).join('')}</div><div class="cal-body">`;

    const tasksWithDue = allTasks.filter(t => t.due_date);

    for (let i = 0; i < firstDay; i++) {
        html += `<div class="cal-cell other-month"><div class="cal-date">${prevDays - firstDay + i + 1}</div></div>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
        const dateStr = `${calYear}-${String(calMonth+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
        const isToday = now.getFullYear()===calYear && now.getMonth()===calMonth && now.getDate()===d;
        const dayTasks = tasksWithDue.filter(t => t.due_date && t.due_date.startsWith(dateStr));
        const dots = dayTasks.map(t => `<div class="cal-task-dot" onclick="editTask(${t.id})" title="${escHtml(t.title)}">${escHtml(t.title)}</div>`).join('');
        html += `<div class="cal-cell${isToday?' today':''}"><div class="cal-date">${d}</div>${dots}</div>`;
    }

    const cellsUsed = firstDay + daysInMonth;
    const remaining = cellsUsed % 7 === 0 ? 0 : 7 - (cellsUsed % 7);
    for (let i = 1; i <= remaining; i++) {
        html += `<div class="cal-cell other-month"><div class="cal-date">${i}</div></div>`;
    }

    grid.innerHTML = html + '</div>';

    const upcoming = allTasks
        .filter(t => t.due_date && new Date(t.due_date) >= new Date())
        .sort((a,b) => new Date(a.due_date) - new Date(b.due_date))
        .slice(0, 10);

    const dueList = document.getElementById('due-task-list');
    if (dueList) {
        dueList.innerHTML = upcoming.length
            ? upcoming.map(renderTaskCard).join('')
            : emptyState('No upcoming due tasks');
    }
}

function prevMonth() {
    calMonth--;
    if (calMonth < 0) { calMonth = 11; calYear--; }
    buildCalendar();
}
function nextMonth() {
    calMonth++;
    if (calMonth > 11) { calMonth = 0; calYear++; }
    buildCalendar();
}

/* ─── KEYBOARD SHORTCUTS ──────────────────────────────────────── */
document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        closeModal(); closePasswordModal(); closeProfileModal();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'k' && token) {
        e.preventDefault(); openModal();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === '1' && token) { e.preventDefault(); showView('dashboard'); }
    if ((e.ctrlKey || e.metaKey) && e.key === '2' && token) { e.preventDefault(); showView('tasks'); }
    if ((e.ctrlKey || e.metaKey) && e.key === '3' && token) { e.preventDefault(); showView('analytics'); }
    if ((e.ctrlKey || e.metaKey) && e.key === '4' && token) { e.preventDefault(); showView('calendar'); }
});

['task-modal','password-modal','profile-modal'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', function(e) { if (e.target === this) this.classList.remove('open'); });
});

let toastTimer;
function showToast(msg, type = 'success') {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.className   = `show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = ''; }, 3000);
}

function rebuildCharts() {
    if (currentView === 'analytics') buildAnalytics();
}
