import { Enchere, Client, ClientSummary, Lot, Participation } from "../../../types.ts";
import { getRootUrl } from "../utils/utils.ts";
const API_BASE_URL = getRootUrl() + "/api";

class ApiService {
  async request(endpoint: string, options: { method?: string; body?: any } = {}) {
    const url = `${API_BASE_URL}${endpoint}`;
    const config: { headers: Record<string, string>; body: any; method?: string } = {
      headers: {
        'Content-Type': 'application/json',
      },
      body: null,
      ...options,
    };

    if (config.body && typeof config.body === 'object' && !(config.body instanceof FormData)) {
      config.body = JSON.stringify(config.body);
    }

    try {
      const response = await fetch(url, config);

      if (!response.ok) {
        const error = await response.json().catch(() => ({ message: 'Network error' }));
        throw new Error(error.message || `HTTP error! status: ${response.status}`);
      }

      return await response.json();
    } catch (error) {
      console.error(`API Error (${endpoint}):`, error);
      throw error;
    }
  }

  // Client endpoints
  async getClients(): Promise<Client[]> {
    return this.request('/clients');
  }

  async getClientSummary(): Promise<ClientSummary[]> {
    return this.request('/clients/summary');
  }

  async createClient(client: Partial<Client>) {
    return this.request('/clients', {
      method: 'POST',
      body: client,
    });
  }

  async updateClient(client: Client) {
    return this.request(`/clients/${client.id}`, {
      method: 'PUT',
      body: client,
    });
  }

  async deleteClient(id: number) {
    return this.request(`/clients/${id}`, {
      method: 'DELETE',
    });
  }

  async getClient(id: number): Promise<Client> {
    return this.request(`/clients/${id}`);
  }

  // Auction endpoints
  async getAuctionsList(): Promise<Enchere[]> { // lightweight list: no lots/participants parsed server-side
    return this.request('/encheres');
  }

  async createAuction(auction: Partial<Enchere>) {
    return this.request('/encheres', {
      method: 'POST',
      body: auction,
    });
  }

  async getAuction(id: number): Promise<Enchere> {
    return this.request(`/encheres/${id}`);
  }

  async updateAuction(data: Enchere) {
    return this.request(`/encheres/${data.id}`, {
      method: 'PUT',
      body: {
        name: data.name,
        date: data.date,
        address: data.address,
      },
    });
  }

  async deleteAuction(id: number) {
    return this.request(`/encheres/${id}`, {
      method: 'DELETE',
    });
  }

  async getBundles(id: number): Promise<Lot[]> {
    return this.request(`/encheres/${id}/lots`);
  }

  async createBundle(id: number, bundle: Partial<Lot>) {
    return this.request(`/encheres/${id}/lots`, {
      method: 'POST',
      body: bundle,
    });
  }

  async updateBundle(bundle: Lot) {
    return this.request(`/lots/${bundle.id}`, {
      method: 'PUT',
      body: bundle,
    });
  }

  async sellBundle(bundleId: number, clientId: number, soldPrice: number) {
    return this.request(`/lots/${bundleId}/sell`, {
      method: 'POST',
      body: { clientId, soldPrice },  // Changed from { sold_to: clientId, sold_price: soldPrice }
    });
  }

  async deleteBundle(bundleId: number) {
    return this.request(`/lots/${bundleId}`, {
      method: 'DELETE',
    });
  }

  // Participation endpoints
  async getParticipants(auctionId: number): Promise<Participation[]> {
    return this.request(`/encheres/${auctionId}/participants`);
  }

  /** Set a participation's payment status. paid: null = no bill, number = PaymentStatus value. */
  async setParticipationPaymentStatus(participationId: number, paid?: number | null) {
    return this.request(`/participation/${participationId}/payment`, { method: 'PATCH', body: { paid } });
  }

  async addParticipant(auctionId: number, clientId: number, localNumber: number | null = null, notes: string = '') {
    const body: Record<string, any> = { clientId, localNumber, notes };
    return this.request(`/encheres/${auctionId}/participants`, {
      method: 'POST',
      body,
    });
  }

  async removeParticipant(auctionId: number, clientId: number) {
    return this.request(`/encheres/${auctionId}/participants/${clientId}`, {
      method: 'DELETE',
    });
  }

  /** Copies all source participants to the target enchere, replacing its list (one atomic backend write). */
  async transferParticipants(enchereId: number, targetEnchereId: number) {
    return this.request(`/encheres/${enchereId}/participants/transfer`, {
      method: 'POST',
      body: { targetEnchereId }
    });
  }
}

export const apiService = new ApiService();
