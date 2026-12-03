"use client";

import { useQuery } from "@tanstack/react-query";
import { Activity, AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { fetchBackendHealth } from "@/services/health";

export function BackendStatusBadge() {
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["backend-health"],
    queryFn: fetchBackendHealth,
  });

  return (
    <div className="rounded-2xl border border-violet-200/80 bg-white/90 p-5 shadow-sm backdrop-blur">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">
              Backend API Connectivity
            </p>
            <p className="text-xs text-slate-500">
              GET /api/v1/health
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-1.5 rounded-full border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-700 transition hover:bg-violet-100 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isFetching ? "animate-spin" : ""}`}
          />
          Check
        </button>
      </div>

      <div className="mt-4 flex items-center gap-2 text-sm">
        {isLoading ? (
          <span className="text-slate-500">Checking backend status...</span>
        ) : isError ? (
          <span className="inline-flex items-center gap-2 text-rose-600">
            <AlertCircle className="h-4 w-4 shrink-0" />
            Backend unreachable (start Spring Boot API on port 8080)
          </span>
        ) : (
          <span className="inline-flex items-center gap-2 text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              Connected: <strong>{data?.service}</strong> ({data?.status})
            </span>
          </span>
        )}
      </div>
    </div>
  );
}

