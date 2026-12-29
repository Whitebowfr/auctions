import db from '../db.ts';
import { Request, Response } from 'express';
import { sortLotsByNumber } from '../../frontend/src/utils/lotSorting.ts';

/** Reads a field accepting both camelCase (current) and snake_case (legacy) payloads. */
const pick = (body: any, camelKey: string, snakeKey: string) => body[camelKey] ?? body[snakeKey];

export const getLotById = (req: Request<{ id: number }>, res: Response<any>) => {
  const { id } = req.params;
  const lot = db.getById('lots', id);
  if (!lot) return res.status(404).json({ message: 'Lot introuvable' });
  res.json(lot);
};

export const createLot = (req: Request<{ enchereId: number }>, res: Response<any>) => {
  const { enchereId } = req.params;
  const { name, number } = req.body;
  const startingPrice = pick(req.body, 'startingPrice', 'starting_price');
  if (!name) return res.status(400).json({ message: 'Le nom est requis' });
  if (startingPrice != null && !Number.isFinite(Number(startingPrice))) return res.status(400).json({ message: 'Le prix de départ doit être un nombre' });

  const enchere = db.getById('encheres', enchereId);
  if (!enchere) return res.status(404).json({ message: 'Enchère introuvable' });

  const record = db.insert('lots', {
    enchereId: Number(enchereId),
    name,
    number: number || null,
    startingPrice: startingPrice != null ? Number(startingPrice) : null,
    soldToId: null
  });
  res.status(201).json(record);
};

export const updateLot = (req: Request<{ id: number }>, res: Response<any>) => {
  const { id } = req.params;
  const { name, number } = req.body;
  const startingPrice = pick(req.body, 'startingPrice', 'starting_price');
  if (!name) return res.status(400).json({ message: 'Le nom est requis' });
  if (startingPrice != null && !Number.isFinite(Number(startingPrice))) return res.status(400).json({ message: 'Le prix de départ doit être un nombre' });

  const existing = db.getById('lots', id);
  if (!existing) return res.status(404).json({ message: 'Lot introuvable' });

  const updated = db.update('lots', id, {
    name,
    number: number || existing.number || null,
    startingPrice: startingPrice != null ? Number(startingPrice) : existing.startingPrice ?? null
  });
  res.json(updated);
};

export const deleteLot = (req: Request<{ id: number }>, res: Response<any>) => {
  const { id } = req.params;
  // Same guard as the participants: an adjudged lot is billing history
  const existing = db.getById('lots', id);
  if (!existing) return res.status(404).json({ message: 'Lot introuvable' });
  if (existing.soldToId != null) return res.status(400).json({ message: 'Impossible de supprimer un lot adjugé' });

  const ok = db.remove('lots', id);
  if (!ok) return res.status(404).json({ message: 'Lot introuvable' });
  res.json({ message: 'Lot supprimé avec succès' });
};

export const markLotAsSold = (req: Request<{ id: number }>, res: Response<any>) => {
  const { id } = req.params;
  const { clientId, soldPrice } = req.body;
  if (!clientId || soldPrice === undefined) return res.status(400).json({ message: "L'identifiant du participant et le prix de vente sont requis" });

  const price = Number(soldPrice);
  if (!Number.isFinite(price) || price < 0) return res.status(400).json({ message: 'Le prix de vente doit être un nombre positif' });

  const lot = db.getById('lots', id);
  if (!lot) return res.status(404).json({ message: 'Lot introuvable' });

  // The buyer must be a registered participant of this enchere
  const participation = db.getAll('participation').find(p => p.enchereId === lot.enchereId && p.client?.id === Number(clientId));
  if (!participation) return res.status(400).json({ message: "Le participant n'est pas inscrit à cette enchère" });

  const updated = db.update('lots', id, { soldToId: Number(clientId), finalPrice: price });
  const client = db.getById('clients', clientId);
  if (updated) updated.soldTo = client;
  res.json(updated);
};

/** Clears a recorded sale (correction workflow: the buyer select was cleared by mistake). */
export const unmarkLotAsSold = (req: Request<{ id: number }>, res: Response<any>) => {
  const { id } = req.params;
  const lot = db.getById('lots', id);
  if (!lot) return res.status(404).json({ message: 'Lot introuvable' });
  if (lot.soldToId == null) return res.status(400).json({ message: 'Ce lot n’est pas adjugé' });

  const updated = db.update('lots', id, { soldToId: null, finalPrice: null });
  res.json(updated);
};
