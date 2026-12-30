import { GoogleGenAI } from "@google/genai";
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

if (!getApps().length) {
  initializeApp({
    credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))
  });
}

const db = getFirestore();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const { uid, prompt } = req.body;
    if (!uid || !prompt) return res.status(400).json({ error: "Missing uid or prompt" });

    // 1. Check user's credits & plan in Firestore
    const userRef = db.collection("users").doc(uid);
    const userSnap = await userRef.get();
    const userData = userSnap.exists ? userSnap.data() : { points: 10, plan: "free" };

    if (!userSnap.exists) {
      await userRef.set({ points: 10, plan: "free", createdAt: FieldValue.serverTimestamp() });
    }

    if (userData.plan !== "pro" && userData.points <= 0) {
      return res.status(402).json({ error: "OUT_OF_CREDITS", message: "Free credits exhausted. Upgrade to Pro!" });
    }

    // 2. Call Gemini API securely from the server
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt
    });

    // 3. Deduct 1 credit atomically if on Free plan
    let remainingPoints = userData.points;
    if (userData.plan !== "pro") {
      await userRef.update({ points: FieldValue.increment(-1) });
      remainingPoints = userData.points - 1;
    }

    res.status(200).json({
      text: response.text,
      points: remainingPoints,
      plan: userData.plan
    });
  } catch (err) {
    console.error("Generate Error:", err);
    res.status(500).json({ error: "Generation failed" });
  }
}