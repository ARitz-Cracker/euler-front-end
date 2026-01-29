import { LitElement, html, css } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import type { Address } from 'viem';
import {
  EVC_ADDRESS,
  createClient,
  scanPositions,
  type PositionInfo,
  type VaultInfo,
} from '../euler.js';
import { evaultAbi } from '../abi.js';
import { walletManager, type WalletState } from '../wallet.js';
import {
  createWallet,
  createPublic,
  getWalletBalance,
  executeAction,
  type ActionType,
  type ActionContext,
} from '../transactions.js';

@customElement('euler-app')
export class EulerApp extends LitElement {
  static styles = css`
    :host {
      display: block;
      min-height: 100vh;
      padding: 2rem;
      max-width: 1200px;
      margin: 0 auto;
    }

    header {
      margin-bottom: 2rem;
    }

    .header-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      flex-wrap: wrap;
    }

    h1 {
      font-size: 1.5rem;
      font-weight: 600;
      margin: 0 0 1rem 0;
    }

    .info {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      font-size: 0.875rem;
      color: var(--text-secondary, #8b949e);
    }

    .info-item {
      display: flex;
      gap: 0.5rem;
    }

    .info-label {
      font-weight: 500;
      min-width: 4rem;
    }

    .info-value {
      font-family: monospace;
      word-break: break-all;
    }

    .info-value.default {
      opacity: 0.6;
    }

    .controls {
      display: flex;
      gap: 1rem;
      margin: 1.5rem 0;
    }

    button {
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

    button:hover:not(:disabled) {
      background: var(--bg-tertiary, #21262d);
    }

    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    button.primary {
      background: var(--accent-blue, #58a6ff);
      border-color: var(--accent-blue, #58a6ff);
      color: #000;
    }

    button.primary:hover:not(:disabled) {
      background: #79b8ff;
    }

    .positions {
      display: grid;
      gap: 1rem;
      margin-top: 1.5rem;
    }

    @media (min-width: 768px) {
      .positions {
        grid-template-columns: repeat(2, 1fr);
      }
    }

    .empty-state {
      text-align: center;
      padding: 3rem;
      color: var(--text-secondary, #8b949e);
    }

    .position-count {
      font-size: 0.875rem;
      color: var(--text-secondary, #8b949e);
      margin-top: 1rem;
    }

    .error-state {
      text-align: center;
      padding: 2rem;
      background: rgba(248, 81, 73, 0.1);
      border: 1px solid var(--accent-red, #f85149);
      border-radius: 8px;
      color: var(--accent-red, #f85149);
      margin-top: 1rem;
    }

    .error-state pre {
      margin-top: 1rem;
      text-align: left;
      font-size: 0.75rem;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }

    .connect-prompt {
      text-align: center;
      padding: 3rem;
      color: var(--text-secondary, #8b949e);
    }

    .connect-prompt p {
      margin-bottom: 1rem;
    }
  `;

  @state() private positions: PositionInfo[] = [];
  @state() private knownIndices: number[] = [];
  @state() private scanProgress = { scanned: 0, total: 256 };
  @state() private isScanning = false;
  @state() private walletState: WalletState = { status: 'disconnected' };
  @state() private error: string | null = null;
  @state() private activeAction: ActionContext | null = null;
  @state() private modalStatus = '';
  @state() private modalStatusType: 'pending' | 'success' | 'error' = 'pending';
  @state() private modalProcessing = false;

  private unsubscribeWallet?: () => void;

  get isConnected(): boolean {
    return this.walletState.status === 'connected';
  }

  get userAddress(): Address | null {
    return this.walletState.status === 'connected'
      ? this.walletState.address
      : null;
  }

  connectedCallback() {
    super.connectedCallback();
    this.unsubscribeWallet = walletManager.subscribe((state) => {
      const previousAddress = this.walletState.status === 'connected'
        ? this.walletState.address
        : null;
      const newAddress = state.status === 'connected'
        ? state.address
        : null;

      this.walletState = state;

      // If address changed and now connected, rescan
      if (previousAddress !== newAddress && newAddress) {
        this.knownIndices = [];
        this.positions = [];
        this.error = null;
        this.startScan();
      }

      // If disconnected, clear positions
      if (!newAddress) {
        this.positions = [];
        this.knownIndices = [];
        this.error = null;
      }
    });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.unsubscribeWallet?.();
  }

  private async startScan() {
    if (this.isScanning) return;
    if (!this.isConnected || !this.userAddress) {
      this.error = 'Please connect your wallet first';
      return;
    }

    const provider = walletManager.getProvider();
    if (!provider) {
      this.error = 'Wallet provider not available';
      return;
    }

    this.isScanning = true;
    this.positions = [];
    this.error = null;
    this.scanProgress = { scanned: 0, total: 256 };

    const client = createClient(provider);

    try {
      for await (const event of scanPositions(client, this.userAddress, {
        priorityIndices: this.knownIndices,
      })) {
        if (event.type === 'position') {
          this.positions = [...this.positions, event.data];
          // Track known indices for faster refresh
          if (!this.knownIndices.includes(event.data.subAccountIndex)) {
            this.knownIndices = [...this.knownIndices, event.data.subAccountIndex];
          }
        } else if (event.type === 'progress') {
          this.scanProgress = { scanned: event.scanned, total: event.total };
        }
      }
    } catch (error) {
      console.error('Scan failed:', error);
      this.error = error instanceof Error ? error.message : String(error);
    } finally {
      this.isScanning = false;
    }
  }

  private handleRefresh() {
    this.startScan();
  }

  private async handlePositionAction(e: CustomEvent) {
    const { action, vault, subAccountAddress, position } = e.detail as {
      action: ActionType;
      vault: VaultInfo;
      subAccountAddress: Address;
      position: PositionInfo;
    };

    const provider = walletManager.getProvider();
    if (!provider || !this.userAddress) return;

    const client = createPublic(provider);
    let maxAmount = 0n;

    if (action === 'withdraw') {
      const col = position.collateralBalances.find(
        (c) => c.vault.address === vault.address
      );
      maxAmount = col?.assets ?? 0n;
    } else if (action === 'repay') {
      maxAmount = position.debt?.amount ?? 0n;
    } else if (action === 'deposit') {
      try {
        maxAmount = await getWalletBalance(client, vault.assetAddress, this.userAddress);
      } catch (err) {
        console.error('Failed to fetch wallet balance:', err);
      }
    } else if (action === 'borrow') {
      if (
        position.debt &&
        position.debt.amount > 0n &&
        position.liquidity &&
        position.liquidity.collateralValue > position.liquidity.liabilityValue
      ) {
        const excess = position.liquidity.collateralValue - position.liquidity.liabilityValue;
        maxAmount = position.debt.amount * excess / position.liquidity.liabilityValue;
      }
    }

    // Health preview data
    let collateralWeightedValue: bigint | undefined;
    let collateralAssets: bigint | undefined;

    if (action === 'deposit' || action === 'withdraw') {
      // Get per-collateral weighted value from accountLiquidityFull
      if (position.controllers.length > 0) {
        try {
          const result = (await client.readContract({
            address: position.controllers[0],
            abi: evaultAbi,
            functionName: 'accountLiquidityFull',
            args: [subAccountAddress, false],
          })) as [Address[], bigint[], bigint];

          const [collaterals, collateralValues] = result;
          const idx = (collaterals as Address[]).findIndex(
            (addr) => addr.toLowerCase() === vault.address.toLowerCase()
          );
          if (idx >= 0) {
            collateralWeightedValue = (collateralValues as bigint[])[idx];
          }
        } catch (err) {
          console.error('Failed to fetch accountLiquidityFull:', err);
        }
      }

      const col = position.collateralBalances.find(
        (c) => c.vault.address === vault.address
      );
      collateralAssets = col?.assets;
    }

    const activeCollaterals = position.collateralBalances.filter((c) => c.assets > 0n);
    const primaryCollateral = activeCollaterals[0];

    this.activeAction = {
      action,
      vaultAddress: vault.address,
      assetAddress: vault.assetAddress,
      assetSymbol: vault.assetSymbol,
      assetDecimals: vault.assetDecimals,
      subAccountAddress,
      maxAmount,
      collateralValue: position.liquidity?.collateralValue,
      liabilityValue: position.liquidity?.liabilityValue,
      debtAmount: position.debt?.amount,
      debtDecimals: position.debt?.vault.assetDecimals,
      collateralAssets,
      collateralWeightedValue,
      currentHealthScore: position.liquidity?.healthScore,
      borrowLTV: primaryCollateral?.borrowLTV,
      liquidationLTV: primaryCollateral?.liquidationLTV,
    };
    this.modalStatus = '';
    this.modalStatusType = 'pending';
    this.modalProcessing = false;
  }

  private async handleActionSubmit(e: CustomEvent) {
    if (!this.activeAction || !this.userAddress) return;

    const provider = walletManager.getProvider();
    if (!provider) return;

    const { amount } = e.detail as { amount: bigint };

    this.modalProcessing = true;
    this.modalStatus = 'Preparing...';
    this.modalStatusType = 'pending';

    try {
      const wallet = createWallet(provider);
      const client = createPublic(provider);

      await executeAction(
        wallet,
        client,
        this.activeAction,
        amount,
        this.userAddress,
        (status) => {
          this.modalStatus = status;
        }
      );

      this.modalStatus = 'Success!';
      this.modalStatusType = 'success';
      this.modalProcessing = false;

      setTimeout(() => {
        this.activeAction = null;
        this.startScan();
      }, 1500);
    } catch (err) {
      console.error('Transaction failed:', err);
      this.modalStatus = err instanceof Error ? err.message : String(err);
      this.modalStatusType = 'error';
      this.modalProcessing = false;
    }
  }

  private handleActionClose() {
    this.activeAction = null;
  }

  render() {
    return html`
      <header>
        <div class="header-top">
          <h1>Euler V2 Position Viewer</h1>
          <wallet-button></wallet-button>
        </div>
        ${this.isConnected
          ? html`
              <div class="info">
                <div class="info-item">
                  <span class="info-label">User:</span>
                  <span class="info-value">${this.userAddress}</span>
                </div>
                <div class="info-item">
                  <span class="info-label">EVC:</span>
                  <span class="info-value">${EVC_ADDRESS}</span>
                </div>
              </div>
            `
          : ''}
      </header>

      ${this.isConnected
        ? html`
            <scan-progress
              .current=${this.scanProgress.scanned}
              .total=${this.scanProgress.total}
              .isScanning=${this.isScanning}
            ></scan-progress>

            <div class="controls">
              <button
                class="primary"
                @click=${this.handleRefresh}
                ?disabled=${this.isScanning}
              >
                ${this.isScanning ? 'Scanning...' : 'Refresh'}
              </button>
            </div>

            ${this.error
              ? html`
                  <div class="error-state">
                    <strong>Error during scan</strong>
                    <pre>${this.error}</pre>
                  </div>
                `
              : this.positions.length > 0
                ? html`
                    <div class="position-count">
                      Found ${this.positions.length} active position${this.positions.length !== 1 ? 's' : ''}
                    </div>
                    <div class="positions">
                      ${this.positions.map(
                        (pos) => html`<position-card
                          .position=${pos}
                          @position-action=${this.handlePositionAction}
                        ></position-card>`
                      )}
                    </div>
                  `
                : !this.isScanning
                  ? html`<div class="empty-state">No active positions found for this address</div>`
                  : ''}
          `
        : html`
            <div class="connect-prompt">
              <p>Connect your wallet to view your Euler V2 positions</p>
            </div>
          `}

      ${this.activeAction
        ? html`
            <action-modal
              .action=${this.activeAction.action}
              .assetSymbol=${this.activeAction.assetSymbol}
              .assetDecimals=${this.activeAction.assetDecimals}
              .maxAmount=${this.activeAction.maxAmount}
              .collateralValue=${this.activeAction.collateralValue}
              .liabilityValue=${this.activeAction.liabilityValue}
              .debtAmount=${this.activeAction.debtAmount}
              .debtDecimals=${this.activeAction.debtDecimals}
              .collateralAssets=${this.activeAction.collateralAssets}
              .collateralWeightedValue=${this.activeAction.collateralWeightedValue}
              .currentHealthScore=${this.activeAction.currentHealthScore}
              .borrowLTV=${this.activeAction.borrowLTV}
              .liquidationLTV=${this.activeAction.liquidationLTV}
              .statusMessage=${this.modalStatus}
              .statusType=${this.modalStatusType}
              .processing=${this.modalProcessing}
              @action-submit=${this.handleActionSubmit}
              @action-close=${this.handleActionClose}
            ></action-modal>
          `
        : ''}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'euler-app': EulerApp;
  }
}
