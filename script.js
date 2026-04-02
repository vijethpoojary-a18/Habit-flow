// ──────────────── LOCAL SDK MOCKS ────────────────
window.elementSdk = {
  config: {},
  init(options) {
    this.options = options;
    if(options.onConfigChange) options.onConfigChange(options.defaultConfig);
  },
  setConfig(c) {
    this.config = { ...this.config, ...c };
  }
};

window.dataSdk = {
  _data: JSON.parse(localStorage.getItem('hf_tasks')) || [],
  _handler: null,
  _save() {
    localStorage.setItem('hf_tasks', JSON.stringify(this._data));
    if (this._handler && this._handler.onDataChanged) {
      this._handler.onDataChanged([...this._data]);
    }
  },
  async init(handler) {
    this._handler = handler;
    setTimeout(() => this._save(), 100);
    return { isError: false };
  },
  async create(task) {
    task.__backendId = 'local_' + Date.now() + Math.random().toString(36).substr(2, 9);
    this._data.push(task);
    this._save();
    return { isOk: true };
  },
  async update(task) {
    const idx = this._data.findIndex(t => t.__backendId === task.__backendId);
    if (idx > -1) {
      this._data[idx] = task;
      this._save();
    }
    return { isError: false };
  },
  async delete(task) {
    this._data = this._data.filter(t => t.__backendId !== task.__backendId);
    this._save();
    return { isError: false };
  }
};
// ──────────────── END LOCAL SDK MOCKS ────────────────

// ──────────────── STATE & CONFIG ────────────────
let allTasks = [];
let currentFilter = 'all';
let editingId = null;
let deletingId = null;
let notificationQueue = new Set();

const priorityColors = { High: '#ef4444', Medium: '#eab308', Low: '#22c55e' };

// Default habits to add on first load
const DEFAULT_HABITS = [
  { title: 'Drink 3L Water', emoji: '💧', category: 'Personal', priority: 'Medium' },
  { title: 'Eat Meals On Time', emoji: '🍽️', category: 'Personal', priority: 'Medium' },
  { title: 'Exercise / Walk', emoji: '🚶‍♂️', category: 'Personal', priority: 'High' }
];

// ──────────────── DARK MODE ────────────────
function toggleDark() {
  const isDark = document.documentElement.classList.contains('dark');
  if (isDark) {
    document.documentElement.classList.remove('dark');
    localStorage.setItem('hf_dark', '0');
  } else {
    document.documentElement.classList.add('dark');
    localStorage.setItem('hf_dark', '1');
  }
  updateDarkModeIcons();
  applyConfig(window.elementSdk.config);
}

function updateDarkModeIcons() {
  const isDark = document.documentElement.classList.contains('dark');
  const sunIcon = document.querySelector('.dark-icon-sun');
  const moonIcon = document.querySelector('.dark-icon-moon');
  if (sunIcon) sunIcon.style.display = isDark ? 'block' : 'none';
  if (moonIcon) moonIcon.style.display = isDark ? 'none' : 'block';
}

// Load saved theme on startup
if (localStorage.getItem('hf_dark') === '1') {
  document.documentElement.classList.add('dark');
}

// Update icons on first load
setTimeout(() => {
  updateDarkModeIcons();
  lucide.createIcons();
}, 50);

// ──────────────── NOTIFICATIONS ────────────────
function requestNotificationPermission() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    document.getElementById('notification-banner').classList.add('hidden');
    return;
  }
  if (Notification.permission !== 'denied') {
    Notification.requestPermission().then(permission => {
      if (permission === 'granted') {
        document.getElementById('notification-banner').classList.add('hidden');
        localStorage.setItem('hf_notify_asked', '1');
      }
    });
  }
}

function showNotification(title, options = {}) {
  if ('Notification' in window && Notification.permission === 'granted') {
    const key = `${title}${JSON.stringify(options)}`;
    if (notificationQueue.has(key)) return;
    notificationQueue.add(key);
    setTimeout(() => notificationQueue.delete(key), 60000);
    new Notification(title, options);
  }
}

// Check if we should show notification banner
if ('Notification' in window && Notification.permission === 'default' && !localStorage.getItem('hf_notify_asked')) {
  document.getElementById('notification-banner').classList.remove('hidden');
}

// ──────────────── FILTER & SEARCH ────────────────
function setFilter(f) {
  currentFilter = f;
  document.querySelectorAll('.filter-btn').forEach(b => {
    const isActive = b.dataset.filter === f;
    b.classList.toggle('active', isActive);
    b.style.background = isActive ? 'var(--accent)' : 'var(--surface)';
    b.style.color = isActive ? 'white' : 'var(--text)';
  });
  renderTasks();
}

// ──────────────── TASK HELPERS ────────────────
function getFilteredTasks() {
  const q = document.getElementById('search-input').value.toLowerCase().trim();
  return allTasks.filter(t => {
    if (currentFilter === 'completed' && !t.completed) return false;
    if (currentFilter === 'pending' && t.completed) return false;
    if (q && !t.title.toLowerCase().includes(q)) return false;
    return true;
  });
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function isOverdue(task) {
  if (!task.due_date || task.completed) return false;
  const dueDate = new Date(task.due_date);
  const today = new Date(new Date().toDateString());
  return dueDate < today;
}

function isToday(dateStr) {
  if (!dateStr) return false;
  const taskDate = new Date(dateStr).toDateString();
  const today = new Date().toDateString();
  return taskDate === today;
}

function getTodayCompletedCount() {
  return allTasks.filter(t => t.completed && isToday(t.due_date)).length;
}

function getMaxStreak() {
  return Math.max(...allTasks.map(t => t.streak || 0), 0);
}

// ──────────────── RENDERING ────────────────
function renderTasks() {
  const list = document.getElementById('task-list');
  const empty = document.getElementById('empty-state');
  const loading = document.getElementById('loading-state');
  loading.classList.add('hidden');

  const filtered = getFilteredTasks();

  // Update stats
  const total = allTasks.length;
  const done = allTasks.filter(t => t.completed).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const todayCompleted = getTodayCompletedCount();
  const maxStreak = getMaxStreak();

  document.getElementById('today-completed').textContent = todayCompleted;
  document.getElementById('total-tasks').textContent = total;
  document.getElementById('best-streak').textContent = maxStreak;
  document.getElementById('progress-label').textContent = `${done} of ${total} completed`;
  document.getElementById('progress-pct').textContent = `${pct}%`;
  document.getElementById('progress-bar').style.width = `${pct}%`;

  if (filtered.length === 0) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  // Efficient DOM update
  const existingEls = new Map([...list.children].map(el => [el.dataset.id, el]));
  const newIds = new Set(filtered.map(t => t.__backendId));

  existingEls.forEach((el, id) => {
    if (!newIds.has(id)) el.remove();
  });

  filtered.forEach(task => {
    const id = task.__backendId;
    let el = existingEls.get(id);
    if (el) {
      updateTaskEl(el, task);
    } else {
      el = createTaskEl(task);
      list.appendChild(el);
    }
  });
}

function createTaskEl(task) {
  const div = document.createElement('div');
  div.dataset.id = task.__backendId;
  div.className = 'task-enter rounded-xl p-3.5 flex items-start gap-3 transition-all group';
  div.style.background = 'var(--surface)';
  updateTaskEl(div, task);
  return div;
}

function updateTaskEl(div, task) {
  const id = task.__backendId;
  const overdue = isOverdue(task);
  div.classList.toggle('task-completed', task.completed);

  if (editingId === id) {
    div.innerHTML = `
      <form class="flex-1 flex gap-2" onsubmit="return false;">
        <input type="text" value="${task.title.replace(/"/g, '&quot;')}" id="edit-input-${id}"
          class="flex-1 px-3 py-2 rounded-lg text-sm outline-none border-2 focus:border-[var(--accent)]"
          style="background: var(--bg); color: var(--text);">
        <button onclick="saveEdit('${id}')" class="px-3 py-2 rounded-lg text-white text-xs font-semibold" style="background: var(--accent);">Save</button>
        <button onclick="cancelEdit()" class="px-3 py-2 rounded-lg text-xs font-semibold" style="background: var(--bg);">Cancel</button>
      </form>`;
    setTimeout(() => {
      const inp = document.getElementById(`edit-input-${id}`);
      if (inp) inp.focus();
    }, 50);
    return;
  }

  const deleteConfirm = deletingId === id
    ? `<div class="confirm-delete flex gap-1">
        <button onclick="confirmDelete('${id}')" class="px-2 py-1 rounded text-xs font-semibold text-white bg-red-500 hover:bg-red-600 transition-colors">Delete</button>
        <button onclick="cancelDelete()" class="px-2 py-1 rounded text-xs font-semibold transition-colors" style="background:var(--bg);">Cancel</button>
       </div>`
    : `<button onclick="startDelete('${id}')" class="opacity-0 group-hover:opacity-60 hover:!opacity-100 transition-all p-1 rounded hover:bg-red-500/10" aria-label="Delete task">
        <i data-lucide="trash-2" class="w-3.5 h-3.5" style="color:#ef4444;"></i>
       </button>`;

  const streak = task.streak || 0;
  const streakHTML = streak > 0 ? `<div class="flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-bold" style="background: #f59e0b20; color: #f59e0b;">🔥 ${streak}</div>` : '';

  div.innerHTML = `
    <button onclick="toggleComplete('${id}')" class="mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all hover:scale-110"
      style="border-color: ${task.completed ? 'var(--accent)' : 'var(--text)'}; opacity: ${task.completed ? 1 : 0.3}; background: ${task.completed ? 'var(--accent)' : 'transparent'};" aria-label="Toggle complete">
      ${task.completed ? '<i data-lucide="check" class="w-3 h-3" style="color:white;"></i>' : ''}
    </button>
    <div class="flex-1 min-w-0">
      <div class="task-title text-sm font-semibold leading-tight">${task.title}</div>
      <div class="task-meta flex flex-wrap items-center gap-2 mt-1.5">
        <span class="flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded" style="background: ${priorityColors[task.priority]}20; color: ${priorityColors[task.priority]};">
          <span class="priority-dot" style="background: ${priorityColors[task.priority]}; width:6px; height:6px;"></span>
          ${task.priority}
        </span>
        <span class="text-[10px] font-medium opacity-50">${task.category === 'Work' ? '💼' : task.category === 'Study' ? '📚' : '🏠'} ${task.category}</span>
        ${task.due_date ? `<span class="text-[10px] font-medium ${overdue ? 'text-red-500 font-bold' : 'opacity-50'}">${overdue ? '⚠️' : '📅'} ${formatDate(task.due_date)}</span>` : ''}
        ${streakHTML}
      </div>
    </div>
    <div class="flex items-center gap-1">
      <button onclick="startEdit('${id}')" class="opacity-0 group-hover:opacity-60 hover:!opacity-100 transition-all p-1 rounded hover:bg-[var(--accent)]/10" aria-label="Edit task">
        <i data-lucide="pencil" class="w-3.5 h-3.5" style="color:var(--accent);"></i>
      </button>
      ${deleteConfirm}
    </div>`;
  lucide.createIcons();
}

// ──────────────── ACTIONS ────────────────
async function addTask(e) {
  e.preventDefault();
  const input = document.getElementById('task-input');
  const title = input.value.trim();
  if (!title) return;

  // Prevent duplicates
  if (allTasks.some(t => t.title.toLowerCase() === title.toLowerCase())) {
    showToast('Task already exists!');
    return;
  }

  if (allTasks.length >= 999) {
    showToast('Maximum 999 tasks reached. Delete some first.');
    return;
  }

  document.getElementById('add-btn').disabled = true;
  const result = await window.dataSdk.create({
    title,
    category: document.getElementById('task-category').value,
    priority: document.getElementById('task-priority').value,
    due_date: document.getElementById('task-due').value || '',
    completed: false,
    created_at: new Date().toISOString(),
    habit_type: 'custom',
    last_completed: '',
    streak: 0
  });
  document.getElementById('add-btn').disabled = false;

  if (result.isOk) {
    input.value = '';
    document.getElementById('task-due').value = '';
    showToast('Habit added! Build that streak! 🔥');
  } else {
    showToast('Failed to add task.');
  }
}

async function toggleComplete(id) {
  const task = allTasks.find(t => t.__backendId === id);
  if (!task) return;

  const newCompleted = !task.completed;
  let newStreak = task.streak || 0;
  let lastCompleted = task.last_completed || '';

  if (newCompleted) {
    const today = new Date().toDateString();
    const lastCompletedDate = lastCompleted ? new Date(lastCompleted).toDateString() : '';
    const yesterday = new Date(Date.now() - 86400000).toDateString();

    if (lastCompletedDate === today) {
      // Already completed today, no streak change
    } else if (lastCompletedDate === yesterday) {
      // Consecutive day, increase streak
      newStreak = (newStreak || 0) + 1;
    } else {
      // New streak starting
      newStreak = 1;
    }
    lastCompleted = new Date().toISOString();

    // Show notification
    showNotification(`Keep it up! 🔥 ${newStreak} day streak on "${task.title}"`);
  }

  const result = await window.dataSdk.update({
    ...task,
    completed: newCompleted,
    streak: newStreak,
    last_completed: lastCompleted
  });

  if (result.isError) {
    showToast('Failed to update task.');
  }
}

function startEdit(id) {
  editingId = id;
  renderTasks();
}

function cancelEdit() {
  editingId = null;
  renderTasks();
}

async function saveEdit(id) {
  const input = document.getElementById(`edit-input-${id}`);
  const val = input?.value.trim();
  if (!val) return;

  const task = allTasks.find(t => t.__backendId === id);
  if (!task) return;

  // Check for duplicate
  if (allTasks.some(t => t.__backendId !== id && t.title.toLowerCase() === val.toLowerCase())) {
    showToast('A task with that name already exists!');
    return;
  }

  editingId = null;
  const result = await window.dataSdk.update({ ...task, title: val });
  if (result.isError) {
    showToast('Failed to save edit.');
  }
}

function startDelete(id) {
  deletingId = id;
  renderTasks();
}

function cancelDelete() {
  deletingId = null;
  renderTasks();
}

async function confirmDelete(id) {
  const task = allTasks.find(t => t.__backendId === id);
  if (!task) return;
  deletingId = null;
  const result = await window.dataSdk.delete(task);
  if (result.isError) {
    showToast('Failed to delete task.');
  } else {
    showToast('Habit deleted.');
  }
}

function showToast(msg) {
  const t = document.createElement('div');
  t.className = 'notification-toast fixed bottom-4 left-1/2 -translate-x-1/2 px-4 py-2.5 rounded-lg text-sm font-medium text-white z-50';
  t.style.background = 'var(--accent)';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

// ──────────────── FORM ────────────────
document.getElementById('task-form').addEventListener('submit', addTask);

// ──────────────── DATA SDK ────────────────
const dataHandler = {
  onDataChanged(data) {
    allTasks = data.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    renderTasks();
  }
};

// ──────────────── ELEMENT SDK ────────────────
const defaultConfig = {
  background_color: '#f0f0f0',
  surface_color: '#ffffff',
  text_color: '#1a1a2e',
  accent_color: '#6366f1',
  accent2_color: '#818cf8',
  font_family: 'DM Sans',
  font_size: 14,
  app_title: 'HabitFlow',
  app_subtitle: 'Track habits, build discipline.',
  empty_message: 'No tasks yet. Add one above!'
};

function applyConfig(config) {
  const c = { ...defaultConfig, ...config };
  const root = document.documentElement;
  root.style.setProperty('--bg', c.background_color);
  root.style.setProperty('--surface', c.surface_color);
  root.style.setProperty('--text', c.text_color);
  root.style.setProperty('--accent', c.accent_color);
  root.style.setProperty('--accent2', c.accent2_color);

  document.body.style.color = c.text_color;
  document.body.style.fontFamily = `${c.font_family}, DM Sans, sans-serif`;

  const base = c.font_size;
  document.getElementById('app-title').style.fontSize = `${base * 2.1}px`;
  document.getElementById('app-title').style.fontFamily = `${c.font_family}, Space Mono, monospace`;
  document.getElementById('app-title').textContent = c.app_title;
  document.getElementById('app-subtitle').style.fontSize = `${base * 0.85}px`;
  document.getElementById('app-subtitle').textContent = c.app_subtitle;
  document.getElementById('empty-msg').textContent = c.empty_message;
  document.getElementById('empty-msg').style.fontSize = `${base}px`;

  // Recolor elements
  document.getElementById('progress-bar').style.background = c.accent_color;
  document.getElementById('add-btn').style.background = c.accent_color;

  document.querySelectorAll('.filter-btn').forEach(b => {
    if (b.classList.contains('active')) {
      b.style.background = c.accent_color;
      b.style.color = 'white';
    }
  });
}

window.elementSdk.init({
  defaultConfig,
  onConfigChange: async (config) => applyConfig(config),
  mapToCapabilities: (config) => ({
    recolorables: [
      { get: () => config.background_color || defaultConfig.background_color, set: v => { config.background_color = v; window.elementSdk.setConfig({ background_color: v }); } },
      { get: () => config.surface_color || defaultConfig.surface_color, set: v => { config.surface_color = v; window.elementSdk.setConfig({ surface_color: v }); } },
      { get: () => config.text_color || defaultConfig.text_color, set: v => { config.text_color = v; window.elementSdk.setConfig({ text_color: v }); } },
      { get: () => config.accent_color || defaultConfig.accent_color, set: v => { config.accent_color = v; window.elementSdk.setConfig({ accent_color: v }); } },
      { get: () => config.accent2_color || defaultConfig.accent2_color, set: v => { config.accent2_color = v; window.elementSdk.setConfig({ accent2_color: v }); } }
    ],
    borderables: [],
    fontEditable: {
      get: () => config.font_family || defaultConfig.font_family,
      set: v => { config.font_family = v; window.elementSdk.setConfig({ font_family: v }); }
    },
    fontSizeable: {
      get: () => config.font_size || defaultConfig.font_size,
      set: v => { config.font_size = v; window.elementSdk.setConfig({ font_size: v }); }
    }
  }),
  mapToEditPanelValues: (config) => new Map([
    ['app_title', config.app_title || defaultConfig.app_title],
    ['app_subtitle', config.app_subtitle || defaultConfig.app_subtitle],
    ['empty_message', config.empty_message || defaultConfig.empty_message]
  ])
});

// ──────────────── INIT ────────────────
(async () => {
  const r = await window.dataSdk.init(dataHandler);
  if (r.isError) {
    document.getElementById('loading-state').innerHTML = '<p class="text-sm opacity-50">Failed to load data.</p>';
    return;
  }

  // Add default habits only once
  if (!localStorage.getItem('hf_defaults_added_v2')) {
    for (const habit of DEFAULT_HABITS) {
      const result = await window.dataSdk.create({
        title: habit.title,
        category: habit.category,
        priority: habit.priority,
        due_date: '',
        completed: false,
        created_at: new Date().toISOString(),
        habit_type: 'default',
        last_completed: '',
        streak: 0
      });
      if (result.isError) break;
    }
    localStorage.setItem('hf_defaults_added_v2', '1');
  }
})();

lucide.createIcons();