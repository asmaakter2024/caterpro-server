import { Router } from 'express';
import { validate } from '../../middleware/validate.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { listPackages } from './controller.js';
import { packageListQuery } from './validation.js';

/**
 * Packages feature module (§4). Public listing only for now —
 * featured / details / manager CRUD / admin moderation come in later stages.
 *
 *   GET /api/packages?search=&category=&minPrice=&maxPrice=&sort=&page=&limit=
 */
export const packageRoutes = Router();

packageRoutes.get('/', validate({ query: packageListQuery }), asyncHandler(listPackages));
