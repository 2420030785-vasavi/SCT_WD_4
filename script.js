const PALETTE = ['#FF3CAC','#FFB3E6','#FFE600','#C084FC','#A855F7','#F472B6','#E879F9','#FCD34D'];

let lists = [];
let tasks = [];
let currentView   = 'all';
let currentFilter = 'all';
let sortModes     = ['date','priority','alpha','added'];
let sortLabels    = ['Date','Priority','A–Z','Added'];
let sortIdx       = 0;
let editingId     = null;
let newListColor  = PALETTE[2];

function uid() { return Math.random().toString(36).slice(2, 10); }

function isOverdue(dateStr) {
  if (!dateStr) return false;
  return new Date(dateStr) < new Date();
}

function fmtDate(dateStr) {
  if (!dateStr) return '';
  const d   = new Date(dateStr);
  const now = new Date();
  const tom = new Date(now); tom.setDate(tom.getDate() + 1);
  const timePart = d.getHours() ? ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
  if (d.toDateString() === now.toDateString()) return 'Today' + timePart;
  if (d.toDateString() === tom.toDateString()) return 'Tomorrow' + timePart;
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + timePart;
}

function getList(id) {
  return lists.find(l => l.id === id) || { name: 'Inbox', color: '#FFE600' };
}

function esc(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function countFor(view) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayEnd   = new Date(todayStart.getTime() + 86400000);
  return tasks.filter(t => {
    if (view === 'all')       return !t.done;
    if (view === 'today')     return !t.done && t.date && new Date(t.date) >= todayStart && new Date(t.date) < todayEnd;
    if (view === 'upcoming')  return !t.done && t.date && new Date(t.date) >= todayEnd;
    if (view === 'completed') return t.done;
    if (view.startsWith('list-')) return !t.done && t.listId === view.slice(5);
    return false;
  }).length;
}

function getVisibleTasks() {
  const now        = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayEnd   = new Date(todayStart.getTime() + 86400000);

  let result = tasks.filter(t => {
    if (currentFilter === 'active' && t.done)  return false;
    if (currentFilter === 'done'   && !t.done) return false;
    if (currentView === 'completed')        return t.done;
    if (currentView === 'today')            return t.date && new Date(t.date) >= todayStart && new Date(t.date) < todayEnd;
    if (currentView === 'upcoming')         return t.date && new Date(t.date) >= todayEnd;
    if (currentView.startsWith('list-'))    return t.listId === currentView.slice(5);
    return true;
  });

  const sortMode = sortModes[sortIdx];
  result.sort((a, b) => {
    if (sortMode === 'date') {
      const ad = a.date ? new Date(a.date) : new Date(9e15);
      const bd = b.date ? new Date(b.date) : new Date(9e15);
      return ad - bd;
    }
    if (sortMode === 'priority') {
      const p = { high: 0, medium: 1, low: 2, none: 3 };
      return p[a.priority] - p[b.priority];
    }
    if (sortMode === 'alpha') return a.title.localeCompare(b.title);
    return b.created - a.created;
  });

  return result;
}

function render() {
  renderCounts();
  renderListNav();
  renderStats();
  renderTasks();
  populateListSelects();
}

function renderCounts() {
  document.getElementById('cnt-all').textContent       = countFor('all');
  document.getElementById('cnt-today').textContent     = countFor('today');
  document.getElementById('cnt-upcoming').textContent  = countFor('upcoming');
  document.getElementById('cnt-completed').textContent = countFor('completed');
}

function renderStats() {
  const total = tasks.length;
  const done  = tasks.filter(t => t.done).length;
  document.querySelector('#stat-total .stat-num').textContent = total;
  document.querySelector('#stat-done .stat-num').textContent  = done;
  document.querySelector('#stat-pct .stat-num').textContent   = total ? Math.round(done / total * 100) + '%' : '0%';
}

function renderListNav() {
  const nav = document.getElementById('listNav');
  nav.innerHTML = '';
  lists.forEach(l => {
    const count = countFor('list-' + l.id);
    const btn   = document.createElement('button');
    btn.className = 'list-nav-item' + (currentView === 'list-' + l.id ? ' active' : '');
    btn.innerHTML = `
      <span class="list-dot" style="background:${l.color}"></span>
      ${esc(l.name)}
      <span class="list-nav-count">${count}</span>`;
    btn.addEventListener('click', () => setView('list-' + l.id, l.name));
    nav.appendChild(btn);
  });
}

function renderTasks() {
  const list    = document.getElementById('taskList');
  const visible = getVisibleTasks();

  if (!visible.length) {
    const msg = currentView === 'completed'
      ? 'No completed tasks yet — check off a task to see it here'
      : 'No tasks yet — type above to add your first one';
    list.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-${currentView === 'completed' ? 'circle-check' : 'list-check'}"></i>
        <p>${msg}</p>
      </div>`;
    return;
  }

  list.innerHTML = '';
  visible.forEach(task => {
    const listMeta = getList(task.listId);
    const ov       = isOverdue(task.date) && !task.done;
    const showList = !currentView.startsWith('list-');

    const card = document.createElement('div');
    card.className = 'task-card' + (task.done ? ' done' : '') + (ov ? ' overdue' : '');
    card.setAttribute('data-priority', task.priority);
    card.setAttribute('role', 'listitem');

    const priChip = task.priority !== 'none'
      ? `<span class="chip chip-${task.priority}">${task.priority}</span>`
      : '';
    const dateChip = task.date
      ? `<span class="chip chip-date ${ov ? 'overdue' : ''}">
           <i class="fa-regular fa-clock"></i> ${fmtDate(task.date)}
         </span>`
      : '';
    const listChip = (showList && task.listId && listMeta.name)
      ? `<span class="chip chip-list" style="border-left:2px solid ${listMeta.color}">${esc(listMeta.name)}</span>`
      : '';

    card.innerHTML = `
      <button class="task-check ${task.done ? 'checked' : ''}"
              data-id="${task.id}"
              aria-label="${task.done ? 'Mark incomplete' : 'Mark complete'}">
        <i class="fa-solid fa-check"></i>
      </button>
      <div class="task-body">
        <div class="task-title">${esc(task.title)}</div>
        ${task.desc ? `<div class="task-desc">${esc(task.desc)}</div>` : ''}
        <div class="task-chips">${priChip}${dateChip}${listChip}</div>
      </div>
      <div class="task-actions">
        <button class="act-btn" data-edit="${task.id}" aria-label="Edit task">
          <i class="fa-solid fa-pen"></i>
        </button>
        <button class="act-btn danger" data-del="${task.id}" aria-label="Delete task">
          <i class="fa-solid fa-trash"></i>
        </button>
      </div>`;

    list.appendChild(card);
  });
}

function populateListSelects() {
  ['eList'].forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = '<option value="">No list</option>';
    lists.forEach(l => {
      const o = document.createElement('option');
      o.value       = l.id;
      o.textContent = l.name;
      sel.appendChild(o);
    });
    if (cur) sel.value = cur;
  });
}

function setView(view, label) {
  currentView = view;
  const labels = { all: 'To Do List', today: 'Today', upcoming: 'Upcoming', completed: 'Completed' };
  document.getElementById('topbarTitle').textContent = label || labels[view] || view;

  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const el = document.querySelector(`[data-view="${view}"]`);
  if (el) el.classList.add('active');

  const dateInput = document.getElementById('taskDate');
  if (view === 'today') {
    const now = new Date(); now.setSeconds(0, 0);
    dateInput.value = now.toISOString().slice(0, 16);
  } else if (view === 'upcoming') {
    const tom = new Date(); tom.setDate(tom.getDate() + 1); tom.setHours(9, 0, 0, 0);
    dateInput.value = tom.toISOString().slice(0, 16);
  } else {
    dateInput.value = '';
  }

  if (view === 'today' || view === 'upcoming') {
    document.getElementById('addMeta').style.display = 'flex';
  }

  const addSection = document.querySelector('.add-section');
  addSection.style.display = (view === 'completed') ? 'none' : '';

  document.getElementById('sidebar').classList.remove('open');

  render();
}

function setFilter(filter) {
  currentFilter = filter;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  document.querySelector(`[data-filter="${filter}"]`).classList.add('active');
  render();
}

function cycleSort() {
  sortIdx = (sortIdx + 1) % sortModes.length;
  document.getElementById('sortLabel').textContent = sortLabels[sortIdx];
  render();
}

function addTask() {
  const input = document.getElementById('taskInput');
  const title = input.value.trim();
  if (!title) { input.focus(); return; }

  let dateVal = document.getElementById('taskDate').value;
  const pri   = document.getElementById('taskPri').value;

  if (!dateVal) {
    if (currentView === 'today') {
      const now = new Date(); now.setSeconds(0, 0);
      dateVal = now.toISOString().slice(0, 16);
    } else if (currentView === 'upcoming') {
      const tom = new Date(); tom.setDate(tom.getDate() + 1); tom.setHours(9, 0, 0, 0);
      dateVal = tom.toISOString().slice(0, 16);
    }
  }

  tasks.unshift({
    id: uid(), title, desc: '', priority: pri,
    date: dateVal, listId: '', done: false, created: Date.now()
  });

  input.value = '';
  document.getElementById('taskDate').value = '';
  document.getElementById('taskPri').value  = 'none';
  input.focus();
  render();
}

function toggleTask(id) {
  const t = tasks.find(t => t.id === id);
  if (t) t.done = !t.done;
  render();
}

function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  render();
}

function openEditModal(id) {
  editingId = id;
  const t   = tasks.find(t => t.id === id);
  if (!t) return;
  document.getElementById('eTitle').value = t.title;
  document.getElementById('eDesc').value  = t.desc || '';
  document.getElementById('eDate').value  = t.date || '';
  document.getElementById('ePri').value   = t.priority;
  populateListSelects();
  document.getElementById('eList').value  = t.listId;
  document.getElementById('editBackdrop').classList.add('open');
  document.getElementById('eTitle').focus();
}

function closeEditModal() {
  document.getElementById('editBackdrop').classList.remove('open');
  editingId = null;
}

function saveEdit() {
  const t = tasks.find(t => t.id === editingId);
  if (!t) return;
  const title = document.getElementById('eTitle').value.trim();
  if (!title) return;
  t.title    = title;
  t.desc     = document.getElementById('eDesc').value;
  t.date     = document.getElementById('eDate').value;
  t.priority = document.getElementById('ePri').value;
  t.listId   = document.getElementById('eList').value;
  closeEditModal();
  render();
}

function openNewListModal() {
  newListColor = PALETTE[2];
  document.getElementById('nlName').value = '';
  buildColorPicker();
  document.getElementById('newListBackdrop').classList.add('open');
  setTimeout(() => document.getElementById('nlName').focus(), 80);
}

function closeNewListModal() {
  document.getElementById('newListBackdrop').classList.remove('open');
}

function buildColorPicker() {
  const cp = document.getElementById('colorPicker');
  cp.innerHTML = '';
  PALETTE.forEach(c => {
    const dot = document.createElement('div');
    dot.className = 'color-dot' + (c === newListColor ? ' selected' : '');
    dot.style.background = c;
    dot.addEventListener('click', () => {
      newListColor = c;
      document.querySelectorAll('.color-dot').forEach(d => d.classList.remove('selected'));
      dot.classList.add('selected');
    });
    cp.appendChild(dot);
  });
}

function saveNewList() {
  const name = document.getElementById('nlName').value.trim();
  if (!name) return;
  lists.push({ id: 'list-' + uid(), name, color: newListColor });
  closeNewListModal();
  render();
}

// ── EVENT LISTENERS ──

document.getElementById('taskList').addEventListener('click', e => {
  const checkBtn = e.target.closest('[data-id]');
  const editBtn  = e.target.closest('[data-edit]');
  const delBtn   = e.target.closest('[data-del]');
  if (checkBtn) toggleTask(checkBtn.dataset.id);
  if (editBtn)  openEditModal(editBtn.dataset.edit);
  if (delBtn)   deleteTask(delBtn.dataset.del);
});

document.querySelectorAll('.filter-btn').forEach(btn => {
  btn.addEventListener('click', () => setFilter(btn.dataset.filter));
});

document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => setView(btn.dataset.view));
});

document.getElementById('sortBtn').addEventListener('click', cycleSort);
document.getElementById('addSubmit').addEventListener('click', addTask);

document.getElementById('taskInput').addEventListener('keydown', e => {
  if (e.key === 'Enter') addTask();
});

document.getElementById('taskInput').addEventListener('input', () => {
  document.getElementById('addMeta').style.display = 'flex';
});

document.getElementById('editClose').addEventListener('click', closeEditModal);
document.getElementById('editCancel').addEventListener('click', closeEditModal);
document.getElementById('editSave').addEventListener('click', saveEdit);
document.getElementById('editBackdrop').addEventListener('click', e => {
  if (e.target === document.getElementById('editBackdrop')) closeEditModal();
});
document.getElementById('eTitle').addEventListener('keydown', e => {
  if (e.key === 'Enter') saveEdit();
});

document.getElementById('openNewList').addEventListener('click', openNewListModal);
document.getElementById('newListClose').addEventListener('click', closeNewListModal);
document.getElementById('nlCancel').addEventListener('click', closeNewListModal);
document.getElementById('nlSave').addEventListener('click', saveNewList);
document.getElementById('newListBackdrop').addEventListener('click', e => {
  if (e.target === document.getElementById('newListBackdrop')) closeNewListModal();
});
document.getElementById('nlName').addEventListener('keydown', e => {
  if (e.key === 'Enter') saveNewList();
});

document.getElementById('hamburger').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeEditModal();
    closeNewListModal();
    document.getElementById('sidebar').classList.remove('open');
  }
});

// ── INIT ──
populateListSelects();
render();