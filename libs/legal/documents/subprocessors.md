---
title: Sub-processors
description: The companies that process personal data for Snapflow, and how we announce changes.
version: "2026-12-24"
effectiveAt: "2026-12-28"
summary:
  - The service providers that process personal data for Snapflow, where they process it and why.
  - Hosts run Workloads as a category of sub-processor in the country of each machine.
  - New sub-processors are announced {{policy.subprocessorNoticeDays}} days before we use them, and customers can object within {{policy.subprocessorObjectionDays}} days.
requiresAcceptance: false
---

This page lists the third parties that process personal data for {{entity.name}} ("Snapflow"), both for our own purposes under the [Privacy Policy](/privacy) and for customers under the [Data Processing Addendum](/dpa). Each is bound by a written contract with data protection terms.

## Service Providers {#service-providers}

| Name | Where data is processed | Purpose | Personal data | Listed since |
|---|---|---|---|---|
| Cloudflare | Global network; object storage (R2) in the EU | Website delivery and protection, DNS, custom domains, Turnstile bot checks, uptime checks, and R2 object storage for logs, images, volume backups and database backups | IP addresses and request data, browser signals for bot checks, and stored Customer Data and backups | 2026-12-21 |
| Resend | United States | Sending account, billing and notice emails | Name, email address and email content | 2026-12-21 |
| PostHog (US cloud) | United States | Product analytics and dashboard session recordings with text and input hidden, only with your consent | Pseudonymous ID, pages and features used, clicks, scrolling and mouse movements, browser, device and approximate location | 2026-12-21 |
| Base node provider {{entity.rpcProvider}} | Global network | Reading the Base blockchain and sending Snapflow's transactions | Wallet addresses and transactions, which are public on the blockchain anyway | 2026-12-21 |
| Google Workspace | United States | The mailboxes that receive email sent to snapflow.io addresses | What you send us by email | 2026-12-21 |
| Reown (WalletConnect) | Global network | Connecting an outside wallet to the dashboard, only if you choose WalletConnect | Wallet address, IP address and connection details | 2026-12-21 |

## Hosts {#hosts}

Customer Workloads run on machines operated by Hosts: independent people and companies around the world who supply capacity to Snapflow. A Host's machine processes the Workload, including its Customer Data, in the country where the machine is. Hosts are bound by the [Host Terms](/host-terms) to process Guest Data only to run the Workload, keep it confidential, and report incidents within 24 hours. Hosts are a category of sub-processor, not named one by one, because Workloads move between machines. The machine list shows each machine's country, and a project's placement policy can limit Workloads to certain countries or to verified Hosts.

## What Is Not on This List {#not-listed}

- **Snapflow's own servers.** Snapflow runs its API, database, logs, monitoring and its secrets store (OpenBao) itself, on servers in the United States. These are not third parties.
- **Services you choose yourself,** such as Google or GitHub for sign-in, git providers, container registries, webhook endpoints, notification channels and backup destinations. They act under their own terms when you connect them.
- **Circle,** the issuer of USDC, and the Base blockchain. Transactions on the blockchain are public, and Snapflow does not send them personal data.
- **Authorities** that receive reports where the law requires, such as OFAC, NCMEC, tax authorities, the EU VIES service and the UK tax authority (HMRC) for VAT number checks.

## Changes {#changes}

We publish a new sub-processor on this page at least {{policy.subprocessorNoticeDays}} days before it starts processing personal data, and email the owners of every customer organization. A customer may object by email to <{{entity.email}}> within {{policy.subprocessorObjectionDays}} days of the notice, giving its reasons. We will try to resolve the objection. If we cannot, the customer may end the affected Services without penalty before the change takes effect. Earlier versions of this page are in its [version history](https://github.com/snapflowio/snapflow/commits/main/libs/legal/documents/subprocessors.md).

## Change Log {#change-log}

- **2026-12-28:** PostHog also records dashboard sessions, with text and input hidden, only with your consent.
- **2026-12-24:** Corrected where PostHog processes analytics data: the United States, not the European Union.
- **2026-12-21:** First published list.
