import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { ApiError } from './apiError.js';

/**
 * Google Gemini client for the CaterPro Assistant (§8).
 * The API key stays server-side and the client is created on first use,
 * so the server starts without credentials (dev).
 */
let client: GoogleGenAI | null = null;

export function getGemini(): GoogleGenAI {
  if (!env.geminiApiKey) {
    throw new ApiError(503, 'AI is not configured (GEMINI_API_KEY is missing)');
  }
  client ??= new GoogleGenAI({ apiKey: env.geminiApiKey });
  return client;
}
