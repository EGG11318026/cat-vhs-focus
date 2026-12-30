/**
 * ============================================================================
 * 資料儲存服務（目前使用 localStorage，已預留 Firebase Firestore 替換介面）
 * ============================================================================
 * 【日後串接 Firebase Firestore 替換指南】
 * 1. 安裝套件：npm install firebase
 * 2. 建立 src/services/firebase.js 初始化 app、auth、db (getFirestore)
 * 3. 將下方 getTasks / addTask / updateTask / deleteTask / getFocusLogs / addFocusLog
 *    內部的 localStorage 讀寫，替換為 Firestore SDK：
 *    - getDocs / onSnapshot(collection(db, 'users', uid, 'tasks'))
 *    - addDoc(collection(db, 'users', uid, 'tasks'), payload)
 *    - updateDoc(doc(db, 'users', uid, 'tasks', id), updates)
 *    - deleteDoc(doc(db, 'users', uid, 'tasks', id))
 *    - addDoc(collection(db, 'users', uid, 'focusLogs'), logEntry)
 * ============================================================================
 */

const STORAGE_KEYS = {
  TASKS: 'cat_vhs_tasks_v1',
  LOGS: 'cat_vhs_focus_logs_v1',
  SETTINGS: 'cat_vhs_settings_v1',
};

function createId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function getLocalDateString(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDaysAgoDateString(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return getLocalDateString(d);
}

/**
 * 初次開啟時的預設示範資料（讓儀表板與清單一打開就能體驗）
 */
function seedInitialDataIfNeeded() {
  if (!localStorage.getItem(STORAGE_KEYS.TASKS)) {
    const starterTasks = [
      {
        id: createId('task'),
        title: '複習微積分第三章重點與習題',
        tag: '讀書',
        completed: false,
        pomodorosDone: 1,
        createdAt: new Date().toISOString(),
      },
      {
        id: createId('task'),
        title: '整理期末專題簡報大綱',
        tag: '作業',
        completed: false,
        pomodorosDone: 0,
        createdAt: new Date().toISOString(),
      },
      {
        id: createId('task'),
        title: '練習英文聽力 Podcast 15 分鐘',
        tag: '讀書',
        completed: true,
        pomodorosDone: 1,
        createdAt: new Date().toISOString(),
      },
    ];
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(starterTasks));
  }

  if (!localStorage.getItem(STORAGE_KEYS.LOGS)) {
    const starterLogs = [
      {
        id: createId('log'),
        date: getLocalDateString(),
        time: '09:10',
        tag: '讀書',
        modeTitle: '25 分鐘專注',
        minutes: 25,
        taskTitle: '複習微積分第三章重點與習題',
        note: '先完成極限與連續性的基礎題，搭配雨聲很專心！',
        createdAt: new Date().toISOString(),
      },
      {
        id: createId('log'),
        date: getDaysAgoDateString(1),
        time: '20:30',
        tag: '作業',
        modeTitle: '45 分鐘衝刺',
        minutes: 45,
        taskTitle: '撰寫課程閱讀心得報告',
        note: '一口氣把初稿寫完，晚上開檯燈的氣氛超棒。',
        createdAt: new Date(Date.now() - 86400000).toISOString(),
      },
      {
        id: createId('log'),
        date: getDaysAgoDateString(2),
        time: '15:20',
        tag: '創作',
        modeTitle: '25 分鐘專注',
        minutes: 25,
        taskTitle: '繪製小角落風格草圖',
        note: '完成線稿與配色測試。',
        createdAt: new Date(Date.now() - 2 * 86400000).toISOString(),
      },
    ];
    localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(starterLogs));
  }

  if (!localStorage.getItem(STORAGE_KEYS.SETTINGS)) {
    localStorage.setItem(
      STORAGE_KEYS.SETTINGS,
      JSON.stringify({
        theme: 'light',
        dailyGoalMinutes: 120,
      })
    );
  }
}

seedInitialDataIfNeeded();

function safeReadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export const storageService = {
  // --------------------------------------------------------------------------
  // 待辦任務 CRUD（預留 Firestore collection: users/{uid}/tasks）
  // --------------------------------------------------------------------------
  getTasks() {
    // [Firebase Firestore 預留] 改為從 Firestore 讀取使用者任務集合
    return safeReadJson(STORAGE_KEYS.TASKS, []);
  },

  saveTasks(tasks) {
    localStorage.setItem(STORAGE_KEYS.TASKS, JSON.stringify(tasks));
  },

  addTask({ title, tag = '讀書' }) {
    const tasks = this.getTasks();
    const newTask = {
      id: createId('task'),
      title: title.trim(),
      tag,
      completed: false,
      pomodorosDone: 0,
      createdAt: new Date().toISOString(),
    };
    const next = [newTask, ...tasks];
    this.saveTasks(next);
    // [Firebase Firestore 預留] await addDoc(collection(db, 'users', uid, 'tasks'), newTask);
    return newTask;
  },

  updateTask(id, updates) {
    const tasks = this.getTasks();
    let updatedItem = null;
    const next = tasks.map((task) => {
      if (task.id !== id) return task;
      updatedItem = { ...task, ...updates };
      return updatedItem;
    });
    this.saveTasks(next);
    // [Firebase Firestore 預留] await updateDoc(doc(db, 'users', uid, 'tasks', id), updates);
    return updatedItem;
  },

  deleteTask(id) {
    const tasks = this.getTasks();
    const next = tasks.filter((task) => task.id !== id);
    this.saveTasks(next);
    // [Firebase Firestore 預留] await deleteDoc(doc(db, 'users', uid, 'tasks', id));
    return next;
  },

  // --------------------------------------------------------------------------
  // 專注紀錄 CRUD（預留 Firestore collection: users/{uid}/focusLogs）
  // --------------------------------------------------------------------------
  getFocusLogs() {
    // [Firebase Firestore 預留] 改為從 Firestore 讀取 focusLogs 並依 createdAt 降冪排序
    return safeReadJson(STORAGE_KEYS.LOGS, []);
  },

  addFocusLog({ tag = '讀書', modeTitle = '25 分鐘專注', minutes = 25, taskTitle = '', note = '' }) {
    const logs = this.getFocusLogs();
    const now = new Date();
    const entry = {
      id: createId('log'),
      date: getLocalDateString(now),
      time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      tag,
      modeTitle,
      minutes: Math.max(1, Math.round(minutes)),
      taskTitle: taskTitle.trim(),
      note: note.trim() || '完成一次專注時段！',
      createdAt: now.toISOString(),
    };
    const next = [entry, ...logs];
    localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(next));
    // [Firebase Firestore 預留] await addDoc(collection(db, 'users', uid, 'focusLogs'), entry);
    return entry;
  },

  deleteFocusLog(id) {
    const logs = this.getFocusLogs();
    const next = logs.filter((log) => log.id !== id);
    localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(next));
    // [Firebase Firestore 預留] await deleteDoc(doc(db, 'users', uid, 'focusLogs', id));
    return next;
  },

  // --------------------------------------------------------------------------
  // 偏好設定（預留 Firestore doc: users/{uid}/profile/settings）
  // --------------------------------------------------------------------------
  getSettings() {
    return safeReadJson(STORAGE_KEYS.SETTINGS, {
      theme: 'light',
      dailyGoalMinutes: 120,
    });
  },

  updateSettings(partial) {
    const current = this.getSettings();
    const next = { ...current, ...partial };
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next));
    return next;
  },

  // --------------------------------------------------------------------------
  // 統計數據計算（今日分鐘數、已完成任務數、連續專注天數、近 7 天分佈）
  // --------------------------------------------------------------------------
  getStats() {
    const tasks = this.getTasks();
    const logs = this.getFocusLogs();
    const settings = this.getSettings();
    const todayStr = getLocalDateString();

    const todayMinutes = logs
      .filter((log) => log.date === todayStr)
      .reduce((sum, log) => sum + (Number(log.minutes) || 0), 0);

    const completedTasksCount = tasks.filter((t) => t.completed).length;
    const totalTasksCount = tasks.length;

    // 計算連續專注天數（若今天有紀錄從今天起算，否則從昨天起算看是否仍維持連續）
    const activeDates = new Set(logs.map((l) => l.date));
    let streakDays = 0;
    let checkDate = new Date();
    if (!activeDates.has(getLocalDateString(checkDate))) {
      checkDate.setDate(checkDate.getDate() - 1);
    }
    while (activeDates.has(getLocalDateString(checkDate))) {
      streakDays += 1;
      checkDate.setDate(checkDate.getDate() - 1);
    }

    // 近 7 天每日專注分鐘數（由遠到近）
    const last7Days = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateStr = getLocalDateString(d);
      const mins = logs
        .filter((l) => l.date === dateStr)
        .reduce((sum, l) => sum + (Number(l.minutes) || 0), 0);
      last7Days.push({
        date: dateStr,
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        isToday: i === 0,
        minutes: mins,
      });
    }

    return {
      todayMinutes,
      dailyGoalMinutes: settings.dailyGoalMinutes || 120,
      completedTasksCount,
      totalTasksCount,
      streakDays,
      recentLogs: logs.slice(0, 4),
      last7Days,
    };
  },
};
