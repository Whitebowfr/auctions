import db from '../db.ts';
import { sortLotsByNumber } from '../../frontend/src/utils/lotSorting.ts';
import { Enchere, ApiError } from '../../types.ts'
import { Request, Response } from 'express'

/**
 * Get all encheres (auctions)
 */
export const getEncheresList = (_: any, res: Response<any[]>) => {
  // Full list sorted by date, most recent first (the frontend uses this for the index page).
  // Counters are computed on read: cached denormalized values went stale on every write.
  const encheres = db.getAll('encheres');
  const participations = db.getAll('participation');
  const lots = db.getAll('lots');
  encheres.forEach(enchere => {
    enchere.participantAmount = participations.filter(p => p.enchereId === enchere.id).length;
    enchere.bundleAmount = lots.filter(l => l.enchereId === enchere.id).length;
    enchere.totalSold = lots
      .filter(l => l.enchereId === enchere.id && l.finalPrice != null)
      .reduce((sum, l) => sum + (l.finalPrice || 0), 0);
  });
  encheres.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  res.json(encheres);
};

/**
 * Get a single enchere by ID with all related data
 */
export const getEnchereById = (req: Request<{ id: number }>, res: Response<Enchere | ApiError>) => {
  const { id } = req.params;

  // Get basic enchere data
  const enchere = db.getById('encheres', id);

  if (!enchere) return res.status(404).json({ message: 'Enchère introuvable' });

  // Bundles, with the buyer attached so the frontend never has to resolve soldToId twice
  enchere.bundles = sortLotsByNumber(db.getAll('lots').filter(l => l.enchereId === Number(id)))
    .map(lot => lot.soldToId != null ? { ...lot, soldTo: db.getById('clients', lot.soldToId) } : lot);

  // Same counters as the list endpoint: the frontend replaces the list entry
  // with this enriched object, so it must carry them too (home cards showed
  // "undefined Participants/Lots" for sales visited in-session)
  enchere.participantAmount = db.getAll('participation').filter(p => p.enchereId === enchere.id).length;
  enchere.bundleAmount = enchere.bundles.length;

  res.json(enchere);
};

/**
 * Create a new enchere
 */
export const createEnchere = (req: Request<{ name: string, date: string, address: string }>, res: Response<Enchere | ApiError>) => {
  const { name, date, address } = req.body;
  if (!name || !date) return res.status(400).json({ message: 'Le nom et la date sont requis' });

  const record = db.insert('encheres', { name, date, address: address || '' });
  res.status(201).json(record);
};

/**
 * Update an existing enchere
 */
export const updateEnchere = (req: Request<{ id: number }>, res: Response<Enchere | ApiError>) => {
  const { id } = req.params;
  const { name, date, address } = req.body;
  if (!name || !date) return res.status(400).json({ message: 'Le nom et la date sont requis' });

  const existing = db.getById('encheres', id);
  if (!existing) return res.status(404).json({ message: 'Enchère introuvable' });

  const updates = { name, date, address: address || '' };
  const updated = db.update('encheres', id, updates);
  res.json(updated as Enchere);
};

export const deleteEnchere = (req: Request<{ id: number }>, res: Response<{ message: string } | ApiError>) => {
  const { id } = req.params;
  // One load/write: dropping the enchere and its lots/participations atomically
  const data = db.loadData();
  if (!data.encheres.some(e => e.id === Number(id))) return res.status(404).json({ message: 'Enchère introuvable' });
  data.encheres = data.encheres.filter(e => e.id !== Number(id));
  data.lots = data.lots.filter(l => l.enchereId !== Number(id));
  data.participation = data.participation.filter(p => p.enchereId !== Number(id));
  db.saveData(data);
  res.json({ message: 'Enchère supprimée avec succès' });
};
