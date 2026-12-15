import { describe, expect, it } from "vitest";
import BN from "bn.js";
import { toDelayedTicketDto } from "./adapter";

describe("toDelayedTicketDto", () => {
  it("maps BN lamports/epoch and enriched due fields", () => {
    const dto = toDelayedTicketDto("TicketPubkey1111111111111111111111111111", {
      lamportsAmount: new BN(1_500_000_000),
      createdEpoch: new BN(800),
      ticketDue: true,
      ticketDueDate: new Date("2026-12-20T00:00:00.000Z"),
    });
    expect(dto.amountSol).toBeCloseTo(1.5, 10);
    expect(dto.createdEpoch).toBe(800);
    expect(dto.due).toBe(true);
    expect(dto.dueDateIso).toBe("2026-12-20T00:00:00.000Z");
  });

  it("nulls missing due fields instead of guessing", () => {
    const dto = toDelayedTicketDto("TicketPubkey1111111111111111111111111111", {
      lamportsAmount: new BN(250_000_000),
      createdEpoch: new BN(812),
    });
    expect(dto.amountSol).toBeCloseTo(0.25, 10);
    expect(dto.due).toBeNull();
    expect(dto.dueDateIso).toBeNull();
  });

  it("passes through string due dates", () => {
    const dto = toDelayedTicketDto("TicketPubkey1111111111111111111111111111", {
      lamportsAmount: new BN(1),
      createdEpoch: new BN(1),
      ticketDue: false,
      ticketDueDate: "2027-01-01T00:00:00.000Z",
    });
    expect(dto.due).toBe(false);
    expect(dto.dueDateIso).toBe("2027-01-01T00:00:00.000Z");
  });
});
