import db from '../db.ts';
import { Request, Response } from 'express';
import { ApiError, Client, ClientSummary } from '../../types.ts';

/**
 * Per-client stats for the directory and detail pages, computed server-side:
 * the frontend context only holds participants/lots for auctions visited in-session.
 */
export const getClientSummary = (_: Request, res: Response<ClientSummary[]>) => {
  const clients = db.getAll('clients');
  const participation = db.getAll('participation');
  const lots = db.getAll('lots');

  const summaries: ClientSummary[] = clients.map(client => {
    const myParticipations = participation.filter(p => p.client?.id === client.id);
    const purchases = lots.filter(l => l.soldToId === client.id);
    return {
      clientId: client.id,
      participationCount: myParticipations.length,
      purchaseCount: purchases.length,
      totalSpent: purchases.reduce((sum, l) => sum + (l.finalPrice || 0), 0),
      participations: myParticipations.map(p => ({ enchereId: p.enchereId!, localNumber: p.localNumber! })),
      purchases
    };
  });

  res.json(summaries);
};

/**
 * Get all clients
 */
export const getAllClients = (_: Request, res: Response<Client[] | ApiError>) => {
  const clients = db.getAll('clients').sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  res.json(clients);
};

/**
 * Get a single client by ID
 */
export const getClientById = (req: Request<{ id: number }>, res: Response<Client | ApiError>) => {
  const { id } = req.params;
  const client = db.getById('clients', id);
  if (!client) return res.status(404).json({ message: 'Client introuvable' });
  res.json(client);
};

/**
 * Create a new client
 */
export const createClient = (req: Request, res: Response<Client | ApiError>) => {
  const { name, email, phone, address, notes } = req.body;
  if (!name) return res.status(400).json({ message: 'Le nom est requis' });

  const existing = db.getAll('clients').find(c => (c.name || '').trim().toLowerCase() === (name || '').trim().toLowerCase());
  if (existing) return res.status(409).json({ message: 'Un client porte déjà ce nom' });

  const record = db.insert('clients', { name, email, phone: phone || '', address: address || '', notes });
  res.status(201).json(record);
};

/**
 * Update an existing client
 */
export const updateClient = (req: Request<{ id: number }>, res: Response<Client | ApiError>) => {
  const { id } = req.params;
  const { name, email, phone, address, notes } = req.body;
  if (!name) return res.status(400).json({ message: 'Le nom est requis' });

  const existing = db.getById('clients', id);
  if (!existing) return res.status(404).json({ message: 'Client introuvable' });

  // Same uniqueness rule as createClient, excluding the client itself
  const duplicate = db.getAll('clients').find(c => c.id !== Number(id) && (c.name || '').trim().toLowerCase() === (name || '').trim().toLowerCase());
  if (duplicate) return res.status(409).json({ message: 'Un client porte déjà ce nom' });

  const updated = db.update('clients', id, { name, email: email || '', phone: phone || '', address: address || '', notes });
  res.json(updated as Client);
};

/**
 * Delete a client
 */
export const deleteClient = (req: Request<{ id: number }>, res: Response<{ message: string } | ApiError>) => {
  const { id } = req.params;
  const numericId = Number(id);

  // Ensure client exists
  const client = db.getById('clients', numericId);
  if (!client) return res.status(404).json({ message: 'Client introuvable' });

  // Same guard as removeParticipant: never orphan lots sold to this client
  const hasSoldLots = db.getAll('lots').some(l => l.soldToId === numericId);
  if (hasSoldLots) return res.status(400).json({ message: 'Impossible de supprimer un client ayant des lots adjugés' });

  // One load/write: client and its participations disappear atomically
  const data = db.loadData();
  data.participation = data.participation.filter(p => p.client?.id !== numericId);
  data.clients = data.clients.filter(c => c.id !== numericId);
  db.saveData(data);

  res.json({ message: 'Client et participations associées supprimés avec succès' });
};

