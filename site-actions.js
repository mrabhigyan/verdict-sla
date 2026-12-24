// Registers VerdictSLA's operations with the browser agent runtime.
// Loaded by agent-manifest.json ("actions.module"). Only names in "actions.agentTools"
// become model tools (website_<name>).

import { App } from "./js/app.js";
import { MethodologyRules } from "./js/methodology-rules.js";
import { SlaData } from "./js/sla-data.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getSlaStateAction());
    actions.register(SiteActions.getMethodologyRulesAction());
    actions.register(SiteActions.evaluateOutageQuoteAction());
    actions.register(SiteActions.selectProviderPlanAction());
    actions.register(SiteActions.addIncidentWindowAction());
    actions.register(SiteActions.clearIncidentWindowsAction());
    actions.register(SiteActions.lookUpDossierAction());
    actions.register(SiteActions.sealClaimDossierAction());
    actions.register(SiteActions.withdrawClaimDossierAction());
  }

  static providerIdField(description) {
    return {
      type: "string",
      enum: SlaData.providerIds(),
      description,
    };
  }

  static getSlaStateAction() {
    return {
      name: "get_sla_state",
      description:
        "Read the 8 published 2026 Cloud and AI SLA schedules (targets, credit tiers, filing deadlines, required evidence), today's date, the visitor's current workspace (selected provider, monthly spend, incident windows, sweep-line net downtime, owed credit, and version), any dossier sealed in this session, and the page's facts (what this site cannot do and partner links). Call it before answering about SLA schedules or the current workspace, and again in each turn that needs current state.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.readState(),
    };
  }

  static getMethodologyRulesAction() {
    return {
      name: "get_methodology_rules",
      description:
        "Read the methodology and privacy rules page (policies.html): sweep-line overlap union math, error-rate weighting, scheduled-maintenance exclusions, vendor filing windows, and private-context boundaries. Call it in the same turn as website_get_sla_state whenever explaining exclusions, overlapping windows, or filing rules.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => MethodologyRules.read(),
    };
  }

  static evaluateOutageQuoteAction() {
    return {
      name: "evaluate_outage_quote",
      description:
        "Evaluate an SLA breach, effective uptime percentage, matched credit tier, owed USD service credit, and filing deadline for any provider, monthly spend, and net downtime minutes without changing the visitor's workspace. Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["providerId", "monthlySpendUsd", "netDowntimeMinutes"],
        properties: {
          providerId: SiteActions.providerIdField("Provider schedule id from website_get_sla_state."),
          billingMonthDays: {
            type: "integer",
            minimum: 28,
            maximum: 31,
            description: "Days in the billing month (28 to 31). Defaults to 30 when omitted.",
          },
          monthlySpendUsd: {
            type: "number",
            minimum: 10,
            maximum: 5000000,
            description: "Monthly affected service spend in USD.",
          },
          netDowntimeMinutes: {
            type: "integer",
            minimum: 0,
            maximum: 44640,
            description: "Merged eligible downtime minutes in the billing month.",
          },
        },
      },
      execute: (args) => App.page.evaluateOutageQuote(args),
    };
  }

  static selectProviderPlanAction() {
    return {
      name: "select_provider_plan",
      description:
        "Call it only when the visitor asks to change the active provider schedule, monthly spend, or billing cycle days in the visible workspace. Updates the page and recalculates the verdict.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["providerId", "monthlySpendUsd"],
        properties: {
          providerId: SiteActions.providerIdField("Provider schedule id from website_get_sla_state."),
          monthlySpendUsd: {
            type: "number",
            minimum: 10,
            maximum: 5000000,
            description: "Monthly affected service spend in USD.",
          },
          billingMonthDays: {
            type: "integer",
            minimum: 28,
            maximum: 31,
            description: "Days in the billing month (28 to 31).",
          },
        },
      },
      execute: (args) => App.page.selectProviderPlan(args),
    };
  }

  static addIncidentWindowAction() {
    return {
      name: "add_incident_window",
      description:
        "Call it only when the visitor asks to add an outage or degradation window to the visible incident log. Merges overlaps via sweep-line union and recalculates owed credit.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["label", "startMinute", "durationMinutes"],
        properties: {
          label: {
            type: "string",
            minLength: 1,
            maxLength: 120,
            description: "Short incident summary, region, or endpoint.",
          },
          startMinute: {
            type: "integer",
            minimum: 0,
            maximum: 44639,
            description: "Minute offset from the start of the billing month (0 to 44639).",
          },
          durationMinutes: {
            type: "integer",
            minimum: 1,
            maximum: 44640,
            description: "Duration of the incident window in minutes.",
          },
          errorRatePct: {
            type: "integer",
            minimum: 1,
            maximum: 100,
            description: "HTTP 5xx error rate percentage during the window (1 to 100, default 100).",
          },
          scheduledMaintenance: {
            type: "boolean",
            description: "True only when the window was announced provider scheduled maintenance.",
          },
        },
      },
      execute: (args) => App.page.addIncidentWindow(args),
    };
  }

  static clearIncidentWindowsAction() {
    return {
      name: "clear_incident_windows",
      description:
        "Call it only when the visitor asks to clear all incident windows from the visible workspace.",
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.clearIncidentWindows(),
    };
  }

  static lookUpDossierAction() {
    return {
      name: "look_up_dossier",
      description:
        "Look up a sealed SLA claim dossier by its exact dossier code and contact email. Returns the dossier summary and creditCents, or ok false when not found.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["code", "contactEmail"],
        properties: {
          code: {
            type: "string",
            minLength: 1,
            maxLength: 24,
            description: "Dossier code given by the visitor, such as VSL-8419.",
          },
          contactEmail: {
            type: "string",
            minLength: 3,
            maxLength: 120,
            description: "Contact email given by the visitor for that dossier.",
          },
        },
      },
      execute: (args) => App.page.lookUpDossier(args),
    };
  }

  static sealClaimDossierAction() {
    return {
      name: "seal_claim_dossier",
      description:
        "Seal an SHA-256 SLA claim dossier receipt for the visitor. First call website_get_sla_state in the same turn if reading the workspace's provider, spend, or netDowntimeMinutes. The browser asks the visitor to confirm before sealing. Also stores a private claim_access_token in sly_data that the model never sees.",
      effect: "irreversible",
      slyData: {
        reads: [],
        writes: ["claim_access_token"],
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: [
          "providerId",
          "monthlySpendUsd",
          "netDowntimeMinutes",
          "organizationTag",
          "contactEmail",
        ],
        properties: {
          providerId: SiteActions.providerIdField("Provider schedule id from website_get_sla_state."),
          billingMonthDays: {
            type: "integer",
            minimum: 28,
            maximum: 31,
            description: "Billing month length in days (28 to 31).",
          },
          monthlySpendUsd: {
            type: "number",
            minimum: 10,
            maximum: 5000000,
            description: "Monthly affected service spend in USD.",
          },
          netDowntimeMinutes: {
            type: "integer",
            minimum: 1,
            maximum: 44640,
            description: "Merged eligible downtime minutes to seal.",
          },
          organizationTag: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "Organization or team label given by the visitor.",
          },
          contactEmail: {
            type: "string",
            format: "email",
            minLength: 3,
            maxLength: 120,
            description: "Contact email given by the visitor for dossier lookup.",
          },
          notes: {
            type: "string",
            maxLength: 240,
            description: "Optional request IDs or incident reference notes.",
          },
        },
      },
      execute: (args) => App.page.sealClaimDossier(args),
    };
  }

  static withdrawClaimDossierAction() {
    return {
      name: "withdraw_claim_dossier",
      description:
        "Withdraw a previously sealed SLA claim dossier. In the same turn, first call website_look_up_dossier to read its exact creditCents and pass it as expectedCreditCents. The browser asks the visitor to confirm.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["code", "contactEmail", "expectedCreditCents"],
        properties: {
          code: {
            type: "string",
            minLength: 1,
            maxLength: 24,
            description: "Dossier code to withdraw, such as VSL-8419.",
          },
          contactEmail: {
            type: "string",
            format: "email",
            minLength: 3,
            maxLength: 120,
            description: "Contact email matching the dossier.",
          },
          expectedCreditCents: {
            type: "integer",
            minimum: 0,
            maximum: 500000000,
            description: "Exact creditCents read from website_look_up_dossier in this turn.",
          },
        },
      },
      execute: (args) => App.page.withdrawClaimDossier(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
