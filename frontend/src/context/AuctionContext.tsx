import React, { createContext, useContext, useEffect, useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { Client, Enchere, Lot, Participation, Sale, UnfinishedClient } from '../../../types';
import { apiService } from '../services/api.ts';

type SaleInput = {
  enchereId: number;
  bundleId: number;
  participantId: number;
  finalPrice: number;
};

export type AuctionContextValue = {
  encheres: Enchere[];
  currentEnchere: Enchere | null;
  setCurrentEnchere: React.Dispatch<React.SetStateAction<Enchere | null>>;
  clients: Client[];
  loading: boolean;
  error: string | null;
  /** Last notification (new object identity per call so repeats re-trigger the snackbar). */
  notice: { text: string; severity: 'success' | 'error' | 'warning'; nonce: number } | null;
  notify: (text: string, severity?: 'success' | 'error' | 'warning') => void;
  /** Promise-based replacement for window.confirm. */
  confirm: (message: string) => Promise<boolean>;
  loadEncheres: () => Promise<void>;
  loadSpecificEnchere: (id: number) => Promise<void>;
  addEnchere: (enchereData: Partial<Enchere>) => Promise<Enchere | void>;
  deleteEnchere: (id: number) => Promise<void>;
  updateEnchere: (enchere: Enchere) => Promise<Enchere | void>;
  loadClients: () => Promise<void>;
  addOrUpdateClient: (clientData: UnfinishedClient) => Promise<Client>;
  deleteClient: (clientId: number) => Promise<void>;
  addParticipant: (enchereId: number, participantData: { client: UnfinishedClient; localNumber?: number }) => Promise<void>;
  deleteParticipant: (enchereId: number, clientId: number) => Promise<void>;
  addBundle: (enchereId: number, bundleData: Partial<Lot>) => Promise<Lot | void>;
  updateBundle: (bundleData: Lot) => Promise<boolean | void>;
  deleteBundle: (bundleId: number) => Promise<void>;
  addSale: (saleData: SaleInput) => Promise<void>;
  updateClient: (data: Client) => Promise<void>;
};

const AuctionContext = createContext<AuctionContextValue | undefined>(undefined);

/** Sales = sold lots only. Regression: `soldTo !== null` let every lot through (undefined !== null). */
export const buildSalesFromBundles = (bundles: Lot[]) =>
  bundles.filter((lot: Lot) => lot.soldToId != null);

/**
 * Merge the lightweight auction list into the cache without dropping entries
 * already enriched by loadSpecificEnchere. Regression: on a page refresh the
 * initial list load resolved after the detail load and blanked the page.
 */
export const mergeAuctionList = (list: Enchere[], prev: Enchere[]): Enchere[] =>
  list.map(l => {
    const existing = prev.find(e => e.id === l.id);
    const isEnriched = existing != null
      && ((existing.participants?.length ?? 0) > 0 || (existing.bundles?.length ?? 0) > 0);
    return isEnriched ? existing! : { ...l, participants: [], bundles: [], sales: [] };
  });

export const useAuction = () => {
  const context = useContext(AuctionContext);
  if (!context) {
    throw new Error('useAuction must be used within an AuctionProvider');
  }
  return context;
};

export const AuctionProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [encheres, setEncheres] = useState<Enchere[]>([]);
  const [currentEnchere, setCurrentEnchere] = useState<Enchere | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; severity: 'success' | 'error' | 'warning'; nonce: number } | null>(null);
  const notify = (text: string, severity: 'success' | 'error' | 'warning' = 'success') =>
    setNotice(prev => ({ text, severity, nonce: (prev?.nonce ?? 0) + 1 }));

  // Promise-based confirm: one dialog, resolved by its buttons
  const [confirmState, setConfirmState] = useState<{ message: string; resolve: (ok: boolean) => void } | null>(null);
  const confirm = (message: string) => new Promise<boolean>(resolve => setConfirmState({ message, resolve }));
  const closeConfirm = (ok: boolean) => {
    confirmState?.resolve(ok);
    setConfirmState(null);
  };
  const handleError = (error: unknown, context = '') => {
    console.error(`${context}:`, error);
    setError(error instanceof Error ? error.message : 'An error occurred');
    setLoading(false);
  };

  /**
   * Runs a context operation with the shared loading/error handling.
   * - rethrow: re-throw after recording the error (for callers that must react to failures)
   * - fallback: value returned on error instead of throwing
   * - manageLoading: false for lightweight reads that shouldn't toggle the global spinner
   */
  const runOperation = async <T,>(
    label: string,
    operation: () => Promise<T>,
    { rethrow = false, fallback, manageLoading = true }: { rethrow?: boolean; fallback?: T; manageLoading?: boolean } = {}
  ): Promise<T> => {
    if (manageLoading) setLoading(true);
    setError(null);
    try {
      return await operation();
    } catch (error) {
      handleError(error, label);
      if (rethrow) throw error;
      return fallback as T;
    } finally {
      if (manageLoading) setLoading(false);
    }
  };

  // Load initial data: enchere list (no lots/participants parsed) + clients directory
  useEffect(() => {
    runOperation('Loading encheres', async () => {
      const [auctionList, clientsList] = await Promise.all([
        apiService.getAuctionsList(),
        apiService.getClients()
      ]);

      // map to expected Enchere shape with empty placeholders for participants/bundles,
      // keeping any entry loadSpecificEnchere already enriched (refresh race)
      setClients(clientsList);
      setEncheres(prev => mergeAuctionList(auctionList, prev));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadSpecificEnchere = async (id: number) => {
    await runOperation('Loading specific enchere', async () => {
      // Fetch auction details and participants in parallel
      const [auctionDetails, participants] = await Promise.all([
        apiService.getAuction(id),
        apiService.getParticipants(id)
      ]);

      const normalizedParticipants = (participants || []).map((p: Participation) => ({
        ...p,
        paid: p.paid !== undefined ? p.paid : null,
      }));

      const bundles = auctionDetails.bundles || [];
      const enriched: Enchere = {
        ...auctionDetails,
        participants: normalizedParticipants,
        bundles,
        sales: buildSalesFromBundles(bundles)
          .map((lot: Lot): Sale => ({
            id: `sale_${lot.id}`,
            bundleId: lot.id,
            bundleName: lot.name || `Lot #${lot.id}`,
            participantId: lot?.soldToId || lot?.soldTo?.id,
            participantName:
              normalizedParticipants.find(p => p.client?.id === (lot?.soldToId || lot?.soldTo?.id))?.client?.name || 'Inconnu',
            bidderNumber:
              normalizedParticipants.find(p => p.client?.id === (lot?.soldToId || lot?.soldTo?.id))?.localNumber || '000',
            startingPrice: lot.startingPrice,
            finalPrice: lot.finalPrice,
            profit: (lot.finalPrice || 0) - (lot.startingPrice || 0)
          })),
      };

      setEncheres(prev => {
        const exists = prev.some(e => e.id === id);
        if (exists) {
          return prev.map(e => e.id === id ? enriched : e);
        }
        return [enriched, ...prev];
      });

      setCurrentEnchere(enriched);
    });
  };

  // Encheres (Auctions) operations
  const loadEncheres = async () => {
    await runOperation('Loading encheres', async () => {
      // List endpoint: no lots/participants parsed server-side
      const list = await apiService.getAuctionsList();
      setEncheres(list.map((l: any) => ({
        ...l,
        participants: [],
        bundles: [],
        sales: []
      })));
    });
  };

  const addEnchere = async (enchereData: Partial<Enchere>) => {
    return runOperation('Adding enchere', async () => {
      const newEnchere = await apiService.createAuction(enchereData);
      await loadEncheres();
      return newEnchere;
    }, { rethrow: true });
  };

  const deleteEnchere = async (id: number) => {
    await runOperation('Deleting enchere', async () => {
      await apiService.deleteAuction(id);
      await loadEncheres();
    }, { rethrow: true });
  };

  const updateEnchere = async (enchere: Enchere) => {
    return runOperation('Updating enchere', async () => {
      const updatedEnchere = await apiService.updateAuction(enchere);
      await loadEncheres();
      return updatedEnchere;
    }, { rethrow: true });
  };

  // Clients operations
  const loadClients = async () => {
    await runOperation('Loading clients', async () => {
      setClients(await apiService.getClients());
    }, { manageLoading: false });
  };

  const addOrUpdateClient = async (clientData: UnfinishedClient): Promise<Client> => {
    return runOperation('Adding/updating client', async () => {
      const client = clientData.id != null
        ? await apiService.updateClient(clientData as Client)
        : await apiService.createClient(clientData);

      await loadClients();
      return client;
    }, { rethrow: true });
  };

  const deleteClient = async (clientId: number) => {
    await runOperation('Deleting client', async () => {
      await apiService.deleteClient(clientId);
      await loadClients();
    }, { rethrow: true });
  };

  // Participants operations
  const addParticipant = async (enchereId: number, participantData: { client: UnfinishedClient; localNumber?: number }) => {
    await runOperation('Adding participant', async () => {
      // Always create or update the client first so edits (email, phone, address) are persisted
      const client = await addOrUpdateClient(participantData.client);

      // The form always provides a local number; the backend validates uniqueness
      await apiService.addParticipant(enchereId, client.id, participantData.localNumber, participantData.client.notes);
      await loadSpecificEnchere(enchereId);
    }, { rethrow: true });
  };

  const deleteParticipant = async (enchereId: number, clientId: number) => {
    await runOperation('Deleting participant', async () => {
      await apiService.removeParticipant(enchereId, clientId);
      await loadSpecificEnchere(enchereId);
    }, { rethrow: true });
  };

  // Bundle/Lot operations
  const addBundle = async (enchereId: number, bundleData: Partial<Lot>) => {
    return runOperation('Adding bundle', async () => {
      const lot = await apiService.createBundle(enchereId, {
        number: bundleData.number,
        name: bundleData.name,
        startingPrice: bundleData.startingPrice,
      });

      await loadSpecificEnchere(enchereId);
      return lot;
    }, { rethrow: true });
  };

  const deleteBundle = async (bundleId: number) => {
    await runOperation('Deleting bundle', async () => {
      await apiService.deleteBundle(bundleId);
      // Try to reload the parent enchere if we can find it, otherwise refresh the list
      const parent = encheres.find(e => e.bundles?.some(b => b.id === bundleId));
      if (parent) {
        await loadSpecificEnchere(parent.id);
      } else {
        await loadEncheres();
      }
    }, { rethrow: true });
  };

  const updateBundle = async (bundleData: Lot) => {
    return runOperation('Updating bundle', async () => {
      await apiService.updateBundle(bundleData);
      await loadSpecificEnchere(bundleData.enchereId);
      return true;
    }, { rethrow: true });
  };

  const addSale = async (saleData: SaleInput) => {
    await runOperation('Recording sale', async () => {
      await apiService.sellBundle(
        saleData.bundleId,
        saleData.participantId,
        saleData.finalPrice
      );

      await loadSpecificEnchere(saleData.enchereId);
    }, { rethrow: true });
  };

  // Update a global client (buyers directory / ClientDetail)
  const updateClient = async (data: Client) => {
    await runOperation('Updating client', async () => {
      await apiService.updateClient(data);
      await loadClients();
    }, { rethrow: true });
  };

  return (
    <AuctionContext.Provider value={{
      // New API-based data
      encheres,
      currentEnchere,
      setCurrentEnchere,
      clients,
      loading,
      error,
      notice,
      notify,
      confirm,

      // New API-based methods
      loadEncheres,
      loadSpecificEnchere,
      addEnchere,
      deleteEnchere,
      updateEnchere,
      loadClients,
      addOrUpdateClient,
      addParticipant,
      addBundle,
      updateBundle,
      deleteBundle,
      addSale,
      updateClient,
      deleteClient,
      deleteParticipant
    }}>
      {children}
      <Dialog open={confirmState != null} onClose={() => closeConfirm(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Confirmation</DialogTitle>
        <DialogContent>
          <Typography>{confirmState?.message}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => closeConfirm(false)}>Annuler</Button>
          <Button onClick={() => closeConfirm(true)} variant="contained" color="primary" autoFocus>
            Confirmer
          </Button>
        </DialogActions>
      </Dialog>
    </AuctionContext.Provider>
  );
};
