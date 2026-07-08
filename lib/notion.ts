import { Client } from "@notionhq/client";
import type {
  PageObjectResponse,
  QueryDataSourceParameters,
} from "@notionhq/client/build/src/api-endpoints";
import type { ScheduleEntry } from "./types";

export type { ScheduleEntry } from "./types";

export class NotionConfigError extends Error {}

function getEnv(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new NotionConfigError(`Variable d'environnement manquante: ${name}`);
  }
  return value;
}

function getClient(): Client {
  const token = getEnv("NOTION_TOKEN");
  return new Client({ auth: token });
}

// Property names as they appear in the Notion database. Overridable via env
// vars in case your columns are named differently.
const PROP_DATE = process.env.NOTION_PROP_DATE || "Date";
const PROP_START = process.env.NOTION_PROP_START || "Heure de début";
const PROP_END = process.env.NOTION_PROP_END || "Heure de fin";
const PROP_TITLE = process.env.NOTION_PROP_TITLE || "";

type NotionProperty = PageObjectResponse["properties"][string];

function plainTextFromRichText(
  arr: { plain_text: string }[] | undefined
): string {
  return (arr ?? []).map((t) => t.plain_text).join("");
}

// Best-effort extraction of a human-readable string from any Notion property.
function propertyToText(prop: NotionProperty | undefined): string | null {
  if (!prop) return null;
  switch (prop.type) {
    case "title":
      return plainTextFromRichText(prop.title) || null;
    case "rich_text":
      return plainTextFromRichText(prop.rich_text) || null;
    case "select":
      return prop.select?.name ?? null;
    case "status":
      return prop.status?.name ?? null;
    case "multi_select":
      return prop.multi_select.map((o) => o.name).join(", ") || null;
    case "formula":
      if (prop.formula.type === "string") return prop.formula.string ?? null;
      if (prop.formula.type === "number")
        return prop.formula.number != null ? String(prop.formula.number) : null;
      if (prop.formula.type === "date")
        return prop.formula.date?.start ?? null;
      return null;
    case "phone_number":
      return prop.phone_number ?? null;
    case "email":
      return prop.email ?? null;
    case "url":
      return prop.url ?? null;
    case "number":
      return prop.number != null ? String(prop.number) : null;
    default:
      return null;
  }
}

// Extract "YYYY-MM-DD" from a date-type property, ignoring time/timezone.
function propertyToDateISO(prop: NotionProperty | undefined): string | null {
  if (!prop) return null;
  if (prop.type === "date") {
    return prop.date?.start?.slice(0, 10) ?? null;
  }
  const text = propertyToText(prop);
  if (!text) return null;
  const match = text.match(/\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : null;
}

// Extract "HH:MM" local time from a property. For date-type properties with
// a time component, the offset in the ISO string is ignored on purpose: we
// want the time exactly as it was entered in Notion, not converted to the
// server's timezone.
function propertyToTime(prop: NotionProperty | undefined): string | null {
  if (!prop) return null;
  if (prop.type === "date") {
    const start = prop.date?.start;
    if (!start) return null;
    const match = start.match(/T(\d{2}:\d{2})/);
    return match ? match[1] : null;
  }
  const text = propertyToText(prop);
  if (!text) return null;
  const match = text.match(/\d{1,2}:\d{2}/);
  if (match) {
    const [h, m] = match[0].split(":");
    return `${h.padStart(2, "0")}:${m}`;
  }
  return text;
}

function findTitleProperty(page: PageObjectResponse): NotionProperty | undefined {
  if (PROP_TITLE && page.properties[PROP_TITLE]) {
    return page.properties[PROP_TITLE];
  }
  return Object.values(page.properties).find((p) => p.type === "title");
}

function mapPage(page: PageObjectResponse): ScheduleEntry | null {
  const dateISO = propertyToDateISO(page.properties[PROP_DATE]);
  if (!dateISO) return null;

  const dateProp = page.properties[PROP_DATE];
  const startProp = page.properties[PROP_START];
  const endProp = page.properties[PROP_END];

  // Allow Heure début / Heure fin to fall back to a time embedded directly
  // in the Date property (Notion date range or date+time).
  let startTime = propertyToTime(startProp);
  let endTime = propertyToTime(endProp);
  if (!startTime && dateProp?.type === "date") {
    startTime = propertyToTime(dateProp);
  }
  if (!endTime && dateProp?.type === "date" && dateProp.date?.end) {
    const match = dateProp.date.end.match(/T(\d{2}:\d{2})/);
    endTime = match ? match[1] : endTime;
  }

  const titleProp = findTitleProperty(page);
  const title = propertyToText(titleProp) || "Travail";

  return {
    id: page.id,
    dateISO,
    startTime,
    endTime,
    title,
  };
}

function isFullPage(result: { object: string }): result is PageObjectResponse {
  return result.object === "page" && "properties" in result;
}

export async function fetchSchedule(): Promise<ScheduleEntry[]> {
  const client = getClient();
  const databaseId = getEnv("NOTION_DATABASE_ID");

  // Notion's 2025-09-03+ API queries "data sources", not databases directly.
  // A database has one data source in the vast majority of cases (only
  // databases explicitly turned into "multi-source" have more), so we use
  // the first one.
  const database = await client.databases.retrieve({
    database_id: databaseId,
  });
  const dataSourceId =
    "data_sources" in database ? database.data_sources[0]?.id : undefined;
  if (!dataSourceId) {
    throw new NotionConfigError(
      "Aucune source de données trouvée pour cette base Notion."
    );
  }

  const entries: ScheduleEntry[] = [];
  let cursor: string | undefined;

  do {
    const params: QueryDataSourceParameters = {
      data_source_id: dataSourceId,
      start_cursor: cursor,
      page_size: 100,
    };
    const response = await client.dataSources.query(params);
    for (const result of response.results) {
      if (!isFullPage(result)) continue;
      const entry = mapPage(result);
      if (entry) entries.push(entry);
    }
    cursor = response.has_more ? (response.next_cursor ?? undefined) : undefined;
  } while (cursor);

  entries.sort((a, b) => {
    if (a.dateISO !== b.dateISO) return a.dateISO.localeCompare(b.dateISO);
    return (a.startTime ?? "").localeCompare(b.startTime ?? "");
  });

  return entries;
}
