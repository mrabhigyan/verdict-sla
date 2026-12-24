// Deterministic UTC ISO-8601 Timestamp & CSV Outage Log Importer for VerdictSLA.
// Converts multi-line CloudWatch / Statuspage / Datadog incident CSV rows (either ISO-8601
// start/end timestamps or minute-offset + duration pairs) into validated sweep-line intervals.

const ISO_UTC_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?Z$/i;

export class LogImporter {
  static SAMPLE_CSV = [
    "# startUtc, endUtc, errorRatePct, scheduledMaintenance, summary",
    "2026-12-03T22:00:00Z, 2026-12-04T03:20:00Z, 100, false, us-east-1 ConverseStream HTTP 503 burst",
    "2026-12-04T02:00:00Z, 2026-12-04T06:20:00Z, 100, false, Cross-AZ InvokeModel fallback 500s (80m overlap)",
    "2026-12-08T14:00:00Z, 2026-12-08T15:40:00Z, 50, false, Partial 50% gateway brownout on batch inference",
    "2026-12-12T01:00:00Z, 2026-12-12T02:30:00Z, 100, true, Announced control-plane scheduled maintenance",
  ].join("\n");

  static parseIsoUtcMs(token) {
    const match = ISO_UTC_RE.exec(String(token || "").trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = match[6] ? Number(match[6]) : 0;
    if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
      return null;
    }
    const ms = Date.UTC(year, month - 1, day, hour, minute, second);
    const check = new Date(ms);
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
      return null;
    }
    return { ms, year, month };
  }

  /**
   * Parses a multi-line CSV / log block into sweep-line incident windows.
   * Supports:
   *   1) ISO UTC mode: startUtc, endUtc, errorRatePct, scheduledMaintenance, label
   *   2) Minute mode:  startMinute, durationMinutes, errorRatePct, scheduledMaintenance, label
   */
  static parseBatch(rawText, billingMonthDays = 31) {
    const text = typeof rawText === "string" ? rawText.trim() : "";
    if (!text) {
      return {
        ok: false,
        reason: "Paste at least one incident CSV line (or load the sample CloudWatch/Statuspage CSV).",
      };
    }

    const maxMin = Number(billingMonthDays) * 1440;
    const lines = text.split(/\r?\n/);
    const parsed = [];
    let anchorMonthStartMs = null;
    let anchorLabel = null;

    for (let idx = 0; idx < lines.length; idx += 1) {
      const lineNo = idx + 1;
      const line = lines[idx].trim();
      if (!line || line.startsWith("#")) continue;
      if (/^start(?:utc|minute)\b/i.test(line)) continue;

      const parts = line.split(",");
      if (parts.length < 5) {
        return {
          ok: false,
          reason: `Line ${lineNo}: expected 5 comma-separated columns (startUtc, endUtc, errorRatePct, scheduledMaintenance, summary).`,
        };
      }

      const col0 = parts[0].trim();
      const col1 = parts[1].trim();
      const col2 = parts[2].trim();
      const col3 = parts[3].trim().toLowerCase();
      const label = parts.slice(4).join(",").trim();

      if (!label || label.length > 120) {
        return {
          ok: false,
          reason: `Line ${lineNo}: summary is required (1 to 120 characters).`,
        };
      }

      const rate = Number(col2);
      if (!Number.isInteger(rate) || rate < 1 || rate > 100) {
        return {
          ok: false,
          reason: `Line ${lineNo}: errorRatePct ("${col2}") must be a whole integer between 1 and 100.`,
        };
      }

      if (!["true", "false", "1", "0", "yes", "no"].includes(col3)) {
        return {
          ok: false,
          reason: `Line ${lineNo}: scheduledMaintenance ("${col3}") must be true or false.`,
        };
      }
      const scheduledMaintenance = col3 === "true" || col3 === "1" || col3 === "yes";

      let startMinute = 0;
      let durationMinutes = 0;

      const isoStart = LogImporter.parseIsoUtcMs(col0);
      if (isoStart) {
        const isoEnd = LogImporter.parseIsoUtcMs(col1);
        if (!isoEnd) {
          return {
            ok: false,
            reason: `Line ${lineNo}: end timestamp "${col1}" must be a valid ISO-8601 UTC timestamp ending in Z.`,
          };
        }
        if (isoEnd.ms <= isoStart.ms) {
          return {
            ok: false,
            reason: `Line ${lineNo}: end timestamp must be after start timestamp.`,
          };
        }
        if (anchorMonthStartMs === null) {
          anchorMonthStartMs = Date.UTC(isoStart.year, isoStart.month - 1, 1, 0, 0, 0);
          anchorLabel = `${isoStart.year}-${String(isoStart.month).padStart(2, "0")}`;
        }
        startMinute = Math.round((isoStart.ms - anchorMonthStartMs) / 60000);
        durationMinutes = Math.max(1, Math.round((isoEnd.ms - isoStart.ms) / 60000));
      } else {
        startMinute = Number(col0);
        durationMinutes = Number(col1);
      }

      if (!Number.isInteger(startMinute) || startMinute < 0 || startMinute >= maxMin) {
        return {
          ok: false,
          reason: `Line ${lineNo}: start falls outside the ${billingMonthDays}-day billing cycle (${anchorLabel || "0.." + (maxMin - 1)}).`,
        };
      }
      if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || startMinute + durationMinutes > maxMin) {
        return {
          ok: false,
          reason: `Line ${lineNo}: duration (${durationMinutes}m) exceeds the ${billingMonthDays}-day billing month boundary.`,
        };
      }

      parsed.push({
        label,
        startMinute,
        durationMinutes,
        errorRatePct: rate,
        scheduledMaintenance,
      });
    }

    if (!parsed.length) {
      return {
        ok: false,
        reason: "No incident rows found after skipping comments and headers.",
      };
    }
    if (parsed.length > 25) {
      return {
        ok: false,
        reason: "At most 25 incident windows can be imported in a single batch.",
      };
    }

    return {
      ok: true,
      anchorMonth: anchorLabel,
      count: parsed.length,
      incidents: parsed,
    };
  }
}
