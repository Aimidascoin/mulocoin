export type ManifestCheckStatus = "pass" | "pending" | "fail" | "unavailable";

export interface ManifestSource {
  name: string;
  url: string;
}

export interface ManifestCheck {
  id: string;
  label: string;
  status: ManifestCheckStatus;
  value: string;
  evidence: Record<string, unknown> | null;
  sources: ManifestSource[];
}

export interface MuloTrustManifest {
  $schema: string;
  formatVersion: 1;
  type: "mulo_trust_manifest";
  generatedAt: string;
  token: {
    name: string;
    symbol: string;
    ticker: string;
    mint: string;
    standard: string;
    decimals: number;
    totalSupply: number;
    creatorWallet: string;
    graduationTargetSol: number;
    links: Record<string, string>;
  };
  checks: ManifestCheck[];
  summary: {
    passed: number;
    pending: number;
    failed: number;
    unavailable: number;
    total: number;
  };
  generatedBy: string;
}