import type { ScheduleEntry } from "./types";

export class GoogleConfigError extends Error {}
export class GoogleApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const APP_TAG = "mes-horaires-notion";
const CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID || "primary";
const TIMEZONE = process.env.GOOGLE_CALENDAR_TIMEZONE || "Europe/Paris";
const DEFAULT_SHIFT_MINUTES = 8 * 60;

export function isGoogleCalendarConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REFRESH_TOKEN
  );
}

function getEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new GoogleConfigError(`Variable d'environnement manquante: ${name}`);
  }
  return value;
}

async function getAccessToken(): Promise<string> {
  const clientId = getEnv("GOOGLE_CLIENT_ID");
  const clientSecret = getEnv("GOOGLE_CLIENT_SECRET");
  const refreshToken = getEnv("GOOGLE_REFRESH_TOKEN");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    const detail = await res.text();
    throw new GoogleApiError(
      `Échec du rafraîchissement du token Google (${res.status}): ${detail}`,
      res.status
    );
  }
  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

// Ajoute des minutes à un couple (date ISO, "HH:MM"), en gérant le débordement
// sur le jour suivant (utile pour les quarts de nuit). Arithmétique "naïve",
// volontairement indifférente aux changements d'heure DST.
function addMinutes(
  dateISO: string,
  time: string,
  minutesToAdd: number
): { dateISO: string; time: string } {
  const [y, m, d] = dateISO.split("-").map(Number);
  const [h, min] = time.split(":").map(Number);
  const base = new Date(Date.UTC(y, m - 1, d, h, min));
  base.setUTCMinutes(base.getUTCMinutes() + minutesToAdd);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    dateISO: `${base.getUTCFullYear()}-${pad(base.getUTCMonth() + 1)}-${pad(
      base.getUTCDate()
    )}`,
    time: `${pad(base.getUTCHours())}:${pad(base.getUTCMinutes())}`,
  };
}

type GCalTime = { dateTime: string; timeZone: string } | { date: string };

function eventBounds(entry: ScheduleEntry): { start: GCalTime; end: GCalTime } {
  if (!entry.startTime && !entry.endTime) {
    // Pas d'heure connue : événement journée entière.
    const nextDay = addMinutes(entry.dateISO, "00:00", 24 * 60);
    return {
      start: { date: entry.dateISO },
      end: { date: nextDay.dateISO },
    };
  }

  let start = entry.startTime
    ? { dateISO: entry.dateISO, time: entry.startTime }
    : addMinutes(entry.dateISO, entry.endTime!, -DEFAULT_SHIFT_MINUTES);
  const end = entry.endTime
    ? { dateISO: entry.dateISO, time: entry.endTime }
    : addMinutes(entry.dateISO, entry.startTime!, DEFAULT_SHIFT_MINUTES);

  // Si l'heure de fin déduit un début la veille (ex: fin à 02:00 sans heure
  // de début connue), on ramène simplement le début à minuit le même jour.
  if (!entry.startTime && start.dateISO !== entry.dateISO) {
    start = { dateISO: entry.dateISO, time: "00:00" };
  }

  return {
    start: {
      dateTime: `${start.dateISO}T${start.time}:00`,
      timeZone: TIMEZONE,
    },
    end: {
      dateTime: `${end.dateISO}T${end.time}:00`,
      timeZone: TIMEZONE,
    },
  };
}

type GCalEvent = {
  id: string;
  summary?: string;
  start?: GCalTime;
  end?: GCalTime;
  extendedProperties?: { private?: Record<string, string> };
};

async function apiFetch(
  token: string,
  path: string,
  init?: RequestInit
): Promise<Response> {
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3${path}`,
    {
      ...init,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    }
  );
  return res;
}

async function listManagedEvents(token: string): Promise<Map<string, GCalEvent>> {
  const events = new Map<string, GCalEvent>();
  let pageToken: string | undefined;
  const timeMin = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  do {
    const params = new URLSearchParams({
      privateExtendedProperty: `appSource=${APP_TAG}`,
      singleEvents: "true",
      showDeleted: "false",
      maxResults: "250",
      timeMin,
    });
    if (pageToken) params.set("pageToken", pageToken);

    const res = await apiFetch(
      token,
      `/calendars/${encodeURIComponent(CALENDAR_ID)}/events?${params}`
    );
    if (!res.ok) {
      const detail = await res.text();
      throw new GoogleApiError(
        `Échec de la lecture de Google Agenda (${res.status}): ${detail}`,
        res.status
      );
    }
    const data = (await res.json()) as {
      items: GCalEvent[];
      nextPageToken?: string;
    };
    for (const item of data.items) {
      const notionId = item.extendedProperties?.private?.notionId;
      if (notionId) events.set(notionId, item);
    }
    pageToken = data.nextPageToken;
  } while (pageToken);

  return events;
}

function sameBounds(a: GCalTime, b: GCalTime): boolean {
  if ("dateTime" in a && "dateTime" in b) return a.dateTime === b.dateTime;
  if ("date" in a && "date" in b) return a.date === b.date;
  return false;
}

export type SyncResult = { created: number; updated: number; deleted: number };

export async function syncToGoogleCalendar(
  entries: ScheduleEntry[]
): Promise<SyncResult> {
  const token = await getAccessToken();
  const existing = await listManagedEvents(token);
  const result: SyncResult = { created: 0, updated: 0, deleted: 0 };
  const seen = new Set<string>();

  for (const entry of entries) {
    seen.add(entry.id);
    const bounds = eventBounds(entry);
    const body = {
      summary: entry.title,
      start: bounds.start,
      end: bounds.end,
      extendedProperties: {
        private: { appSource: APP_TAG, notionId: entry.id },
      },
    };

    const current = existing.get(entry.id);
    if (!current) {
      const res = await apiFetch(
        token,
        `/calendars/${encodeURIComponent(CALENDAR_ID)}/events`,
        { method: "POST", body: JSON.stringify(body) }
      );
      if (!res.ok) {
        throw new GoogleApiError(
          `Échec de création d'événement (${res.status}): ${await res.text()}`,
          res.status
        );
      }
      result.created++;
      continue;
    }

    const unchanged =
      current.summary === body.summary &&
      sameBounds(current.start as GCalTime, body.start) &&
      sameBounds(current.end as GCalTime, body.end);
    if (!unchanged) {
      const res = await apiFetch(
        token,
        `/calendars/${encodeURIComponent(CALENDAR_ID)}/events/${current.id}`,
        { method: "PATCH", body: JSON.stringify(body) }
      );
      if (!res.ok) {
        throw new GoogleApiError(
          `Échec de mise à jour d'événement (${res.status}): ${await res.text()}`,
          res.status
        );
      }
      result.updated++;
    }
  }

  for (const [notionId, event] of existing) {
    if (seen.has(notionId)) continue;
    const res = await apiFetch(
      token,
      `/calendars/${encodeURIComponent(CALENDAR_ID)}/events/${event.id}`,
      { method: "DELETE" }
    );
    if (!res.ok && res.status !== 410) {
      throw new GoogleApiError(
        `Échec de suppression d'événement (${res.status}): ${await res.text()}`,
        res.status
      );
    }
    result.deleted++;
  }

  return result;
}
