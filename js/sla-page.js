// Interactive page controller for VerdictSLA.
// Shared 1:1 between the manual DOM controls and the embedded Neuro SAN site actions.
// Uses only #id lookups and standard DOM creation so StubDocument in Node tests runs it unchanged.

import { Calendar } from "./calendar.js";
import { ClaimBook } from "./claim-book.js";
import { SlaCalculator } from "./sla-calculator.js";
import { SlaData } from "./sla-data.js";

export class SlaPage {
  constructor(doc) {
    this.doc = doc;
    this.book = new ClaimBook();
  }

  static publicCatalog() {
    return SlaData.PROVIDERS.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      guaranteedLabel: p.guaranteedLabel,
      guaranteedUptimeBps: p.guaranteedUptimeBps,
      claimWindowDays: p.claimWindowDays,
      excludesScheduledMaintenance: p.excludesScheduledMaintenance,
      errorRateWeighted: p.errorRateWeighted,
      slaSourceUrl: p.slaSourceUrl,
      requiredEvidence: [...p.requiredEvidence],
      tiers: p.tiers.map((t) => ({ ...t })),
    }));
  }

  static siteState() {
    const todayIso = Calendar.todayIso();
    return {
      today: Calendar.describeDate(todayIso),
      providers: SlaPage.publicCatalog(),
      presets: SlaData.PRESETS.map((p) => ({
        id: p.id,
        label: p.label,
        providerId: p.providerId,
        billingMonthDays: p.billingMonthDays,
        monthlySpendUsd: p.monthlySpendUsd,
      })),
    };
  }

  static factsIn(doc) {
    const readText = (id) => doc.querySelector(`#${id}`)?.textContent?.trim() || "";
    const readLink = (id) => {
      const el = doc.querySelector(`#${id}`);
      if (!el) return null;
      return {
        label: el.textContent.trim(),
        href: el.href || el.getAttribute("href") || "",
      };
    };
    return {
      scopeNote: readText("scope-note"),
      privacyNote: readText("privacy-boundary-note"),
      demoLookupHint: readText("demo-lookup-hint"),
      methodologyPage: readLink("methodology-link"),
      partners: {
        upstream: readLink("partner-upstream-link"),
        pricingBeacon: readLink("partner-pricing-link"),
      },
    };
  }

  init() {
    this.populateProviderSelects();
    this.bindEvents();
    this.syncControlsFromBook();
    this.renderAll();
  }

  populateProviderSelects() {
    const planSel = this.doc.querySelector("#plan-provider");
    const sealSel = this.doc.querySelector("#seal-provider");
    for (const sel of [planSel, sealSel]) {
      if (!sel) continue;
      sel.textContent = "";
      for (const p of SlaData.PROVIDERS) {
        const opt = new Option(`${p.name} (${p.guaranteedLabel} SLA)`, p.id);
        sel.append(opt);
      }
    }
  }

  syncControlsFromBook() {
    const planSel = this.doc.querySelector("#plan-provider");
    const spendIn = this.doc.querySelector("#plan-spend");
    const daysIn = this.doc.querySelector("#plan-days");
    if (planSel) planSel.value = this.book.providerId;
    if (spendIn) spendIn.value = String(this.book.monthlySpendUsd);
    if (daysIn) daysIn.value = String(this.book.billingMonthDays);

    const { sweep } = this.book.currentEvaluation();
    const sealSel = this.doc.querySelector("#seal-provider");
    const sealSpend = this.doc.querySelector("#seal-spend");
    const sealDown = this.doc.querySelector("#seal-downtime");
    if (sealSel) sealSel.value = this.book.providerId;
    if (sealSpend) sealSpend.value = String(this.book.monthlySpendUsd);
    if (sealDown) sealDown.value = String(sweep.netDowntimeMinutes);
  }

  bindEvents() {
    for (const preset of SlaData.PRESETS) {
      const btn = this.doc.querySelector(`#preset-${preset.id}`);
      if (btn) {
        btn.addEventListener("click", () => {
          this.loadPreset(preset.id);
        });
      }
    }

    const planForm = this.doc.querySelector("#plan-form");
    if (planForm) {
      planForm.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const res = this.selectProviderPlan({
          providerId: this.doc.querySelector("#plan-provider")?.value,
          monthlySpendUsd: Number(this.doc.querySelector("#plan-spend")?.value),
          billingMonthDays: Number(this.doc.querySelector("#plan-days")?.value),
        });
        if (!res.ok) {
          this.setFeedback("plan-error", res.reason);
        }
      });
    }

    const incForm = this.doc.querySelector("#incident-form");
    if (incForm) {
      incForm.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const res = this.addIncidentWindow({
          label: this.doc.querySelector("#inc-label")?.value || "",
          startMinute: Number(this.doc.querySelector("#inc-start")?.value),
          durationMinutes: Number(this.doc.querySelector("#inc-duration")?.value),
          errorRatePct: Number(this.doc.querySelector("#inc-rate")?.value),
          scheduledMaintenance: Boolean(this.doc.querySelector("#inc-maint")?.checked),
        });
        if (!res.ok) {
          this.setFeedback("incident-error", res.reason);
        } else {
          const lbl = this.doc.querySelector("#inc-label");
          if (lbl) lbl.value = "";
        }
      });
    }

    const clearBtn = this.doc.querySelector("#clear-incidents-btn");
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        this.clearIncidentWindows();
      });
    }

    const sealForm = this.doc.querySelector("#seal-form");
    if (sealForm) {
      sealForm.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const res = this.sealClaimDossier({
          providerId: this.doc.querySelector("#seal-provider")?.value || "",
          monthlySpendUsd: Number(this.doc.querySelector("#seal-spend")?.value),
          netDowntimeMinutes: Number(this.doc.querySelector("#seal-downtime")?.value),
          billingMonthDays: this.book.billingMonthDays,
          organizationTag: this.doc.querySelector("#seal-org")?.value || "",
          contactEmail: this.doc.querySelector("#seal-email")?.value || "",
          notes: this.doc.querySelector("#seal-notes")?.value || "",
        });
        if (!res.ok) {
          this.setFeedback("seal-error", res.reason);
        }
      });
    }

    const lookupForm = this.doc.querySelector("#lookup-form");
    if (lookupForm) {
      lookupForm.addEventListener("submit", (ev) => {
        ev.preventDefault();
        const res = this.lookUpDossier({
          code: this.doc.querySelector("#lookup-code")?.value || "",
          contactEmail: this.doc.querySelector("#lookup-email")?.value || "",
        });
        if (!res.ok) {
          this.setFeedback("lookup-error", res.reason);
        }
      });
    }

    const withdrawBtn = this.doc.querySelector("#withdraw-btn");
    if (withdrawBtn) {
      withdrawBtn.addEventListener("click", () => {
        if (!this.book.latestLookup) {
          this.setFeedback("lookup-error", "Look up a sealed dossier by code and email before withdrawing it.");
          return;
        }
        const res = this.withdrawClaimDossier({
          code: this.book.latestLookup.code,
          contactEmail: this.doc.querySelector("#lookup-email")?.value || "",
          expectedCreditCents: this.book.latestLookup.creditCents,
        });
        if (!res.ok) {
          this.setFeedback("lookup-error", res.reason);
        }
      });
    }
  }

  setFeedback(id, text) {
    const el = this.doc.querySelector(`#${id}`);
    if (el) {
      el.textContent = text || "";
    }
  }

  readState() {
    const { sweep, verdict } = this.book.currentEvaluation();
    return Object.assign(SlaPage.siteState(), {
      workspace: {
        version: this.book.version,
        providerId: this.book.providerId,
        billingMonthDays: this.book.billingMonthDays,
        monthlySpendUsd: this.book.monthlySpendUsd,
        monthlySpendFormatted: SlaCalculator.formatUsdCents(Math.round(this.book.monthlySpendUsd * 100)),
        incidents: this.book.incidents.map((inc) => ({ ...inc })),
        sweep: {
          totalMinutes: sweep.totalMinutes,
          rawSumMinutes: sweep.rawSumMinutes,
          excludedMaintenanceMinutes: sweep.excludedMaintenanceMinutes,
          overlapSavedMinutes: sweep.overlapSavedMinutes,
          netDowntimeMinutes: sweep.netDowntimeMinutes,
        },
        verdict,
      },
      latestSealedDossier: this.book.latestVisitorDossier
        ? ClaimBook.publicDossierView(this.book.latestVisitorDossier)
        : null,
      pageFacts: SlaPage.factsIn(this.doc),
    });
  }

  evaluateOutageQuote(args) {
    return SlaCalculator.evaluateFromDowntime({
      providerId: args.providerId,
      billingMonthDays: args.billingMonthDays === undefined ? 30 : args.billingMonthDays,
      monthlySpendUsd: args.monthlySpendUsd,
      netDowntimeMinutes: args.netDowntimeMinutes,
    });
  }

  loadPreset(presetId) {
    const res = this.book.applyPreset(presetId);
    if (!res.ok) return res;
    this.setFeedback("plan-error", "");
    this.setFeedback("incident-error", "");
    this.syncControlsFromBook();
    this.renderAll();
    return Object.assign(res, { workspace: this.readState().workspace });
  }

  selectProviderPlan(args) {
    const res = this.book.selectProviderPlan(args);
    if (!res.ok) return res;
    this.setFeedback("plan-error", "");
    this.syncControlsFromBook();
    this.renderAll();
    return Object.assign(res, { verdict: this.book.currentEvaluation().verdict });
  }

  addIncidentWindow(args) {
    const res = this.book.addIncidentWindow(args);
    if (!res.ok) return res;
    this.setFeedback("incident-error", "");
    this.syncControlsFromBook();
    this.renderAll();
    const { sweep, verdict } = this.book.currentEvaluation();
    return Object.assign(res, {
      netDowntimeMinutes: sweep.netDowntimeMinutes,
      overlapSavedMinutes: sweep.overlapSavedMinutes,
      verdict,
    });
  }

  clearIncidentWindows() {
    const res = this.book.clearIncidentWindows();
    this.setFeedback("incident-error", "");
    this.syncControlsFromBook();
    this.renderAll();
    return Object.assign(res, { verdict: this.book.currentEvaluation().verdict });
  }

  checkSealDossier(args) {
    return this.book.checkSealDossier(args);
  }

  sealClaimDossier(args) {
    const res = this.book.sealDossier(args);
    if (!res.ok) return res;
    this.setFeedback("seal-error", "");
    this.renderSealedReceipt();
    return res;
  }

  lookUpDossier(args) {
    const res = this.book.lookUpDossier(args.code, args.contactEmail);
    if (!res.ok) return res;
    this.setFeedback("lookup-error", "");
    this.renderLookupResult();
    return res;
  }

  checkWithdrawDossier(args) {
    return this.book.checkWithdrawDossier(args.code, args.contactEmail, args.expectedCreditCents);
  }

  withdrawClaimDossier(args) {
    const res = this.book.withdrawDossier(args.code, args.contactEmail, args.expectedCreditCents);
    if (!res.ok) return res;
    this.setFeedback("lookup-error", "");
    this.renderLookupResult();
    this.renderSealedReceipt();
    return res;
  }

  renderAll() {
    this.renderVerdictSummary();
    this.renderIncidentTable();
    this.renderCatalogCards();
    this.renderSealedReceipt();
    this.renderLookupResult();
  }

  renderVerdictSummary() {
    const { sweep, verdict } = this.book.currentEvaluation();
    const set = (id, val) => {
      const el = this.doc.querySelector(`#${id}`);
      if (el) el.textContent = String(val);
    };
    set("stat-uptime", verdict.uptimePercentFormatted);
    set("stat-guaranteed", `SLA Target: ${verdict.guaranteedLabel} (max ${verdict.maxAllowedDowntimeMinutes}m downtime)`);
    set("stat-downtime", `${sweep.netDowntimeMinutes} min`);
    set(
      "stat-overlap-note",
      `Raw sum: ${sweep.rawSumMinutes}m · Overlap deduped: ${sweep.overlapSavedMinutes}m · Maint excluded: ${sweep.excludedMaintenanceMinutes}m`
    );
    set("stat-credit", verdict.creditFormatted);
    set("stat-tier", `${verdict.creditPct}% credit tier on ${verdict.monthlySpendFormatted}`);
    set("stat-deadline", verdict.claimDeadline.readable);
    set("stat-window-days", `${verdict.claimWindowDays}-day contractual filing window`);
    set("workspace-version", `v${this.book.version}`);

    const badge = this.doc.querySelector("#verdict-badge");
    if (badge) {
      badge.textContent = verdict.breached
        ? `SLA BREACHED · ${verdict.creditPct}% SERVICE CREDIT OWED (${verdict.creditFormatted})`
        : `WITHIN ${verdict.guaranteedLabel} SLA COMMITMENT · $0.00 CREDIT`;
      badge.className = verdict.breached ? "status-pill breached" : "status-pill compliant";
    }

    const barTrack = this.doc.querySelector("#timeline-bars");
    if (barTrack) {
      barTrack.textContent = "";
      for (const seg of sweep.mergedBars) {
        const mark = this.doc.createElement("span");
        mark.className = "timeline-segment";
        const leftPct = ((seg.start / sweep.totalMinutes) * 100).toFixed(2);
        const widthPct = Math.max(1.2, ((seg.end - seg.start) / sweep.totalMinutes) * 100).toFixed(2);
        mark.style.left = `${leftPct}%`;
        mark.style.width = `${widthPct}%`;
        mark.title = `Minutes ${seg.start}–${seg.end} (${seg.rate}% error rate)`;
        barTrack.append(mark);
      }
    }
  }

  renderIncidentTable() {
    const tbody = this.doc.querySelector("#incident-rows");
    if (!tbody) return;
    tbody.textContent = "";
    if (!this.book.incidents.length) {
      const tr = this.doc.createElement("tr");
      const td = this.doc.createElement("td");
      td.colSpan = 5;
      td.textContent = "No incident windows logged in current workspace.";
      tr.append(td);
      tbody.append(tr);
      return;
    }
    for (const inc of this.book.incidents) {
      const tr = this.doc.createElement("tr");
      const cells = [
        inc.id,
        inc.label,
        `Min ${inc.startMinute} → ${inc.startMinute + inc.durationMinutes} (${inc.durationMinutes}m)`,
        `${inc.errorRatePct}%`,
        inc.scheduledMaintenance ? "Excluded (Scheduled Maint.)" : "Counted toward SLA",
      ];
      for (const c of cells) {
        const td = this.doc.createElement("td");
        td.textContent = c;
        tr.append(td);
      }
      tbody.append(tr);
    }
  }

  renderCatalogCards() {
    const grid = this.doc.querySelector("#catalog-grid");
    if (!grid) return;
    grid.textContent = "";
    for (const p of SlaData.PROVIDERS) {
      const card = this.doc.createElement("article");
      card.className = p.id === this.book.providerId ? "catalog-card active" : "catalog-card";
      const h3 = this.doc.createElement("h3");
      h3.textContent = p.name;
      const meta = this.doc.createElement("p");
      meta.className = "catalog-meta";
      meta.textContent = `${p.category} · Target ${p.guaranteedLabel} · File within ${p.claimWindowDays} days`;
      const tiers = this.doc.createElement("p");
      tiers.className = "catalog-tiers";
      tiers.textContent = p.tiers.map((t) => t.label).join(" | ");
      card.append(h3, meta, tiers);
      grid.append(card);
    }
  }

  renderSealedReceipt() {
    const box = this.doc.querySelector("#sealed-output");
    if (!box) return;
    const d = this.book.latestVisitorDossier;
    if (!d) {
      box.textContent = "No dossier sealed in this browser session yet.";
      return;
    }
    box.textContent =
      `Sealed Dossier ${d.code} [${d.status.toUpperCase()}] · ${d.providerName} · ` +
      `Net Downtime: ${d.netDowntimeMinutes}m (${d.uptimePercentFormatted}) · ` +
      `Owed Credit: ${d.creditFormatted} (${d.creditPct}%) · File by ${d.claimDeadlineIso} · ` +
      `SHA-256: ${d.sha256}`;
  }

  renderLookupResult() {
    const box = this.doc.querySelector("#lookup-output");
    const withdrawBtn = this.doc.querySelector("#withdraw-btn");
    if (!box) return;
    const d = this.book.latestLookup;
    if (!d) {
      box.textContent = "Enter a dossier code and matching contact email to inspect or withdraw a sealed claim.";
      if (withdrawBtn) withdrawBtn.disabled = true;
      return;
    }
    box.textContent =
      `Dossier ${d.code} (${d.status.toUpperCase()}) · Org: ${d.organizationTag} · ` +
      `${d.providerName} · Credit: ${d.creditFormatted} (${d.creditPct}%, ${d.creditCents} cents) · ` +
      `File by ${d.claimDeadlineReadable} · SHA-256: ${d.sha256}`;
    if (withdrawBtn) {
      withdrawBtn.disabled = d.status === "withdrawn";
    }
  }
}
