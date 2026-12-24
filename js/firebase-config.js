import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Firebase Console > Proje Ayarları > Web Uygulaması bölümünden aldığınız bilgileri buraya yapıştırın
const firebaseConfig = {

  apiKey: "AIzaSyDEbosYwEdOFiS8YirQKgcQqQ6Wn32zqU4",

  authDomain: "nkalduyuru-ce6df.firebaseapp.com",

  projectId: "nkalduyuru-ce6df",

  storageBucket: "nkalduyuru-ce6df.firebasestorage.app",

  messagingSenderId: "660959069328",

  appId: "1:660959069328:web:bb8f00dac93e42b696c415",

  measurementId: "G-F887MKYV8M"

};


// Initialize Firebase

const app = initializeApp(firebaseConfig);

const analytics = getAnalytics(app);