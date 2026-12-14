import db from '../db.ts';
import { Request, Response } from 'express';
import { ApiError, Client } from '../../types.ts';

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
  const { name, email, phone, address } = req.body;
  if (!name) return res.status(400).json({ message: 'Le nom est requis' });

  const existing = db.getAll('clients').find(c => (c.name || '').toLowerCase() === (name || '').toLowerCase());
  if (existing) return res.status(409).json({ message: 'Un client porte déjà ce nom' });

  const record = db.insert('clients', { name, email, phone: phone || '', address: address || '' });
  res.status(201).json(record);
};

/**
 * Update an existing client
 */
export const updateClient = (req: Request<{ id: number }>, res: Response<Client | ApiError>) => {
  const { id } = req.params;
  const { name, email, phone, address } = req.body;
  if (!name) return res.status(400).json({ message: 'Le nom est requis' });

  const existing = db.getById('clients', id);
  if (!existing) return res.status(404).json({ message: 'Client introuvable' });

  const updated = db.update('clients', id, { name, email: email || '', phone: phone || '', address: address || '' });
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

  // Remove all participations linked to this client (single write)
  db.removeWhere('participation', p => p.client?.id === numericId);

  // Finally, remove the client itself
  const ok = db.remove('clients', numericId);
  if (!ok) return res.status(500).json({ message: 'Échec de la suppression du client' });

  res.json({ message: 'Client et participations associées supprimés avec succès' });
};

