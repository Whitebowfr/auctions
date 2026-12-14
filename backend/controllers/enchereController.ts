import db from '../db.ts';
import { sortLotsByNumber } from '../utils/lotSorting.ts';
import { Enchere, ApiError } from '../../types.ts'
import { Request, Response } from 'express'

/**
 * Get all encheres (auctions)
 */
export const getEncheresList = (_: any, res: Response<any[]>) => {
  // Full list sorted by date, most recent first (the frontend uses this for the index page)
  const encheres = db.getAll('encheres')
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  res.json(encheres);
};

/**
 * Get all encheres with their participants, lots, and sales (aggregated view)
 */
export const getAllEncheres = (_: any, res: Response<Enchere[]>) => {
  const encheres = db.getAll('encheres').sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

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

  // Bundles
  enchere.bundles = sortLotsByNumber(db.getAll('lots').filter(l => l.enchereId === Number(id)));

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

export const deleteEnchere = (req: Request<{ id: number }>, res: Response<ApiError>) => {
  const { id } = req.params;
  const ok = db.remove('encheres', id);
  if (!ok) return res.status(404).json({ message: 'Enchère introuvable' });
  // Also remove lots and participations for that enchere
  const data = db.loadData();
  data.lots = data.lots.filter(l => l.enchereId !== Number(id));
  data.participation = data.participation.filter(p => p.enchereId !== Number(id));
  db.saveData(data);
  res.json({ message: 'Enchère supprimée avec succès' });
};
