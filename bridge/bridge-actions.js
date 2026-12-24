// Read-only actions shared by VerdictSLA with every Open Agentic Website through its action bridge.
// Runs in a hidden frame on this site's origin with zero access to any visitor's workspace or dossiers.

import { MethodologyRules } from "../js/methodology-rules.js";
import { SlaCalculator } from "../js/sla-calculator.js";
import { SlaData } from "../js/sla-data.js";
import { SlaPage } from "../js/sla-page.js";
import { trustedHtml } from "../runtime/trusted-types.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static PAGE = new URL("../index.html", import.meta.url).href;

  static registerActions(actions) {
    actions.register(BridgeActions.getSlaStateAction());
    actions.register(BridgeActions.getMethodologyRulesAction());
    actions.register(BridgeActions.evaluateOutageQuoteAction());
  }

  static getSlaStateAction() {
    return {
      name: "get_sla_state",
      description:
        "Read the 8 published 2026 Cloud and AI SLA schedules (targets, credit tiers, filing deadlines, required evidence, official SLA links), today's date, and the home page's public facts and partner links. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.readPublicState,
    };
  }

  static async readPublicState() {
    const page = await BridgeActions.readPage(BridgeActions.PAGE);
    return Object.assign(SlaPage.siteState(), {
      pageFacts: SlaPage.factsIn(page),
    });
  }

  static getMethodologyRulesAction() {
    return {
      name: "get_methodology_rules",
      description:
        "Read VerdictSLA's published calculation methodology, sweep-line overlap rules, scheduled-maintenance exclusions, and filing deadline rules from policies.html. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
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
        " deterministically calculate monthly uptime percentage, SLA breach verdict, matched credit percentage tier, owed USD service credit, and contractual filing deadline for any listed Cloud or AI provider. Changes nothing.".trim(),
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["providerId", "monthlySpendUsd", "netDowntimeMinutes"],
        properties: {
          providerId: {
            type: "string",
            enum: SlaData.providerIds(),
            description: "Provider schedule id from website_get_sla_state.",
          },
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
      execute: (args) =>
        SlaCalculator.evaluateFromDowntime({
          providerId: args.providerId,
          billingMonthDays: args.billingMonthDays === undefined ? 30 : args.billingMonthDays,
          monthlySpendUsd: args.monthlySpendUsd,
          netDowntimeMinutes: args.netDowntimeMinutes,
        }),
    };
  }

  static async readPage(url) {
    if (typeof DOMParser === "undefined") {
      throw new Error("Reading the site's page needs a browser.");
    }
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`The site's page answered ${response.status}.`);
    }
    const page = new DOMParser().parseFromString(
      trustedHtml(await response.text()),
      "text/html"
    );
    const base = page.createElement("base");
    base.href = url;
    page.head.prepend(base);
    return page;
  }
}

export const registerActions = BridgeActions.registerActions;
