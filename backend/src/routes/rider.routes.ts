import { Router } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import { z } from "zod";

import {
  getMyOrder,
  listMyOrders,
  scanOrder,
  startDelivery,
  updateLocation,
  getProfile,
  signProfileUpload,
  updateProfile,
  getAnalytics,
  getReviews,
} from "../controllers/rider.controller";
import { updateRiderProfileSchema } from "../validators/rider.validator";
import { requireAuth, requireRole } from "../middlewares/auth.middleware";
import { validate } from "../middlewares/validate.middleware";
import { riderChatList, riderChatSend } from "../controllers/chat.controller";
import { chatMessageSchema } from "../validators/chat.validator";

const scanLimiter = rateLimit({
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many scan attempts. Please wait a moment." },
  windowMs: 60 * 1000,
  limit: 40,
  keyGenerator: (req) => ipKeyGenerator(req.ip ?? ""),
});

const locationLimiter = rateLimit({
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many location updates." },
  windowMs: 60 * 1000,
  limit: 60,
  keyGenerator: (req) => String(req.auth?.userId ?? ipKeyGenerator(req.ip ?? "")),
});

const profileLimiter = rateLimit({
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many requests. Please try again later." },
  windowMs: 60 * 60 * 1000,
  limit: 30,
  keyGenerator: (req) => String(req.auth?.userId ?? ipKeyGenerator(req.ip ?? "")),
});

const chatLimiter = rateLimit({
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many chat requests." },
  windowMs: 60 * 1000,
  limit: 120,
  keyGenerator: (req) => String(req.auth?.userId ?? ipKeyGenerator(req.ip ?? "")),
});

const startSchema = z.object({
  packageComplete: z.literal(true, { error: "Confirm that the package is complete." }),
});

const scanSchema = z.object({
  code: z.string({ error: "Scan or enter the order code." }).min(1).max(400),
});

const locationSchema = z.object({
  lat: z.number().min(4).max(22),
  lng: z.number().min(116).max(128),
  accuracy: z.number().min(0).max(100_000).optional(),
  heading: z.number().min(0).max(360).optional(),
  routeAt: z.string().max(40).optional(),
});

const router: Router = Router();

router.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

router.use(requireAuth, requireRole("rider"));

router.get("/orders", listMyOrders);
router.get("/orders/:id", getMyOrder);
router.post("/orders/:id/start", validate(startSchema), startDelivery);
router.post("/orders/:id/scan", scanLimiter, validate(scanSchema), scanOrder);
router.post("/orders/:id/location", locationLimiter, validate(locationSchema), updateLocation);
router.get("/orders/:id/chat", chatLimiter, riderChatList);
router.post("/orders/:id/chat", chatLimiter, validate(chatMessageSchema), riderChatSend);
router.get("/profile", getProfile);
router.patch("/profile", profileLimiter, validate(updateRiderProfileSchema), updateProfile);
router.post("/uploads/sign", profileLimiter, signProfileUpload);
router.get("/analytics", getAnalytics);
router.get("/reviews", getReviews);

export default router;