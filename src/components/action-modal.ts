import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { formatUnits, parseUnits } from 'viem';
import type { ActionType } from '../transactions.js';

const ACTION_LABELS: Record<ActionType, string> = {
  deposit: 'Deposit',
  withdraw: 'Withdraw',
  borrow: 'Borrow',
  repay: 'Repay',
};

@customElement('action-modal')
export class ActionModal extends LitElement {
  static styles = css`
    :host {
      display: block;
    }

    .overlay {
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
      min-width: 360px;
      max-width: 440px;
      width: 100%;
    }

    .modal-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1.5rem;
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

    .input-group {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin-bottom: 1rem;
    }

    .input-label {
      font-size: 0.875rem;
      color: var(--text-secondary, #8b949e);
    }

    .input-row {
      display: flex;
      gap: 0.5rem;
    }

    .amount-input {
      flex: 1;
      padding: 0.75rem;
      font-size: 1rem;
      font-family: monospace;
      background: var(--bg-tertiary, #21262d);
      border: 1px solid var(--border-color, #30363d);
      border-radius: 6px;
      color: var(--text-primary, #f0f6fc);
      outline: none;
    }

    .amount-input:focus {
      border-color: var(--accent-blue, #58a6ff);
    }

    .amount-input:disabled {
      opacity: 0.5;
    }

    .max-button {
      padding: 0.75rem 1rem;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      border-radius: 6px;
      border: 1px solid var(--border-color, #30363d);
      background: var(--bg-tertiary, #21262d);
      color: var(--accent-blue, #58a6ff);
      cursor: pointer;
    }

    .max-button:hover:not(:disabled) {
      background: var(--bg-secondary, #161b22);
    }

    .max-button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .balance-info {
      font-size: 0.75rem;
      color: var(--text-muted, #6e7681);
      font-family: monospace;
    }

    .actions {
      display: flex;
      gap: 0.75rem;
      margin-top: 1.5rem;
    }

    .submit-button {
      flex: 1;
      padding: 0.75rem;
      font-size: 0.875rem;
      font-weight: 600;
      border-radius: 6px;
      border: 1px solid var(--accent-blue, #58a6ff);
      background: var(--accent-blue, #58a6ff);
      color: #000;
      cursor: pointer;
      transition: background 0.15s ease;
    }

    .submit-button:hover:not(:disabled) {
      background: #79b8ff;
    }

    .submit-button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .cancel-button {
      padding: 0.75rem 1.5rem;
      font-size: 0.875rem;
      font-weight: 500;
      border-radius: 6px;
      border: 1px solid var(--border-color, #30363d);
      background: var(--bg-tertiary, #21262d);
      color: var(--text-primary, #f0f6fc);
      cursor: pointer;
    }

    .cancel-button:hover:not(:disabled) {
      background: var(--bg-secondary, #161b22);
    }

    .cancel-button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .status {
      margin-top: 1rem;
      font-size: 0.875rem;
      text-align: center;
    }

    .status.pending {
      color: var(--accent-blue, #58a6ff);
    }

    .status.success {
      color: var(--accent-green, #3fb950);
    }

    .status.error {
      color: var(--accent-red, #f85149);
      word-break: break-word;
    }

    .health-preview {
      margin-top: 0.75rem;
      padding: 0.75rem;
      background: var(--bg-tertiary, #21262d);
      border-radius: 6px;
      border: 1px solid var(--border-color, #30363d);
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
    }

    .health-preview-title {
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--text-secondary, #8b949e);
      margin-bottom: 0.125rem;
    }

    .stat-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.8125rem;
    }

    .stat-label {
      color: var(--text-secondary, #8b949e);
      font-size: 0.75rem;
    }

    .stat-values {
      display: flex;
      align-items: center;
      gap: 0.375rem;
      font-family: monospace;
    }

    .stat-arrow {
      color: var(--text-muted, #6e7681);
    }

    .stat-value {
      font-weight: 600;
    }

    .stat-suffix {
      color: var(--text-muted, #6e7681);
      font-weight: 400;
    }

    .stat-value.healthy {
      color: var(--accent-green, #3fb950);
    }

    .stat-value.warning {
      color: var(--accent-yellow, #d29922);
    }

    .stat-value.danger {
      color: var(--accent-red, #f85149);
    }
  `;

  @property({ type: String }) action: ActionType = 'deposit';
  @property({ type: String }) assetSymbol = '';
  @property({ type: Number }) assetDecimals = 18;
  @property({ type: Object }) maxAmount: bigint = 0n;
  @property({ type: String }) statusMessage = '';
  @property({ type: String }) statusType: 'pending' | 'success' | 'error' = 'pending';
  @property({ type: Boolean }) processing = false;
  // Health preview data
  @property({ type: Object }) collateralValue?: bigint;
  @property({ type: Object }) liabilityValue?: bigint;
  @property({ type: Object }) debtAmount?: bigint;
  @property({ type: Number }) debtDecimals?: number;
  @property({ type: Object }) collateralAssets?: bigint;
  @property({ type: Object }) collateralWeightedValue?: bigint;
  @property({ type: Number }) currentHealthScore?: number;
  @property({ type: Number }) borrowLTV?: number;
  @property({ type: Number }) liquidationLTV?: number;

  @state() private inputValue = '';

  private get parsedAmount(): bigint | null {
    try {
      if (!this.inputValue || this.inputValue === '0') return null;
      return parseUnits(this.inputValue, this.assetDecimals);
    } catch {
      return null;
    }
  }

  private get isValid(): boolean {
    const amount = this.parsedAmount;
    return amount !== null && amount > 0n;
  }

  private getNewValues(): { collateral: bigint; liability: bigint } | null {
    const amount = this.parsedAmount;
    if (!amount || amount <= 0n) return null;

    const cv = this.collateralValue;
    const lv = this.liabilityValue;
    if (cv === undefined || lv === undefined) return null;

    let newCollateral = cv;
    let newLiability = lv;

    if (this.action === 'borrow' || this.action === 'repay') {
      const da = this.debtAmount;
      if (!da || da <= 0n || lv <= 0n) return null;

      if (this.action === 'borrow') {
        newLiability = lv + (lv * amount) / da;
      } else {
        const reduction = (lv * amount) / da;
        newLiability = reduction >= lv ? 0n : lv - reduction;
      }
    }

    if (this.action === 'deposit' || this.action === 'withdraw') {
      const wcv = this.collateralWeightedValue;
      const existing = this.collateralAssets;
      if (!wcv || wcv <= 0n || !existing || existing <= 0n) return null;

      if (this.action === 'deposit') {
        newCollateral = cv + (wcv * amount) / existing;
      } else {
        const reduction = (wcv * amount) / existing;
        newCollateral = reduction >= cv ? 0n : cv - reduction;
      }
    }

    return { collateral: newCollateral, liability: newLiability };
  }

  private computeStats(cv: bigint, lv: bigint): {
    health: number;
    ltv: number;
    priceDrop: number;
  } {
    if (lv <= 0n) return { health: Infinity, ltv: 0, priceDrop: 1 };

    const health = Number(cv * 10000n / lv) / 10000;

    const bLTV = this.borrowLTV;
    const lLTV = this.liquidationLTV;
    if (!bLTV || bLTV <= 0 || !lLTV || lLTV <= 0) {
      return { health, ltv: 0, priceDrop: 0 };
    }

    const maxLtvFrac = bLTV / 10000;
    const liqLtvFrac = lLTV / 10000;
    const cvNum = Number(formatUnits(cv, 18));
    const lvNum = Number(formatUnits(lv, 18));
    const rawCollateral = cvNum / maxLtvFrac;
    const ltv = rawCollateral > 0 ? lvNum / rawCollateral : 0;

    let priceDrop = 0;
    if (liqLtvFrac > 0 && rawCollateral > 0) {
      const liqThreshold = lvNum / liqLtvFrac;
      priceDrop = 1 - liqThreshold / rawCollateral;
    }

    return { health, ltv, priceDrop };
  }

  private healthClass(score: number): string {
    if (score === Infinity) return 'healthy';
    if (score < 1.1) return 'danger';
    if (score < 1.25) return 'warning';
    return 'healthy';
  }

  private formatHealth(score: number): string {
    if (score === Infinity) return 'No debt';
    if (score <= 0) return '0.00x';
    return `${score.toFixed(2)}x`;
  }

  private formatPercent(value: number): string {
    return `${(value * 100).toFixed(2)}%`;
  }

  private renderHealthPreview() {
    if (
      this.currentHealthScore === undefined ||
      !this.collateralValue ||
      !this.liabilityValue ||
      this.liabilityValue <= 0n
    ) {
      return '';
    }

    const current = this.computeStats(this.collateralValue, this.liabilityValue);
    const newValues = this.getNewValues();
    const preview = newValues
      ? this.computeStats(newValues.collateral, newValues.liability)
      : null;

    const maxLtvFrac = (this.borrowLTV ?? 0) / 10000;

    return html`
      <div class="health-preview">
        <div class="health-preview-title">Position Impact</div>

        <div class="stat-row">
          <span class="stat-label">Health</span>
          <div class="stat-values">
            <span class="stat-value ${this.healthClass(current.health)}">${this.formatHealth(current.health)}</span>
            ${preview ? html`
              <span class="stat-arrow">&rarr;</span>
              <span class="stat-value ${this.healthClass(preview.health)}">${this.formatHealth(preview.health)}</span>
            ` : ''}
          </div>
        </div>

        ${current.ltv > 0 ? html`
          <div class="stat-row">
            <span class="stat-label">LTV</span>
            <div class="stat-values">
              <span class="stat-value">${this.formatPercent(current.ltv)}</span>
              ${preview && preview.ltv > 0 ? html`
                <span class="stat-arrow">&rarr;</span>
                <span class="stat-value ${preview.ltv > maxLtvFrac ? 'danger' : ''}">${this.formatPercent(preview.ltv)}</span>
              ` : ''}
              ${maxLtvFrac > 0 ? html`
                <span class="stat-suffix">/ ${(maxLtvFrac * 100).toFixed(0)}%</span>
              ` : ''}
            </div>
          </div>
        ` : ''}

        ${current.priceDrop > 0 ? html`
          <div class="stat-row">
            <span class="stat-label">Liq. price drop</span>
            <div class="stat-values">
              <span class="stat-value ${current.priceDrop < 0.15 ? 'danger' : current.priceDrop < 0.25 ? 'warning' : ''}">-${this.formatPercent(current.priceDrop)}</span>
              ${preview && preview.priceDrop > 0 ? html`
                <span class="stat-arrow">&rarr;</span>
                <span class="stat-value ${preview.priceDrop < 0.15 ? 'danger' : preview.priceDrop < 0.25 ? 'warning' : ''}">-${this.formatPercent(preview.priceDrop)}</span>
              ` : ''}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  private handleInput(e: Event) {
    const input = e.target as HTMLInputElement;
    // Only allow digits and one decimal point
    const cleaned = input.value.replace(/[^0-9.]/g, '').replace(/(\..*?)\..*/g, '$1');
    this.inputValue = cleaned;
  }

  private handleMax() {
    this.inputValue = formatUnits(this.maxAmount, this.assetDecimals);
  }

  private handleSubmit() {
    const amount = this.parsedAmount;
    if (!amount || amount <= 0n) return;

    this.dispatchEvent(
      new CustomEvent('action-submit', {
        detail: { amount },
        bubbles: true,
        composed: true,
      })
    );
  }

  private handleClose() {
    if (this.processing) return;
    this.dispatchEvent(
      new CustomEvent('action-close', {
        bubbles: true,
        composed: true,
      })
    );
  }

  private handleOverlayClick(e: Event) {
    if (e.target === e.currentTarget) {
      this.handleClose();
    }
  }

  private handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Enter' && this.isValid && !this.processing) {
      this.handleSubmit();
    }
  }

  render() {
    const label = ACTION_LABELS[this.action];
    const maxFormatted = formatUnits(this.maxAmount, this.assetDecimals);

    return html`
      <div class="overlay" @click=${this.handleOverlayClick}>
        <div class="modal">
          <div class="modal-header">
            <h3 class="modal-title">${label} ${this.assetSymbol}</h3>
            <button
              class="close-button"
              @click=${this.handleClose}
              ?disabled=${this.processing}
            >&times;</button>
          </div>

          <div class="input-group">
            <span class="input-label">Amount</span>
            <div class="input-row">
              <input
                class="amount-input"
                type="text"
                inputmode="decimal"
                placeholder="0.0"
                .value=${this.inputValue}
                @input=${this.handleInput}
                @keydown=${this.handleKeyDown}
                ?disabled=${this.processing}
              />
              <button
                class="max-button"
                @click=${this.handleMax}
                ?disabled=${this.processing}
              >Max</button>
            </div>
            <span class="balance-info">
              Available: ${Number(maxFormatted).toLocaleString(undefined, { maximumFractionDigits: 6 })} ${this.assetSymbol}
            </span>
          </div>

          ${this.renderHealthPreview()}

          <div class="actions">
            <button
              class="cancel-button"
              @click=${this.handleClose}
              ?disabled=${this.processing}
            >Cancel</button>
            <button
              class="submit-button"
              @click=${this.handleSubmit}
              ?disabled=${!this.isValid || this.processing}
            >${this.processing ? this.statusMessage || 'Processing...' : label}</button>
          </div>

          ${this.statusMessage
            ? html`<div class="status ${this.statusType}">${this.statusMessage}</div>`
            : ''}
        </div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'action-modal': ActionModal;
  }
}
