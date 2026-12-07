import { z } from "zod";
import type { Request } from "express";
import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";

import {
  clearSession,
  createOrder,
  getSession,
  listOrders,
  sendOtp,
  verifyOtp,
  checkCoupon,
  getTracking,
} from "../controllers/order.controller";
import { requireGuest } from "../middlewares/guestAuth.middleware";
import { validate } from "../middlewares/validate.middleware";
import { otpRequestSchema, otpVerifySchema } from "../validators/inquiry.validator";
import { createOrderSchema, couponCheckSchema } from "../validators/order.validator";
import { clickRecommendation, getRecommendations } from "../controllers/recommendations.controller";
import { createFeedback, createRiderFeedback, signFeedbackUpload } from "../controllers/feedback.controller";
import { createFeedbackSchema, riderFeedbackSchema } from "../validators/feedback.validator";
import { customerChatList, customerChatSend } from "../controllers/chat.controller";
import { chatMessageSchema } from "../validators/chat.validator";

const base = {
  standardHeaders: "draft-8" as const,
  legacyHeaders: false,
  message: { message: "Too many attempts. Please try again later." },
};
const byIp = (req: Request) => ipKeyGenerator(req.ip ?? "");
const byIpAndEmail = (req: Request) =>
  `${byIp(req)}:${String(req.body?.email ?? "").toLowerCase()}`;

const HOUR = 60 * 60 * 1000;
const FIFTEEN_MIN = 15 * 60 * 1000;

const otpIpLimiter = rateLimit({ ...base, windowMs: HOUR, limit: 20, keyGenerator: byIp });
const otpEmailLimiter = rateLimit({ ...base, windowMs: HOUR, limit: 5, keyGenerator: byIpAndEmail });
const verifyLimiter = rateLimit({ ...base, windowMs: FIFTEEN_MIN, limit: 20, keyGenerator: byIpAndEmail });
const submitLimiter = rateLimit({ ...base, windowMs: HOUR, limit: 10, keyGenerator: byIp });
const readLimiter = rateLimit({ ...base, windowMs: FIFTEEN_MIN, limit: 120, keyGenerator: byIp });
const couponLimiter = rateLimit({ ...base, windowMs: FIFTEEN_MIN, limit: 30, keyGenerator: byIp });
const feedbackLimiter = rateLimit({ ...base, windowMs: HOUR, limit: 20, keyGenerator: byIp });
const trackLimiter = rateLimit({ ...base, windowMs: 60 * 1000, limit: 120, keyGenerator: byIp });
const chatPostLimiter = rateLimit({ ...base, windowMs: 60 * 1000, limit: 20, keyGenerator: byIp });
const clickSchema = z.object({ productId: z.number().int().positive() });

const router: Router = Router();

router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

router.post("/otp", otpIpLimiter, validate(otpRequestSchema), otpEmailLimiter, sendOtp);
router.post("/otp/verify", validate(otpVerifySchema), verifyLimiter, verifyOtp);
router.get("/session", readLimiter, getSession);
router.post("/session/clear", readLimiter, clearSession);
router.post("/coupon/validate", couponLimiter, validate(couponCheckSchema), checkCoupon);
router.post("/feedback/uploads/sign", feedbackLimiter, requireGuest, signFeedbackUpload);
router.post("/:id/feedback", feedbackLimiter, requireGuest, validate(createFeedbackSchema), createFeedback);
router.post("/:id/rider-feedback", feedbackLimiter, requireGuest, validate(riderFeedbackSchema), createRiderFeedback);
router.get("/:id/tracking", trackLimiter, requireGuest, getTracking);
router.get("/recommendations", readLimiter, requireGuest, getRecommendations);
router.post("/recommendations/click", readLimiter, validate(clickSchema), requireGuest, clickRecommendation);
router.get("/:id/chat", trackLimiter, requireGuest, customerChatList);
router.post("/:id/chat", chatPostLimiter, requireGuest, validate(chatMessageSchema), customerChatSend);
router.get("/", readLimiter, requireGuest, listOrders);
router.post("/", submitLimiter, validate(createOrderSchema), requireGuest, createOrder);

export default router;