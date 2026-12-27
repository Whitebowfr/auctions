import { PaymentStatus, Participation, Lot, ApiError } from "../../types.ts";
import { Request, Response } from "express"
import db from '../db.ts'

type GetParticipantsParams = { enchereId: number };
export const getParticipants = (req: Request<GetParticipantsParams>, res: Response<Participation[] | ApiError>) => {
  const { enchereId } = req.params;
  const parts: Participation[] = db.getAll('participation').filter((p) => p.enchereId === Number(enchereId)) as Participation[];
  res.json(parts);
};

type AddParticipantParams = { enchereId: number, clientId: number, localNumber: number, participationId?: number };
export const addParticipant = (req: Request<AddParticipantParams>, res: Response<Participation | ApiError>) => {
  const { enchereId } = req.params;
  const { clientId, localNumber, participationId, notes } = req.body;
  if (!clientId) return res.status(400).json({ message: "L'identifiant du client est requis" });

  const enchere = db.getById('encheres', enchereId);
  if (!enchere) return res.status(404).json({ message: 'Enchère introuvable' });

  const client = db.getById('clients', clientId);
  if (!client) return res.status(404).json({ message: 'Client introuvable' });

  const existing = db.getAll('participation').find((p) => p.enchereId === Number(enchereId) && p.client?.id === Number(clientId));
  if (existing) return res.status(409).json({ message: 'Ce client participe déjà à cette enchère' });

  // Bidder numbers must stay unique inside one enchere
  if (localNumber !== undefined && localNumber !== null
    && db.getAll('participation').some(p => p.enchereId === Number(enchereId) && p.localNumber === Number(localNumber))) {
    return res.status(409).json({ message: "Ce numéro d'enchérisseur est déjà utilisé" });
  }

  // Allow providing an explicit participation ID for transfer operations
  const insertObj: Partial<Participation> = { client, localNumber, enchereId, notes, paid: PaymentStatus.Unpaid };
  // An explicit id is used for transfer operations: it must be free, else the
  // insert would silently renumber it and the caller would move the wrong row
  if (participationId !== undefined && participationId !== null) {
    if (db.getById('participation', Number(participationId))) {
      return res.status(409).json({ message: 'Une participation avec cet identifiant existe déjà' });
    }
    insertObj.id = Number(participationId);
  }

  const record = db.insert('participation', insertObj);

  res.status(201).json(record as Participation);
};

export const updateParticipant = (req: Request<{ enchereId: number, clientId: number }>, res: Response<Participation | ApiError>) => {
  const { enchereId, clientId } = req.params;
  const { localNumber, notes } = req.body;
  const participation = db.getAll('participation').find((p) => p.enchereId === Number(enchereId) && p.client?.id === Number(clientId));
  if (!participation) return res.status(404).json({ message: 'Participant introuvable' } satisfies ApiError);

  // Only touch fields explicitly provided (e.g. notes-only updates leave localNumber untouched)
  const updates: Record<string, any> = {};
  if (localNumber !== undefined) updates.localNumber = localNumber;
  if (notes !== undefined) updates.notes = notes;
  const updated = db.update('participation', participation.id!, updates);
  res.json(updated as Participation);
};

export const removeParticipant = (req: Request<{ enchereId: number, clientId: number }>, res: Response<{ message: string } | ApiError>) => {
  const { enchereId, clientId } = req.params;

  const lotsBought = db.getAll('lots').filter((l: Lot) => l.enchereId === Number(enchereId) && l.soldToId === Number(clientId)).length;

  if (lotsBought > 0) {
    return res.status(400).json({ message: 'Impossible de retirer un participant ayant des lots adjugés' } satisfies ApiError);
  }

  const participation = db.getAll('participation').find((p) => p.enchereId === Number(enchereId) && p.client?.id === Number(clientId));

  if (!participation) {
    return res.status(404).json({ message: 'Participant introuvable' } satisfies ApiError);
  }

  db.remove('participation', participation.id!);

  res.json({ message: 'Participant retiré avec succès' });
};

export const deleteParticipationById = (req: Request<{ id: number }>, res: Response<{ message: string } | ApiError>) => {
  const { id } = req.params;
  const force = req.query.force === 'true'

  const participation = db.getById('participation', id);
  if (!participation) return res.status(404).json({ message: 'Participation introuvable' });

  const clientId = participation.client!.id;
  const enchereId = participation.enchereId;

  const lotsBought = db.getAll('lots').filter(l => l.enchereId === Number(enchereId) && l.soldToId === Number(clientId)).length;

  if (lotsBought > 0 && !force) {
    return res.status(400).json({ message: 'Impossible de retirer un participant ayant des lots adjugés' });
  }

  db.remove('participation', participation.id!);
  res.json({ message: 'Participation supprimée avec succès' });
};

type TransferParams = { enchereId: number };
/** Copies every participant of the source enchere to the target in one atomic write, replacing the target's list. */
export const transferParticipants = (req: Request<TransferParams>, res: Response<{ message: string; transferred: number } | ApiError>) => {
  const { enchereId } = req.params;
  const { targetEnchereId } = req.body;
  if (!targetEnchereId) return res.status(400).json({ message: 'La vente de destination est requise' });

  const sourceId = Number(enchereId);
  const targetId = Number(targetEnchereId);
  if (targetId === sourceId) return res.status(400).json({ message: 'La vente de destination ne peut pas être la même que la vente source.' });
  if (!db.getById('encheres', sourceId) || !db.getById('encheres', targetId)) {
    return res.status(404).json({ message: 'Enchère introuvable' });
  }

  // One load/write: either every participant is copied, or nothing changes
  const data = db.loadData();

  // Same guard as removeParticipant: never drop target participants who own sold lots
  const targetBuyerIds = new Set(data.participation.filter(p => p.enchereId === targetId).map(p => p.client?.id));
  if (data.lots.some(l => l.enchereId === targetId && targetBuyerIds.has(l.soldToId))) {
    return res.status(400).json({ message: 'Impossible de retirer un participant ayant des lots adjugés' } satisfies ApiError);
  }

  const source = data.participation.filter(p => p.enchereId === sourceId);
  data.participation = data.participation.filter(p => p.enchereId !== targetId);
  const nextId = data.participation.reduce((max, p) => Math.max(max, p.id || 0), 0);
  source.forEach((p, i) => {
    data.participation.push({ ...p, id: nextId + 1 + i, enchereId: targetId, participationId: undefined });
  });
  db.saveData(data);

  res.json({ message: `${source.length} participant(s) transféré(s)`, transferred: source.length });
};

export const updatePaymentStatus = (req: Request<{ id: number }>, res: Response<Participation | ApiError>) => {
  const { id } = req.params;
  const { paid } = req.body;

  // undefined = omit = no bill (old behaviour); null = explicit no bill
  const value = paid === undefined ? null : paid;
  // null = no bill; otherwise a PaymentStatus enum value (integer 0-4)
  const isPaidValue = value === null || (Number.isInteger(value) && value >= PaymentStatus.Unpaid && value <= PaymentStatus.PaidByCheck);
  if (!isPaidValue) return res.status(400).json({ message: 'Statut de paiement invalide' } satisfies ApiError);

  const existing = db.getById('participation', id);
  if (!existing) return res.status(404).json({ message: 'Participation introuvable' });

  // explicitly store null so "no bill" is distinguishable from false
  const updated = db.update('participation', id, { paid: value });
  res.json(updated as Participation);
};
