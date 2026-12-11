/* Live auction settings (optional). Leave firebase as null to keep sales in each browser only.
   To share one live auction, paste your Firebase web config below (see README, "Live updates").
   This file is public on purpose: Firebase web settings are not passwords. What protects the data is the
   security rules (firestore.rules) and the approved accounts you add in the Firebase console.
   Do NOT put email addresses, passwords or other private details in this file. */
window.APP_CONFIG = {
  // Paste the object Firebase gives you, for example:
  // firebase: { apiKey: "AIza...", authDomain: "your-project.firebaseapp.com", projectId: "your-project", appId: "1:123:web:abc" },
  firebase: {
    apiKey: "AIzaSyBQRe9TA7JykX_m5KDEls5w9QLGlApiBps",
    authDomain: "auction27.firebaseapp.com",
    projectId: "auction27",
    storageBucket: "auction27.firebasestorage.app",
    messagingSenderId: "123022058038",
    appId: "1:123022058038:web:25daba74e898b620e2ae97",
    measurementId: "G-E7SN7LP4BW"
},
  // Name of this auction's list in the database (letters, numbers and dashes; change it to start a fresh list)
  room: 'ipl2027',
};
