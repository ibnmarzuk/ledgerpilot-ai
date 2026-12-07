"use client";

import * as React from "react";
import type { Capabilities } from "@/lib/capabilities";

/** Reads which optional integrations the server has configured (booleans only). */
export function useCapabilities(): { caps: Capabilities | null; loading: boolean } {
  const [caps, setCaps] = React.useState<Capabilities | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/status", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Capabilities>) : null))
      .then((data) => {
        if (!cancelled) setCaps(data);
      })
      .catch(() => {
        if (!cancelled) setCaps(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { caps, loading };
}
