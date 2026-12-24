// Published 2026 Cloud & AI Infrastructure Service Level Agreement (SLA) schedules,
// realistic outage presets, and seeded private lookup record for VerdictSLA.

export class SlaData {
  static PROVIDERS = [
    {
      id: "aws-bedrock",
      name: "AWS Amazon Bedrock (Runtime Inference)",
      category: "AI Inference",
      guaranteedUptimeBps: 9990, // 99.90%
      guaranteedLabel: "99.9%",
      claimWindowDays: 60,
      excludesScheduledMaintenance: true,
      errorRateWeighted: true,
      slaSourceUrl: "https://aws.amazon.com/bedrock/sla/",
      requiredEvidence: [
        "AWS Account ID (kept local)",
        "Region & model endpoint ARN",
        "5-minute interval error-rate logs (HTTP 5xx)",
        "UTC start and end timestamps",
      ],
      tiers: [
        { minBps: 9900, maxExclusiveBps: 9990, creditPct: 10, label: "99.0% to < 99.9% → 10% credit" },
        { minBps: 9500, maxExclusiveBps: 9900, creditPct: 25, label: "95.0% to < 99.0% → 25% credit" },
        { minBps: 0, maxExclusiveBps: 9500, creditPct: 100, label: "< 95.0% → 100% credit" },
      ],
    },
    {
      id: "openai-api",
      name: "OpenAI Enterprise & Platform API",
      category: "AI Inference",
      guaranteedUptimeBps: 9990, // 99.90%
      guaranteedLabel: "99.9%",
      claimWindowDays: 30,
      excludesScheduledMaintenance: true,
      errorRateWeighted: true,
      slaSourceUrl: "https://openai.com/policies/service-credit-terms/",
      requiredEvidence: [
        "Organization ID (kept local)",
        "x-request-id headers for failed 5xx calls",
        "Affected endpoint (/v1/chat/completions or /v1/responses)",
        "UTC timestamps of impacted minutes",
      ],
      tiers: [
        { minBps: 9900, maxExclusiveBps: 9990, creditPct: 10, label: "99.0% to < 99.9% → 10% credit" },
        { minBps: 9800, maxExclusiveBps: 9900, creditPct: 25, label: "98.0% to < 99.0% → 25% credit" },
        { minBps: 9500, maxExclusiveBps: 9800, creditPct: 50, label: "95.0% to < 98.0% → 50% credit" },
        { minBps: 0, maxExclusiveBps: 9500, creditPct: 100, label: "< 95.0% → 100% credit" },
      ],
    },
    {
      id: "anthropic-api",
      name: "Anthropic Claude Commercial Messages API",
      category: "AI Inference",
      guaranteedUptimeBps: 9990,
      guaranteedLabel: "99.9%",
      claimWindowDays: 30,
      excludesScheduledMaintenance: true,
      errorRateWeighted: true,
      slaSourceUrl: "https://www.anthropic.com/legal/commercial-terms",
      requiredEvidence: [
        "Workspace ID (kept local)",
        "request-id response headers for HTTP 500/529 errors",
        "UTC window start and end timestamps",
      ],
      tiers: [
        { minBps: 9900, maxExclusiveBps: 9990, creditPct: 10, label: "99.0% to < 99.9% → 10% credit" },
        { minBps: 9500, maxExclusiveBps: 9900, creditPct: 25, label: "95.0% to < 99.0% → 25% credit" },
        { minBps: 0, maxExclusiveBps: 9500, creditPct: 50, label: "< 95.0% → 50% credit" },
      ],
    },
    {
      id: "cloudflare-workers",
      name: "Cloudflare Workers & Edge Network (Enterprise)",
      category: "Edge & Compute",
      guaranteedUptimeBps: 9999, // 99.99%
      guaranteedLabel: "99.99%",
      claimWindowDays: 15,
      excludesScheduledMaintenance: true,
      errorRateWeighted: true,
      slaSourceUrl: "https://www.cloudflare.com/enterprise_support_sla/",
      requiredEvidence: [
        "Zone / Account ID (kept local)",
        "cf-ray headers from affected edge pops",
        "UTC timestamps within 15 business days of incident",
      ],
      tiers: [
        { minBps: 9990, maxExclusiveBps: 9999, creditPct: 10, label: "99.90% to < 99.99% → 10% credit" },
        { minBps: 9900, maxExclusiveBps: 9990, creditPct: 25, label: "99.00% to < 99.90% → 25% credit" },
        { minBps: 0, maxExclusiveBps: 9900, creditPct: 100, label: "< 99.00% → 100% credit" },
      ],
    },
    {
      id: "vercel-pro",
      name: "Vercel Enterprise Edge & Serverless Functions",
      category: "Edge & Compute",
      guaranteedUptimeBps: 9999,
      guaranteedLabel: "99.99%",
      claimWindowDays: 30,
      excludesScheduledMaintenance: true,
      errorRateWeighted: false,
      slaSourceUrl: "https://vercel.com/legal/sla",
      requiredEvidence: [
        "Team slug (kept local)",
        "x-vercel-id deployment trace headers",
        "Status page incident reference & UTC window",
      ],
      tiers: [
        { minBps: 9990, maxExclusiveBps: 9999, creditPct: 10, label: "99.90% to < 99.99% → 10% credit" },
        { minBps: 9900, maxExclusiveBps: 9990, creditPct: 25, label: "99.00% to < 99.90% → 25% credit" },
        { minBps: 0, maxExclusiveBps: 9900, creditPct: 50, label: "< 99.00% → 50% credit" },
      ],
    },
    {
      id: "github-cloud",
      name: "GitHub Enterprise Cloud (Git, Actions & Pages)",
      category: "Developer Infra",
      guaranteedUptimeBps: 9990,
      guaranteedLabel: "99.9%",
      claimWindowDays: 30,
      excludesScheduledMaintenance: true,
      errorRateWeighted: false,
      slaSourceUrl: "https://docs.github.com/en/site-policy/github-terms/github-enterprise-cloud-addendum",
      requiredEvidence: [
        "Enterprise slug (kept local)",
        "githubstatus.com incident ID",
        "Failed workflow run IDs & UTC outage minutes",
      ],
      tiers: [
        { minBps: 9900, maxExclusiveBps: 9990, creditPct: 10, label: "99.0% to < 99.9% → 10% quarterly/monthly credit" },
        { minBps: 9500, maxExclusiveBps: 9900, creditPct: 25, label: "95.0% to < 99.0% → 25% credit" },
        { minBps: 0, maxExclusiveBps: 9500, creditPct: 50, label: "< 95.0% → 50% credit" },
      ],
    },
    {
      id: "gcp-vertex",
      name: "Google Cloud Vertex AI Online Prediction",
      category: "AI Inference",
      guaranteedUptimeBps: 9990,
      guaranteedLabel: "99.9%",
      claimWindowDays: 60,
      excludesScheduledMaintenance: true,
      errorRateWeighted: true,
      slaSourceUrl: "https://cloud.google.com/vertex-ai/sla",
      requiredEvidence: [
        "GCP Billing Account ID (kept local)",
        "Cloud Monitoring 5xx backoff trace",
        "Region & endpoint resource ID",
      ],
      tiers: [
        { minBps: 9900, maxExclusiveBps: 9990, creditPct: 10, label: "99.0% to < 99.9% → 10% credit" },
        { minBps: 9500, maxExclusiveBps: 9900, creditPct: 25, label: "95.0% to < 99.0% → 25% credit" },
        { minBps: 0, maxExclusiveBps: 9500, creditPct: 50, label: "< 95.0% → 50% credit" },
      ],
    },
    {
      id: "azure-openai",
      name: "Microsoft Azure OpenAI Service (Standard / PTU)",
      category: "AI Inference",
      guaranteedUptimeBps: 9990,
      guaranteedLabel: "99.9%",
      claimWindowDays: 60,
      excludesScheduledMaintenance: true,
      errorRateWeighted: true,
      slaSourceUrl: "https://www.microsoft.com/licensing/docs/view/Service-Level-Agreements-SLA-for-Online-Services",
      requiredEvidence: [
        "Azure Subscription GUID (kept local)",
        "apim-request-id headers for failed calls",
        "Azure Monitor minute-by-minute availability export",
      ],
      tiers: [
        { minBps: 9900, maxExclusiveBps: 9990, creditPct: 10, label: "99.0% to < 99.9% → 10% credit" },
        { minBps: 9500, maxExclusiveBps: 9900, creditPct: 25, label: "95.0% to < 99.0% → 25% credit" },
        { minBps: 0, maxExclusiveBps: 9500, creditPct: 100, label: "< 95.0% → 100% credit" },
      ],
    },
  ];

  static PRESETS = [
    {
      id: "bedrock-overlap",
      label: "AWS Bedrock Multi-AZ Overlap ($4,000/mo)",
      providerId: "aws-bedrock",
      billingMonthDays: 31,
      monthlySpendUsd: 4000,
      incidents: [
        {
          id: "INC-1",
          label: "us-east-1 ConverseStream HTTP 503 burst",
          startMinute: 4200,
          durationMinutes: 320,
          errorRatePct: 100,
          scheduledMaintenance: false,
        },
        {
          id: "INC-2",
          label: "Overlapping cross-region fallback 500s ( overlaps INC-1 by 80m )",
          startMinute: 4440,
          durationMinutes: 260,
          errorRatePct: 100,
          scheduledMaintenance: false,
        },
        {
          id: "INC-3",
          label: "Announced control-plane maintenance window",
          startMinute: 12000,
          durationMinutes: 90,
          errorRatePct: 100,
          scheduledMaintenance: true,
        },
      ],
    },
    {
      id: "openai-degraded",
      label: "OpenAI API Partial 50% Error Degradation ($6,000/mo)",
      providerId: "openai-api",
      billingMonthDays: 30,
      monthlySpendUsd: 6000,
      incidents: [
        {
          id: "INC-1",
          label: "Elevated 502 Bad Gateway on /v1/responses (50% error rate)",
          startMinute: 8100,
          durationMinutes: 920,
          errorRatePct: 50,
          scheduledMaintenance: false,
        },
      ],
    },
    {
      id: "cloudflare-tight",
      label: "Cloudflare 99.99% Edge Breach ($2,500/mo)",
      providerId: "cloudflare-workers",
      billingMonthDays: 30,
      monthlySpendUsd: 2500,
      incidents: [
        {
          id: "INC-1",
          label: "Edge KV & Worker invocation 503 timeout",
          startMinute: 19500,
          durationMinutes: 18,
          errorRatePct: 100,
          scheduledMaintenance: false,
        },
      ],
    },
  ];

  // Seeded existing dossier (belongs to another team, so get_sla_state NEVER exposes it;
  // it can only be retrieved with matching code VSL-8419 + email ops@northstar-labs.example).
  static SEEDED_DOSSIERS = [
    {
      code: "VSL-8419",
      providerId: "openai-api",
      providerName: "OpenAI Enterprise & Platform API",
      monthlySpendCents: 500_000,
      monthlySpendFormatted: "$5,000.00",
      netDowntimeMinutes: 480,
      uptimePercentFormatted: "98.8889%",
      creditPct: 25,
      creditCents: 125_000,
      creditFormatted: "$1,250.00",
      claimDeadlineIso: "2027-01-23",
      organizationTag: "Northstar AI Ops",
      contactEmail: "ops@northstar-labs.example",
      notes: "Internal incident ticket #NS-402; x-request-id batch attached.",
      sha256: "9b1a74f0e448c2103d77f890aa51bc238804e1c9d72b1140ef65c8a912340b71",
      status: "sealed",
      sealedOnIso: "2026-12-24",
    },
  ];

  static providerById(id) {
    return SlaData.PROVIDERS.find((p) => p.id === id) || null;
  }

  static providerIds() {
    return SlaData.PROVIDERS.map((p) => p.id);
  }
}
