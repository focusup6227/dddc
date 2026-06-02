/**
 * The calendar days a booking occupies, clamped to [rangeStart, rangeEnd] (inclusive).
 * Daycare occupies only its service_date. Boarding occupies every day from drop-off
 * through its departure (service_end_date) day inclusive, matching the in-house window
 * used on the staff Today page. Returns dates in ascending order.
 */
export function bookingDatesInRange(
  booking: {
    service_kind: string;
    service_date: string;
    service_end_date: string;
  },
  rangeStart: string,
  rangeEnd: string,
): string[] {
  const lastDay =
    booking.service_kind === "boarding"
      ? booking.service_end_date
      : booking.service_date;
  // ISO dates (YYYY-MM-DD) compare correctly as strings.
  const start =
    booking.service_date < rangeStart ? rangeStart : booking.service_date;
  const end = lastDay > rangeEnd ? rangeEnd : lastDay;
  const days: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    days.push(d);
  }
  return days;
}

export function formatMoney(cents: number): string {
  return (cents / 100).toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
  });
}

export function formatDate(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function formatDateShort(iso: string): string {
  // service_date columns are YYYY-MM-DD; avoid TZ drift by parsing as local.
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function todayISO(): string {
  // Resolve "today" in the daycare's local timezone, NOT the server's. On
  // Vercel the server runs in UTC, so a naive local date rolls over to
  // tomorrow in the evening local time — which made the kiosk's "who's here
  // today" query come up empty. Mirrors the cron jobs' tz handling.
  const tz = process.env.DAYCARE_TIMEZONE ?? "America/Chicago";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date()); // en-CA formats as "YYYY-MM-DD"
}

/**
 * The UTC instant (ISO string) for local midnight of a YYYY-MM-DD date in the
 * daycare's timezone. Use this to filter timestamptz columns (e.g. created_at)
 * by local calendar month: comparing such a column to a bare date string makes
 * Postgres treat the boundary as UTC midnight, so evening-local activity near a
 * month edge gets misattributed to the adjacent month. This pins the boundary
 * to the same wall-clock "today" that todayISO() resolves.
 */
export function zonedDayStartUTC(
  dateISO: string,
  tz = process.env.DAYCARE_TIMEZONE ?? "America/Chicago",
): string {
  const [y, m, d] = dateISO.split("-").map(Number);
  const naiveUTC = Date.UTC(y, (m ?? 1) - 1, d ?? 1);
  // Read back the wall-clock time this UTC instant shows in `tz`; the gap
  // between that and the naive value is the zone's offset at this date.
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(naiveUTC));
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  const hour = map.hour === "24" ? 0 : Number(map.hour);
  const wallAsUTC = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    hour,
    Number(map.minute),
    Number(map.second),
  );
  const offset = wallAsUTC - naiveUTC;
  return new Date(naiveUTC - offset).toISOString();
}

export function addDays(isoOrDate: string | Date, days: number): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : new Date(isoOrDate);
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}
