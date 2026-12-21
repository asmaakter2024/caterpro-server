import { Router } from 'express';
import { health } from './controller.js';

/**
 * Feature module pattern (§1, §2):
 * routes.ts → controller.ts → service.ts → validation.ts
 *
 * The health module has no business logic or input to validate, so it only
 * needs routes + controller; feature modules add service.ts and validation.ts.
 */
export const healthRoutes = Router();

healthRoutes.get('/', health);
