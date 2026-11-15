"use client";
import { useEffect } from "react";

/** Sends one report for an error shown by an error page. */
export function useReportError(error: Error & { digest?: string }) {
  useEffect(() => {
    void fetch("/api/report-error", {
      method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
      body: JSON.stringify({ message: error.message || "Unknown error", digest: error.digest, path: window.location.pathname }),
    }).catch(() => {});
  }, [error]);
}
