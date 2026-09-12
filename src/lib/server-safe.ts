export function assertServerOnly(): void {
  if (typeof window !== "undefined") {
    throw new Error(
      "SERVER_ONLY: this module can only be imported in server-side code (API routes or Server Components)."
    );
  }
}