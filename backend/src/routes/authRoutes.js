import { Router } from 'express';
import { z } from 'zod';
import * as authController from '../controllers/authController.js';
import { validateRequest } from '../errors/validation/validateRequest.js';
import { authLimiter } from '../middlewares/rateLimiter.js';
import { authMiddleware } from '../middlewares/auth.js';
import { MoyenTransport } from '../models/enums.js';

const router = Router();

router.post('/register', authLimiter, validateRequest(z.object({
  nom: z.string().min(2),
  prenom: z.string().min(2),
  email: z.string().email().refine(v => /@(?:[a-z0-9-]+\.)*(?:manouba|u-manouba|rnu|uma)\.tn$/i.test(v), { message: 'Email institutionnel requis' }),
  password: z.string().min(8),
  telephone: z.string().optional(),
  moyenTransport: z.nativeEnum(MoyenTransport).optional(),
  lieuResidence: z.string().trim().max(100).optional(),
  nomEtablissement: z.string().trim().max(150).optional()
})), authController.register);

router.post('/verify-email', authLimiter, validateRequest(z.object({
  email: z.string().email(),
  code: z.string().length(6)
})), authController.verifyEmail);

router.post('/resend-verification-code', authLimiter, validateRequest(z.object({
  email: z.string().email()
})), authController.resendVerificationCode);

router.post('/login', authLimiter, validateRequest(z.object({
  email: z.string().email().refine(v => /@(?:[a-z0-9-]+\.)*(?:manouba|u-manouba|rnu|uma)\.tn$/i.test(v), { message: 'Email institutionnel requis' }),
  password: z.string()
})), authController.login);

router.post('/forgot-password', authLimiter, validateRequest(z.object({
  email: z.string().email()
})), authController.forgotPassword);

router.post('/reset-password', authLimiter, validateRequest(z.object({
  token: z.string(),
  newPassword: z.string().min(8)
})), authController.resetPassword);

// ─── Protégées ──────────────────────────
router.use(authMiddleware);
router.get('/me', authController.getMe);
router.put('/change-password', validateRequest(z.object({
  oldPassword: z.string(),
  newPassword: z.string().min(8)
})), authController.changePassword);
router.post('/logout', authController.logout);

export default router;
