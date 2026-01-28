import type { Address } from 'viem';

// EIP-6963 types
export interface EIP6963ProviderInfo {
  uuid: string;
  name: string;
  icon: string;
  rdns: string;
}

export interface EIP6963ProviderDetail {
  info: EIP6963ProviderInfo;
  provider: EIP1193Provider;
}

export interface EIP1193Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on(event: string, listener: (...args: unknown[]) => void): void;
  removeListener(event: string, listener: (...args: unknown[]) => void): void;
}

export interface EIP6963AnnounceProviderEvent extends CustomEvent {
  detail: EIP6963ProviderDetail;
}

export type WalletState =
  | { status: 'disconnected' }
  | { status: 'connecting' }
  | { status: 'connected'; address: Address; providerInfo: EIP6963ProviderInfo };

export type WalletListener = (state: WalletState) => void;

class WalletManager {
  private providers: Map<string, EIP6963ProviderDetail> = new Map();
  private currentProvider: EIP6963ProviderDetail | null = null;
  private state: WalletState = { status: 'disconnected' };
  private listeners: Set<WalletListener> = new Set();

  constructor() {
    if (typeof window !== 'undefined') {
      this.setupEIP6963();
    }
  }

  private setupEIP6963() {
    window.addEventListener('eip6963:announceProvider', ((event: EIP6963AnnounceProviderEvent) => {
      const { info, provider } = event.detail;
      this.providers.set(info.uuid, { info, provider });
      this.notifyListeners();
    }) as EventListener);

    // Request providers to announce themselves
    window.dispatchEvent(new Event('eip6963:requestProvider'));
  }

  private notifyListeners() {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  subscribe(listener: WalletListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  getState(): WalletState {
    return this.state;
  }

  getProviders(): EIP6963ProviderDetail[] {
    return Array.from(this.providers.values());
  }

  async connect(providerUuid: string): Promise<void> {
    const providerDetail = this.providers.get(providerUuid);
    if (!providerDetail) {
      throw new Error('Provider not found');
    }

    this.state = { status: 'connecting' };
    this.notifyListeners();

    try {
      const accounts = (await providerDetail.provider.request({
        method: 'eth_requestAccounts',
      })) as string[];

      if (accounts.length === 0) {
        throw new Error('No accounts returned');
      }

      this.currentProvider = providerDetail;
      this.state = {
        status: 'connected',
        address: accounts[0] as Address,
        providerInfo: providerDetail.info,
      };

      // Listen for account changes
      providerDetail.provider.on('accountsChanged', this.handleAccountsChanged);
      providerDetail.provider.on('disconnect', this.handleDisconnect);
    } catch (error) {
      this.state = { status: 'disconnected' };
      throw error;
    } finally {
      this.notifyListeners();
    }
  }

  private handleAccountsChanged = (accounts: unknown) => {
    const accountList = accounts as string[];
    if (accountList.length === 0) {
      this.disconnect();
    } else if (this.state.status === 'connected') {
      this.state = {
        ...this.state,
        address: accountList[0] as Address,
      };
      this.notifyListeners();
    }
  };

  private handleDisconnect = () => {
    this.disconnect();
  };

  disconnect(): void {
    if (this.currentProvider) {
      this.currentProvider.provider.removeListener('accountsChanged', this.handleAccountsChanged);
      this.currentProvider.provider.removeListener('disconnect', this.handleDisconnect);
      this.currentProvider = null;
    }
    this.state = { status: 'disconnected' };
    this.notifyListeners();
  }

  getProvider(): EIP1193Provider | null {
    return this.currentProvider?.provider ?? null;
  }
}

export const walletManager = new WalletManager();
