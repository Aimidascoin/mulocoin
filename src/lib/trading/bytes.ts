import {
  ComputeBudgetProgram,
  MessageV0,
  VersionedTransaction,
  type MessageCompiledInstruction,
  type MessageHeader,
  type MessageV1,
  type PublicKey,
} from "@solana/web3.js";

const DEFAULT_CU_LIMIT = 200_000;

interface BudgetConfigInstruction {
  programId: PublicKey;
  data: Uint8Array;
}

function heapFrameInstruction(bytes: number): BudgetConfigInstruction {
  const data = new Uint8Array(5);
  const view = new DataView(data.buffer);
  view.setUint8(0, 1);
  view.setUint32(1, bytes, true);
  return { programId: ComputeBudgetProgram.programId, data };
}

/**
 * Downgrades a version-1 "config" transaction (the format the trading gateway
 * currently returns, which carries the compute budget inside the message and
 * cannot be signed or serialized by standard wallets) into a plain version-0
 * transaction with the config expressed as Compute Budget instructions.
 */
export function normalizeTransaction(
  transaction: VersionedTransaction
): VersionedTransaction {
  const message = transaction.message;
  if (message.version !== 1) return transaction;

  const v1 = message as MessageV1;
  const { computeUnitLimit, heapSize, priorityFee } = v1.transactionConfig;

  const budgetIxs: BudgetConfigInstruction[] = [];
  if (priorityFee !== null && priorityFee > 0) {
    const cu =
      computeUnitLimit !== null && computeUnitLimit > 0
        ? computeUnitLimit
        : DEFAULT_CU_LIMIT;
    const microLamports = Math.round((priorityFee * 1_000_000) / cu);
    budgetIxs.push(
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports })
    );
  }
  if (computeUnitLimit !== null && computeUnitLimit > 0) {
    budgetIxs.push(
      ComputeBudgetProgram.setComputeUnitLimit({ units: computeUnitLimit })
    );
  }
  if (heapSize !== null && heapSize > 0) {
    budgetIxs.push(heapFrameInstruction(heapSize));
  }

  const budgetCompiled: MessageCompiledInstruction[] = [];
  const staticAccountKeys = v1.staticAccountKeys.slice();
  const header: MessageHeader = { ...v1.header };
  if (budgetIxs.length > 0) {
    let computeBudgetIndex = staticAccountKeys.findIndex((key) =>
      key.equals(ComputeBudgetProgram.programId)
    );
    if (computeBudgetIndex === -1) {
      computeBudgetIndex = staticAccountKeys.length;
      staticAccountKeys.push(ComputeBudgetProgram.programId);
      header.numReadonlyUnsignedAccounts += 1;
    }
    for (const ix of budgetIxs) {
      budgetCompiled.push({
        programIdIndex: computeBudgetIndex,
        accountKeyIndexes: [],
        data: new Uint8Array(ix.data),
      });
    }
  }

  const v0 = new MessageV0({
    header,
    staticAccountKeys,
    recentBlockhash: v1.recentBlockhash,
    compiledInstructions: [...budgetCompiled, ...v1.compiledInstructions],
    addressTableLookups: [],
  });
  const zeroSignatures = transaction.signatures.map(() => new Uint8Array(64));
  return new VersionedTransaction(v0, zeroSignatures);
}