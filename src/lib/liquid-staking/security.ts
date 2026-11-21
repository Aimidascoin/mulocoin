// Security helpers for liquid staking: official address allowlists and validation.
// Never trust browser-supplied addresses/mints/program IDs.

export const MARINADE_ALLOWLIST = {
  programId: "MarBmsSgKXdrN1egZf5sqe1TMai9K1rChYNDJgjq7aD",
  // Official Marinade referral program (used only when a referral code is set).
  referralProgramId: "MR2LqxoSbw831bNy68utpu5n4YqBH3AzDmddkgk9LQv",
  tokenMint: "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So",
  mSolAuth: "3JLPCS1qM2zRw3Dp6V4hZnYHd4toMNPkNesXdX9tg6KM",
  reserveSol: "Du3Ysj1wKbxPKkuPPnvzQLQh8oMSVifs3jGZjJWXFmHN",
} as const;

export const JITO_ALLOWLIST = {
  programId: "SPoo1Ku8WFXoNDMHPsrGSTSG1Y47rzgn41SLUNakuHy",
  stakePool: "Jito4APyf642JPZPx3hGc6WWJ8zPKtRbRs4P815Awbb",
  tokenMint: "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn",
} as const;

export function isAllowedMarinadeAddress(address: string, field: keyof typeof MARINADE_ALLOWLIST): boolean {
  return address === MARINADE_ALLOWLIST[field];
}

export function isAllowedJitoAddress(address: string, field: keyof typeof JITO_ALLOWLIST): boolean {
  return address === JITO_ALLOWLIST[field];
}

export function validateProviderMint(provider: "marinade" | "jito", mint: string): boolean {
  if (provider === "marinade") return mint === MARINADE_ALLOWLIST.tokenMint;
  if (provider === "jito") return mint === JITO_ALLOWLIST.tokenMint;
  return false;
}

export function validateProviderProgram(provider: "marinade" | "jito", programId: string): boolean {
  if (provider === "marinade") return programId === MARINADE_ALLOWLIST.programId;
  if (provider === "jito") return programId === JITO_ALLOWLIST.programId;
  return false;
}

export function isStale(timestampMs: number, maxAgeMs: number, nowMs: number = Date.now()): boolean {
  return nowMs - timestampMs > maxAgeMs;
}

export const MAX_EXCHANGE_RATE_AGE_MS = 5 * 60 * 1000; // 5 minutes
