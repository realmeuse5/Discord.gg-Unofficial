import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-database.js";
import {
    initializeAuth,
    indexedDBLocalPersistence,
    browserLocalPersistence,
    onAuthStateChanged,
    signInAnonymously,
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyAto5gAXUOD6ujy8n-PWj70MdLH5FgEPis",
  authDomain: "discord-gg-temp.firebaseapp.com",
  databaseURL: "https://discord-gg-temp-default-rtdb.firebaseio.com",
  projectId: "discord-gg-temp",
  storageBucket: "discord-gg-temp.firebasestorage.app",
  messagingSenderId: "62235479285",
  appId: "1:62235479285:web:71fad821b66725bfc689bc"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

export const db = getDatabase(app);
export const auth = initializeAuth(app, {
    persistence: [indexedDBLocalPersistence, browserLocalPersistence],
});

export let noAuthMode = false;

async function isIndexedDBBlocked() {
    return new Promise(resolve => {
        let dbTest;
        try {
            const request = indexedDB.open("test-db-for-auth-check");
            request.onerror = () => resolve(true); // blocked
            request.onsuccess = () => {
                dbTest = request.result;
                dbTest.close();
                resolve(false); // allowed
            };
        } catch (e) {
            resolve(true); // blocked
        }
    });
}

export async function initAuthMode() {
    const blocked = await isIndexedDBBlocked();
    noAuthMode = blocked;

    if (noAuthMode) {
        console.warn("Running in NO-AUTH MODE.");
        return;
    }

    console.log("Running in FIREBASE AUTH MODE");
}
