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
  const { clientId, localNumber, participationId } = req.body;
  if (!clientId) return res.status(400).json({ message: "L'identifiant du client est requis" });

  const enchere = db.getById('encheres', enchereId);
  if (!enchere) return res.status(404).json({ message: 'Enchère introuvable' });

  const client = db.getById('clients', clientId);
  if (!client) return res.status(404).json({ message: 'Client introuvable' });

  const existing = db.getAll('participation').find((p) => p.enchereId === Number(enchereId) && p.client?.id === Number(clientId));
  if (existing) return res.status(409).json({ message: 'Ce client participe déjà à cette enchère' });

  // Allow providing an explicit participation ID for transfer operations
  const insertObj: Partial<Participation> = { client, localNumber, enchereId, paid: PaymentStatus.Unpaid };
  if (participationId !== undefined && participationId !== null) insertObj.id = Number(participationId);

  const record = db.insert('participation', insertObj);

  res.status(201).json(record as Participation);
};

export const updateParticipant = (req: Request<{ enchereId: number, clientId: number }>, res: Response<Participation | ApiError>) => {
  const { enchereId, clientId } = req.params;
  const { localNumber } = req.body;
  const participation = db.getAll('participation').find((p) => p.enchereId === Number(enchereId) && p.client?.id === Number(clientId));
  if (!participation) return res.status(404).json({ message: 'Participant introuvable' } satisfies ApiError);

  // Only touch localNumber when explicitly provided (e.g. notes-only updates leave it untouched)
  const updates: Record<string, any> = {};
  if (localNumber !== undefined) updates.localNumber = localNumber || '';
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

export const updatePaymentStatus = (req: Request<{ id: number }>, res: Response<Participation | ApiError>) => {
  const { id } = req.params;
  const { paid } = req.body;

  const existing = db.getById('participation', id);
  if (!existing) return res.status(404).json({ message: 'Participation introuvable' });

  // explicitly store null so "no bill" is distinguishable from false
  const updated = db.update('participation', id, { paid: paid === undefined ? null : paid });
  res.json(updated as Participation);
};
