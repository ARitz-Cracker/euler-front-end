import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { walletManager, type WalletState, type EIP6963ProviderDetail } from '../wallet.js';

@customElement('wallet-button')
export class WalletButton extends LitElement {
  static styles = css`
    :host {
      display: block;
    }

    .wallet-button {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem 1rem;
      font-size: 0.875rem;
      font-weight: 500;
      border-radius: 6px;
      border: 1px solid var(--border-color, #30363d);
      background: var(--bg-secondary, #161b22);
      color: var(--text-primary, #f0f6fc);
      cursor: pointer;
      transition: background 0.15s ease;
    }

    .wallet-button:hover:not(:disabled) {
      background: var(--bg-tertiary, #21262d);
    }

    .wallet-button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .wallet-button.connected {
      border-color: var(--accent-green, #3fb950);
    }

    .wallet-icon {
      width: 20px;
      height: 20px;
      border-radius: 4px;
    }

    .address {
      font-family: monospace;
      font-size: 0.8rem;
    }

    .modal-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.7);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
    }

    .modal {
      background: var(--bg-secondary, #161b22);
      border: 1px solid var(--border-color, #30363d);
      border-radius: 12px;
      padding: 1.5rem;
      min-width: 320px;
      max-width: 400px;
    }

    .modal-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1rem;
    }

    .modal-title {
      font-size: 1.125rem;
      font-weight: 600;
      margin: 0;
    }

    .close-button {
      background: none;
      border: none;
      color: var(--text-secondary, #8b949e);
      cursor: pointer;
      font-size: 1.5rem;
      line-height: 1;
      padding: 0;
    }

    .close-button:hover {
      color: var(--text-primary, #f0f6fc);
    }

    .provider-list {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .provider-item {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.75rem;
      border: 1px solid var(--border-color, #30363d);
      border-radius: 8px;
      background: var(--bg-tertiary, #21262d);
      cursor: pointer;
      transition: border-color 0.15s ease;
    }

    .provider-item:hover {
      border-color: var(--accent-blue, #58a6ff);
    }

    .provider-icon {
      width: 32px;
      height: 32px;
      border-radius: 8px;
    }

    .provider-name {
      font-weight: 500;
    }

    .no-providers {
      text-align: center;
      color: var(--text-secondary, #8b949e);
      padding: 1rem;
    }

    .connected-info {
      text-align: center;
      padding: 1rem 0;
    }

    .connected-address {
      font-family: monospace;
      font-size: 0.875rem;
      color: var(--text-secondary, #8b949e);
      word-break: break-all;
      margin: 0.5rem 0 1rem;
    }

    .disconnect-button {
      width: 100%;
      padding: 0.75rem;
      font-size: 0.875rem;
      font-weight: 500;
      border-radius: 6px;
      border: 1px solid var(--accent-red, #f85149);
      background: transparent;
      color: var(--accent-red, #f85149);
      cursor: pointer;
      transition: background 0.15s ease;
    }

    .disconnect-button:hover {
      background: rgba(248, 81, 73, 0.1);
    }
  `;

  @state() private walletState: WalletState = { status: 'disconnected' };
  @state() private providers: EIP6963ProviderDetail[] = [];
  @state() private showModal = false;

  private unsubscribe?: () => void;

  connectedCallback() {
    super.connectedCallback();
    this.unsubscribe = walletManager.subscribe((state) => {
      this.walletState = state;
      this.providers = walletManager.getProviders();
    });
    // Initial providers fetch
    this.providers = walletManager.getProviders();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.unsubscribe?.();
  }

  private handleButtonClick() {
    this.showModal = true;
  }

  private handleCloseModal() {
    this.showModal = false;
  }

  private handleOverlayClick(e: Event) {
    if (e.target === e.currentTarget) {
      this.showModal = false;
    }
  }

  private async handleProviderSelect(uuid: string) {
    try {
      await walletManager.connect(uuid);
      this.showModal = false;
      this.dispatchEvent(new CustomEvent('wallet-connected', {
        detail: { address: (this.walletState as { address: string }).address },
        bubbles: true,
        composed: true,
      }));
    } catch (error) {
      console.error('Failed to connect wallet:', error);
    }
  }

  private handleDisconnect() {
    walletManager.disconnect();
    this.showModal = false;
    this.dispatchEvent(new CustomEvent('wallet-disconnected', {
      bubbles: true,
      composed: true,
    }));
  }

  private truncateAddress(address: string): string {
    return `${address.slice(0, 6)}...${address.slice(-4)}`;
  }

  render() {
    const isConnected = this.walletState.status === 'connected';
    const isConnecting = this.walletState.status === 'connecting';

    return html`
      <button
        class="wallet-button ${isConnected ? 'connected' : ''}"
        @click=${this.handleButtonClick}
        ?disabled=${isConnecting}
      >
        ${isConnected
          ? html`
              <img
                class="wallet-icon"
                src=${this.walletState.providerInfo.icon}
                alt=${this.walletState.providerInfo.name}
              />
              <span class="address">${this.truncateAddress(this.walletState.address)}</span>
            `
          : isConnecting
            ? 'Connecting...'
            : 'Connect Wallet'}
      </button>

      ${this.showModal ? this.renderModal() : ''}
    `;
  }

  private renderModal() {
    const isConnected = this.walletState.status === 'connected';

    return html`
      <div class="modal-overlay" @click=${this.handleOverlayClick}>
        <div class="modal">
          <div class="modal-header">
            <h3 class="modal-title">${isConnected ? 'Wallet Connected' : 'Connect Wallet'}</h3>
            <button class="close-button" @click=${this.handleCloseModal}>&times;</button>
          </div>

          ${isConnected
            ? html`
                <div class="connected-info">
                  <img
                    class="provider-icon"
                    src=${this.walletState.providerInfo.icon}
                    alt=${this.walletState.providerInfo.name}
                  />
                  <p class="connected-address">${this.walletState.address}</p>
                  <button class="disconnect-button" @click=${this.handleDisconnect}>
                    Disconnect
                  </button>
                </div>
              `
            : this.providers.length > 0
              ? html`
                  <div class="provider-list">
                    ${this.providers.map(
                      (p) => html`
                        <div
                          class="provider-item"
                          @click=${() => this.handleProviderSelect(p.info.uuid)}
                        >
                          <img class="provider-icon" src=${p.info.icon} alt=${p.info.name} />
                          <span class="provider-name">${p.info.name}</span>
                        </div>
                      `
                    )}
                  </div>
                `
              : html`
                  <div class="no-providers">
                    No wallets detected. Please install a wallet extension.
                  </div>
                `}
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'wallet-button': WalletButton;
  }
}
