// In-memory SLA workspace & sealed dossier registry for VerdictSLA.
// Never exposes other visitors' seeded dossiers except on exact code + contactEmail match.

import { Calendar } from "./calendar.js";
import { SlaCalculator } from "./sla-calculator.js";
import { SlaData } from "./sla-data.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class ClaimBook {
  constructor() {
    const defaultPreset = SlaData.PRESETS[0];
    this.providerId = defaultPreset.providerId;
    this.billingMonthDays = defaultPreset.billingMonthDays;
    this.monthlySpendUsd = defaultPreset.monthlySpendUsd;
    this.incidents = defaultPreset.incidents.map((inc) => ({ ...inc }));
    this.nextIncidentSeq = this.incidents.length + 1;
    this.version = 1;
    this.nextDossierSeq = 9101;
    this.dossiers = SlaData.SEEDED_DOSSIERS.map((d) => ({ ...d }));
    this.latestVisitorDossier = null;
    this.latestLookup = null;
  }

  currentEvaluation() {
    const provider = SlaData.providerById(this.providerId);
    const sweep = SlaCalculator.computeIncidentDowntime(
      provider,
      this.billingMonthDays,
      this.incidents
    );
    const verdict = SlaCalculator.evaluateFromDowntime({
      providerId: this.providerId,
      billingMonthDays: this.billingMonthDays,
      monthlySpendUsd: this.monthlySpendUsd,
      netDowntimeMinutes: sweep.netDowntimeMinutes,
    });
    return { sweep, verdict };
  }

  applyPreset(presetId) {
    const preset = SlaData.PRESETS.find((p) => p.id === presetId);
    if (!preset) {
      return {
        ok: false,
        field: "presetId",
        reason: `Unknown preset "${presetId}".`,
      };
    }
    this.providerId = preset.providerId;
    this.billingMonthDays = preset.billingMonthDays;
    this.monthlySpendUsd = preset.monthlySpendUsd;
    this.incidents = preset.incidents.map((inc) => ({ ...inc }));
    this.nextIncidentSeq = this.incidents.length + 1;
    this.version += 1;
    return { ok: true, version: this.version };
  }

  selectProviderPlan({ providerId, monthlySpendUsd, billingMonthDays }) {
    const provider = SlaData.providerById(providerId);
    if (!provider) {
      return {
        ok: false,
        field: "providerId",
        reason: `Unknown provider "${providerId}". Choose one of: ${SlaData.providerIds().join(", ")}.`,
      };
    }
    const spend = Number(monthlySpendUsd);
    if (!Number.isFinite(spend) || spend < 10 || spend > 5_000_000) {
      return {
        ok: false,
        field: "monthlySpendUsd",
        reason: "Monthly service spend must be between $10.00 and $5,000,000.00.",
      };
    }
    const days = billingMonthDays === undefined ? this.billingMonthDays : Number(billingMonthDays);
    if (!Number.isInteger(days) || days < 28 || days > 31) {
      return {
        ok: false,
        field: "billingMonthDays",
        reason: "Billing cycle days must be a whole number between 28 and 31.",
      };
    }
    const maxMin = days * 1440;
    for (const inc of this.incidents) {
      if (inc.startMinute >= maxMin) {
        return {
          ok: false,
          field: "billingMonthDays",
          reason: `Existing incident ${inc.id} starts at minute ${inc.startMinute}, which falls outside a ${days}-day month (${maxMin} minutes). Clear or adjust incidents first.`,
        };
      }
    }

    this.providerId = provider.id;
    this.monthlySpendUsd = Math.round(spend * 100) / 100;
    this.billingMonthDays = days;
    this.version += 1;
    return {
      ok: true,
      version: this.version,
      providerId: this.providerId,
      monthlySpendFormatted: SlaCalculator.formatUsdCents(Math.round(this.monthlySpendUsd * 100)),
      billingMonthDays: this.billingMonthDays,
    };
  }

  addIncidentWindow({
    label,
    startMinute,
    durationMinutes,
    errorRatePct = 100,
    scheduledMaintenance = false,
  }) {
    const cleanLabel = typeof label === "string" ? label.trim() : "";
    if (!cleanLabel || cleanLabel.length > 120) {
      return {
        ok: false,
        field: "label",
        reason: "Incident description is required (1 to 120 characters).",
      };
    }
    const maxMin = this.billingMonthDays * 1440;
    const start = Number(startMinute);
    if (!Number.isInteger(start) || start < 0 || start >= maxMin) {
      return {
        ok: false,
        field: "startMinute",
        reason: `Start minute must be a whole number between 0 and ${maxMin - 1}.`,
      };
    }
    const dur = Number(durationMinutes);
    if (!Number.isInteger(dur) || dur < 1 || dur > maxMin - start) {
      return {
        ok: false,
        field: "durationMinutes",
        reason: `Duration must be between 1 and ${maxMin - start} minutes within this billing cycle.`,
      };
    }
    const rate = Number(errorRatePct);
    if (!Number.isInteger(rate) || rate < 1 || rate > 100) {
      return {
        ok: false,
        field: "errorRatePct",
        reason: "Error rate must be a whole percentage from 1 to 100.",
      };
    }
    if (this.incidents.length >= 25) {
      return {
        ok: false,
        field: "incidents",
        reason: "At most 25 incident windows can be listed in one dossier.",
      };
    }

    const item = {
      id: `INC-${this.nextIncidentSeq}`,
      label: cleanLabel,
      startMinute: start,
      durationMinutes: dur,
      errorRatePct: rate,
      scheduledMaintenance: Boolean(scheduledMaintenance),
    };
    this.nextIncidentSeq += 1;
    this.incidents.push(item);
    this.version += 1;
    return {
      ok: true,
      version: this.version,
      addedIncident: { ...item },
    };
  }

  clearIncidentWindows() {
    this.incidents = [];
    this.version += 1;
    return {
      ok: true,
      version: this.version,
    };
  }

  /**
   * Read-only validation check before sealing an SLA Claim Dossier.
   * Accepts explicit arguments so both the manual form, the assistant, and Stage-1 automated
   * checks validate identically before opening the confirmation dialog.
   */
  checkSealDossier(args = {}) {
    const providerId = typeof args.providerId === "string" ? args.providerId.trim() : "";
    const org = typeof args.organizationTag === "string" ? args.organizationTag.trim() : "";
    const email = typeof args.contactEmail === "string" ? args.contactEmail.trim() : "";
    const notes = typeof args.notes === "string" ? args.notes.trim() : "";
    const billingMonthDays = args.billingMonthDays === undefined ? 30 : Number(args.billingMonthDays);

    if (!org || org.length > 80) {
      return {
        ok: false,
        field: "organizationTag",
        reason: "Organization or team name is required (1 to 80 characters).",
      };
    }
    if (!email || email.length > 120 || !EMAIL_RE.test(email)) {
      return {
        ok: false,
        field: "contactEmail",
        reason: "Enter a valid contact email address for the dossier receipt.",
      };
    }
    if (notes.length > 240) {
      return {
        ok: false,
        field: "notes",
        reason: "Optional incident notes must be 240 characters or fewer.",
      };
    }

    const verdict = SlaCalculator.evaluateFromDowntime({
      providerId,
      billingMonthDays,
      monthlySpendUsd: args.monthlySpendUsd,
      netDowntimeMinutes: args.netDowntimeMinutes,
    });
    if (!verdict.ok) {
      return verdict;
    }
    if (verdict.netDowntimeMinutes < 1) {
      return {
        ok: false,
        field: "netDowntimeMinutes",
        reason: "Net downtime must be at least 1 minute to seal an outage claim dossier.",
      };
    }

    const todayIso = Calendar.todayIso();
    const canonicalPayload = JSON.stringify({
      v: 1,
      providerId: verdict.providerId,
      billingMonthDays: verdict.billingMonthDays,
      monthlySpendCents: verdict.monthlySpendCents,
      netDowntimeMinutes: verdict.netDowntimeMinutes,
      uptimeBps: verdict.uptimeBps,
      creditPct: verdict.creditPct,
      creditCents: verdict.creditCents,
      claimDeadlineIso: verdict.claimDeadline.iso,
      organizationTag: org,
      sealedOnIso: todayIso,
    });
    const sha256 = SlaCalculator.sha256Hex(canonicalPayload);

    return {
      ok: true,
      verdict,
      organizationTag: org,
      contactEmail: email,
      notes,
      sealedOnIso: todayIso,
      sha256,
    };
  }

  sealDossier(args = {}) {
    const checked = this.checkSealDossier(args);
    if (!checked.ok) {
      return checked;
    }
    const code = `VSL-${this.nextDossierSeq}`;
    this.nextDossierSeq += 1;
    const v = checked.verdict;
    const record = {
      code,
      providerId: v.providerId,
      providerName: v.providerName,
      billingMonthDays: v.billingMonthDays,
      monthlySpendCents: v.monthlySpendCents,
      monthlySpendFormatted: v.monthlySpendFormatted,
      netDowntimeMinutes: v.netDowntimeMinutes,
      uptimePercentFormatted: v.uptimePercentFormatted,
      breached: v.breached,
      creditPct: v.creditPct,
      creditCents: v.creditCents,
      creditFormatted: v.creditFormatted,
      claimDeadlineIso: v.claimDeadline.iso,
      claimDeadlineReadable: v.claimDeadline.readable,
      organizationTag: checked.organizationTag,
      contactEmail: checked.contactEmail,
      notes: checked.notes,
      sha256: checked.sha256,
      status: "sealed",
      sealedOnIso: checked.sealedOnIso,
    };
    this.dossiers.push(record);
    this.latestVisitorDossier = { ...record };
    this.version += 1;

    // Private claim access token returned via sly_data so no external peer or prompt sees it
    const privateToken = `seal_${code}_${checked.sha256.slice(0, 12)}`;
    return {
      ok: true,
      dossier: ClaimBook.publicDossierView(record),
      sly_data: {
        claim_access_token: privateToken,
      },
    };
  }

  lookUpDossier(code, contactEmail) {
    const cleanCode = typeof code === "string" ? code.trim().toUpperCase() : "";
    const cleanEmail = typeof contactEmail === "string" ? contactEmail.trim().toLowerCase() : "";
    if (!cleanCode) {
      return {
        ok: false,
        field: "code",
        reason: "Enter the dossier code (such as VSL-8419).",
      };
    }
    if (!cleanEmail || !EMAIL_RE.test(cleanEmail)) {
      return {
        ok: false,
        field: "contactEmail",
        reason: "Enter the exact contact email used when sealing the dossier.",
      };
    }
    const found = this.dossiers.find(
      (d) => d.code.toUpperCase() === cleanCode && d.contactEmail.toLowerCase() === cleanEmail
    );
    if (!found) {
      return {
        ok: false,
        field: "code",
        reason: "No dossier matched that code and contact email.",
      };
    }
    this.latestLookup = ClaimBook.publicDossierView(found);
    return {
      ok: true,
      dossier: ClaimBook.publicDossierView(found),
    };
  }

  checkWithdrawDossier(code, contactEmail, expectedCreditCents) {
    const looked = this.lookUpDossier(code, contactEmail);
    if (!looked.ok) {
      return looked;
    }
    const rawFound = this.dossiers.find(
      (d) =>
        d.code.toUpperCase() === String(code).trim().toUpperCase() &&
        d.contactEmail.toLowerCase() === String(contactEmail).trim().toLowerCase()
    );
    if (rawFound.status === "withdrawn") {
      return {
        ok: false,
        field: "code",
        reason: `Dossier ${rawFound.code} has already been withdrawn.`,
      };
    }
    const exp = Number(expectedCreditCents);
    if (!Number.isInteger(exp) || exp !== rawFound.creditCents) {
      return {
        ok: false,
        field: "expectedCreditCents",
        reason: `Expected credit cents (${expectedCreditCents}) did not match dossier ${rawFound.code}'s recorded credit of ${rawFound.creditCents} cents (${rawFound.creditFormatted}). Look up the dossier first.`,
      };
    }
    return {
      ok: true,
      dossier: ClaimBook.publicDossierView(rawFound),
      raw: rawFound,
    };
  }

  withdrawDossier(code, contactEmail, expectedCreditCents) {
    const checked = this.checkWithdrawDossier(code, contactEmail, expectedCreditCents);
    if (!checked.ok) {
      return checked;
    }
    checked.raw.status = "withdrawn";
    checked.raw.withdrawnOnIso = Calendar.todayIso();
    const view = ClaimBook.publicDossierView(checked.raw);
    this.latestLookup = view;
    if (this.latestVisitorDossier && this.latestVisitorDossier.code === checked.raw.code) {
      this.latestVisitorDossier = { ...checked.raw };
    }
    this.version += 1;
    return {
      ok: true,
      dossier: view,
    };
  }

  static publicDossierView(d) {
    return {
      code: d.code,
      providerId: d.providerId,
      providerName: d.providerName,
      monthlySpendFormatted: d.monthlySpendFormatted,
      netDowntimeMinutes: d.netDowntimeMinutes,
      uptimePercentFormatted: d.uptimePercentFormatted,
      creditPct: d.creditPct,
      creditCents: d.creditCents,
      creditFormatted: d.creditFormatted,
      claimDeadlineIso: d.claimDeadlineIso,
      claimDeadlineReadable: Calendar.formatReadable(d.claimDeadlineIso),
      organizationTag: d.organizationTag,
      sha256: d.sha256,
      status: d.status,
      sealedOnIso: d.sealedOnIso,
      withdrawnOnIso: d.withdrawnOnIso || null,
    };
  }
}
