import crypto from "crypto";
import admin from "firebase-admin";

if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT))
  });
}

const db = admin.firestore();

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();

  const signature = req.headers["x-razorpay-signature"];
  const rawBody = JSON.stringify(req.body);
  const expectedSignature = crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");

  if (signature !== expectedSignature) {
    return res.status(400).json({ error: "Invalid webhook signature" });
  }

  const event = req.body.event;
  const subEntity = req.body.payload?.subscription?.entity;
  const uid = subEntity?.notes?.uid;

  if (uid && (event === "subscription.activated" || event === "subscription.charged")) {
    await db.collection("users").doc(uid).set({
      plan: "pro",
      subscriptionId: subEntity.id,
      updatedAt: admin.firestore.FieldValue.serverTimestamp()
    }, { merge: true });
  } else if (uid && (event === "subscription.cancelled" || event === "subscription.halted")) {
    await db.collection("users").doc(uid).set({ plan: "free" }, { merge: true });
  }

  res.status(200).json({ status: "ok" });
}