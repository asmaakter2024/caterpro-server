import type { Request, Response } from 'express';
import { ApiError } from '../../lib/apiError.js';
import { getAssistantReply } from './service.js';
import { parseChatBody } from './validation.js';

/**
 * POST /api/ai/chat — authenticated CUSTOMER chats with the Gemini assistant.
 * Response: `{ success: true, reply: string }`.
 */
export async function chat(req: Request, res: Response): Promise<void> {
  // Re-parsing the already validated body yields a typed value without casts.
  const parsed = parseChatBody(req.body);
  if (!parsed.ok) throw new ApiError(400, 'Validation failed', parsed.errors);

  const reply = await getAssistantReply(parsed.data.messages);
  res.status(200).json({ success: true, reply });
}
