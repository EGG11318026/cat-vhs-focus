import { storageService } from '../services/storageService.js';
import { audioEngine } from '../services/audioEngine.js';
import { VHS_MODES } from '../scene/createProps.js';
import { showToast } from './toast.js';

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatClock(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

const DRAWER_META = {
  tasks: { eyebrow: 'STUDY TASKS', title: '今日任務' },
  logs: { eyebrow: 'FOCUS JOURNAL', title: '專注紀錄' },
  stats: { eyebrow: 'LEARNING INSIGHTS', title: '學習數據' },
  sound: { eyebrow: 'AMBIENT MIXER', title: '白噪音控制台' },
  complete: { eyebrow: 'SESSION COMPLETE', title: '專注心得紀錄' },
};

/**
 * Editorial 雜誌風 UI 控制器
 * 管理：Hero 進站淡出、透明頂部導覽、底部懸浮膠囊、按需展開的毛玻璃浮層
 */
export function createDashboardUI(callbacks) {
  const {
    onSelectAndPlayVhs,
    onToggleTimer,
    onResetAndEject,
    onManualComplete,
    onBindTaskChange,
    onToggleDayNight,
    onLogsChanged,
  } = callbacks;

  // --- 頂部導覽與 Hero 元素 ---
  const heroOverlayEl = document.querySelector('#hero-overlay');
  const enterStudioBtn = document.querySelector('#btn-enter-studio');
  const brandHomeBtn = document.querySelector('#btn-brand-home');
  const themeToggleBtn = document.querySelector('#btn-toggle-theme');
  const navLinks = document.querySelectorAll('.nav-link');

  // --- 按需展開的毛玻璃浮層 ---
  const drawerEl = document.querySelector('#editorial-drawer');
  const drawerEyebrowEl = document.querySelector('#drawer-eyebrow');
  const drawerTitleEl = document.querySelector('#drawer-title');
  const closeDrawerBtn = document.querySelector('#btn-close-drawer');
  const drawerViews = document.querySelectorAll('.drawer-view');

  // --- 底部懸浮控制膠囊 ---
  const timerReadoutEl = document.querySelector('#timer-readout');
  const toggleBtnEl = document.querySelector('#btn-toggle-timer');
  const resetBtnEl = document.querySelector('#btn-reset-timer');
  const manualDoneBtnEl = document.querySelector('#btn-manual-complete');
  const tapeDots = document.querySelectorAll('.tape-dot');
  const whisperWrapEl = document.querySelector('#bound-task-whisper');
  const whisperTextEl = document.querySelector('#bound-task-whisper-text');
  const unbindWhisperBtn = document.querySelector('#btn-unbind-whisper');

  // --- 內部狀態 ---
  let currentDrawerView = null; // null | 'tasks' | 'logs' | 'stats' | 'sound' | 'complete'
  let boundTaskId = null;
  let editingTaskId = null;
  let taskFilter = 'all';
  let logSearchKeyword = '';
  let logTagFilter = '全部';
  let pendingCompleteMinutes = 25;
  let latestTimerState = {
    modeKey: 'focus25',
    remainingSec: VHS_MODES.focus25.durationSec,
    isRunning: false,
    isInserted: false,
  };

  // ==========================================================================
  // 1. Hero 進站畫面淡出與純淨 3D 切換
  // ==========================================================================
  function dismissHero() {
    if (heroOverlayEl && !heroOverlayEl.classList.contains('is-dismissed')) {
      heroOverlayEl.classList.add('is-dismissed');
    }
  }

  enterStudioBtn?.addEventListener('click', () => {
    dismissHero();
  });

  brandHomeBtn?.addEventListener('click', (e) => {
    e.preventDefault();
    closeDrawer();
  });

  themeToggleBtn?.addEventListener('click', () => {
    onToggleDayNight();
  });

  // ==========================================================================
  // 2. 頂部導覽與按需毛玻璃浮層開關
  // ==========================================================================
  function setActiveNav(navKey) {
    navLinks.forEach((link) => {
      const match = link.dataset.nav === navKey;
      link.classList.toggle('is-active', match);
      link.setAttribute('aria-selected', String(match));
    });
  }

  function openDrawer(viewName) {
    if (!DRAWER_META[viewName]) return;
    dismissHero();
    currentDrawerView = viewName;

    const meta = DRAWER_META[viewName];
    if (drawerEyebrowEl) drawerEyebrowEl.textContent = meta.eyebrow;
    if (drawerTitleEl) drawerTitleEl.textContent = meta.title;

    drawerViews.forEach((view) => {
      view.classList.toggle('is-active', view.dataset.view === viewName);
    });

    drawerEl.classList.add('is-open');
    drawerEl.setAttribute('aria-hidden', 'false');
    setActiveNav(viewName === 'complete' ? 'focus' : viewName);

    if (viewName === 'tasks') renderTasks();
    if (viewName === 'logs') renderLogs();
    if (viewName === 'stats') renderStats();
  }

  function closeDrawer() {
    currentDrawerView = null;
    drawerEl.classList.remove('is-open');
    drawerEl.setAttribute('aria-hidden', 'true');
    setActiveNav('focus');
  }

  navLinks.forEach((link) => {
    link.addEventListener('click', () => {
      const target = link.dataset.nav;
      if (target === 'focus') {
        dismissHero();
        closeDrawer();
        return;
      }
      if (currentDrawerView === target) {
        closeDrawer();
      } else {
        openDrawer(target);
      }
    });
  });

  closeDrawerBtn?.addEventListener('click', closeDrawer);

  // --- 點擊 3D 書本彈出的毛玻璃筆記回顧卡片 ---
  const bookNoteBackdropEl = document.querySelector('#book-note-backdrop');
  const bookNoteTagEl = document.querySelector('#book-note-tag');
  const bookNoteDurationEl = document.querySelector('#book-note-duration');
  const bookNoteDateEl = document.querySelector('#book-note-date');
  const bookNoteTitleEl = document.querySelector('#book-note-heading');
  const bookNoteContentEl = document.querySelector('#book-note-content');
  const bookNoteModeEl = document.querySelector('#book-note-mode');
  const closeBookNoteBtn = document.querySelector('#btn-close-book-note');
  const closeBookNoteFooterBtn = document.querySelector('#btn-close-book-note-footer');

  function openBookNoteCard(log) {
    if (!log || !bookNoteBackdropEl) return;
    dismissHero();
    const tag = log.tag || '讀書';
    if (bookNoteTagEl) {
      bookNoteTagEl.textContent = tag;
      bookNoteTagEl.className = `tag-label tag-${tag}`;
    }
    if (bookNoteDurationEl) bookNoteDurationEl.textContent = `${log.minutes || 25} min`;
    if (bookNoteDateEl) {
      bookNoteDateEl.textContent = `${log.date || ''}${log.time ? ` · ${log.time}` : ''}`;
    }
    if (bookNoteTitleEl) {
      bookNoteTitleEl.textContent = log.taskTitle || `${tag}專注筆記`;
    }
    if (bookNoteContentEl) {
      bookNoteContentEl.textContent = log.note || '完成了一段安靜的專注時光。';
    }
    if (bookNoteModeEl) {
      bookNoteModeEl.textContent = log.modeTitle || '閱讀紀錄';
    }

    bookNoteBackdropEl.classList.add('is-open');
    bookNoteBackdropEl.setAttribute('aria-hidden', 'false');
  }

  function closeBookNoteCard() {
    if (!bookNoteBackdropEl) return;
    bookNoteBackdropEl.classList.remove('is-open');
    bookNoteBackdropEl.setAttribute('aria-hidden', 'true');
  }

  closeBookNoteBtn?.addEventListener('click', closeBookNoteCard);
  closeBookNoteFooterBtn?.addEventListener('click', closeBookNoteCard);
  bookNoteBackdropEl?.addEventListener('click', (e) => {
    if (e.target === bookNoteBackdropEl) closeBookNoteCard();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (bookNoteBackdropEl?.classList.contains('is-open')) {
        closeBookNoteCard();
      } else if (currentDrawerView) {
        closeDrawer();
      }
    }
  });

  // ==========================================================================
  // 3. 底部懸浮膠囊（番茄鐘控制 + 3 顆錄影帶色點）
  // ==========================================================================
  tapeDots.forEach((dot) => {
    dot.addEventListener('click', () => {
      dismissHero();
      onSelectAndPlayVhs(dot.dataset.mode);
    });
  });

  toggleBtnEl?.addEventListener('click', () => {
    dismissHero();
    onToggleTimer();
  });

  resetBtnEl?.addEventListener('click', () => {
    dismissHero();
    onResetAndEject();
  });

  unbindWhisperBtn?.addEventListener('click', () => {
    setBoundTask(null);
    showToast('已解除任務綁定', 'info');
  });

  // 手動完成並寫下心得
  const completeFormEl = document.querySelector('#form-complete-log');
  const completeTagEl = document.querySelector('#complete-log-tag');
  const completeNoteEl = document.querySelector('#complete-log-note');
  const completeCancelEl = document.querySelector('#btn-cancel-complete-log');
  const completeErrEl = document.querySelector('#complete-log-error');
  const completeTitleEl = document.querySelector('#complete-log-title');

  let isStandaloneNoteMode = false;

  manualDoneBtnEl?.addEventListener('click', () => {
    isStandaloneNoteMode = false;
    const mode = VHS_MODES[latestTimerState.modeKey] || VHS_MODES.focus25;
    const elapsedMin = Math.max(
      1,
      Math.round((mode.durationSec - latestTimerState.remainingSec) / 60)
    );
    const suggestedMins =
      latestTimerState.remainingSec === mode.durationSec ? mode.minutes : elapsedMin;
    openCompleteLogDrawer({ minutes: suggestedMins });
  });

  // 「紀錄」分頁的快速新增讀書筆記按鈕（儲存後書架立即長出新書！）
  const newNoteBookBtn = document.querySelector('#btn-new-note-book');
  newNoteBookBtn?.addEventListener('click', () => {
    isStandaloneNoteMode = true;
    const mode = VHS_MODES[latestTimerState.modeKey] || VHS_MODES.focus25;
    openCompleteLogDrawer({ minutes: mode.minutes, standalone: true });
  });

  completeCancelEl?.addEventListener('click', () => {
    completeErrEl.textContent = '';
    completeNoteEl.classList.remove('is-invalid');
    closeDrawer();
  });

  completeFormEl?.addEventListener('submit', (e) => {
    e.preventDefault();
    completeErrEl.textContent = '';
    const note = completeNoteEl.value.trim();
    const tag = completeTagEl.value;

    if (!note) {
      completeErrEl.textContent = '請輸入一句簡短的專注心得筆記';
      completeNoteEl.classList.add('is-invalid');
      showToast('請填寫簡短心得筆記後再儲存', 'error');
      return;
    }

    completeNoteEl.classList.remove('is-invalid');
    const boundTask = getBoundTask();
    const mode = VHS_MODES[latestTimerState.modeKey] || VHS_MODES.focus25;

    const createdLog = storageService.addFocusLog({
      tag,
      modeTitle: isStandaloneNoteMode ? '書架閱讀筆記' : mode.title,
      minutes: pendingCompleteMinutes,
      taskTitle: boundTask ? boundTask.title : '',
      note,
    });

    if (boundTask) {
      storageService.updateTask(boundTask.id, {
        pomodorosDone: (boundTask.pomodorosDone || 0) + 1,
      });
    }

    completeNoteEl.value = '';
    if (!isStandaloneNoteMode) {
      onManualComplete();
    }
    renderAllDataViews();
    onLogsChanged?.(createdLog.id);
    closeDrawer();
    showToast(`📚 已紀錄「${tag}」筆記，書架上新長出一本精裝書！`, 'success', 3200);
  });

  function openCompleteLogDrawer({ minutes, standalone = false }) {
    pendingCompleteMinutes = Math.max(1, Math.round(minutes));
    const boundTask = getBoundTask();
    if (boundTask && ['讀書', '作業', '創作'].includes(boundTask.tag)) {
      completeTagEl.value = boundTask.tag;
    }
    if (completeTitleEl) {
      completeTitleEl.textContent = standalone
        ? '寫下一則新的閱讀或學習筆記，儲存後會在左牆書架長出一本新精裝書。'
        : `為這段 ${pendingCompleteMinutes} 分鐘的專注時光留下一句筆記（將同步收藏至左牆書架）。`;
    }
    openDrawer('complete');
    window.setTimeout(() => completeNoteEl?.focus(), 180);
  }

  function getBoundTask() {
    if (!boundTaskId) return null;
    const tasks = storageService.getTasks();
    const found = tasks.find((t) => t.id === boundTaskId);
    if (!found) {
      boundTaskId = null;
      return null;
    }
    return found;
  }

  function setBoundTask(taskId) {
    boundTaskId = taskId;
    const task = getBoundTask();
    renderBoundTaskWhisper();
    renderTasks();
    onBindTaskChange(task);
  }

  function renderBoundTaskWhisper() {
    const task = getBoundTask();
    if (!whisperWrapEl || !whisperTextEl) return;
    if (!task) {
      whisperWrapEl.hidden = true;
      whisperTextEl.textContent = '';
      return;
    }
    whisperTextEl.textContent = task.title;
    whisperWrapEl.hidden = false;
  }

  // ==========================================================================
  // 4. 待辦任務清單（CRUD + 綁定番茄鐘）
  // ==========================================================================
  const addTaskForm = document.querySelector('#form-add-task');
  const newTaskTitleInput = document.querySelector('#input-task-title');
  const newTaskTagSelect = document.querySelector('#select-task-tag');
  const addTaskErrEl = document.querySelector('#task-form-error');
  const taskListEl = document.querySelector('#task-list');
  const taskFilterBtns = document.querySelectorAll('.task-filter-btn');

  addTaskForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    addTaskErrEl.textContent = '';
    const title = newTaskTitleInput.value.trim();
    const tag = newTaskTagSelect.value;

    if (!title) {
      addTaskErrEl.textContent = '請輸入今日讀書任務內容';
      newTaskTitleInput.classList.add('is-invalid');
      showToast('任務名稱為必填欄位', 'error');
      return;
    }

    newTaskTitleInput.classList.remove('is-invalid');
    storageService.addTask({ title, tag });
    newTaskTitleInput.value = '';
    renderAllDataViews();
    showToast(`已新增任務：「${title}」`, 'success');
  });

  taskFilterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      taskFilter = btn.dataset.taskFilter;
      taskFilterBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
      renderTasks();
    });
  });

  function renderTasks() {
    if (!taskListEl) return;
    const allTasks = storageService.getTasks();
    const filtered = allTasks.filter((t) => {
      if (taskFilter === 'active') return !t.completed;
      if (taskFilter === 'done') return t.completed;
      return true;
    });

    if (filtered.length === 0) {
      taskListEl.innerHTML = `<li class="empty-state">此刻一片寧靜，新增一個想專注的目標吧。</li>`;
      return;
    }

    taskListEl.innerHTML = filtered
      .map((task) => {
        const isBound = task.id === boundTaskId;
        const isEditing = task.id === editingTaskId;

        if (isEditing) {
          return `
            <li class="task-row is-editing" data-task-id="${escapeHtml(task.id)}">
              <div class="inline-field-row">
                <input type="text" class="line-input edit-title-input" value="${escapeHtml(task.title)}" maxlength="60" />
                <select class="line-select edit-tag-select">
                  <option value="讀書" ${task.tag === '讀書' ? 'selected' : ''}>讀書</option>
                  <option value="作業" ${task.tag === '作業' ? 'selected' : ''}>作業</option>
                  <option value="創作" ${task.tag === '創作' ? 'selected' : ''}>創作</option>
                </select>
              </div>
              <div class="task-edit-actions">
                <button type="button" class="editorial-btn btn-cancel-edit">取消</button>
                <button type="button" class="editorial-btn primary btn-save-edit">儲存</button>
              </div>
            </li>
          `;
        }

        return `
          <li class="task-row ${task.completed ? 'is-done' : ''}" data-task-id="${escapeHtml(task.id)}">
            <label class="task-check-wrap">
              <input type="checkbox" class="task-checkbox" ${task.completed ? 'checked' : ''} />
              <span class="task-title-text">${escapeHtml(task.title)}</span>
            </label>
            <div class="task-meta-bar">
              <div class="task-meta-left">
                <span class="tag-label tag-${escapeHtml(task.tag)}">${escapeHtml(task.tag)}</span>
                ${task.pomodorosDone ? `<span class="pomo-note">${task.pomodorosDone} 輪</span>` : ''}
                ${isBound ? `<span class="bound-indicator">● 進行中</span>` : ''}
              </div>
              <div class="task-meta-right">
                <button type="button" class="subtle-action-btn btn-bind-task ${isBound ? 'is-active' : ''}">
                  ${isBound ? '已綁定' : '綁定專注'}
                </button>
                <button type="button" class="subtle-action-btn btn-edit-task" title="編輯">編輯</button>
                <button type="button" class="subtle-action-btn danger btn-delete-task" title="刪除">刪除</button>
              </div>
            </div>
          </li>
        `;
      })
      .join('');

    taskListEl.querySelectorAll('.task-row').forEach((row) => {
      const id = row.dataset.taskId;

      row.querySelector('.task-checkbox')?.addEventListener('change', (e) => {
        const completed = e.target.checked;
        storageService.updateTask(id, { completed });
        renderAllDataViews();
        showToast(completed ? '任務已完成' : '已重新開啟任務', completed ? 'success' : 'info');
      });

      row.querySelector('.btn-bind-task')?.addEventListener('click', () => {
        if (boundTaskId === id) {
          setBoundTask(null);
          showToast('已解除任務綁定', 'info');
        } else {
          setBoundTask(id);
          const task = storageService.getTasks().find((t) => t.id === id);
          closeDrawer();
          showToast(`已綁定「${task?.title || ''}」，點擊錄影帶即可開始`, 'success');
        }
      });

      row.querySelector('.btn-edit-task')?.addEventListener('click', () => {
        editingTaskId = id;
        renderTasks();
      });

      row.querySelector('.btn-cancel-edit')?.addEventListener('click', () => {
        editingTaskId = null;
        renderTasks();
      });

      row.querySelector('.btn-save-edit')?.addEventListener('click', () => {
        const titleInput = row.querySelector('.edit-title-input');
        const tagSelect = row.querySelector('.edit-tag-select');
        const nextTitle = titleInput.value.trim();
        if (!nextTitle) {
          titleInput.classList.add('is-invalid');
          showToast('任務內容不能為空', 'error');
          return;
        }
        storageService.updateTask(id, { title: nextTitle, tag: tagSelect.value });
        editingTaskId = null;
        renderAllDataViews();
        if (boundTaskId === id) onBindTaskChange(getBoundTask());
        showToast('任務已更新', 'success');
      });

      row.querySelector('.btn-delete-task')?.addEventListener('click', () => {
        storageService.deleteTask(id);
        if (boundTaskId === id) setBoundTask(null);
        renderAllDataViews();
        showToast('已刪除任務', 'info');
      });
    });
  }

  // ==========================================================================
  // 5. 專注紀錄與搜尋篩選
  // ==========================================================================
  const logSearchInput = document.querySelector('#input-log-search');
  const logFilterChips = document.querySelectorAll('.log-tag-chip');
  const logListEl = document.querySelector('#focus-log-list');

  logSearchInput?.addEventListener('input', (e) => {
    logSearchKeyword = e.target.value.trim().toLowerCase();
    renderLogs();
  });

  logFilterChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      logTagFilter = chip.dataset.logTag;
      logFilterChips.forEach((c) => c.classList.toggle('is-active', c === chip));
      renderLogs();
    });
  });

  function renderLogs() {
    if (!logListEl) return;
    const logs = storageService.getFocusLogs();
    const filtered = logs.filter((log) => {
      const matchTag = logTagFilter === '全部' || log.tag === logTagFilter;
      if (!matchTag) return false;
      if (!logSearchKeyword) return true;
      const haystack = `${log.date} ${log.tag} ${log.taskTitle} ${log.note} ${log.modeTitle}`.toLowerCase();
      return haystack.includes(logSearchKeyword);
    });

    if (filtered.length === 0) {
      logListEl.innerHTML = `<li class="empty-state">目前沒有符合條件的專注紀錄。</li>`;
      return;
    }

    logListEl.innerHTML = filtered
      .map(
        (log) => `
        <li class="log-row" data-log-id="${escapeHtml(log.id)}">
          <div class="log-head-row">
            <div class="task-meta-left">
              <span class="tag-label tag-${escapeHtml(log.tag)}">${escapeHtml(log.tag)}</span>
              <span class="log-mins-badge">${escapeHtml(log.minutes)} min</span>
            </div>
            <div class="task-meta-right">
              <span class="log-time-meta">${escapeHtml(log.date)} ${escapeHtml(log.time || '')}</span>
              <button type="button" class="subtle-action-btn danger btn-delete-log" title="刪除紀錄">刪除</button>
            </div>
          </div>
          ${log.taskTitle ? `<div class="log-task-ref">${escapeHtml(log.taskTitle)}</div>` : ''}
          <p class="log-note-text">${escapeHtml(log.note)}</p>
        </li>
      `
      )
      .join('');

    logListEl.querySelectorAll('.btn-delete-log').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.closest('.log-row').dataset.logId;
        storageService.deleteFocusLog(id);
        renderAllDataViews();
        onLogsChanged?.(null);
        showToast('已刪除該筆專注紀錄並同步更新書架', 'info');
      });
    });
  }

  // ==========================================================================
  // 6. 學習數據儀表板
  // ==========================================================================
  const statTodayEl = document.querySelector('#stat-today-mins');
  const statTodayBarEl = document.querySelector('#stat-today-bar');
  const statTodaySubEl = document.querySelector('#stat-today-sub');
  const statTasksEl = document.querySelector('#stat-tasks-done');
  const statTasksBarEl = document.querySelector('#stat-tasks-bar');
  const statStreakEl = document.querySelector('#stat-streak-days');
  const chart7DaysEl = document.querySelector('#chart-7days');
  const recentLogsEl = document.querySelector('#stats-recent-logs');

  function renderStats() {
    const stats = storageService.getStats();
    const goalPct = Math.min(100, Math.round((stats.todayMinutes / stats.dailyGoalMinutes) * 100));
    const taskPct =
      stats.totalTasksCount > 0
        ? Math.round((stats.completedTasksCount / stats.totalTasksCount) * 100)
        : 0;

    if (statTodayEl) statTodayEl.textContent = String(stats.todayMinutes);
    if (statTodayBarEl) statTodayBarEl.style.width = `${goalPct}%`;
    if (statTodaySubEl) {
      statTodaySubEl.textContent = `目標 ${stats.dailyGoalMinutes} 分・${goalPct}%`;
    }
    if (statTasksEl) {
      statTasksEl.textContent = `${stats.completedTasksCount} / ${stats.totalTasksCount}`;
    }
    if (statTasksBarEl) statTasksBarEl.style.width = `${taskPct}%`;
    if (statStreakEl) statStreakEl.textContent = `${stats.streakDays} 天`;

    if (chart7DaysEl) {
      const maxMin = Math.max(45, ...stats.last7Days.map((d) => d.minutes));
      chart7DaysEl.innerHTML = stats.last7Days
        .map((day) => {
          const heightPct = day.minutes > 0 ? Math.max(12, Math.round((day.minutes / maxMin) * 100)) : 5;
          return `
            <div class="bar-col ${day.isToday ? 'is-today' : ''}" title="${day.date}：${day.minutes} 分鐘">
              <span class="bar-val">${day.minutes > 0 ? day.minutes : ''}</span>
              <div class="bar-track">
                <div class="bar-fill" style="height: ${heightPct}%"></div>
              </div>
              <span class="bar-label">${day.isToday ? '今' : day.label}</span>
            </div>
          `;
        })
        .join('');
    }

    if (recentLogsEl) {
      if (stats.recentLogs.length === 0) {
        recentLogsEl.innerHTML = `<li class="empty-state">尚未留下專注足跡。</li>`;
      } else {
        recentLogsEl.innerHTML = stats.recentLogs
          .map(
            (log) => `
            <li class="recent-log-row">
              <span class="tag-label tag-${escapeHtml(log.tag)}">${escapeHtml(log.tag)}</span>
              <span class="recent-note">${escapeHtml(log.taskTitle || log.note)}</span>
              <span class="recent-mins">${log.minutes}m</span>
            </li>
          `
          )
          .join('');
      }
    }
  }

  // ==========================================================================
  // 7. 白噪音音量控制台
  // ==========================================================================
  const soundToggles = document.querySelectorAll('.sound-toggle-input');
  const soundSliders = document.querySelectorAll('.sound-volume-slider');
  const stopAllSoundBtn = document.querySelector('#btn-stop-all-sound');

  const soundLabels = {
    rain: '窗外下雨聲',
    tv: '電視白噪音',
    cafe: '咖啡廳環境音',
  };

  soundToggles.forEach((checkbox) => {
    checkbox.addEventListener('change', (e) => {
      const channel = checkbox.dataset.soundChannel;
      const isOn = audioEngine.toggleAmbient(channel, e.target.checked);
      showToast(`${soundLabels[channel] || channel}已${isOn ? '開啟' : '關閉'}`, 'info', 2000);
    });
  });

  soundSliders.forEach((slider) => {
    slider.addEventListener('input', (e) => {
      const channel = slider.dataset.soundChannel;
      const pct = Number(e.target.value);
      audioEngine.setAmbientVolume(channel, pct / 100);
      const valEl = slider.closest('.sound-row')?.querySelector('.sound-pct');
      if (valEl) valEl.textContent = `${pct}%`;
    });
  });

  stopAllSoundBtn?.addEventListener('click', () => {
    audioEngine.stopAllAmbient();
    soundToggles.forEach((cb) => {
      cb.checked = false;
    });
    showToast('已靜音所有環境音', 'info', 2000);
  });

  // ==========================================================================
  // 對外同步方法
  // ==========================================================================
  function updateTimerDisplay(state) {
    latestTimerState = { ...state };
    if (timerReadoutEl) timerReadoutEl.textContent = formatClock(state.remainingSec);
    if (toggleBtnEl) {
      toggleBtnEl.classList.toggle('is-running', Boolean(state.isRunning));
    }
    tapeDots.forEach((dot) => {
      dot.classList.toggle('is-active', dot.dataset.mode === state.modeKey);
    });
  }

  function updateThemeDisplay(isNight) {
    document.documentElement.setAttribute('data-theme', isNight ? 'dark' : 'light');
    if (themeToggleBtn) {
      themeToggleBtn.setAttribute('aria-label', isNight ? '切換為白天模式' : '切換為夜晚模式');
    }
  }

  function renderAllDataViews() {
    renderBoundTaskWhisper();
    renderTasks();
    renderLogs();
    renderStats();
  }

  renderAllDataViews();

  return {
    updateTimerDisplay,
    updateThemeDisplay,
    openCompleteLogDrawer,
    openBookNoteCard,
    closeBookNoteCard,
    getBoundTask,
    renderAllDataViews,
    dismissHero,
    closeDrawer,
  };
}
