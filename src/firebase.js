import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';

const firebaseConfig = {
  apiKey: 'AIzaSyC2V_gWagMKKejhddyM7wwC6vzAjZKWDMA',
  authDomain: 'sungyuan-9618a.firebaseapp.com',
  projectId: 'sungyuan-9618a',
  storageBucket: 'sungyuan-9618a.firebasestorage.app',
  messagingSenderId: '463473556946',
  appId: '1:463473556946:web:6ade913289acaab734dc0b',
  measurementId: 'G-8X0LQQ9H8C',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
