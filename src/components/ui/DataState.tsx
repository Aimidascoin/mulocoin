"use client";

import type { ReactNode } from "react";
import type { DataStatus } from "@/types";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";

interface DataStateProps {
  status: DataStatus;
  loadingMessage?: string;
  loadingLines?: number;
  errorMessage?: string;
  unavailableMessage?: string;
  emptyMessage?: string;
  onRetry?: () => void;
  children?: ReactNode;
}

export function DataState({
  status,
  loadingMessage,
  loadingLines = 3,
  errorMessage = "Data temporarily unavailable.",
  unavailableMessage,
  onRetry,
  children,
}: DataStateProps) {
  if (status === "loading") {
    return (
      <div aria-busy="true">
        <Skeleton lines={loadingLines} />
        {loadingMessage && (
          <p className="muted-text text-xs mt-3">{loadingMessage}</p>
        )}
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="py-4 text-center">
        <p className="text-red-400 text-sm font-medium">{errorMessage}</p>
        {onRetry && (
          <Button variant="ghost" size="sm" className="mt-3" onClick={onRetry}>
            Retry
          </Button>
        )}
      </div>
    );
  }

  if (status === "unavailable") {
    return (
      <div className="py-4 text-center">
        {unavailableMessage ? (
          <p className="muted-text text-sm">{unavailableMessage}</p>
        ) : (
          <div>
            <p className="text-sm font-semibold text-amber-400/90">
              Data unavailable
            </p>
            <p className="muted-text text-xs mt-1">
              Awaiting on-chain data
            </p>
          </div>
        )}
        {onRetry && (
          <Button variant="ghost" size="sm" className="mt-3" onClick={onRetry}>
            Retry
          </Button>
        )}
      </div>
    );
  }

  return <>{children}</>;
}