/**
 * Client-side telemetry bridge.
 *
 * Charts report what they are actually drawing after every refresh; the
 * auditor reads it and compares it with a fresh, independent server read.
 * This is deliberately tiny module state — it is written and read only inside
 * effects/handlers on the client, never during server rendering.
 */

import type { TelemetryCandle, TelemetryStaking } from "./audit";

let candle: TelemetryCandle | null = null;
let staking: TelemetryStaking | null = null;

export function reportCandleTelemetry(next: TelemetryCandle): void {
  candle = next;
}

export function reportStakingTelemetry(next: TelemetryStaking): void {
  staking = next;
}

export function getChartTelemetry(): {
  candle: TelemetryCandle | null;
  staking: TelemetryStaking | null;
} {
  return { candle, staking };
}
