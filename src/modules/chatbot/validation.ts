import type { ValidationResult, Validator } from '../../middleware/validate.js';

export const CHAT_ROLES = ['user', 'assistant'] as const;
export type ChatRole = (typeof CHAT_ROLES)[number];

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

/** Validated body for POST /api/ai/chat. */
export interface ChatBody {
  messages: ChatMessage[];
}

const MAX_MESSAGES = 40;
const MAX_MESSAGE_LENGTH = 4000;

/**
 * Native TS validation (§5.6): a non-empty conversation ending in a user
 * message, with bounded message count/length. No validation library.
 */
export function parseChatBody(raw: unknown): ValidationResult<ChatBody> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['body must be an object'] };
  }

  const body = raw as Record<string, unknown>;
  const rawMessages = body.messages;

  if (rawMessages === undefined) {
    return { ok: false, errors: ['messages is required'] };
  }
  if (!Array.isArray(rawMessages)) {
    return { ok: false, errors: ['messages must be an array'] };
  }
  if (rawMessages.length === 0) {
    return { ok: false, errors: ['messages must contain at least one message'] };
  }
  if (rawMessages.length > MAX_MESSAGES) {
    return {
      ok: false,
      errors: [`messages must contain at most ${MAX_MESSAGES} messages`],
    };
  }

  const errors: string[] = [];
  const messages: ChatMessage[] = [];

  rawMessages.forEach((entry, index) => {
    const prefix = `messages[${index}]`;
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`${prefix} must be an object`);
      return;
    }

    const record = entry as Record<string, unknown>;
    const role = record.role;
    let validRole = false;
    if (role !== 'user' && role !== 'assistant') {
      errors.push(`${prefix}.role must be "user" or "assistant"`);
    } else {
      validRole = true;
    }

    const content = record.content;
    if (typeof content !== 'string') {
      errors.push(`${prefix}.content must be a string`);
      return;
    }

    const text = content.trim();
    if (text === '') {
      errors.push(`${prefix}.content must not be empty`);
      return;
    }
    if (text.length > MAX_MESSAGE_LENGTH) {
      errors.push(`${prefix}.content must be at most ${MAX_MESSAGE_LENGTH} characters`);
      return;
    }

    if (validRole) {
      messages.push({ role: role as ChatRole, content: text });
    }
  });

  if (errors.length > 0) return { ok: false, errors };

  if (messages[messages.length - 1].role !== 'user') {
    return { ok: false, errors: ['the last message must be from the user'] };
  }

  return { ok: true, data: { messages } };
}

export const chatBody: Validator = (value) => parseChatBody(value);
