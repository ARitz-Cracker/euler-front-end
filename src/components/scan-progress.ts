import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';

@customElement('scan-progress')
export class ScanProgress extends LitElement {
  static styles = css`
    :host {
      display: block;
      padding: 1rem;
      background: var(--bg-secondary, #161b22);
      border-radius: 8px;
      border: 1px solid var(--border-color, #30363d);
    }

    .progress-container {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .progress-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.875rem;
      color: var(--text-secondary, #8b949e);
    }

    .progress-bar {
      width: 100%;
      height: 8px;
      background: var(--bg-tertiary, #21262d);
      border-radius: 4px;
      overflow: hidden;
    }

    .progress-fill {
      height: 100%;
      background: var(--accent-blue, #58a6ff);
      border-radius: 4px;
      transition: width 0.1s ease-out;
    }

    .progress-fill.scanning {
      background: linear-gradient(
        90deg,
        var(--accent-blue, #58a6ff) 0%,
        var(--accent-green, #3fb950) 50%,
        var(--accent-blue, #58a6ff) 100%
      );
      background-size: 200% 100%;
      animation: shimmer 1.5s infinite;
    }

    @keyframes shimmer {
      0% {
        background-position: 200% 0;
      }
      100% {
        background-position: -200% 0;
      }
    }

    .status {
      font-size: 0.75rem;
      color: var(--text-muted, #6e7681);
    }
  `;

  @property({ type: Number }) current = 0;
  @property({ type: Number }) total = 256;
  @property({ type: Boolean }) isScanning = false;

  render() {
    const percent = this.total > 0 ? (this.current / this.total) * 100 : 0;
    const status = this.isScanning
      ? `Scanning sub-account ${this.current} of ${this.total}...`
      : this.current === this.total
        ? 'Scan complete'
        : 'Ready to scan';

    return html`
      <div class="progress-container">
        <div class="progress-header">
          <span>Scanning Progress</span>
          <span>${this.current} / ${this.total}</span>
        </div>
        <div class="progress-bar">
          <div
            class="progress-fill ${this.isScanning ? 'scanning' : ''}"
            style="width: ${percent}%"
          ></div>
        </div>
        <div class="status">${status}</div>
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'scan-progress': ScanProgress;
  }
}
