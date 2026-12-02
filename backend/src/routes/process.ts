// backend/src/routes/process.ts
import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import fs from 'fs';
import { optionalAuthenticate } from '../middleware/auth';
import { tierGuard } from '../middleware/tierGuard';
import {
  validateFileMiddleware,
  multerMediaFilter,
} from '../middleware/validateFile';
import { processController } from '../controllers/processController';
import { UPLOAD_TEMP_DIR, MAX_UPLOAD_BYTES } from '../config/constants';
import { normalizeScenarioContext } from '../queue/videoQueue';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

const router = Router();

fs.mkdirSync(UPLOAD_TEMP_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_TEMP_DIR),
  filename: (_req, file, cb) =>
    cb(null, `${Date.now()}-${file.originalname.replace(/[^\w.\-]+/g, '_')}`),
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_BYTES },
  fileFilter: multerMediaFilter,
});

const statusLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many status checks.' },
  keyGenerator: (req: any) => {
    const userId = req.user?.id || req.user?._id;
    if (userId) return String(userId);
    return ipKeyGenerator(req.ip || 'unknown');
  },
});

/** Multipart text fields arrive as strings — deviceProfile is JSON. */
function parseDeviceProfile(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === 'object') return raw as Record<string, unknown>;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

/**
 * Runs AFTER multer so req.body text fields are populated.
 * Attaches req.scenario / req.deviceProfile / req.forceVp9 for the controller.
 */
const attachScenario: RequestHandler = (req, _res, next) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const deviceProfile = parseDeviceProfile(body.deviceProfile);
  const forceVp9 = body.forceVp9 === true || body.forceVp9 === 'true';

  (req as any).deviceProfile = deviceProfile;
  (req as any).forceVp9 = forceVp9;
  (req as any).scenario = normalizeScenarioContext({
    network: body.network,
    device: body.device,
    content: body.content,
    platform: body.platform,
    deviceProfile,
    forceVp9,
  });

  next();
};

router.post(
  '/',
  optionalAuthenticate,
  tierGuard('demo'),
  upload.single('video'),
  validateFileMiddleware,
  attachScenario,
  processController.processVideo
);

router.get('/:id', statusLimiter, processController.getJobStatus);
router.post('/:id/cancel', optionalAuthenticate, processController.cancelJob);
router.post('/:id/retry', optionalAuthenticate, processController.retryJob);

export default router;