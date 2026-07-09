import { NextResponse } from "next/server";
import { APIResponseError } from "@notionhq/client";
import { fetchSchedule, NotionConfigError } from "@/lib/notion";
import { isGoogleCalendarConfigured, syncToGoogleCalendar } from "@/lib/google-calendar";

export const dynamic = "force-dynamic";

type CalendarSyncStatus =
  | { status: "disabled" }
  | { status: "ok"; created: number; updated: number; deleted: number }
  | { status: "error"; message: string };

async function runCalendarSync(
  entries: Awaited<ReturnType<typeof fetchSchedule>>
): Promise<CalendarSyncStatus> {
  if (!isGoogleCalendarConfigured()) return { status: "disabled" };
  try {
    const result = await syncToGoogleCalendar(entries);
    return { status: "ok", ...result };
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

function todayISOInParis(): string {
  // Local "today" from the server's point of view, used only to trim old
  // entries out of the response — the phone does the real "is it today"
  // comparison using its own clock.
  return new Date().toISOString().slice(0, 10);
}

export async function GET() {
  try {
    const all = await fetchSchedule();
    const cutoff = new Date(todayISOInParis());
    cutoff.setDate(cutoff.getDate() - 1);
    const cutoffISO = cutoff.toISOString().slice(0, 10);

    const upcoming = all.filter((e) => e.dateISO >= cutoffISO);
    const calendarSync = await runCalendarSync(upcoming);

    return NextResponse.json({
      entries: upcoming,
      fetchedAt: new Date().toISOString(),
      calendarSync,
    });
  } catch (error) {
    if (error instanceof NotionConfigError) {
      return NextResponse.json(
        {
          error: "config",
          message:
            "Configuration Notion manquante. Vérifie NOTION_TOKEN et NOTION_DATABASE_ID.",
          detail: error.message,
        },
        { status: 500 }
      );
    }
    if (error instanceof APIResponseError) {
      const message =
        error.code === "object_not_found" || error.code === "unauthorized"
          ? "La base Notion est introuvable ou n'est pas partagée avec l'intégration. Ouvre la base dans Notion, clique sur ··· > Connexions, et ajoute ton intégration."
          : `Erreur Notion: ${error.message}`;
      return NextResponse.json(
        { error: "notion", message, detail: error.code },
        { status: 502 }
      );
    }
    return NextResponse.json(
      {
        error: "unknown",
        message: "Erreur inattendue lors de la récupération des horaires.",
        detail: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}
