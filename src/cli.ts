import { formatUnits, type Address } from 'viem';
import {
  RPC_URL,
  EVC_ADDRESS,
  createClient,
  scanPositions,
  type PositionInfo,
} from './euler.js';

// Format position for display
function formatPosition(position: PositionInfo): string {
  const lines: string[] = [];

  if (position.controllers.length === 0 && position.collaterals.length === 0) {
    return "";
  }

  lines.push(`\n${'='.repeat(60)}`);
  lines.push(`Sub-account #${position.subAccountIndex} (${position.subAccountAddress})`);
  lines.push('='.repeat(60));

  // Collateral section - filter out zero balances
  const activeCollaterals = position.collateralBalances.filter((c) => c.assets > 0n);
  lines.push('\nCOLLATERAL:');
  if (activeCollaterals.length === 0) {
    lines.push('  None');
  } else {
    for (const col of activeCollaterals) {
      const formattedAssets = formatUnits(col.assets, col.vault.assetDecimals);
      const maxLtvStr = col.borrowLTV > 0 ? ` [Max LTV: ${(col.borrowLTV / 100).toFixed(0)}%]` : '';
      const apyStr = col.supplyAPY > 0 ? ` @ ${(col.supplyAPY * 100).toFixed(2)}% APY` : '';
      lines.push(`  ${col.vault.assetSymbol}: ${Number(formattedAssets).toLocaleString()}${maxLtvStr}${apyStr}`);
      lines.push(`    Vault: ${col.vault.symbol} (${col.vault.address})`);
    }
  }

  // Debt section
  lines.push('\nDEBT:');
  if (!position.debt) {
    lines.push('  None');
  } else {
    const formattedDebt = formatUnits(position.debt.amount, position.debt.vault.assetDecimals);
    const apyStr = position.debt.borrowAPY > 0 ? ` @ ${(position.debt.borrowAPY * 100).toFixed(2)}% APY` : '';
    lines.push(`  ${position.debt.vault.assetSymbol}: ${Number(formattedDebt).toLocaleString()}${apyStr}`);
    lines.push(`    Vault: ${position.debt.vault.symbol} (${position.debt.vault.address})`);
  }

  // Health section
  if (position.liquidity && position.liquidity.liabilityValue > 0n) {
    lines.push('\nHEALTH:');

    const ltvAdjustedCollateral = Number(formatUnits(position.liquidity.collateralValue, 18));
    const liability = Number(formatUnits(position.liquidity.liabilityValue, 18));

    const primaryCollateral = activeCollaterals[0];
    let rawCollateralValue = ltvAdjustedCollateral;
    let currentLTV = 0;
    let maxLTV = 0;
    let liquidationLTV = 0;

    if (primaryCollateral && primaryCollateral.borrowLTV > 0) {
      maxLTV = primaryCollateral.borrowLTV / 10000;
      liquidationLTV = primaryCollateral.liquidationLTV / 10000;
      rawCollateralValue = ltvAdjustedCollateral / maxLTV;
      currentLTV = liability / rawCollateralValue;
    }

    lines.push(`  Raw Collateral Value:  $${rawCollateralValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    lines.push(`  Liability Value:       $${liability.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

    if (currentLTV > 0) {
      lines.push(`  Current LTV:           ${(currentLTV * 100).toFixed(1)}% (max: ${(maxLTV * 100).toFixed(0)}%)`);
    }

    lines.push(`  Health Score:          ${position.liquidity.healthScore.toFixed(4)}`);

    // Visual health bar
    const healthPct = Math.min(position.liquidity.healthScore * 100, 200);
    const barLen = 20;
    const filledLen = Math.round((healthPct / 200) * barLen);
    const bar = '█'.repeat(filledLen) + '░'.repeat(barLen - filledLen);
    const healthColor = position.liquidity.healthScore < 1.1 ? '🔴' : position.liquidity.healthScore < 1.25 ? '🟡' : '🟢';
    lines.push(`  ${healthColor} [${bar}] ${(healthPct / 100).toFixed(2)}x`);

    // Calculate price drop to liquidation
    if (liquidationLTV > 0 && rawCollateralValue > 0) {
      const liquidationThreshold = liability / liquidationLTV;
      const priceDrop = 1 - (liquidationThreshold / rawCollateralValue);
      if (priceDrop > 0) {
        lines.push(`\nLIQUIDATION RISK:`);
        lines.push(`  Price drop to liquidation: -${(priceDrop * 100).toFixed(1)}%`);
        lines.push(`  Liquidation price:         ${((1 - priceDrop) * 100).toFixed(1)}% of current`);
      }
    }

    // Calculate time to liquidation based on APY differential
    if (position.debt && primaryCollateral) {
      const borrowAPY = position.debt.borrowAPY;
      const supplyAPY = primaryCollateral.supplyAPY;
      const netAPY = supplyAPY - borrowAPY;

      lines.push(`\nRATE ANALYSIS:`);
      const supplyNote = supplyAPY === 0 ? ' (no borrowing activity)' : '';
      lines.push(`  Collateral APY: +${(supplyAPY * 100).toFixed(2)}%${supplyNote}`);
      lines.push(`  Borrow APY:     -${(borrowAPY * 100).toFixed(2)}%`);
      lines.push(`  Net APY:        ${netAPY >= 0 ? '+' : ''}${(netAPY * 100).toFixed(2)}%`);

      if (netAPY < 0) {
        const liquidationHealth = liquidationLTV / maxLTV;
        const currentHealth = position.liquidity.healthScore;

        if (currentHealth > liquidationHealth && liquidationHealth > 0) {
          const rateRatio = (1 + supplyAPY) / (1 + borrowAPY);
          const timeYears = Math.log(liquidationHealth / currentHealth) / Math.log(rateRatio);

          if (timeYears > 0 && isFinite(timeYears)) {
            const days = timeYears * 365.25;
            if (days < 30) {
              lines.push(`  ⚠️  Time to liquidation: ${days.toFixed(1)} days (from interest alone)`);
            } else if (days < 365) {
              lines.push(`  ⏰ Time to liquidation: ${days.toFixed(0)} days (from interest alone)`);
            } else if (timeYears < 100) {
              lines.push(`  ⏰ Time to liquidation: ${timeYears.toFixed(1)} years (from interest alone)`);
            } else {
              lines.push(`  ✅ Interest-based liquidation: >100 years`);
            }
          }
        }
      } else if (netAPY > 0) {
        lines.push(`  ✅ Position is self-sustaining (earning > paying)`);
      }
    }

    // Warning if health is low
    if (position.liquidity.healthScore < 1.1) {
      lines.push(`\n  ⚠️  WARNING: Low health score! Risk of liquidation.`);
    } else if (position.liquidity.healthScore < 1.25) {
      lines.push(`\n  ⚠️  CAUTION: Health score getting low.`);
    }
  }

  return lines.join('\n');
}

// Main function
async function main() {
  const userAddress = process.argv[2] as Address | undefined;

  if (!userAddress) {
    console.error('Usage: npm run positions <address>');
    console.error('Example: npm run positions 0x1234...abcd');
    process.exit(1);
  }

  console.log('Euler V2 Position Viewer');
  console.log('========================');
  console.log(`User: ${userAddress}`);
  console.log(`RPC: ${RPC_URL}`);
  console.log(`EVC: ${EVC_ADDRESS}`);

  const client = createClient();

  console.log(`\nChecking 256 sub-accounts...`);

  for await (const event of scanPositions(client, userAddress)) {
    if (event.type === 'position') {
      const positionString = formatPosition(event.data);
      if (positionString) {
        console.log(positionString);
      }
    }
  }

  console.log('\n');
}

main().catch(console.error);
