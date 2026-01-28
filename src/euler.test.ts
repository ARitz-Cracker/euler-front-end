import { describe, it, expect } from 'vitest';
import { getSubAccountAddress, spyToAPY, SECONDS_PER_YEAR } from './euler.js';

describe('getSubAccountAddress', () => {
  // Using a generic example address for tests
  const exampleAddress = '0x1234567890AbCdEf1234567890aBcDeF12345678';

  it('should calculate sub-account address with index 0', () => {
    const result = getSubAccountAddress(exampleAddress, 0);
    expect(result).toBe('0x1234567890abcdef1234567890abcdef12345600');
  });

  it('should calculate sub-account address with index 1', () => {
    const result = getSubAccountAddress(exampleAddress, 1);
    expect(result).toBe('0x1234567890abcdef1234567890abcdef12345601');
  });

  it('should calculate sub-account address with index 255', () => {
    const result = getSubAccountAddress(exampleAddress, 255);
    expect(result).toBe('0x1234567890abcdef1234567890abcdef123456ff');
  });

  it('should handle lowercase addresses', () => {
    const lowercaseAddress = '0x1234567890abcdef1234567890abcdef12345678';
    const result = getSubAccountAddress(lowercaseAddress, 1);
    expect(result).toBe('0x1234567890abcdef1234567890abcdef12345601');
  });

  it('should preserve first 19 bytes and replace last byte with index', () => {
    // The sub-account system uses first 19 bytes of address + 1 byte index
    const result = getSubAccountAddress(exampleAddress, 0xab);
    expect(result).toBe('0x1234567890abcdef1234567890abcdef123456ab');
  });
});

describe('spyToAPY', () => {
  it('should return 0 for 0 interest rate', () => {
    const result = spyToAPY(0n);
    expect(result).toBe(0);
  });

  it('should convert small interest rate correctly', () => {
    // 1% APY: SPY = (1.01^(1/SECONDS_PER_YEAR) - 1) * 1e27
    // (1.01^(1/31556952) - 1) * 1e27 ≈ 315522920395528000n
    const spy = 315522920395528000n;
    const result = spyToAPY(spy);
    // Should be approximately 1% (0.01)
    expect(result).toBeCloseTo(0.01, 2);
  });

  it('should convert larger interest rate correctly', () => {
    // 10% APY: SPY = (1.10^(1/SECONDS_PER_YEAR) - 1) * 1e27
    // (1.10^(1/31556952) - 1) * 1e27 ≈ 3022265993328540000n
    const spy = 3022265993328540000n;
    const result = spyToAPY(spy);
    // Should be approximately 10% (0.10)
    expect(result).toBeCloseTo(0.10, 2);
  });

  it('should handle typical DeFi borrow rate', () => {
    // For a 5% APY: SPY = (1.05^(1/SECONDS_PER_YEAR) - 1) * 1e27
    // (1.05^(1/31556952) - 1) * 1e27 ≈ 1547125957863213000n
    const spy = 1547125957863213000n;
    const result = spyToAPY(spy);
    expect(result).toBeCloseTo(0.05, 2);
  });
});
