import {
  createWalletClient,
  createPublicClient,
  custom,
  encodeFunctionData,
  maxUint256,
  type Address,
  type Hash,
  type PublicClient,
  type WalletClient,
} from 'viem';
import { erc20Abi, evcAbi, evaultAbi } from './abi.js';
import { EVC_ADDRESS } from './euler.js';
import type { EIP1193Provider } from './wallet.js';

export function createWallet(provider: EIP1193Provider): WalletClient {
  return createWalletClient({
    transport: custom(provider),
  });
}

export function createPublic(provider: EIP1193Provider): PublicClient {
  return createPublicClient({
    transport: custom(provider),
  });
}

export async function getWalletBalance(
  client: PublicClient,
  token: Address,
  account: Address
): Promise<bigint> {
  return (await client.readContract({
    address: token,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: [account],
  })) as bigint;
}

export async function getAllowance(
  client: PublicClient,
  token: Address,
  owner: Address,
  spender: Address
): Promise<bigint> {
  return (await client.readContract({
    address: token,
    abi: erc20Abi,
    functionName: 'allowance',
    args: [owner, spender],
  })) as bigint;
}

export async function approve(
  wallet: WalletClient,
  token: Address,
  spender: Address,
  amount: bigint,
  account: Address
): Promise<Hash> {
  return wallet.writeContract({
    address: token,
    abi: erc20Abi,
    functionName: 'approve',
    args: [spender, amount],
    account,
    chain: null,
  });
}

export async function deposit(
  wallet: WalletClient,
  vault: Address,
  amount: bigint,
  receiver: Address,
  account: Address
): Promise<Hash> {
  return wallet.writeContract({
    address: vault,
    abi: evaultAbi,
    functionName: 'deposit',
    args: [amount, receiver],
    account,
    chain: null,
  });
}

export async function withdraw(
  wallet: WalletClient,
  vault: Address,
  amount: bigint,
  receiver: Address,
  subAccount: Address,
  account: Address
): Promise<Hash> {
  const data = encodeFunctionData({
    abi: evaultAbi,
    functionName: 'withdraw',
    args: [amount, receiver, subAccount],
  });
  return wallet.writeContract({
    address: EVC_ADDRESS,
    abi: evcAbi,
    functionName: 'call',
    args: [vault, subAccount, 0n, data],
    account,
    chain: null,
  });
}

export async function borrow(
  wallet: WalletClient,
  vault: Address,
  amount: bigint,
  receiver: Address,
  subAccount: Address,
  account: Address
): Promise<Hash> {
  const data = encodeFunctionData({
    abi: evaultAbi,
    functionName: 'borrow',
    args: [amount, receiver],
  });
  return wallet.writeContract({
    address: EVC_ADDRESS,
    abi: evcAbi,
    functionName: 'call',
    args: [vault, subAccount, 0n, data],
    account,
    chain: null,
  });
}

export async function repay(
  wallet: WalletClient,
  vault: Address,
  amount: bigint,
  receiver: Address,
  account: Address
): Promise<Hash> {
  return wallet.writeContract({
    address: vault,
    abi: evaultAbi,
    functionName: 'repay',
    args: [amount, receiver],
    account,
    chain: null,
  });
}

export type ActionType = 'deposit' | 'withdraw' | 'borrow' | 'repay';

export interface ActionContext {
  action: ActionType;
  vaultAddress: Address;
  assetAddress: Address;
  assetSymbol: string;
  assetDecimals: number;
  subAccountAddress: Address;
  maxAmount: bigint;
  // Health preview data
  collateralValue?: bigint;
  liabilityValue?: bigint;
  debtAmount?: bigint;
  debtDecimals?: number;
  collateralAssets?: bigint;
  collateralWeightedValue?: bigint;
  currentHealthScore?: number;
  borrowLTV?: number;
  liquidationLTV?: number;
}

// Execute a full action flow: check allowance → approve if needed → execute
export async function executeAction(
  wallet: WalletClient,
  client: PublicClient,
  ctx: ActionContext,
  amount: bigint,
  userAddress: Address,
  onStatus: (status: string) => void
): Promise<Hash> {
  const needsApproval = ctx.action === 'deposit' || ctx.action === 'repay';

  if (needsApproval) {
    const currentAllowance = await getAllowance(
      client,
      ctx.assetAddress,
      userAddress,
      ctx.vaultAddress
    );

    if (currentAllowance < amount) {
      onStatus('Approving...');
      const approveTx = await approve(
        wallet,
        ctx.assetAddress,
        ctx.vaultAddress,
        maxUint256,
        userAddress
      );
      await client.waitForTransactionReceipt({ hash: approveTx });
    }
  }

  let txHash: Hash;

  switch (ctx.action) {
    case 'deposit':
      onStatus('Depositing...');
      txHash = await deposit(wallet, ctx.vaultAddress, amount, ctx.subAccountAddress, userAddress);
      break;
    case 'withdraw':
      onStatus('Withdrawing...');
      txHash = await withdraw(wallet, ctx.vaultAddress, amount, userAddress, ctx.subAccountAddress, userAddress);
      break;
    case 'borrow':
      onStatus('Borrowing...');
      txHash = await borrow(wallet, ctx.vaultAddress, amount, userAddress, ctx.subAccountAddress, userAddress);
      break;
    case 'repay':
      onStatus('Repaying...');
      txHash = await repay(wallet, ctx.vaultAddress, amount, ctx.subAccountAddress, userAddress);
      break;
  }

  onStatus('Confirming...');
  await client.waitForTransactionReceipt({ hash: txHash });

  return txHash;
}
