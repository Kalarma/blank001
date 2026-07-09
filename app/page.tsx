"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ScheduleEntry } from "@/lib/types";

const CACHE_KEY = "mes-horaires:cache-v1";
const AUTO_REFRESH_MS = 5 * 60 * 1000; // vérifie toutes les 5 minutes si l'app reste ouverte

type CalendarSyncStatus =
  | { status: "disabled" }
  | { status: "ok"; created: number; updated: number; deleted: number }
  | { status: "error"; message: string };

type ApiSuccess = {
  entries: ScheduleEntry[];
  fetchedAt: string;
  calendarSync?: CalendarSyncStatus;
};
type ApiError = { error: string; message: string; detail?: string };

type CacheShape = ApiSuccess;

function localDateISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function dateLabel(dateISO: string): string {
  const today = localDateISO(new Date());
  const tomorrow = localDateISO(new Date(Date.now() + 24 * 60 * 60 * 1000));
  if (dateISO === today) return "Aujourd'hui";
  if (dateISO === tomorrow) return "Demain";
  const [y, m, d] = dateISO.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const label = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(date);
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function timeRange(entry: ScheduleEntry): string {
  if (entry.startTime && entry.endTime)
    return `${entry.startTime} – ${entry.endTime}`;
  if (entry.startTime) return `À partir de ${entry.startTime}`;
  if (entry.endTime) return `Jusqu'à ${entry.endTime}`;
  return "Horaire non précisé";
}

function groupByDate(entries: ScheduleEntry[]): [string, ScheduleEntry[]][] {
  const map = new Map<string, ScheduleEntry[]>();
  for (const e of entries) {
    const list = map.get(e.dateISO) ?? [];
    list.push(e);
    map.set(e.dateISO, list);
  }
  return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
}

export default function Home() {
  const [entries, setEntries] = useState<ScheduleEntry[] | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [calendarSync, setCalendarSync] = useState<CalendarSyncStatus | null>(
    null
  );
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const initialized = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/schedule", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data as ApiError);
      } else {
        const success = data as ApiSuccess;
        setEntries(success.entries);
        setFetchedAt(success.fetchedAt);
        setCalendarSync(success.calendarSync ?? null);
        setError(null);
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify(success));
        } catch {
          // stockage indisponible, tant pis
        }
      }
    } catch {
      setError({
        error: "network",
        message: "Impossible de contacter le serveur. Vérifie ta connexion.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  // Charge le cache local instantanément, puis vérifie les horaires à jour.
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    queueMicrotask(() => {
      try {
        const raw = localStorage.getItem(CACHE_KEY);
        if (raw) {
          const cached = JSON.parse(raw) as CacheShape;
          setEntries(cached.entries);
          setFetchedAt(cached.fetchedAt);
          setCalendarSync(cached.calendarSync ?? null);
        }
      } catch {
        // pas de cache valide
      }
    });
    load();
  }, [load]);

  // Re-check à chaque retour sur l'app (ouverture, changement d'onglet) et
  // périodiquement tant qu'elle reste ouverte.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    const interval = setInterval(load, AUTO_REFRESH_MS);
    const clock = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
      clearInterval(interval);
      clearInterval(clock);
    };
  }, [load]);

  const today = localDateISO(now);
  const grouped = entries ? groupByDate(entries) : [];
  const todayGroup = grouped.find(([date]) => date === today);
  const upcomingGroups = grouped.filter(([date]) => date > today);
  const lastUpdatedLabel = fetchedAt
    ? new Intl.DateTimeFormat("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(fetchedAt))
    : null;

  return (
    <main className="flex-1 mx-auto w-full max-w-md px-4 pb-10 pt-[calc(env(safe-area-inset-top)+1.5rem)]">
      <header className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            Mes horaires
          </h1>
          <p className="text-sm text-slate-400">
            {lastUpdatedLabel
              ? `Mis à jour à ${lastUpdatedLabel}`
              : "Chargement…"}
          </p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          aria-label="Rafraîchir"
          className="rounded-full bg-slate-800 active:bg-slate-700 disabled:opacity-50 p-3 transition-colors"
        >
          <RefreshIcon spinning={loading} />
        </button>
      </header>

      {calendarSync && (
        <div className="mb-6">
          <CalendarSyncBadge status={calendarSync} />
        </div>
      )}

      {error && (
        <div className="mb-6 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          <p className="font-medium mb-1">Oups.</p>
          <p>{error.message}</p>
        </div>
      )}

      {!error && entries === null && (
        <div className="space-y-3">
          <div className="h-32 rounded-3xl bg-slate-800/60 animate-pulse" />
          <div className="h-20 rounded-2xl bg-slate-800/40 animate-pulse" />
        </div>
      )}

      {entries !== null && (
        <>
          <section className="mb-8">
            <h2 className="text-xs uppercase tracking-widest text-slate-400 mb-2">
              Aujourd&rsquo;hui
            </h2>
            {todayGroup ? (
              <div className="space-y-3">
                {todayGroup[1].map((entry) => (
                  <TodayCard key={entry.id} entry={entry} />
                ))}
              </div>
            ) : (
              <div className="rounded-3xl bg-slate-800/50 p-6 text-center">
                <p className="text-lg font-medium">Repos 🎉</p>
                <p className="text-sm text-slate-400 mt-1">
                  Aucun horaire prévu aujourd&rsquo;hui.
                </p>
              </div>
            )}
          </section>

          <section>
            <h2 className="text-xs uppercase tracking-widest text-slate-400 mb-2">
              À venir
            </h2>
            {upcomingGroups.length === 0 ? (
              <p className="text-sm text-slate-500">
                Rien de prévu dans les prochains jours.
              </p>
            ) : (
              <div className="space-y-2">
                {upcomingGroups.map(([date, dayEntries]) => (
                  <div
                    key={date}
                    className="rounded-2xl bg-slate-900 border border-slate-800 px-4 py-3 flex items-center justify-between"
                  >
                    <span className="text-sm font-medium text-slate-200">
                      {dateLabel(date)}
                    </span>
                    <span className="text-sm text-slate-400">
                      {dayEntries.map(timeRange).join(" · ")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}

function TodayCard({ entry }: { entry: ScheduleEntry }) {
  return (
    <div className="rounded-3xl bg-gradient-to-br from-indigo-500 to-indigo-700 p-6 shadow-lg shadow-indigo-950/40">
      <p className="text-indigo-100 text-sm font-medium mb-1">
        {entry.title}
      </p>
      <p className="text-3xl font-semibold tracking-tight text-white">
        {timeRange(entry)}
      </p>
    </div>
  );
}

function CalendarSyncBadge({ status }: { status: CalendarSyncStatus }) {
  if (status.status === "disabled") {
    return (
      <a
        href="/api/google/auth"
        className="flex items-center justify-between rounded-2xl bg-slate-900 border border-slate-800 px-4 py-3 text-sm text-slate-300 active:bg-slate-800 transition-colors"
      >
        <span>Connecter Google Agenda</span>
        <span className="text-slate-500">→</span>
      </a>
    );
  }
  if (status.status === "error") {
    return (
      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
        Échec de synchronisation Google Agenda : {status.message}
      </div>
    );
  }
  return (
    <div className="rounded-2xl bg-slate-900 border border-slate-800 px-4 py-3 text-sm text-slate-400">
      Synchronisé avec Google Agenda
    </div>
  );
}

function RefreshIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`w-5 h-5 ${spinning ? "animate-spin" : ""}`}
    >
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
    </svg>
  );
}
