import { Router } from 'express';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requireRole } from '../../middleware/requireRole.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { chat } from './controller.js';
import { chatBody } from './validation.js';

/**
 * CaterPro AI assistant module (§4, §8), mounted at /api/ai:
 *
 *   POST /api/ai/chat — authenticated CUSTOMER only; body `{ messages }`.
 *   Gemini answers using only live published-package data.
 */
export const chatbotRoutes = Router();
chatbotRoutes.use(requireAuth, requireRole('CUSTOMER'));

chatbotRoutes.post('/chat', validate({ body: chatBody }), asyncHandler(chat));
