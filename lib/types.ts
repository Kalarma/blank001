export type ScheduleEntry = {
  id: string;
  dateISO: string; // YYYY-MM-DD (local, as entered in Notion)
  startTime: string | null; // e.g. "08:00"
  endTime: string | null; // e.g. "16:00"
  title: string;
};
