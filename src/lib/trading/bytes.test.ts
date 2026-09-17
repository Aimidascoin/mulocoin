import { describe, it, expect } from "vitest";
import {
  Message,
  MessageV0,
  MessageV1,
  PublicKey,
  VersionedTransaction,
} from "@solana/web3.js";
import { normalizeTransaction } from "@/lib/trading/bytes";

const PAYER = new PublicKey(1);
const PROGRAM_A = new PublicKey(2);
const PROGRAM_B = new PublicKey(3);
const COMPUTE_BUDGET = new PublicKey("ComputeBudget111111111111111111111111111111");
const BLOCKHASH = "11111111111111111111111111111111";

function v1Tx(config: {
  computeUnitLimit?: number | null;
  heapSize?: number | null;
  priorityFee?: number | null;
  signers?: number;
}) {
  const {
    computeUnitLimit = 180_000,
    heapSize = null,
    priorityFee = 20_000,
    signers = 1,
  } = config;
  const v1 = new MessageV1({
    header: {
      numRequiredSignatures: signers,
      numReadonlySignedAccounts: 0,
      numReadonlyUnsignedAccounts: 0,
    },
    staticAccountKeys: [PAYER, PROGRAM_A, PROGRAM_B],
    recentBlockhash: BLOCKHASH,
    compiledInstructions: [
      {
        programIdIndex: 1,
        accountKeyIndexes: [0],
        data: new Uint8Array([10, 20]),
      },
    ],
    transactionConfig: {
      computeUnitLimit,
      heapSize,
      loadedAccountsDataSizeLimit: 67_108_864,
      priorityFee,
    },
  });
  return new VersionedTransaction(
    v1,
    Array.from({ length: signers }, () => new Uint8Array(64))
  );
}

function compiled(message: MessageV0) {
  const keys = message.staticAccountKeys.map((k) => k.toBase58());
  return {
    keys,
    instructions: message.compiledInstructions.map((ix) => ({
      programId: keys[ix.programIdIndex],
      programIdIndex: ix.programIdIndex,
      accountKeyIndexes: ix.accountKeyIndexes,
      data: new Uint8Array(ix.data),
    })),
  };
}

describe("normalizeTransaction", () => {
  it("does not touch legacy transactions", () => {
    const legacy = new Message({
      header: {
        numRequiredSignatures: 1,
        numReadonlySignedAccounts: 0,
        numReadonlyUnsignedAccounts: 0,
      },
      accountKeys: [PAYER, PROGRAM_A],
      recentBlockhash: BLOCKHASH,
      instructions: [{ programIdIndex: 1, accounts: [0], data: "" }],
    });
    const tx = new VersionedTransaction(legacy, [new Uint8Array(64)]);
    expect(normalizeTransaction(tx)).toBe(tx);
    expect(Buffer.from(tx.serialize())[0]).toBe(1);
  });

  it("does not touch version-0 transactions", () => {
    const v0 = new MessageV0({
      header: {
        numRequiredSignatures: 1,
        numReadonlySignedAccounts: 0,
        numReadonlyUnsignedAccounts: 0,
      },
      staticAccountKeys: [PAYER, PROGRAM_A],
      recentBlockhash: BLOCKHASH,
      compiledInstructions: [
        { programIdIndex: 1, accountKeyIndexes: [0], data: new Uint8Array() },
      ],
      addressTableLookups: [],
    });
    const tx = new VersionedTransaction(v0, [new Uint8Array(64)]);
    expect(normalizeTransaction(tx)).toBe(tx);
  });

  it("converts a version-1 config transaction to version 0", () => {
    const normalized = normalizeTransaction(v1Tx({}));
    expect(normalized.message.version).toBe(0);

    const { keys, instructions } = compiled(
      normalized.message as unknown as MessageV0
    );
    expect(keys.at(-1)).toBe(COMPUTE_BUDGET.toBase58());

    expect(instructions).toHaveLength(3);
    const price = instructions[0];
    const limit = instructions[1];
    const original = instructions[2];

    const budgetIndex = keys.lastIndexOf(COMPUTE_BUDGET.toBase58());
    expect(price.programId).toBe(COMPUTE_BUDGET.toBase58());
    expect(price.programIdIndex).toBe(budgetIndex);
    expect(limit.programIdIndex).toBe(budgetIndex);
    expect(price.accountKeyIndexes).toEqual([]);
    expect(limit.accountKeyIndexes).toEqual([]);
    expect(price.data[0]).toBe(3);
    expect(limit.data[0]).toBe(2);

    expect(original.programIdIndex).toBe(1);
    expect(original.accountKeyIndexes).toEqual([0]);
    expect(Array.from(original.data)).toEqual([10, 20]);
  });

  it("rounds microLamports to preserve the total priority fee", () => {
    const normalized = normalizeTransaction(v1Tx({}));
    const msg = normalized.message as unknown as MessageV0;
    const priceData = msg.compiledInstructions[0].data;
    const microLamports = new DataView(
      priceData.buffer as ArrayBuffer,
      priceData.byteOffset,
      priceData.byteLength
    ).getBigUint64(1, true);
    expect(microLamports).toBe(BigInt(Math.round((20_000 * 1_000_000) / 180_000)));
    expect(microLamports).toBe(BigInt(111111));
  });

  it("derives microLamports from the default CU limit when none is set", () => {
    const normalized = normalizeTransaction(
      v1Tx({ computeUnitLimit: null, priorityFee: 20_000 })
    );
    const msg = normalized.message as unknown as MessageV0;
    expect(msg.compiledInstructions).toHaveLength(2);
    const priceData = msg.compiledInstructions[0].data;
    const microLamports = new DataView(
      priceData.buffer as ArrayBuffer,
      priceData.byteOffset,
      priceData.byteLength
    ).getBigUint64(1, true);
    expect(microLamports).toBe(BigInt((20_000 * 1_000_000) / 200_000));
    expect(microLamports).toBe(BigInt(100_000));
  });

  it("adds a RequestHeapFrame instruction when a heap size is set", () => {
    const normalized = normalizeTransaction(v1Tx({ heapSize: 262_144 }));
    const msg = normalized.message as unknown as MessageV0;
    const instructions = msg.compiledInstructions;
    expect(instructions).toHaveLength(4);
    const frame = msg.compiledInstructions.find(
      (ix) => ix.data[0] === 1
    );
    expect(frame).toBeDefined();
    const heapBytes = new DataView(
      frame!.data.buffer as ArrayBuffer,
      frame!.data.byteOffset,
      frame!.data.byteLength
    ).getUint32(1, true);
    expect(heapBytes).toBe(262_144);
  });

  it("produces a plain transaction when no config is set", () => {
    const normalized = normalizeTransaction(
      v1Tx({
        computeUnitLimit: null,
        heapSize: null,
        priorityFee: null,
      })
    );
    const msg = normalized.message as unknown as MessageV0;
    expect(msg.compiledInstructions).toHaveLength(1);
    expect(msg.staticAccountKeys).toHaveLength(3);
    expect(Array.from(msg.compiledInstructions[0].data)).toEqual([10, 20]);
  });

  it("appends the compute budget program as a read-only non-signer", () => {
    const source = v1Tx({});
    const original = source.message as MessageV1;
    const normalized = normalizeTransaction(source);
    const msg = normalized.message as MessageV0;

    expect(msg.header.numReadonlyUnsignedAccounts).toBe(
      original.header.numReadonlyUnsignedAccounts + 1
    );
    const budgetIndex = msg.staticAccountKeys.length - 1;
    expect(msg.staticAccountKeys[budgetIndex].toBase58()).toBe(
      COMPUTE_BUDGET.toBase58()
    );
    expect(msg.isAccountSigner(budgetIndex)).toBe(false);
    expect(msg.isAccountWritable(budgetIndex)).toBe(false);

    for (let i = 0; i < original.staticAccountKeys.length; i++) {
      expect(msg.isAccountSigner(i)).toBe(original.isAccountSigner(i));
      expect(msg.isAccountWritable(i)).toBe(original.isAccountWritable(i));
    }
  });

  it("reuses an existing compute budget key without stamping the header", () => {
    const v1 = new MessageV1({
      header: {
        numRequiredSignatures: 1,
        numReadonlySignedAccounts: 0,
        numReadonlyUnsignedAccounts: 1,
      },
      staticAccountKeys: [PAYER, PROGRAM_A, COMPUTE_BUDGET],
      recentBlockhash: BLOCKHASH,
      compiledInstructions: [
        {
          programIdIndex: 1,
          accountKeyIndexes: [0],
          data: new Uint8Array([10, 20]),
        },
      ],
      transactionConfig: {
        computeUnitLimit: 180_000,
        heapSize: null,
        loadedAccountsDataSizeLimit: null,
        priorityFee: 20_000,
      },
    });
    const source = new VersionedTransaction(v1, [new Uint8Array(64)]);
    const normalized = normalizeTransaction(source);
    const msg = normalized.message as MessageV0;

    expect(msg.staticAccountKeys).toHaveLength(3);
    expect(msg.isAccountWritable(msg.staticAccountKeys.length - 1)).toBe(false);
    expect(msg.compiledInstructions[0].programIdIndex).toBe(2);
    expect(msg.compiledInstructions[1].programIdIndex).toBe(2);
  });

  it("preserves a multi-signature slot layout", () => {
    const source = v1Tx({ signers: 2 });
    const normalized = normalizeTransaction(source);
    const raw = Buffer.from(normalized.serialize());
    expect(raw[0]).toBe(2);
    expect(raw[1 + 128]).toBe(0x80);
  });

  it("round-trips through serialize and deserialize after conversion", () => {
    const normalized = normalizeTransaction(v1Tx({}));
    const raw = Buffer.from(normalized.serialize());
    expect(raw[0]).toBe(1);
    expect(raw[1 + 64]).toBe(0x80);
    const reparsed = VersionedTransaction.deserialize(raw);
    expect(reparsed.message.version).toBe(0);
    expect(reparsed.message.staticAccountKeys.map((k) => k.toBase58())).toEqual(
      normalized.message.staticAccountKeys.map((k) => k.toBase58())
    );
  });
});