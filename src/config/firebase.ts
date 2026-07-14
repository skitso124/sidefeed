import { getApp, getApps, initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getStorage } from 'firebase/storage'

const firebaseConfig = {
  apiKey: 'AIzaSyDx7Qv9t1ojpEZNwNQsZNMZ8BEpyJjO8Xc',
  authDomain: 'sidefeed-31ccf.firebaseapp.com',
  projectId: 'sidefeed-31ccf',
  storageBucket: 'sidefeed-31ccf.firebasestorage.app',
  messagingSenderId: '894479894192',
  appId: '1:894479894192:web:275bff1e72429da378dd75',
  measurementId: 'G-14YVCF4RE9'
}

// Reuse existing app in dev/HMR to avoid duplicate-app errors.
const app = getApps().length ? getApp() : initializeApp(firebaseConfig)

// Initialize Firebase Authentication
export const auth = getAuth(app)
export const db = getFirestore(app)
export const storage = getStorage(app)

export default app
