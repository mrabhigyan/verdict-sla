// Single clock module for VerdictSLA. Set Calendar.fixedToday = "2026-12-24" in tests
// to make date-dependent SLA filing deadline checks deterministic on every calendar day.

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export class Calendar {
  static fixedToday = null;

  static todayIso() {
    if (typeof Calendar.fixedToday === "string" && /^\d{4}-\d{2}-\d{2}$/.test(Calendar.fixedToday)) {
      return Calendar.fixedToday;
    }
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, "0");
    const d = String(now.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  static parseIso(iso) {
    if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
      return null;
    }
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (
      dt.getUTCFullYear() !== y ||
      dt.getUTCMonth() !== m - 1 ||
      dt.getUTCDate() !== d
    ) {
      return null;
    }
    return dt;
  }

  static addDays(iso, days) {
    const dt = Calendar.parseIso(iso);
    if (!dt) return null;
    const next = new Date(dt.getTime() + Number(days) * 86_400_000);
    const y = next.getUTCFullYear();
    const m = String(next.getUTCMonth() + 1).padStart(2, "0");
    const d = String(next.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  static formatReadable(iso) {
    const dt = Calendar.parseIso(iso);
    if (!dt) return String(iso || "");
    const wd = WEEKDAYS[dt.getUTCDay()];
    const mon = MONTHS[dt.getUTCMonth()];
    return `${wd}, ${mon} ${dt.getUTCDate()}, ${dt.getUTCFullYear()}`;
  }

  static describeDate(iso) {
    return {
      iso,
      readable: Calendar.formatReadable(iso),
    };
  }
}
