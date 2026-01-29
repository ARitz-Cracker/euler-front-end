import { createPublicClient, http, custom, type Address, type PublicClient, type EIP1193Provider } from 'viem';
import { evcAbi, evaultAbi, erc20Abi } from './abi.js';

// Configuration
// CLI-only: Set your RPC URL here or via environment variable
export const RPC_URL = (typeof process == "undefined" ? {} : process.env).RPC_URL || 'https://your-rpc-endpoint.example.com/';
export const EVC_ADDRESS = '0x7a9324E8f270413fa2E458f5831226d99C7477CD' as Address;

// Constants for APY calculation
export const SECONDS_PER_YEAR = 31_556_952; // 365.2425 days

// Retry configuration
const INITIAL_BACKOFF_MS = 125;
const MAX_BACKOFF_MS = 8000;
const MAX_RETRIES = 10;

// Concurrency for parallel scanning
const SCAN_CONCURRENCY = 16;

export interface VaultInfo {
  address: Address;
  name: string;
  symbol: string;
  decimals: number;
  assetAddress: Address;
  assetSymbol: string;
  assetDecimals: number;
}

export interface CollateralBalance {
  vault: VaultInfo;
  shares: bigint;
  assets: bigint;
  borrowLTV: number;
  liquidationLTV: number;
  supplyAPY: number;
}

export interface DebtInfo {
  vault: VaultInfo;
  amount: bigint;
  borrowAPY: number;
}

export interface PositionInfo {
  subAccountIndex: number;
  subAccountAddress: Address;
  controllers: Address[];
  collaterals: Address[];
  collateralBalances: CollateralBalance[];
  debt: DebtInfo | null;
  liquidity: {
    collateralValue: bigint;
    liabilityValue: bigint;
    healthScore: number;
    liquidationHealthScore: number;
  } | null;
}

export type ScanEvent =
  | { type: 'position'; data: PositionInfo }
  | { type: 'progress'; scanned: number; total: number };

// Sleep helper
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Retry with exponential backoff
async function withRetry<T>(
  fn: () => Promise<T>,
  context?: string
): Promise<T> {
  let backoff = INITIAL_BACKOFF_MS;
  let lastError: unknown;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const isRateLimit =
        error instanceof Error &&
        (error.message.includes('rate') ||
          error.message.includes('429') ||
          error.message.includes('too many') ||
          error.message.includes('limit'));

      if (!isRateLimit && attempt === 0) {
        // Non-rate-limit error on first try, throw immediately
        throw error;
      }

      if (attempt < MAX_RETRIES - 1) {
        await sleep(backoff);
        backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
      }
    }
  }

  throw lastError;
}

// Calculate sub-account address from base address and index
export function getSubAccountAddress(baseAddress: Address, index: number): Address {
  const prefix = baseAddress.toLowerCase().slice(0, 40);
  const indexHex = index.toString(16).padStart(2, '0');
  return `${prefix}${indexHex}` as Address;
}

// Create viem client - uses wallet provider if provided, otherwise HTTP
export function createClient(provider?: EIP1193Provider): PublicClient {
  if (provider) {
    return createPublicClient({
      transport: custom(provider),
    });
  }
  return createPublicClient({
    transport: http(RPC_URL),
  });
}

// Convert interest rate (SPY in 1e27 scale) to APY
export function spyToAPY(spy: bigint): number {
  const spyDecimal = Number(spy) / 1e27;
  const apy = Math.pow(1 + spyDecimal, SECONDS_PER_YEAR) - 1;
  return apy;
}

// Get vault interest rate info
export async function getVaultRates(client: PublicClient, vaultAddress: Address): Promise<{
  borrowAPY: number;
  supplyAPY: number;
}> {
  try {
    const [interestRateBigInt, interestFeeBigInt, cashBigInt, totalBorrowsBigInt] = await withRetry(() =>
      Promise.all([
        client.readContract({ address: vaultAddress, abi: evaultAbi, functionName: 'interestRate' }),
        client.readContract({ address: vaultAddress, abi: evaultAbi, functionName: 'interestFee' }),
        client.readContract({ address: vaultAddress, abi: evaultAbi, functionName: 'cash' }),
        client.readContract({ address: vaultAddress, abi: evaultAbi, functionName: 'totalBorrows' }),
      ])
    );

    const interestRate = interestRateBigInt as bigint;
    const interestFee = Number(interestFeeBigInt as number) / 10000;
    const cash = cashBigInt as bigint;
    const borrows = totalBorrowsBigInt as bigint;

    const borrowAPY = spyToAPY(interestRate);

    const totalAssets = cash + borrows;
    const utilization = totalAssets > 0n ? Number(borrows) / Number(totalAssets) : 0;
    const supplyAPY = borrowAPY * utilization * (1 - interestFee);

    return { borrowAPY, supplyAPY };
  } catch {
    return { borrowAPY: 0, supplyAPY: 0 };
  }
}

// Fetch vault metadata
export async function getVaultInfo(client: PublicClient, vaultAddress: Address): Promise<VaultInfo> {
  const [name, symbol, decimals, assetAddress] = await withRetry(() =>
    Promise.all([
      client.readContract({ address: vaultAddress, abi: evaultAbi, functionName: 'name' }),
      client.readContract({ address: vaultAddress, abi: evaultAbi, functionName: 'symbol' }),
      client.readContract({ address: vaultAddress, abi: evaultAbi, functionName: 'decimals' }),
      client.readContract({ address: vaultAddress, abi: evaultAbi, functionName: 'asset' }),
    ])
  );

  const [assetSymbol, assetDecimals] = await withRetry(() =>
    Promise.all([
      client.readContract({ address: assetAddress, abi: erc20Abi, functionName: 'symbol' }).catch(() => 'UNKNOWN'),
      client.readContract({ address: assetAddress, abi: erc20Abi, functionName: 'decimals' }).catch(() => 18),
    ])
  );

  return {
    address: vaultAddress,
    name: name as string,
    symbol: symbol as string,
    decimals: decimals as number,
    assetAddress: assetAddress as Address,
    assetSymbol: assetSymbol as string,
    assetDecimals: assetDecimals as number,
  };
}

// Fetch position info for a sub-account
export async function getPositionInfo(
  client: PublicClient,
  baseAddress: Address,
  subAccountIndex: number
): Promise<PositionInfo> {
  const subAccountAddress = getSubAccountAddress(baseAddress, subAccountIndex);

  const [controllers, collaterals] = await withRetry(() =>
    Promise.all([
      client.readContract({
        address: EVC_ADDRESS,
        abi: evcAbi,
        functionName: 'getControllers',
        args: [subAccountAddress],
      }),
      client.readContract({
        address: EVC_ADDRESS,
        abi: evcAbi,
        functionName: 'getCollaterals',
        args: [subAccountAddress],
      }),
    ])
  );

  const collateralInfos = await Promise.all(
    (collaterals as Address[]).map((addr) => getVaultInfo(client, addr))
  );

  const controllerAddress = (controllers as Address[])[0];

  const collateralBalances: CollateralBalance[] = await Promise.all(
    collateralInfos.map(async (vaultInfo) => {
      const shares = (await withRetry(() =>
        client.readContract({
          address: vaultInfo.address,
          abi: evaultAbi,
          functionName: 'balanceOf',
          args: [subAccountAddress],
        })
      )) as bigint;

      let assets = 0n;
      if (shares > 0n) {
        assets = (await withRetry(() =>
          client.readContract({
            address: vaultInfo.address,
            abi: evaultAbi,
            functionName: 'convertToAssets',
            args: [shares],
          })
        )) as bigint;
      }

      let borrowLTV = 0;
      let liquidationLTV = 0;
      if (controllerAddress) {
        try {
          const [bLTV, lLTV] = await withRetry(() =>
            Promise.all([
              client.readContract({
                address: controllerAddress,
                abi: evaultAbi,
                functionName: 'LTVBorrow',
                args: [vaultInfo.address],
              }),
              client.readContract({
                address: controllerAddress,
                abi: evaultAbi,
                functionName: 'LTVLiquidation',
                args: [vaultInfo.address],
              }),
            ])
          );
          borrowLTV = Number(bLTV);
          liquidationLTV = Number(lLTV);
        } catch {
          // LTV not configured for this collateral
        }
      }

      const { supplyAPY } = await getVaultRates(client, vaultInfo.address);

      return { vault: vaultInfo, shares, assets, borrowLTV, liquidationLTV, supplyAPY };
    })
  );

  let debt: PositionInfo['debt'] = null;
  if ((controllers as Address[]).length > 0) {
    const controllerInfo = await getVaultInfo(client, controllerAddress);
    const debtAmount = (await withRetry(() =>
      client.readContract({
        address: controllerAddress,
        abi: evaultAbi,
        functionName: 'debtOf',
        args: [subAccountAddress],
      })
    )) as bigint;

    if (debtAmount > 0n) {
      const { borrowAPY } = await getVaultRates(client, controllerAddress);
      debt = { vault: controllerInfo, amount: debtAmount, borrowAPY };
    }
  }

  let liquidity: PositionInfo['liquidity'] = null;
  if ((controllers as Address[]).length > 0) {
    try {
      const [borrowLiquidity, liquidationLiquidity] = await withRetry(() =>
        Promise.all([
          client.readContract({
            address: controllerAddress,
            abi: evaultAbi,
            functionName: 'accountLiquidity',
            args: [subAccountAddress, false],
          }),
          client.readContract({
            address: controllerAddress,
            abi: evaultAbi,
            functionName: 'accountLiquidity',
            args: [subAccountAddress, true],
          }),
        ])
      );

      const [collateralValue, liabilityValue] = borrowLiquidity as [bigint, bigint];
      const [, liquidationLiabilityValue] = liquidationLiquidity as [bigint, bigint];

      const healthScore = liabilityValue > 0n
        ? Number(collateralValue * 10000n / liabilityValue) / 10000
        : Infinity;

      const liquidationHealthScore = liquidationLiabilityValue > 0n
        ? Number(collateralValue * 10000n / liquidationLiabilityValue) / 10000
        : Infinity;

      liquidity = {
        collateralValue,
        liabilityValue,
        healthScore,
        liquidationHealthScore,
      };
    } catch (e) {
      console.error(`Failed to get liquidity for ${subAccountAddress}:`, e);
    }
  }

  return {
    subAccountIndex,
    subAccountAddress,
    controllers: controllers as Address[],
    collaterals: collaterals as Address[],
    collateralBalances,
    debt,
    liquidity,
  };
}

// Check if a position has any activity
export function hasActivity(position: PositionInfo): boolean {
  return position.controllers.length > 0 || position.collaterals.length > 0;
}

// Async generator that scans positions in parallel and yields events
export async function* scanPositions(
  client: PublicClient,
  userAddress: Address,
  options?: { priorityIndices?: number[]; concurrency?: number }
): AsyncGenerator<ScanEvent> {
  const total = 256;
  const priorityIndices = options?.priorityIndices ?? [];
  const concurrency = options?.concurrency ?? SCAN_CONCURRENCY;

  // Build scan order: priority indices first, then remaining
  const remainingIndices: number[] = [];
  for (let i = 0; i < total; i++) {
    if (!priorityIndices.includes(i)) {
      remainingIndices.push(i);
    }
  }
  const scanOrder = [...priorityIndices, ...remainingIndices];

  // Process in batches for parallel scanning
  let scannedCount = 0;

  for (let batchStart = 0; batchStart < scanOrder.length; batchStart += concurrency) {
    const batchIndices = scanOrder.slice(batchStart, batchStart + concurrency);

    // Fetch all positions in this batch concurrently
    const results = await Promise.allSettled(
      batchIndices.map((index) => getPositionInfo(client, userAddress, index))
    );

    // Yield results as they complete
    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      scannedCount++;

      if (result.status === 'fulfilled') {
        const position = result.value;
        if (hasActivity(position)) {
          yield { type: 'position', data: position };
        }
      } else {
        console.error(`Failed to fetch position for sub-account ${batchIndices[i]}:`, result.reason);
      }

      yield { type: 'progress', scanned: scannedCount, total };
    }
  }
}
