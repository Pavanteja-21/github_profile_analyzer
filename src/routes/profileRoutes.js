import { Router } from 'express';
import { 
  analyzeProfile, 
  getAllProfiles, 
  getProfileByUsername, 
  deleteProfile 
} from '../controllers/profileController.js';

const router = Router();

// POST /api/profiles/:username - Fetch profile, analyze and upsert to database
router.post('/:username', analyzeProfile);

// GET /api/profiles - Get all stored profiles with optional filters and sorting
router.get('/', getAllProfiles);

// GET /api/profiles/:username - Get a single stored profile (falls back to analysis if not cached)
router.get('/:username', getProfileByUsername);

// DELETE /api/profiles/:username - Delete a stored profile
router.delete('/:username', deleteProfile);

export default router;
