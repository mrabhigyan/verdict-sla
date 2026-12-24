// Deterministic Sweep-Line SLA Uptime, Overlap Union & Integer-Cent Credit Calculator.
// All monetary calculations run in integer USD cents and integer minutes/basis points.

import { Calendar } from "./calendar.js";
import { SlaData } from "./sla-data.js";

export class SlaCalculator {
  static formatUsdCents(cents) {
    const sign = cents < 0 ? "-" : "";
    const abs = Math.abs(Math.round(cents));
    const whole = Math.floor(abs / 100).toLocaleString("en-US");
    const frac = String(abs % 100).padStart(2, "0");
    return `${sign}$${whole}.${frac}`;
  }

  /**
   * Sweep-line interval union with error-rate weighting across overlapping outage windows.
   * When two incidents overlap in UTC minutes, the overlapping slice takes the maximum
   * active errorRatePct across concurrent eligible incidents — never exceeding 100% per minute!
   */
  static computeIncidentDowntime(provider, billingMonthDays, incidents) {
    const totalMinutes = Number(billingMonthDays) * 1440;
    let rawSumMinutes = 0;
    let excludedMaintenanceMinutes = 0;
    const segments = [];

    for (const inc of incidents || []) {
      const start = Math.max(0, Math.min(totalMinutes, Math.round(Number(inc.startMinute) || 0)));
      const dur = Math.max(0, Math.round(Number(inc.durationMinutes) || 0));
      const end = Math.min(totalMinutes, start + dur);
      if (end <= start) continue;
      const span = end - start;
      const rate = provider.errorRateWeighted
        ? Math.max(1, Math.min(100, Math.round(Number(inc.errorRatePct) || 100)))
        : 100;

      if (inc.scheduledMaintenance && provider.excludesScheduledMaintenance) {
        excludedMaintenanceMinutes += span;
        continue;
      }
      rawSumMinutes += Math.round((span * rate) / 100);
      segments.push({ start, end, rate, label: inc.label || inc.id || "Incident" });
    }

    // Discretize on unique boundary coordinates so overlaps of arbitrary durations & error rates are exact
    const coords = Array.from(new Set(segments.flatMap((s) => [s.start, s.end]))).sort((a, b) => a - b);
    let mergedWeightedHundredths = 0;
    const mergedBars = [];

    for (let i = 0; i < coords.length - 1; i += 1) {
      const a = coords[i];
      const b = coords[i + 1];
      let maxRate = 0;
      for (const seg of segments) {
        if (seg.start <= a && seg.end >= b && seg.rate > maxRate) {
          maxRate = seg.rate;
        }
      }
      if (maxRate > 0) {
        mergedWeightedHundredths += (b - a) * maxRate;
        const prev = mergedBars[mergedBars.length - 1];
        if (prev && prev.end === a && prev.rate === maxRate) {
          prev.end = b;
        } else {
          mergedBars.push({ start: a, end: b, rate: maxRate });
        }
      }
    }

    const netDowntimeMinutes = Math.round(mergedWeightedHundredths / 100);
    const overlapSavedMinutes = Math.max(0, rawSumMinutes - netDowntimeMinutes);

    return {
      totalMinutes,
      rawSumMinutes,
      excludedMaintenanceMinutes,
      overlapSavedMinutes,
      netDowntimeMinutes,
      mergedBars,
    };
  }

  /**
   * Evaluates SLA breach, matched credit percentage tier, owed USD credit in integer cents,
   * and filing deadline from a net downtime minute total.
   */
  static evaluateFromDowntime({
    providerId,
    billingMonthDays = 30,
    monthlySpendUsd,
    netDowntimeMinutes,
    referenceDateIso = null,
  }) {
    const provider = SlaData.providerById(providerId);
    if (!provider) {
      return {
        ok: false,
        field: "providerId",
        reason: `Unknown provider "${providerId}". Choose one of: ${SlaData.providerIds().join(", ")}.`,
      };
    }
    const days = Number(billingMonthDays);
    if (!Number.isInteger(days) || days < 28 || days > 31) {
      return {
        ok: false,
        field: "billingMonthDays",
        reason: "Billing cycle days must be a whole number between 28 and 31.",
      };
    }
    const spendNum = Number(monthlySpendUsd);
    if (!Number.isFinite(spendNum) || spendNum < 10 || spendNum > 5_000_000) {
      return {
        ok: false,
        field: "monthlySpendUsd",
        reason: "Monthly service spend must be between $10.00 and $5,000,000.00.",
      };
    }
    const totalMinutes = days * 1440;
    const down = Number(netDowntimeMinutes);
    if (!Number.isFinite(down) || down < 0 || down > totalMinutes) {
      return {
        ok: false,
        field: "netDowntimeMinutes",
        reason: `Net downtime minutes must be between 0 and ${totalMinutes} for a ${days}-day billing month.`,
      };
    }

    const roundedDown = Math.round(down);
    const upMinutes = totalMinutes - roundedDown;
    // Basis points (100.00% = 10000 bps) using floor so boundary breaches are never rounded up into compliance
    const uptimeBps = roundedDown === 0
      ? 10000
      : Math.min(9999, Math.floor((upMinutes * 10000) / totalMinutes));
    const uptimePctExact = ((upMinutes / totalMinutes) * 100).toFixed(4) + "%";

    let matchedTier = null;
    for (const tier of provider.tiers) {
      if (uptimeBps >= tier.minBps && uptimeBps < tier.maxExclusiveBps) {
        matchedTier = tier;
        break;
      }
    }

    const breached = uptimeBps < provider.guaranteedUptimeBps && matchedTier !== null;
    const creditPct = breached ? matchedTier.creditPct : 0;
    const monthlySpendCents = Math.round(spendNum * 100);
    const creditCents = Math.round((monthlySpendCents * creditPct) / 100);

    const todayIso = referenceDateIso || Calendar.todayIso();
    const deadlineIso = Calendar.addDays(todayIso, provider.claimWindowDays);

    const maxAllowedDowntimeMinutes = Math.floor(
      ((10000 - provider.guaranteedUptimeBps) * totalMinutes) / 10000
    );

    return {
      ok: true,
      providerId: provider.id,
      providerName: provider.name,
      guaranteedLabel: provider.guaranteedLabel,
      billingMonthDays: days,
      totalBillingMinutes: totalMinutes,
      maxAllowedDowntimeMinutes,
      netDowntimeMinutes: roundedDown,
      uptimeBps,
      uptimePercentFormatted: uptimePctExact,
      breached,
      matchedTierLabel: matchedTier ? matchedTier.label : `Meets ${provider.guaranteedLabel} SLA (0% credit)`,
      creditPct,
      monthlySpendCents,
      monthlySpendFormatted: SlaCalculator.formatUsdCents(monthlySpendCents),
      creditCents,
      creditFormatted: SlaCalculator.formatUsdCents(creditCents),
      claimWindowDays: provider.claimWindowDays,
      claimDeadline: Calendar.describeDate(deadlineIso),
      requiredEvidence: [...provider.requiredEvidence],
      slaSourceUrl: provider.slaSourceUrl,
    };
  }

  /**
   *Deterministic pure-JS SHA-256 hex digest (RFC 6234) so canonical dossier sealing
   * works identically in browser tabs, hidden bridge iframes, and Node.js tests.
   */
  static sha256Hex(input) {
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
    ];
    const rotr = (n, x) => (x >>> n) | (x << (32 - n));
    const bytes = Array.from(new TextEncoder().encode(String(input)));
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    const hi = Math.floor(bitLen / 0x100000000);
    const lo = bitLen >>> 0;
    for (let i = 3; i >= 0; i -= 1) bytes.push((hi >>> (i * 8)) & 0xff);
    for (let i = 3; i >= 0; i -= 1) bytes.push((lo >>> (i * 8)) & 0xff);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;

    const w = new Array(64);
    for (let i = 0; i < bytes.length; i += 64) {
      for (let t = 0; t < 16; t += 1) {
        const j = i + t * 4;
        w[t] = ((bytes[j] << 24) | (bytes[j + 1] << 16) | (bytes[j + 2] << 8) | bytes[j + 3]) >>> 0;
      }
      for (let t = 16; t < 64; t += 1) {
        const s0 = rotr(7, w[t - 15]) ^ rotr(18, w[t - 15]) ^ (w[t - 15] >>> 3);
        const s1 = rotr(17, w[t - 2]) ^ rotr(19, w[t - 2]) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let t = 0; t < 64; t += 1) {
        const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
        const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7]
      .map((x) => x.toString(16).padStart(8, "0"))
      .join("");
  }
}
