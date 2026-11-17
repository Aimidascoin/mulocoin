import { describe, expect, it } from "vitest";
import { netApyPctForProvider } from "./earnings";

describe("net APY context", () => {
  it("uses the same net APY the recommendation engine shows", () => {
    expect(netApyPctForProvider("jito")).toBeCloseTo(7.29, 2);
    expect(netApyPctForProvider("marinade")).toBeCloseTo(6.98, 2);
    expect(netApyPctForProvider("jito")).toBeGreaterThan(netApyPctForProvider("marinade"));
  });
});
