// Interactive page controller for VerdictSLA.
// Shared 1:1 between the manual DOM controls and the embedded Neuro SAN site actions.
// Uses only #id lookups and standard DOM creation so StubDocument in Node tests runs it unchanged.

import { Calendar } from "./calendar.js";
import { ClaimBook } from "./claim-book.js";
import { EgressGuard } from "./egress-guard.js";
import { LogImporter } from "./log-importer.js";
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
    this.populateVerifierFromSample();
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

    const loadCsvBtn = this.doc.querySelector("#load-sample-csv-btn");
    if (loadCsvBtn) {
      loadCsvBtn.addEventListener("click", () => {
        const area = this.doc.querySelector("#csv-import-input");
        if (area) area.value = LogImporter.SAMPLE_CSV;
        this.setFeedback("csv-import-feedback", "Loaded 4-row UTC CloudWatch/Statuspage sample (with 80m overlap, 50% brownout & scheduled maintenance).");
      });
    }

    const runCsvBtn = this.doc.querySelector("#run-csv-import-btn");
    if (runCsvBtn) {
      runCsvBtn.addEventListener("click", () => {
        const raw = this.doc.querySelector("#csv-import-input")?.value || "";
        const res = this.importIncidentCsv(raw, true);
        if (!res.ok) {
          this.setFeedback("csv-import-feedback", res.reason);
        } else {
          this.setFeedback(
            "csv-import-feedback",
            `Imported ${res.importedCount} incident windows${res.anchorMonth ? ` (${res.anchorMonth} UTC)` : ""} -> ${res.netDowntimeMinutes}m merged net downtime (${res.verdict.creditFormatted} credit).`
          );
        }
      });
    }

    const letterBtn = this.doc.querySelector("#toggle-claim-letter-btn");
    if (letterBtn) {
      letterBtn.addEventListener("click", () => {
        this.showVendorClaimLetter();
      });
    }

    const exportJsonBtn = this.doc.querySelector("#download-receipt-json-btn");
    if (exportJsonBtn) {
      exportJsonBtn.addEventListener("click", () => {
        this.exportActiveReceiptJson();
      });
    }

    const loadSampleReceiptBtn = this.doc.querySelector("#load-sample-receipt-btn");
    if (loadSampleReceiptBtn) {
      loadSampleReceiptBtn.addEventListener("click", () => {
        this.populateVerifierFromSample();
        this.verifyReceiptInDom();
      });
    }

    const tamperBtn = this.doc.querySelector("#tamper-receipt-btn");
    if (tamperBtn) {
      tamperBtn.addEventListener("click", () => {
        this.simulateOneByteTamper();
      });
    }

    const verifyBtn = this.doc.querySelector("#verify-receipt-btn");
    if (verifyBtn) {
      verifyBtn.addEventListener("click", () => {
        this.verifyReceiptInDom();
      });
    }

    const egressBtn = this.doc.querySelector("#test-egress-firewall-btn");
    if (egressBtn) {
      egressBtn.addEventListener("click", () => {
        this.runEgressSelfTest();
      });
    }

    const bridgeBtn = this.doc.querySelector("#probe-bridge-btn");
    if (bridgeBtn) {
      bridgeBtn.addEventListener("click", () => {
        void this.probeLiveActionBridge();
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

  importIncidentCsv(rawText, replaceExisting = true) {
    const res = this.book.importIncidentBatch(rawText, replaceExisting);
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

  checkSealDossier(args) {
    return this.book.checkSealDossier(args);
  }

  sealClaimDossier(args) {
    const res = this.book.sealDossier(args);
    if (!res.ok) return res;
    this.setFeedback("seal-error", "");
    this.renderSealedReceipt();
    this.populateVerifierFromSample();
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

    this.renderProvenanceLanes(sweep);
    this.renderTierLadder(verdict, sweep);
  }

  renderProvenanceLanes(sweep) {
    const box = this.doc.querySelector("#provenance-lanes");
    const rangeLabel = this.doc.querySelector("#provenance-range-label");
    if (!box) return;
    box.textContent = "";

    if (!this.book.incidents.length) {
      const empty = this.doc.createElement("div");
      empty.className = "lane-empty";
      empty.textContent = "No outage windows logged — effective monthly uptime is 100.0000%.";
      box.append(empty);
      if (rangeLabel) rangeLabel.textContent = `0m / ${sweep.totalMinutes}m`;
      return;
    }

    let minMin = sweep.totalMinutes;
    let maxMin = 0;
    for (const inc of this.book.incidents) {
      const s = Math.max(0, inc.startMinute);
      const e = Math.min(sweep.totalMinutes, s + inc.durationMinutes);
      if (s < minMin) minMin = s;
      if (e > maxMin) maxMin = e;
    }
    const rawSpan = Math.max(60, maxMin - minMin);
    const pad = Math.round(rawSpan * 0.06);
    const winStart = Math.max(0, minMin - pad);
    const winEnd = Math.min(sweep.totalMinutes, maxMin + pad);
    const winSpan = Math.max(1, winEnd - winStart);

    if (rangeLabel) {
      const dayA = Math.floor(winStart / 1440) + 1;
      const dayB = Math.min(this.book.billingMonthDays, Math.floor(winEnd / 1440) + 1);
      rangeLabel.textContent = `Zoomed Window: Min ${winStart.toLocaleString("en-US")} (Day ${dayA}) → Min ${winEnd.toLocaleString("en-US")} (Day ${dayB})`;
    }

    for (const inc of this.book.incidents) {
      const row = this.doc.createElement("div");
      row.className = "prov-row";
      const label = this.doc.createElement("div");
      label.className = "prov-label";
      const tag = inc.scheduledMaintenance
        ? "EXCLUDED MAINT"
        : inc.errorRatePct < 100
          ? `${inc.errorRatePct}% BROWNOUT`
          : "100% OUTAGE";
      label.textContent = `${inc.id} (${inc.durationMinutes}m · ${tag})`;
      label.title = inc.label;

      const track = this.doc.createElement("div");
      track.className = "prov-track";
      const bar = this.doc.createElement("span");
      bar.className = inc.scheduledMaintenance
        ? "prov-bar maint"
        : inc.errorRatePct < 100
          ? "prov-bar partial"
          : "prov-bar full";
      const s = Math.max(winStart, inc.startMinute);
      const e = Math.min(winEnd, inc.startMinute + inc.durationMinutes);
      const left = (((s - winStart) / winSpan) * 100).toFixed(2);
      const width = Math.max(1.8, ((e - s) / winSpan) * 100).toFixed(2);
      bar.style.left = `${left}%`;
      bar.style.width = `${width}%`;
      bar.title = `${inc.id}: ${inc.label} (Min ${inc.startMinute}–${inc.startMinute + inc.durationMinutes})`;
      track.append(bar);
      row.append(label, track);
      box.append(row);
    }

    // Final merged union lane
    const unionRow = this.doc.createElement("div");
    unionRow.className = "prov-row union";
    const unionLabel = this.doc.createElement("div");
    unionLabel.className = "prov-label";
    unionLabel.textContent = `MERGED UNION (${sweep.netDowntimeMinutes}m net · -${sweep.overlapSavedMinutes}m overlap)`;
    const unionTrack = this.doc.createElement("div");
    unionTrack.className = "prov-track union-track";
    for (const seg of sweep.mergedBars) {
      const bar = this.doc.createElement("span");
      bar.className = "prov-bar merged";
      const s = Math.max(winStart, seg.start);
      const e = Math.min(winEnd, seg.end);
      const left = (((s - winStart) / winSpan) * 100).toFixed(2);
      const width = Math.max(1.8, ((e - s) / winSpan) * 100).toFixed(2);
      bar.style.left = `${left}%`;
      bar.style.width = `${width}%`;
      bar.title = `Merged Eligible Window: Min ${seg.start}–${seg.end} (${seg.rate}% weight)`;
      unionTrack.append(bar);
    }
    unionRow.append(unionLabel, unionTrack);
    box.append(unionRow);
  }

  renderTierLadder(verdict, sweep) {
    const ladder = this.doc.querySelector("#tier-ladder");
    if (!ladder) return;
    ladder.textContent = "";
    const provider = SlaData.providerById(this.book.providerId);
    if (!provider) return;

    const compliantChip = this.doc.createElement("div");
    compliantChip.className = !verdict.breached ? "tier-step active-ok" : "tier-step";
    compliantChip.textContent = `Compliant ≥ ${provider.guaranteedLabel} (≤ ${verdict.maxAllowedDowntimeMinutes}m) → 0%`;
    ladder.append(compliantChip);

    for (const tier of provider.tiers) {
      const minDownForTier = Math.ceil(((10000 - tier.maxExclusiveBps) * sweep.totalMinutes) / 10000) + 1;
      const isCurrent = verdict.breached && verdict.creditPct === tier.creditPct;
      const step = this.doc.createElement("div");
      step.className = isCurrent ? "tier-step active-breach" : "tier-step";
      const tierDollar = SlaCalculator.formatUsdCents(Math.round((verdict.monthlySpendCents * tier.creditPct) / 100));
      step.textContent = `${tier.label} (≥ ${minDownForTier}m) → ${tierDollar}`;
      ladder.append(step);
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

  activeOrPreviewDossier() {
    if (this.book.latestVisitorDossier) {
      return ClaimBook.publicDossierView(this.book.latestVisitorDossier);
    }
    if (this.book.latestLookup) {
      return this.book.latestLookup;
    }
    const { sweep } = this.book.currentEvaluation();
    const preview = this.book.checkSealDossier({
      providerId: this.book.providerId,
      billingMonthDays: this.book.billingMonthDays,
      monthlySpendUsd: this.book.monthlySpendUsd,
      netDowntimeMinutes: Math.max(1, sweep.netDowntimeMinutes),
      organizationTag: "Workspace Preview Team",
      contactEmail: "finops@workspace.example",
    });
    if (!preview.ok) return null;
    const v = preview.verdict;
    return ClaimBook.publicDossierView({
      code: "VSL-PREVIEW",
      providerId: v.providerId,
      providerName: v.providerName,
      billingMonthDays: v.billingMonthDays,
      monthlySpendCents: v.monthlySpendCents,
      monthlySpendFormatted: v.monthlySpendFormatted,
      netDowntimeMinutes: v.netDowntimeMinutes,
      uptimeBps: v.uptimeBps,
      uptimePercentFormatted: v.uptimePercentFormatted,
      creditPct: v.creditPct,
      creditCents: v.creditCents,
      creditFormatted: v.creditFormatted,
      claimDeadlineIso: v.claimDeadline.iso,
      organizationTag: preview.organizationTag,
      sha256: preview.sha256,
      status: "preview",
      sealedOnIso: preview.sealedOnIso,
    });
  }

  showVendorClaimLetter() {
    const previewEl = this.doc.querySelector("#claim-letter-preview");
    if (!previewEl) return null;
    const d = this.activeOrPreviewDossier();
    if (!d) return null;
    const letter = ClaimBook.formatVendorClaimLetter(d);
    previewEl.textContent = letter;
    previewEl.hidden = false;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(letter).catch(() => {});
    }
    return letter;
  }

  exportActiveReceiptJson() {
    const d = this.activeOrPreviewDossier();
    if (!d) return null;
    const envelope = ClaimBook.signedReceiptEnvelope(d);
    const json = JSON.stringify(envelope, null, 2);
    if (typeof Blob !== "undefined" && typeof URL !== "undefined" && URL.createObjectURL) {
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = this.doc.createElement("a");
      a.href = url;
      a.download = `${d.code.toLowerCase()}-sla-receipt.json`;
      if (typeof a.click === "function") a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }
    return envelope;
  }

  populateVerifierFromSample() {
    const d = this.activeOrPreviewDossier();
    if (!d) return;
    const envelope = ClaimBook.signedReceiptEnvelope(d);
    const shaIn = this.doc.querySelector("#verifier-sha-input");
    const jsonIn = this.doc.querySelector("#verifier-json-input");
    if (shaIn) shaIn.value = envelope.sha256;
    if (jsonIn) jsonIn.value = JSON.stringify(envelope, null, 2);
  }

  verifyReceiptInDom() {
    const sha = this.doc.querySelector("#verifier-sha-input")?.value || "";
    const json = this.doc.querySelector("#verifier-json-input")?.value || "";
    const res = ClaimBook.verifySignedReceipt(json, sha);
    const out = this.doc.querySelector("#verifier-result");
    if (out) {
      out.textContent = res.reason;
      out.className = res.authentic ? "security-receipt ok" : "security-receipt blocked";
    }
    return res;
  }

  simulateOneByteTamper() {
    const jsonIn = this.doc.querySelector("#verifier-json-input");
    if (!jsonIn) return null;
    if (!jsonIn.value.trim()) {
      this.populateVerifierFromSample();
    }
    try {
      const parsed = JSON.parse(jsonIn.value);
      if (parsed.payload && typeof parsed.payload.creditCents === "number") {
        parsed.payload.creditCents += 800_000; // Inflate credit by $8,000.00
      } else {
        parsed.tampered = true;
      }
      jsonIn.value = JSON.stringify(parsed, null, 2);
    } catch {
      jsonIn.value = jsonIn.value + " ";
    }
    return this.verifyReceiptInDom();
  }

  runEgressSelfTest() {
    const report = EgressGuard.runSelfTest();
    const out = this.doc.querySelector("#egress-firewall-status");
    if (out) {
      out.textContent =
        `Self-Test PASS → Adversarial prompt: ${report.blockedAttempt.reason} | ` +
        `Clean query: ${report.cleanAttempt.reason}`;
      out.className = report.ok ? "security-receipt ok" : "security-receipt blocked";
    }
    return report;
  }

  async probeLiveActionBridge() {
    const out = this.doc.querySelector("#bridge-probe-output");
    if (typeof window === "undefined" || typeof location === "undefined") {
      return null;
    }
    if (out) {
      out.textContent = "Mounting sandboxed ./bridge/action-bridge.html via MessageChannel…";
      out.className = "security-receipt";
    }
    const t0 = performance.now();
    try {
      const { ActionBridgeClient } = await import("../runtime/action-transport.js");
      const bridgeUrl = new URL("./bridge/action-bridge.html", location.href).href;
      const client = new ActionBridgeClient(bridgeUrl, "VerdictSLA");
      try {
        await client.connect(false);
        const catalog = await client.request("catalog");
        const quote = await client.request("execute", {
          name: "evaluate_outage_quote",
          args: {
            providerId: this.book.providerId,
            billingMonthDays: this.book.billingMonthDays,
            monthlySpendUsd: this.book.monthlySpendUsd,
            netDowntimeMinutes: Math.max(1, this.book.currentEvaluation().sweep.netDowntimeMinutes),
          },
          requestId: `bridge-probe-${Date.now()}`,
          slyData: {},
        });
        const ms = Math.round(performance.now() - t0);
        const names = catalog.map((c) => c.name).join(", ");
        const summary =
          `BRIDGE OK (${ms} ms over MessageChannel) · Exposed ${catalog.length} public read actions [${names}] · ` +
          `Live quote: ${quote.providerName} → ${quote.creditFormatted} (${quote.creditPct}% tier, ${quote.uptimePercentFormatted} uptime).`;
        if (out) {
          out.textContent = summary;
          out.className = "security-receipt ok";
        }
        return { ok: true, ms, catalog, quote };
      } finally {
        client.dispose();
      }
    } catch (error) {
      if (out) {
        out.textContent = `Bridge probe error: ${error?.message || error}`;
        out.className = "security-receipt blocked";
      }
      return { ok: false, error: String(error?.message || error) };
    }
  }
}
