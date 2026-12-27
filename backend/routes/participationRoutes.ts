import express from 'express';
const router = express.Router();
import { asyncHandler } from '../middleware/asyncHandler.ts';
import {
  getParticipants,
  addParticipant,
  updateParticipant,
  removeParticipant,
  updatePaymentStatus,
  deleteParticipationById,
  transferParticipants
} from '../controllers/participationController.ts';

// GET /api/encheres/:enchereId/participants
router.get('/encheres/:enchereId/participants', asyncHandler(getParticipants));

// POST /api/encheres/:enchereId/participants
router.post('/encheres/:enchereId/participants', asyncHandler(addParticipant));

// PUT /api/encheres/:enchereId/participants/:clientId
router.put('/encheres/:enchereId/participants/:clientId', asyncHandler(updateParticipant));

// DELETE /api/encheres/:enchereId/participants/:clientId
router.delete('/encheres/:enchereId/participants/:clientId', asyncHandler(removeParticipant));

// Delete a participation by its internal id (optionally force to bypass lots check)
router.delete('/participation/:id', asyncHandler(deleteParticipationById));

// Bulk transfer: copies all source participants to the target enchere, replacing its list
router.post('/encheres/:enchereId/participants/transfer', asyncHandler(transferParticipants));

router.patch('/participation/:id/payment', updatePaymentStatus);

export default router;
