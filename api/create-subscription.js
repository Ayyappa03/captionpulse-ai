import Razorpay from "razorpay";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID,
  key_secret: process.env.RAZORPAY_KEY_SECRET
});

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

  try {
    const { uid, planType } = req.body; // "monthly" or "yearly"
    const planId = planType === "yearly"
      ? process.env.RAZORPAY_YEARLY_PLAN_ID
      : process.env.RAZORPAY_MONTHLY_PLAN_ID;

    const subscription = await razorpay.subscriptions.create({
      plan_id: planId,
      customer_notify: 1,
      total_count: planType === "yearly" ? 10 : 12,
      quantity: 1,
      notes: { uid }
    });

    res.status(200).json({
      subscriptionId: subscription.id,
      keyId: process.env.RAZORPAY_KEY_ID
    });
  } catch (err) {
    console.error("Razorpay Error:", err);
    res.status(500).json({ error: "Could not create subscription" });
  }
}