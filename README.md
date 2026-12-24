# VerdictSLA — Cloud & AI Outage SLA Credit Auditor & Claim Dossier Desk

**Live Open Agentic Website:** https://mrabhigyan.github.io/verdict-sla/  
**Published Agent Network URL:** `https://mrabhigyan.github.io/verdict-sla/verdict_sla`  
**Network Configuration Artifact:** [`verdict_sla.network.json`](https://mrabhigyan.github.io/verdict-sla/verdict_sla.network.json)  
**Specification Profile:** Worldwide Agentic Web MVP Profile 0.3 (Browser-Resident Neuro SAN Runtime)

VerdictSLA is a deterministic **Cloud & AI Outage SLA Credit Auditor, Sweep-Line Overlap Merger, and SHA-256 Claim Dossier Desk** built for the **Open Agentic Web**.

When cloud regions or frontier AI inference endpoints degrade across overlapping windows, engineering and FinOps teams routinely miscalculate owed service credits—either double-counting overlapping outage intervals, forgetting partial HTTP 5xx error-rate weighting, counting excluded scheduled maintenance, or missing contractual 30-to-60-day filing deadlines.

VerdictSLA solves this with **plain deterministic browser code first** (requiring zero sign-in and zero API key), paired with an **in-tab multi-agent Neuro SAN network** (`verdict_sla_assistant` + `verdict_sla_registrar`) that reads and operates the live workspace, seals cryptographic SHA-256 claim dossiers behind explicit human confirmation dialogs, isolates private access tokens in `sly_data`, shares public read-only SLA calculation capabilities with any peer site on the web, and federates across origins with **Upstream** and **Pricing Beacon** behind `<140`-character Visitor Consent Cards.

---

## Key Capabilities & Open Agentic Web Principles

1. **Zero-Key Deterministic Workbench ("Code Computes, Models Coordinate"):**
   - Audits **8 published 2026 Cloud & AI SLA contracts**: AWS Amazon Bedrock (`99.9%`), OpenAI Enterprise API (`99.9%`), Anthropic Claude Commercial API (`99.9%`), Cloudflare Workers Enterprise (`99.99%`), Vercel Pro / Enterprise Edge (`99.99%`), GitHub Enterprise Cloud (`99.9%`), Google Cloud Vertex AI (`99.9%`), and Azure OpenAI Service (`99.9%`).
   - Runs a **sweep-line interval union** over minute-offset or imported **UTC ISO-8601 CSV** outage windows (`[startMinute, endMinute]`), rendering a **Zoomed Multi-Lane Sweep-Line Provenance & SLA Tier-Ladder Visualizer**, deduplicating overlapping multi-region incidents, weighting partial brownouts by `errorRatePct`, excluding `scheduledMaintenance` windows, and calculating exact integer-cent USD credits and contractual filing deadlines.
   - Generates **ready-to-submit Vendor Support Claim Letters**, exports signed JSON receipts, and includes an interactive **1-Byte SHA-256 & SLA Math Tamper Verifier** plus a **Zero-Key Live `MessageChannel` Action-Bridge Inspector**.
2. **Multi-Agent Browser Runtime (`verdict_sla.hocon`):**
   - `verdict_sla_assistant` (Front Agent): answers SLA schedule, methodology, and workspace questions, updates the visible provider plan or incident timeline (`effect: "write"` only when asked), looks up dossiers by exact code + email, queries cross-origin partners, and delegates irreversible writes.
   - `verdict_sla_registrar` (Downstream Specialist): validates complete inputs and invokes `website_seal_claim_dossier` or `website_withdraw_claim_dossier` (checking `expectedCreditCents` before withdrawal).
3. **Human-in-the-Loop `<dialog>` Gate & `sly_data` Boundary:**
   - Both irreversible actions (`seal_claim_dossier` and `withdraw_claim_dossier`) open a site-owned `<dialog>` (`site.js`) showing every dollar figure, downtime minute, filing deadline, and SHA-256 digest before anything commits. Pressing **Don't seal** / **Escape** cancels cleanly with zero state mutation.
   - Sealing a dossier writes a private `claim_access_token` into `sly_data` (`slyData.writes: ["claim_access_token"]`), propagated strictly through explicit `allow.to_upstream.sly_data` rules so the token never enters LLM message history.
4. **Public Cross-Origin Action Bridge (`callerOrigins: ["*"]`):**
   - Any other Open Agentic Website can call `https://mrabhigyan.github.io/verdict-sla/verdict_sla`. Callers run VerdictSLA's network in their own visitor's browser on their visitor's key, receiving the three public read-only bridge actions in `bridge/bridge-actions.js` (`get_sla_state`, `get_methodology_rules`, `evaluate_outage_quote`).
   - Callers never receive VerdictSLA's workspace write or irreversible dossier tools; for sealing or editing a workspace on the page, VerdictSLA's assistant directs visitors to VerdictSLA's own page. If a calling site's request causes VerdictSLA's network to consult one of VerdictSLA's partners, the calling site's visitor also receives a Visitor Consent Card for each partner asked.

---

## Linked site

VerdictSLA connects across origins to two live peer Open Agentic Websites:

1. **Upstream Live Provider Status** — `https://brandosabatini.github.io/upstream-agent/upstream_status`  
   Used when a visitor asks for live AI/cloud provider status or HTTP/API error diagnosis (`get_status_board`, `check_service`, `diagnose_error`).
2. **Pricing Beacon** — `https://pricing-beacon-hub.github.io/pricing_beacon`  
   Used when a visitor asks for live replacement AI model or cloud failover compute pricing (`list_providers`, `search_live_models`, `get_rate_card`, `quote_provider_workload`).

How cross-origin partner calls work and protect the visitor:

- **Visitor Consent Card before any contact:** Before VerdictSLA fetches any file from a partner origin, the runtime displays a Consent Card naming the partner's label, its host (`brandosabatini.github.io` or `pricing-beacon-hub.github.io`), and the first **140 characters** of the outgoing request. Clicking **Decline** sends nothing (`0` network bytes to the partner). Clicking **Always allow** skips the card for every partner on that host until the page is reloaded.
- **What a request contains & deterministic Zero-PII Egress Firewall:** Requests carry only the technical service name, error symptom, or workload sizing question. In addition to `verdict_sla_assistant`'s instructions, deterministic browser code in `js/egress-guard.js` (`AssistantMount.consent`) scans every outgoing partner request **before** a Consent Card opens—failing closed (`0` bytes sent) if an email address, `VSL-*` dossier code, `sly_data` token, API key prefix, or prompt-injection override directive is detected.
- **Execution & token cost:** After approval, the partner's public manifest, network, and `bridge/action-bridge.html` load inside this browser tab and run on the visitor's selected LLM router and key—never sending the visitor's API key to the partner's server—with access only to the read-only actions the partner's bridge shares with this site. A partner run uses multiple model steps and therefore costs more tokens (~2,500 tokens) than the request-only estimate shown on the Consent Card.
- **Serving two linked sites locally:** If you run VerdictSLA alongside a local partner copy on one machine, serve them under different hostnames (`127.0.0.1` vs `localhost`) so the browser runtime's localhost setup cookie is not shared across both sites:
  ```bash
  node skills/agentify-website/scripts/serve_site.mjs /path/to/verdict-sla --port 8080 --open-as 127.0.0.1
  node skills/agentify-website/scripts/serve_site.mjs /path/to/partner-site --port 8081 --open-as localhost
  ```

---

## Data & Privacy Model

- **Zero-Key Workbench:** Selecting SLA schedules, merging overlapping outage windows, computing credits, and sealing/exporting local JSON dossiers run entirely in browser JavaScript with zero network calls.
- **BYOK Assistant:** When you configure an AI provider key and chat with the assistant, the browser sends your chat messages—and the page or partner tool results the assistant reads to answer you—directly to the **LLM provider you selected** (such as Otari, OpenRouter, OpenAI, or Anthropic). No VerdictSLA backend exists.
- **Cleaning up a local API key:** After trying your own API key on `localhost` or `127.0.0.1`, expand **⚙ AI model settings → Advanced settings (optional)**, select **Delete setup**, and **close the browser tab**.

---

## Repository Layout

```text
verdict-sla/
  index.html                      Main SLA Credit Auditor workbench + embedded assistant mount
  policies.html                   Published sweep-line overlap, maintenance exclusion & filing rules
  styles.css                      Workbench, assistant mount, confirmation dialog & responsive styles
  favicon.svg                     Site icon
  _headers                        CORS headers for public agent artifacts + strict worker CSP
  js/
    app.js                        Boots SlaPage and exports App.page for site-actions.js
    calendar.js                   Deterministic UTC date arithmetic (with Calendar.fixedToday test hook)
    sla-data.js                   8 published 2026 Cloud & AI SLA schedules, presets & seeded demo record
    sla-calculator.js             Sweep-line interval union, error-rate weighting, cent math & SHA-256
    claim-book.js                 Input validation, SHA-256 sealing (sly_data), claim letter & 1-byte tamper verifier
    egress-guard.js               Deterministic client-side Zero-PII, secret & prompt-injection egress firewall
    log-importer.js               UTC ISO-8601 timestamp & CSV CloudWatch/Statuspage incident batch parser
    methodology-rules.js          DOMParser + Trusted Types reader for policies.html
    sla-page.js                   DOM controller & versioned page API wrapped by site-actions.js
  site.js                         Boots runtime, custom <dialog> confirmations & focus-safe consent cards
  site-actions.js                 Registers 9 typed local website_* capabilities (read/write/irreversible)
  chat-follow.js                  Keeps active assistant replies and consent cards in view
  verdict_sla.hocon               Source-of-truth multi-agent Neuro SAN network specification
  verdict_sla.network.json        Compiled browser network artifact (generated by build_network.mjs)
  agent-manifest.json             Runtime manifest (closed peer_policy, Otari router, agentTools, aliases)
  links.json                      Published cross-origin partner links
  agent-mcp.json                  Generated static MCP availability descriptor
  .well-known/
    nsdeploy.json                 Generated discovery linking metadata
    nsdeploy-agent.json           Generated agent MCP metadata
    agent-card.json               A2A Agent Card descriptor
  bridge/
    action-bridge.html            Generated hidden-iframe MessageChannel bridge for peer agent sites
    agent-manifest.json           Generated bridge manifest referencing bridge-actions.js
    bridge-actions.js             3 public read-only capabilities shared with all callers (callerOrigins: ["*"])
  runtime/                        Unmodified agentify-website browser runtime & Web Worker sandbox
  tests/
    agentified.test.mjs           Automated Node.js test suite (network, CALL_BUDGET, math, dialogs, sly_data)
    scripted_model.mjs            Deterministic scripted LLM stand-in for offline CI testing
    stub_document.mjs             DOM stand-in validating real index.html element IDs
    stub_element.mjs              Element & focus tracking stand-in
    stub_option.mjs               HTMLOptionElement stand-in for Node.js
```

---

## Local Development, Testing & Official Conformance Verification

The commands below assume this repository is checked out at `d:\open\verdict-sla` (or `./verdict-sla`) alongside a checkout of [`cognizant-ai-labs/agentic-web`](https://github.com/cognizant-ai-labs/agentic-web).

### 1. Run the Automated Node.js Test Suite (No API Key Needed)

From inside `verdict-sla`:

```bash
node --test "tests/*.test.mjs"
```

### 2. Rebuild / Check the Network Bundle

From the `agentic-web` repository root:

```bash
node skills/agentify-website/scripts/build_network.mjs ../verdict-sla/verdict_sla.hocon --manifest ../verdict-sla/agent-manifest.json --check
```

### 3. Serve Locally with Full Open Agentic Web CORS Headers

From the `agentic-web` repository root:

```bash
node skills/agentify-website/scripts/serve_site.mjs ../verdict-sla --port 8790
```

Then open `http://127.0.0.1:8790/` in your browser.

### 4. Run the Official Cognizant Conformance & Partner Checkers

With `serve_site.mjs` running on port `8790` (or directly against `https://mrabhigyan.github.io/verdict-sla/`):

```bash
# Full headless Chrome conformance suite (S1..P6)
node conformance/check_site.mjs http://127.0.0.1:8790/ --local-site --scripted-only

# Verify peer caller interoperability & shared bridge actions
node skills/agentify-website/scripts/check_partner.mjs http://127.0.0.1:8790/verdict_sla
```

---

## License

MIT © 2026 [Abhigyan (`@mrabhigyan`)](https://github.com/mrabhigyan)
