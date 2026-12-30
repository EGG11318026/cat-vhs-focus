import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase.js';
import { showToast } from './toast.js';

/**
 * 將 Firebase Auth 常見錯誤碼轉換為親切的繁體中文提示
 */
function getFirebaseErrorMessage(error) {
  const code = error?.code || '';
  const map = {
    'auth/invalid-email': '電子信箱格式不正確，請重新確認',
    'auth/user-not-found': '找不到此帳號，請先註冊或確認信箱',
    'auth/wrong-password': '密碼錯誤，請再試一次',
    'auth/invalid-credential': '電子信箱或密碼不正確，請確認後再試',
    'auth/email-already-in-use': '此電子信箱已註冊，請直接登入',
    'auth/weak-password': '密碼太短，請設定至少 6 個字元',
    'auth/too-many-requests': '嘗試次數過多，請稍候片刻再試',
    'auth/user-disabled': '此帳號目前已被停用',
    'auth/popup-closed-by-user': '已取消 Google 登入',
    'auth/popup-blocked': '瀏覽器封鎖了登入視窗，請允許彈窗後重試',
    'auth/cancelled-popup-request': '已有開啟中的登入視窗，請先完成操作',
    'auth/unauthorized-domain': '此網域尚未加入 Firebase 授權網域（Authorized domains）',
    'auth/operation-not-allowed': '請先到 Firebase Console 開啟此登入方式（Email / Google）',
    'auth/network-request-failed': '網路連線異常，請檢查網路後再試',
  };
  return map[code] || `驗證失敗（${code || '未知錯誤'}），請稍後再試`;
}

/**
 * 取得使用者名稱縮寫（無頭像時顯示於圓形徽章）
 */
function getUserInitials(user) {
  const source = (user.displayName || user.email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

/**
 * 初始化毛玻璃會員登入／註冊彈窗與頂部導覽列登入狀態（串接真實 Firebase Authentication）
 */
export function initAuthModal() {
  const openBtn = document.querySelector('#btn-open-auth');
  const userChip = document.querySelector('#nav-user-chip');
  const userAvatarEl = document.querySelector('#nav-user-avatar');
  const userNameEl = document.querySelector('#nav-user-name');
  const logoutBtn = document.querySelector('#btn-logout');

  const backdrop = document.querySelector('#auth-modal-backdrop');
  const closeBtn = document.querySelector('#btn-close-auth');
  const headingEl = document.querySelector('#auth-modal-heading');
  const tabButtons = document.querySelectorAll('.auth-tab-btn');
  const panels = document.querySelectorAll('.auth-form-panel');
  const googleBtn = document.querySelector('#btn-google-login');

  const loginForm = document.querySelector('#form-auth-login');
  const registerForm = document.querySelector('#form-auth-register');
  const resetForm = document.querySelector('#form-auth-reset');

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const TAB_TITLES = {
    login: '會員登入',
    register: '建立帳號',
    reset: '重設密碼',
  };

  function openModal(defaultTab = 'login') {
    switchTab(defaultTab);
    backdrop.classList.add('is-open');
    backdrop.setAttribute('aria-hidden', 'false');
  }

  function closeModal() {
    backdrop.classList.remove('is-open');
    backdrop.setAttribute('aria-hidden', 'true');
    clearErrors();
  }

  function clearErrors() {
    backdrop.querySelectorAll('.form-error').forEach((el) => {
      el.textContent = '';
    });
    backdrop.querySelectorAll('.is-invalid').forEach((el) => {
      el.classList.remove('is-invalid');
    });
  }

  function setFieldError(inputEl, errorEl, message) {
    if (inputEl) inputEl.classList.add('is-invalid');
    if (errorEl) errorEl.textContent = message;
  }

  function setBusy(btn, busy, busyLabel) {
    if (!btn) return;
    if (busy) {
      btn.dataset.origHtml = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = busyLabel;
    } else {
      btn.disabled = false;
      if (btn.dataset.origHtml) {
        btn.innerHTML = btn.dataset.origHtml;
      }
    }
  }

  function switchTab(tabName) {
    clearErrors();
    if (headingEl && TAB_TITLES[tabName]) {
      headingEl.textContent = TAB_TITLES[tabName];
    }
    tabButtons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.authTab === tabName);
    });
    panels.forEach((panel) => {
      panel.classList.toggle('is-active', panel.dataset.authPanel === tabName);
    });
  }

  // 渲染右上角使用者頭像（或名稱縮寫）＋ 登出膠囊
  function renderNavbarAuthState(user) {
    if (!openBtn || !userChip) return;

    if (!user) {
      openBtn.hidden = false;
      userChip.hidden = true;
      return;
    }

    openBtn.hidden = true;
    userChip.hidden = false;

    const displayName = user.displayName || user.email?.split('@')[0] || '學習旅人';
    const initials = getUserInitials(user);

    if (userNameEl) {
      userNameEl.textContent = displayName;
      userNameEl.title = user.email || displayName;
    }

    if (userAvatarEl) {
      userAvatarEl.innerHTML = '';
      if (user.photoURL) {
        const img = document.createElement('img');
        img.src = user.photoURL;
        img.alt = displayName;
        img.referrerPolicy = 'no-referrer';
        img.onerror = () => {
          userAvatarEl.textContent = initials;
        };
        userAvatarEl.appendChild(img);
      } else {
        userAvatarEl.textContent = initials;
      }
    }
  }

  // 監聽 Firebase 登入狀態（重整網頁也能自動維持登入狀態）
  onAuthStateChanged(auth, (user) => {
    renderNavbarAuthState(user);
    if (user && backdrop?.classList.contains('is-open')) {
      closeModal();
    }
  });

  openBtn?.addEventListener('click', () => openModal('login'));
  closeBtn?.addEventListener('click', closeModal);

  backdrop?.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop?.classList.contains('is-open')) {
      closeModal();
    }
  });

  tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.authTab));
  });

  backdrop?.querySelectorAll('[data-jump-auth-tab]').forEach((link) => {
    link.addEventListener('click', () => switchTab(link.dataset.jumpAuthTab));
  });

  // 1. Google 帳號彈窗登入
  googleBtn?.addEventListener('click', async () => {
    clearErrors();
    setBusy(googleBtn, true, '連接 Google 登入中...');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const name = result.user.displayName || result.user.email || '歡迎回來';
      closeModal();
      showToast(`歡迎回來，${name}`, 'success', 3200);
    } catch (error) {
      const msg = getFirebaseErrorMessage(error);
      const loginErr = loginForm?.querySelector('.form-error');
      if (loginErr && error?.code !== 'auth/popup-closed-by-user') {
        loginErr.textContent = msg;
      }
      showToast(msg, error?.code === 'auth/popup-closed-by-user' ? 'info' : 'error', 3600);
    } finally {
      setBusy(googleBtn, false);
    }
  });

  // 2. Email / 密碼登入
  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    const emailInput = loginForm.querySelector('#login-email');
    const passInput = loginForm.querySelector('#login-password');
    const submitBtn = loginForm.querySelector('button[type="submit"]');
    const errEl = loginForm.querySelector('.form-error');

    const email = emailInput.value.trim();
    const password = passInput.value;

    if (!email) {
      setFieldError(emailInput, errEl, '請輸入電子信箱');
      showToast('請輸入電子信箱', 'error');
      return;
    }
    if (!emailRegex.test(email)) {
      setFieldError(emailInput, errEl, '電子信箱格式不正確');
      showToast('電子信箱格式不正確', 'error');
      return;
    }
    if (!password || password.length < 6) {
      setFieldError(passInput, errEl, '密碼長度至少需要 6 個字元');
      showToast('密碼長度至少需要 6 個字元', 'error');
      return;
    }

    setBusy(submitBtn, true, '登入中...');
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const name = cred.user.displayName || cred.user.email;
      loginForm.reset();
      closeModal();
      showToast(`登入成功，歡迎 ${name}`, 'success', 3200);
    } catch (error) {
      const msg = getFirebaseErrorMessage(error);
      setFieldError(passInput, errEl, msg);
      showToast(msg, 'error', 3600);
    } finally {
      setBusy(submitBtn, false);
    }
  });

  // 3. Email / 密碼註冊新帳號
  registerForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    const nameInput = registerForm.querySelector('#reg-name');
    const emailInput = registerForm.querySelector('#reg-email');
    const passInput = registerForm.querySelector('#reg-password');
    const confirmInput = registerForm.querySelector('#reg-confirm');
    const submitBtn = registerForm.querySelector('button[type="submit"]');
    const errEl = registerForm.querySelector('.form-error');

    const name = nameInput.value.trim();
    const email = emailInput.value.trim();
    const password = passInput.value;
    const confirm = confirmInput.value;

    if (!name) {
      setFieldError(nameInput, errEl, '請輸入暱稱');
      showToast('請輸入暱稱', 'error');
      return;
    }
    if (!email || !emailRegex.test(email)) {
      setFieldError(emailInput, errEl, '請輸入有效的電子信箱');
      showToast('請輸入有效的電子信箱', 'error');
      return;
    }
    if (password.length < 6) {
      setFieldError(passInput, errEl, '密碼太短，至少需要 6 個字元');
      showToast('密碼太短，至少需要 6 個字元', 'error');
      return;
    }
    if (password !== confirm) {
      setFieldError(confirmInput, errEl, '兩次輸入的密碼不一致');
      showToast('兩次輸入的密碼不一致', 'error');
      return;
    }

    setBusy(submitBtn, true, '建立帳號中...');
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(cred.user, { displayName: name });
      renderNavbarAuthState(cred.user);
      registerForm.reset();
      closeModal();
      showToast(`註冊成功！歡迎來到小角落，${name}`, 'success', 3400);
    } catch (error) {
      const msg = getFirebaseErrorMessage(error);
      setFieldError(emailInput, errEl, msg);
      showToast(msg, 'error', 3600);
    } finally {
      setBusy(submitBtn, false);
    }
  });

  // 4. 忘記密碼重設信
  resetForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearErrors();
    const emailInput = resetForm.querySelector('#reset-email');
    const submitBtn = resetForm.querySelector('button[type="submit"]');
    const errEl = resetForm.querySelector('.form-error');
    const email = emailInput.value.trim();

    if (!email || !emailRegex.test(email)) {
      setFieldError(emailInput, errEl, '請輸入有效的註冊電子信箱');
      showToast('請輸入有效的註冊電子信箱', 'error');
      return;
    }

    setBusy(submitBtn, true, '寄送中...');
    try {
      await sendPasswordResetEmail(auth, email);
      resetForm.reset();
      showToast(`已寄出重設密碼信至 ${email}，請查看信箱`, 'success', 4000);
      switchTab('login');
    } catch (error) {
      const msg = getFirebaseErrorMessage(error);
      setFieldError(emailInput, errEl, msg);
      showToast(msg, 'error', 3600);
    } finally {
      setBusy(submitBtn, false);
    }
  });

  // 5. 登出
  logoutBtn?.addEventListener('click', async () => {
    try {
      await signOut(auth);
      showToast('已安全登出，本地紀錄仍會保留在裝置中', 'info', 2800);
    } catch (error) {
      showToast(getFirebaseErrorMessage(error), 'error');
    }
  });

  return { openModal, closeModal };
}
