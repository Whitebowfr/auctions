import React, { createContext, useContext, useEffect, useState } from 'react';
import { Client, Enchere, Lot, Participation, UnfinishedClient } from '../../../types';
import { apiService } from '../services/api.ts';

type Sale = {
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
  loadEncheres: () => Promise<void>;
  loadSpecificEnchere: (id: number) => Promise<void>;
  addEnchere: (enchereData: Partial<Enchere>) => Promise<Enchere | void>;
  deleteEnchere: (id: number) => Promise<void>;
  updateEnchere: (enchere: Enchere) => Promise<Enchere | void>;
  loadClients: () => Promise<void>;
  addOrUpdateClient: (clientData: UnfinishedClient) => Promise<Client>;
  deleteClient: (clientId: number) => Promise<void>;
  addParticipant: (enchereId: number, participantData: { client: UnfinishedClient; localNumber?: number }) => Promise<void>;
  deleteParticipant: (enchereId: number, participantId: number) => Promise<void>;
  addBundle: (enchereId: number, bundleData: Partial<Lot>) => Promise<Lot | void>;
  updateBundle: (bundleData: Lot) => Promise<boolean | void>;
  deleteBundle: (bundleId: number) => Promise<void>;
  addSale: (saleData: Sale) => Promise<void>;
  getClientPurchases: (enchereId: number, clientId: number) => Promise<unknown[]>;
  updateClient: (data: Client) => Promise<void>;
};

const AuctionContext = createContext<AuctionContextValue | undefined>(undefined);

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

      // map to expected Enchere shape with empty placeholders for participants/bundles/sales
      setClients(clientsList);
      setEncheres(auctionList.map((l: any) => ({
        ...l,
        participants: [],
        bundles: [],
        sales: []
      })));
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
        sales: bundles
          .filter((lot: Lot) => lot.soldTo !== null || lot.soldToId !== null)
          .map((lot: Lot) => ({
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
            profit: (lot.finalPrice || 0) - (lot.startingPrice || 0),
            date: new Date().toLocaleDateString(),
            notes: ''
          })),
      } as Enchere;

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
        managementFeeRate: l.managementFeeRate || 11.9,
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

      // Use the provided local number, otherwise the next available one
      const enchere = encheres.find(e => e.id === enchereId);
      let localNumber: number;
      if (participantData.localNumber) {
        localNumber = participantData.localNumber;
      } else {
        const usedNumbers = (enchere?.participants || [])
          .map(p => p.localNumber)
          .filter((num: number) => !isNaN(num));

        localNumber = 1;
        while (usedNumbers.includes(localNumber)) {
          localNumber++;
        }
      }

      await apiService.addParticipant(enchereId, client.id, localNumber, participantData.client.notes);
      await loadSpecificEnchere(enchereId);
    }, { rethrow: true });
  };

  const deleteParticipant = async (enchereId: number, participantId: number) => {
    await runOperation('Deleting participant', async () => {
      await apiService.removeParticipant(enchereId, participantId);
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

  const addSale = async (saleData: Sale) => {
    await runOperation('Recording sale', async () => {
      await apiService.sellBundle(
        saleData.bundleId,
        saleData.participantId,
        saleData.finalPrice
      );

      await loadSpecificEnchere(saleData.enchereId);
    }, { rethrow: true });
  };

  const getClientPurchases = async (enchereId: number, clientId: number) => {
    return runOperation('Getting client purchases',
      () => apiService.getClientPurchases(enchereId, clientId),
      { manageLoading: false, fallback: [] }
    );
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
      getClientPurchases,
      updateClient,
      deleteClient,
      deleteParticipant
    }}>
      {children}
    </AuctionContext.Provider>
  );
};
