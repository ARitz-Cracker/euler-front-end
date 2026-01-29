import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { formatUnits } from 'viem';
import type { PositionInfo, VaultInfo } from '../euler.js';
import type { ActionType } from '../transactions.js';

@customElement('position-card')
export class PositionCard extends LitElement {
  static styles = css`
    :host {
      display: block;
      background: var(--bg-secondary, #161b22);
      border-radius: 8px;
      border: 1px solid var(--border-color, #30363d);
      overflow: hidden;
    }

    .header {
      padding: 1rem;
      background: var(--bg-tertiary, #21262d);
      border-bottom: 1px solid var(--border-color, #30363d);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .header h3 {
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
    }

    .address {
      font-family: monospace;
      font-size: 0.75rem;
      color: var(--text-muted, #6e7681);
    }

    .content {
      padding: 1rem;
      display: grid;
      gap: 1rem;
    }

    .section {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .section-title {
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      color: var(--text-secondary, #8b949e);
      letter-spacing: 0.05em;
    }

    .item {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.875rem;
    }

    .item-label {
      color: var(--text-secondary, #8b949e);
    }

    .item-value {
      font-weight: 500;
      font-family: monospace;
    }

    .item-value.positive {
      color: var(--accent-green, #3fb950);
    }

    .item-value.negative {
      color: var(--accent-red, #f85149);
    }

    .health-bar {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-top: 0.25rem;
    }

    .health-indicator {
      font-size: 1.25rem;
    }

    .health-track {
      flex: 1;
      height: 8px;
      background: var(--bg-tertiary, #21262d);
      border-radius: 4px;
      overflow: hidden;
    }

    .health-fill {
      height: 100%;
      border-radius: 4px;
      transition: width 0.3s ease;
    }

    .health-fill.healthy {
      background: var(--accent-green, #3fb950);
    }

    .health-fill.warning {
      background: var(--accent-yellow, #d29922);
    }

    .health-fill.danger {
      background: var(--accent-red, #f85149);
    }

    .health-score {
      font-family: monospace;
      font-weight: 600;
      min-width: 4rem;
      text-align: right;
    }

    .warning-text {
      font-size: 0.75rem;
      padding: 0.5rem;
      background: rgba(248, 81, 73, 0.1);
      border: 1px solid var(--accent-red, #f85149);
      border-radius: 4px;
      color: var(--accent-red, #f85149);
    }

    .caution-text {
      font-size: 0.75rem;
      padding: 0.5rem;
      background: rgba(210, 153, 34, 0.1);
      border: 1px solid var(--accent-yellow, #d29922);
      border-radius: 4px;
      color: var(--accent-yellow, #d29922);
    }

    .vault-address {
      font-family: monospace;
      font-size: 0.7rem;
      color: var(--text-muted, #6e7681);
      word-break: break-all;
    }

    .action-buttons {
      display: flex;
      gap: 0.375rem;
      margin-top: 0.375rem;
    }

    .action-btn {
      padding: 0.25rem 0.5rem;
      font-size: 0.7rem;
      font-weight: 600;
      border-radius: 4px;
      border: 1px solid var(--border-color, #30363d);
      background: var(--bg-tertiary, #21262d);
      color: var(--text-primary, #f0f6fc);
      cursor: pointer;
      transition: border-color 0.15s ease;
    }

    .action-btn:hover {
      border-color: var(--accent-blue, #58a6ff);
      color: var(--accent-blue, #58a6ff);
    }
  `;

  @property({ type: Object }) position: PositionInfo | null = null;

  private formatNumber(value: number, decimals = 2): string {
    return value.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  private formatPercent(value: number): string {
    return `${(value * 100).toFixed(2)}%`;
  }

  private emitAction(action: ActionType, vault: VaultInfo) {
    if (!this.position) return;
    this.dispatchEvent(
      new CustomEvent('position-action', {
        detail: {
          action,
          vault,
          subAccountAddress: this.position.subAccountAddress,
          position: this.position,
        },
        bubbles: true,
        composed: true,
      })
    );
  }

  render() {
    if (!this.position) return html``;

    const pos = this.position;
    const activeCollaterals = pos.collateralBalances.filter((c) => c.assets > 0n);
    const healthScore = pos.liquidity?.healthScore ?? Infinity;
    const hasDebt = pos.liquidity && pos.liquidity.liabilityValue > 0n;

    const healthClass = healthScore < 1.1 ? 'danger' : healthScore < 1.25 ? 'warning' : 'healthy';
    const healthIndicator = healthScore < 1.1 ? '🔴' : healthScore < 1.25 ? '🟡' : '🟢';
    const healthPercent = Math.min((healthScore / 2) * 100, 100);

    return html`
      <div class="header">
        <div>
          <h3>Sub-account #${pos.subAccountIndex}</h3>
          <div class="address">${pos.subAccountAddress}</div>
        </div>
      </div>

      <div class="content">
        <div class="section">
          <div class="section-title">Collateral</div>
          ${activeCollaterals.length === 0
            ? html`<div class="item"><span class="item-label">None</span></div>`
            : activeCollaterals.map(
                (col) => html`
                  <div class="item">
                    <span class="item-label">${col.vault.assetSymbol}</span>
                    <span class="item-value">
                      ${this.formatNumber(
                        Number(formatUnits(col.assets, col.vault.assetDecimals))
                      )}
                      ${col.supplyAPY > 0
                        ? html`<span class="positive">@ ${this.formatPercent(col.supplyAPY)}</span>`
                        : ''}
                    </span>
                  </div>
                  ${col.borrowLTV > 0
                    ? html`<div class="item">
                        <span class="item-label">Max LTV</span>
                        <span class="item-value">${(col.borrowLTV / 100).toFixed(0)}%</span>
                      </div>`
                    : ''}
                  <div class="action-buttons">
                    <button class="action-btn" @click=${() => this.emitAction('deposit', col.vault)}>Deposit</button>
                    <button class="action-btn" @click=${() => this.emitAction('withdraw', col.vault)}>Withdraw</button>
                  </div>
                `
              )}
        </div>

        <div class="section">
          <div class="section-title">Debt</div>
          ${!pos.debt
            ? html`<div class="item"><span class="item-label">None</span></div>`
            : html`
                <div class="item">
                  <span class="item-label">${pos.debt.vault.assetSymbol}</span>
                  <span class="item-value negative">
                    ${this.formatNumber(
                      Number(formatUnits(pos.debt.amount, pos.debt.vault.assetDecimals))
                    )}
                    ${pos.debt.borrowAPY > 0
                      ? html`@ ${this.formatPercent(pos.debt.borrowAPY)}`
                      : ''}
                  </span>
                </div>
                <div class="action-buttons">
                  <button class="action-btn" @click=${() => this.emitAction('borrow', pos.debt!.vault)}>Borrow</button>
                  <button class="action-btn" @click=${() => this.emitAction('repay', pos.debt!.vault)}>Repay</button>
                </div>
              `}
        </div>

        ${hasDebt
          ? html`
              <div class="section">
                <div class="section-title">Health</div>
                <div class="health-bar">
                  <span class="health-indicator">${healthIndicator}</span>
                  <div class="health-track">
                    <div
                      class="health-fill ${healthClass}"
                      style="width: ${healthPercent}%"
                    ></div>
                  </div>
                  <span class="health-score">${healthScore.toFixed(2)}x</span>
                </div>

                ${this.renderLiquidationInfo()}

                ${healthScore < 1.1
                  ? html`<div class="warning-text">
                      Warning: Low health score! Risk of liquidation.
                    </div>`
                  : healthScore < 1.25
                    ? html`<div class="caution-text">
                        Caution: Health score getting low.
                      </div>`
                    : ''}
              </div>
            `
          : ''}
      </div>
    `;
  }

  private renderLiquidationInfo() {
    const pos = this.position;
    if (!pos?.liquidity || pos.liquidity.liabilityValue <= 0n) return '';

    const activeCollaterals = pos.collateralBalances.filter((c) => c.assets > 0n);
    const primaryCollateral = activeCollaterals[0];
    if (!primaryCollateral || primaryCollateral.borrowLTV <= 0) return '';

    const ltvAdjustedCollateral = Number(formatUnits(pos.liquidity.collateralValue, 18));
    const liability = Number(formatUnits(pos.liquidity.liabilityValue, 18));
    const maxLTV = primaryCollateral.borrowLTV / 10000;
    const liquidationLTV = primaryCollateral.liquidationLTV / 10000;
    const rawCollateralValue = ltvAdjustedCollateral / maxLTV;
    const currentLTV = liability / rawCollateralValue;

    // Calculate price drop to liquidation
    let priceDrop = 0;
    if (liquidationLTV > 0 && rawCollateralValue > 0) {
      const liquidationThreshold = liability / liquidationLTV;
      priceDrop = 1 - liquidationThreshold / rawCollateralValue;
    }

    return html`
      <div class="item">
        <span class="item-label">Collateral Value</span>
        <span class="item-value">$${this.formatNumber(rawCollateralValue)}</span>
      </div>
      <div class="item">
        <span class="item-label">Liability Value</span>
        <span class="item-value negative">$${this.formatNumber(liability)}</span>
      </div>
      <div class="item">
        <span class="item-label">Current LTV</span>
        <span class="item-value">${this.formatPercent(currentLTV)} / ${(maxLTV * 100).toFixed(0)}%</span>
      </div>
      ${priceDrop > 0
        ? html`
            <div class="item">
              <span class="item-label">Price drop to liquidation</span>
              <span class="item-value negative">-${this.formatPercent(priceDrop)}</span>
            </div>
          `
        : ''}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'position-card': PositionCard;
  }
}
