// SEACARE member system: Firebase connection settings
// --------------------------------------------------------------
// 1. Go to https://console.firebase.google.com, open your project.
// 2. Project settings (gear icon) > General > "Your apps" > Web app (</>).
// 3. Copy the values from "firebaseConfig" and paste them below.
// These values are safe to publish on a website. Your data is
// protected by the security rules in firestore.rules, not by hiding these.

export const firebaseConfig = {
  apiKey: "AIzaSyD3QP1ZePkvIgPsYZH2zKDP7x1OiuafZgw",
  authDomain: "seacare-members.firebaseapp.com",
  projectId: "seacare-members",
  storageBucket: "seacare-members.firebasestorage.app",
  messagingSenderId: "393976188221",
  appId: "1:393976188221:web:e6c4d7d4a7f26efb160954"
};

// Firebase SDK version used by all pages
export const SDK = "https://www.gstatic.com/firebasejs/10.12.2";

// Bot protection (Firebase App Check with Google reCAPTCHA / Fraud Defense).
// The site key is public by design. Every page gets its Firebase app from here,
// so all database requests carry a "real visitor" token.
export const RECAPTCHA_SITE_KEY = "6LemsU0uAAAAAKi2gWZvtCJeLQ2SnHkYwXgLRE2R";

export function getSeacareApp() {
  if (!window.__seacareApp) {
    window.__seacareApp = (async () => {
      const { initializeApp, getApps } = await import(`${SDK}/firebase-app.js`);
      const app = getApps()[0] || initializeApp(firebaseConfig);
      try {
        const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import(`${SDK}/firebase-app-check.js`);
        initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
      } catch (e) { console.warn("App Check could not start:", e.message); }
      return app;
    })();
  }
  return window.__seacareApp;
}
