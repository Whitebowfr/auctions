import express from 'express';
const router = express.Router();
import { asyncHandler } from '../middleware/asyncHandler.ts';
import {
  getLotById,
  createLot,
  updateLot,
  deleteLot,
  markLotAsSold,
  unmarkLotAsSold
} from '../controllers/lotController.ts';

// GET /api/lots/:id
router.get('/:id', asyncHandler(getLotById));

// POST /api/lots/:id/sell
router.post('/:id/sell', asyncHandler(markLotAsSold));

// POST /api/lots/:id/unsell — clear a recorded sale
router.post('/:id/unsell', asyncHandler(unmarkLotAsSold));

// PUT /api/lots/:id
router.put('/:id', asyncHandler(updateLot));

// DELETE /api/lots/:id
router.delete('/:id', asyncHandler(deleteLot));

export default router;
