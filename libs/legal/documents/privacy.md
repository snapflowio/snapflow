---
title: Privacy Policy
description: How Snapflow collects, uses, shares and keeps personal data.
version: "2026-12-24"
effectiveAt: "2026-12-28"
summary:
  - What personal data Snapflow collects and why, including sanctions screening, consumer and tax records, and acceptance records.
  - What a host's machine receives when it runs your workload, and what hosts never see.
  - Our service providers are listed on a separate sub-processor page, with notice of changes.
  - Analytics data, collected only with your consent, is processed by PostHog in the United States.
  - How long each kind of data is kept, and the rights you have.
requiresAcceptance: false
---

This Privacy Policy explains how {{entity.name}} ("Snapflow", "we" or "us") collects, uses, shares and keeps personal data when you visit our website, use our dashboard, API, command line tools and machine software, or offer a machine as a Host (together, the "Services"). Terms with capital letters that are not defined here have the meaning given in our [Terms of Service](/terms) and [Host Terms](/host-terms).

Snapflow does not sell your personal data, does not share it for targeted advertising, and does not use it to train AI models.

## Who We Are and How to Reach Us {#who-we-are}

Snapflow is the controller of the personal data this Policy describes. Snapflow is {{entity.name}}, {{entity.address}}. For any privacy question or request, email <support@snapflow.io>. Our representatives in the EU and the UK, once appointed, are listed with their contact details in our [legal notice](/legal).

## Scope {#scope-and-applicability}

When customers run applications, databases, compose stacks, Sandboxes, builds and other Workloads on the Services, the code, files, volumes, environment variables, secrets, logs and other content they provide ("Customer Data") may contain personal data about other people, such as the users of a customer's app. For Customer Data, Snapflow is a processor (or "service provider") for the customer, who decides what is collected and why. Our [Data Processing Addendum](/dpa) sets out those terms. If you use a customer's app, contact that customer about your data. This Policy covers the personal data we handle for our own purposes.

This Policy does not cover third-party services you connect to the Services, such as git providers, container registries, notification services, webhook endpoints or backup destinations. Their own terms and privacy policies apply.

## What We Collect {#information-we-collect}

### Data You Give Us {#information-you-provide}

- **Account data.** Your name, email address, profile picture, organization names and logos, team memberships and roles, and invitations you send, including the invitee's email. If you change your email address, we confirm the change and tell your old address about it.
- **Sign-in and security data.** Passkey public keys and device details, two-factor authentication secrets and backup codes (stored encrypted), API key names and usage, and sign-in sessions with their IP address and browser. When you sign in with Google or GitHub, we do not keep their access tokens.
- **Acceptance records.** Each time you accept the Terms of Service, the Host Terms or another statement in the dashboard, such as a consumer's request to start at once or consent to automatic top-up, we record which document and version, a fingerprint (SHA-256 hash) of its exact text, the time, your IP address, your browser, and how you accepted.
- **Billing profile.** Whether you are a consumer or a business, your country, the IP country and region when you declared them, and, if you give them, the legal name, postal address and tax ID printed on your receipts. The tax ID is stored encrypted. For EU and UK VAT numbers we keep the result of the check with the EU VIES service or the UK tax authority (HMRC). When you change the customer type, the country or the tax ID, or a later check of the VAT number gives a new result, the earlier details are kept as history with the financial records, because they show why earlier charges carried VAT or none.
- **Wallet and payment data.** The address of your organization's team wallet and the passkey signers that control it, wallets you link to fund it, payout addresses, and records of deposits, withdrawals, top-ups, charges, refunds, postings and payouts.
- **Host data.** If you offer a machine, your Host display name and description, your machines' names and supply rates, and your payout details. If a tax form is required, your tax form, including your legal name, address, country and taxpayer identification number (stored encrypted).
- **Customer Data.** Content you deploy or store, including applications, databases, compose stacks, Sandboxes, volumes and backups, environment variables and secrets (stored encrypted), connected git providers and repositories, preview deployments (including pull request author and title), webhooks and their delivery logs, notification channels, backup destinations, domains, and workload and build logs. We process Customer Data as described in "Scope".
- **Abuse reports, appeals and counter-notices.** If you report abuse, we receive the report and, if you give them, your name and email. Appeals and counter-notices may include your name, postal address, phone number and signature.
- **Sanctions review evidence.** If a sanctions check flags you, you may upload evidence such as your date of birth, nationality, registration number or ID so that we can clear the match.
- **Support and other messages.** What you send us when you contact us, request a quota increase, or join the waitlist.

### Data We Collect Automatically {#information-collected-automatically}

- **Log data.** Your IP address, browser and device type, the date and time of requests, and errors, kept in our API logs.
- **Audit logs.** A record of actions in each organization, with the account that took them, its email and name, the IP address and the browser. Organization administrators can see their organization's audit log.
- **Approximate location.** We look up the country, region and city of IP addresses in a local copy of the DB-IP City Lite database, so no IP address leaves our servers for this. We use it to block sign-ups and payments from sanctioned places, to place a Workload on a machine near the person who created it, to sort machines by distance, and to show each listed machine's country and region. Coordinates we store are rounded to about 11 km. IP geolocation by [DB-IP](https://db-ip.com), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Machine data.** For Hosts: every public IP address a machine reports, with when it was first and last seen, hashed hardware identifiers, hardware details, benchmark results, network latency, uptime and reliability events.
- **Network connection records.** To detect and answer abuse such as attacks, spam, scanning and proxying, we record the destination address, port and protocol of connections made by Workloads, grouped by hour.
- **Usage and billing records.** Metered usage of compute, disk and storage, the signed usage evidence from machines, ledger entries and receipts.
- **Analytics.** Only if you allow it, PostHog records the pages you view, the features you use, your browser and device type, and your approximate location from your IP address. In the dashboard, PostHog also records your sessions: page layout, mouse movements, clicks, scrolling and the pages you open. Before anything leaves your browser, all text on the page and everything you type is replaced with asterisks, and images, code and environment variable editors, file previews, logs, terminals and remote desktops are left out. We do not record sessions on our website or documentation. See "Cookies and Similar Technologies".
- **Bot protection.** When you request an email sign-in code or use the cancellation page, Cloudflare Turnstile checks your browser to confirm you are a person, using signals such as your IP address and browser characteristics, as described in the [Cloudflare Turnstile Privacy Addendum](https://www.cloudflare.com/turnstile-privacy-policy/).

### Data We Receive From Others {#information-from-third-parties}

- **Sign-in providers.** If you sign in with Google or GitHub, we receive your name, email, profile picture and account ID.
- **Git providers.** If you connect GitHub, GitLab, Bitbucket or Gitea, we receive the repository and pull request data needed to build and deploy your code.
- **Abuse reporters and authorities.** Reports about content or activity on the Services may name or describe you.
- **Public sources.** Public blockchain records, and the sanctions lists published by the US Office of Foreign Assets Control (OFAC), the EU, the UK and the UN.
- **EU VIES and HMRC.** Whether an EU or UK VAT number is valid, and the name registered for it.

## How We Use Data and Our Legal Bases {#how-we-use-information}

Where data protection laws such as the GDPR require a legal basis, we rely on the following:

- **To provide the Services** (accounts, sign-in, running and placing Workloads, billing, receipts, payouts, support and service emails): performance of our contract with you.
- **To keep the Services secure and prevent fraud and abuse** (logs, audit logs, bot protection, rate limits, machine checks, network connection monitoring, hardware bans, handling abuse reports): our legitimate interest in protecting the Services, our customers, Hosts and the public.
- **To place Workloads near you and show machine locations:** our contract with you, and our legitimate interest in a fast and fair service.
- **To comply with the law** (sanctions screening and reporting, tax and VAT records, host tax forms, consumer law records, answering lawful requests, handling illegal content notices): legal obligation, and where the law that applies is not EU or member state law, our legitimate interest in complying with it.
- **To prove what you agreed to** (acceptance records): our contract with you and our legitimate interest in establishing and defending legal claims.
- **To improve the Services with analytics:** your consent, which you can withdraw at any time.
- **To establish, exercise or defend legal claims:** our legitimate interest.

You can object to processing based on our legitimate interests by contacting us. We will stop unless we have compelling grounds to continue, such as preventing abuse or defending legal claims.

### Automated Checks and Decisions {#automated-decisions}

We use automated checks to protect the Services. Network abuse detection can limit a Workload's traffic, stop Workloads, and suspend an organization for up to 7 days when its Workloads are stopped for abuse repeatedly. When someone reports a web address on our Services as phishing or malware, we may check that address against a security provider's list of unsafe sites, and access to a listed address is stopped automatically. Machine checks can lower a machine's reliability score, and a machine that fails a spot check or matches banned hardware is taken off the market until a person reviews it. A strong sanctions match stops service at once, because the law requires it, and a person reviews it promptly. Other suspensions of an account or organization, and permanent delisting of a machine, are decided or confirmed by a person. When we restrict your account, Workloads or Earnings, we tell you what we did and why, whether automated means were involved, and how to appeal. You can ask for a person to review any decision.

### Sanctions Screening {#sanctions-screening}

We screen names, wallet addresses, payout addresses, the IP country of requests and the location of machines against Snapflow's own copies of the OFAC lists (the SDN list and the other consolidated lists), and the EU, UK and UN lists. We do this at sign-up, sign-in, payment, payout and machine enrollment, and again regularly and whenever the lists change. No third-party screening service receives any of your data. We block sign-ups and payments from sanctioned countries and regions based on IP address. If a check flags you, we open a case and a person reviews it. Where the law requires, we report cases, refused transactions and blocked property to OFAC. The legal basis is legal obligation.

### Waitlist {#waitlist}

During our beta, new accounts may join a waitlist and we decide whether to approve them.

### Staff Access {#staff-access}

Snapflow staff can access an organization's account only with a support access grant. An owner of the organization can give one in the dashboard for 1 to {{supportAccess.maxGrantHours}} hours and can revoke it at any time. In an emergency, one staff member may request access and a different staff member must approve it. Each session is recorded in the organization's audit log, and the organization's owners are emailed when it starts, or for an emergency grant, when it ends, unless a legal order forbids telling them.

## Workloads on Hosts' Machines {#workloads-on-hosts}

Your Workloads run on machines operated by independent Hosts. This is what that means for your data:

- **What a Host's machine receives:** the Workload's image, environment variables and secrets (decrypted so the Workload can run), its volumes, its logs while they are uploaded, and its network traffic while it runs.
- **What Hosts never receive:** your name, email address, billing data or any other account data. Hosts see a Workload, not who owns it. Abuse notices to Hosts do not name the customer.
- **Encryption:** data is encrypted in transit between Snapflow and the machine. Volume backups are encrypted with a separate key for each backup. Disks on the Host's machine are not encrypted against the Host, so a determined Host with physical access can read them.
- **The Host's duties:** Hosts are bound by our [Host Terms](/host-terms) not to access Guest Data, to keep it confidential, not to keep system logs that may contain it for more than 24 hours, and to report incidents within 24 hours. A Host who tries to access Guest Data may be removed and their hardware banned.
- **Deletion:** when a Workload ends or moves, the Snapflow software deletes its disks from the machine.
- **Your controls:** the [Terms of Service](/terms) do not allow health, payment card, biometric or export-controlled data without our written agreement. You can restrict a project to verified Hosts or to certain countries, and the machine list shows each machine's country.

## Who We Share Data With {#sharing-information}

- **Hosts,** as described in "Workloads on Hosts' Machines".
- **Other users.** Signed-in customers can see each listed machine's Host display name (or organization name), country, region, hardware, benchmarks, reliability score and verified status. Members of your organization can see its members, invitations and audit log.
- **Service providers** that process data for us. They are listed, with their location and purpose, on our [sub-processor page](/subprocessors), where we also announce changes.
- **Sign-in providers** (Google, GitHub), which you choose to use and which act under their own privacy policies.
- **The public blockchain.** Deposits, withdrawals, charges, payouts and wallet addresses are recorded on the Base blockchain, where anyone can see them. See "Blockchain Records".
- **Services you connect,** such as git providers, registries, webhook endpoints, notification channels and backup destinations, receive what you configure them to receive.
- **Abuse handling.** We may tell the person who reported abuse what we decided. We forward a counter-notice to the complainant where copyright law requires it. We do not give a reporter's identity to the customer or Host concerned unless the law requires it. We report child sexual abuse material to NCMEC.
- **Authorities and legal process,** where the law requires it, including sanctions reports to OFAC, tax reports, and VAT number checks with the EU VIES service and the UK tax authority (HMRC), or where needed to protect someone's life or safety.
- **A buyer or successor** in a merger, acquisition or sale of assets, who must keep this Policy's protections.

## Blockchain Records {#blockchain-records}

Payments on Snapflow use USDC on the Base public blockchain. Transactions and wallet addresses are public and permanent, and no one, including us, can change or delete them. We never put your name, email or other account data on the blockchain. The link between a wallet address and your account is kept only in our database. When the retention period for financial records ends, we delete that link first, so that we can no longer connect the address to you, and then the records themselves.

## Cookies and Similar Technologies {#tracking-technologies}

**Essential storage** keeps you signed in, protects your account, and remembers your cookie choice. It is always on, because the Services cannot work without it. Your cookie choice is stored in the `snapflow_consent` cookie for 180 days, after which we ask again.

**Analytics storage** is set by PostHog, which processes analytics data for us on its servers in the United States. PostHog stores an anonymous identifier in cookies and local storage whose names start with `ph_`. It and session recording are used only after you select "Accept" in the cookie banner. Declining analytics does not limit your access to any part of the Services.

**Browser privacy signals.** If your browser sends a [Global Privacy Control](https://globalprivacycontrol.org) signal, we treat it as declining analytics: PostHog does not load and we do not ask you, unless you choose to accept analytics yourself in the cookie settings. The older Do Not Track setting has no common standard, so we do not respond to it separately. We do not track you across other websites in any case.

You can change or withdraw your choice at any time through "Cookie settings" in the footer of our website and documentation, or in the account menu of the dashboard. Withdrawing consent stops analytics and session recording, and deletes the PostHog cookies and storage from your browser.

## Data Security {#data-security}

We protect personal data with technical and organizational measures, including encryption in transit, encryption of secrets, credentials, tax IDs, taxpayer identification numbers and backups at rest, access controls, passkeys and two-factor authentication, rate limits and monitoring. Workloads run in hardware-isolated virtual machines or, only where the customer allows container isolation or chooses a machine that uses it, in gVisor sandboxes that share the machine's Linux kernel, which is weaker isolation. Both have resource limits and network controls. No system is completely secure. In particular, a Host operating a machine can technically access the Workloads running on it, as explained in "Workloads on Hosts' Machines".

## Data Retention {#data-retention}

We keep personal data only as long as we need it for the purposes above:

- **Account data** is kept until you delete your account. Accounts still on the waitlist are deleted after 365 days, and we email you 30 days before. Accounts rejected from the waitlist are deleted 90 days after the decision.
- **Deleted accounts:** we keep the account ID, the time of deletion and any remaining amount you chose to give up, with the time you confirmed it, for as long as we keep your acceptance records.
- **Contract endings:** after you cancel or withdraw from the contract, you have {{policy.exportWindowDays}} days to export your data and withdraw your Balance.
- **Invitations** are deleted 30 days after they expire.
- **Deleted organizations:** the name, logo and settings are erased 30 days after deletion. The billing profile is deleted then too if the organization was never charged. Otherwise its postal address and a consumer's name are erased, and the rest (country, customer type, a business's legal name and tax ID, the VAT number check, and the history of these details) is kept for 10 years with the financial records.
- **Sign-in sessions** are deleted 1 day after they expire.
- **IP addresses** in audit logs and sign-in sessions are shortened after 30 days, so that they no longer identify a single device.
- **Audit logs** are deleted after 365 days. When an account is deleted, the email, name, IP address and browser in its audit log entries are erased at once.
- **API logs** are kept for 14 days.
- **Workload and build logs** are kept for 14 days, and webhook delivery logs for 30 days.
- **Host IP address history** is kept for 180 days after an address was last seen.
- **Network connection records** are kept for 30 days.
- **Abuse evidence** is kept for 180 days (365 days for restricted evidence, or 365 days after a report to NCMEC), or longer while a case is open. **Abuse reports and cases** are kept for 3 years after they close, after which the people named in them are removed and only statistics remain.
- **Acceptance records** are kept as proof of what was agreed for as long as claims under that agreement are possible.
- **Usage evidence** from machines is kept for 90 days. **Receipts, ledger, payment and wallet records** are kept for 10 years to meet tax and accounting laws, and then deleted. The tax country and rate of each charge are kept with them.
- **Host tax forms** are kept for 4 years after the last year they were needed for.
- **Sanctions records** (cases, refused transactions, reports, and the profile, tax form and IP history tied to a case) are kept for 10 years after the case closes or the report is filed, as US law requires. Evidence uploaded for a sanctions review is kept for 365 days after the decision.
- **Customer Data** is kept until the customer deletes it. If an organization runs out of funds, compute stops, disks on Hosts are kept for 7 days, and data in Snapflow storage is kept for 30 days, after which only the newest {{pricing.storageFreeGib}} GiB is kept. Environment variables and secrets of destroyed Workloads are erased. The 3 most recent backups of each volume are kept.
- **Analytics data** is kept for no longer than 12 months, and **session recordings** for no longer than 30 days.
- **Database backups** are kept for 30 days, with a locked copy kept for up to 35 days. Deleted data can remain in these backups until they expire, and cannot be removed from them earlier.

## Your Rights and Choices {#your-rights}

Depending on where you live, you may have the right to:

- access the personal data we hold about you;
- correct inaccurate data;
- delete your data;
- receive a copy of your data in a portable format;
- object to or restrict our processing;
- withdraw your consent at any time, without affecting earlier use;
- not be subject to a decision based only on automated processing that significantly affects you, and ask for a person to review it; and
- complain to a data protection supervisory authority, such as the one where you live or work.

You can export your account and organization data, including your acceptance records, and delete your account in the dashboard settings. For anything else, email <support@snapflow.io>. We may need to confirm your identity first, for example by asking you to send the request from your account email. We answer within one month, or tell you if we need up to two more months. Some data must be kept even after a deletion request, such as records that tax, sanctions or consumer law requires us to keep, and blockchain records that cannot be changed.

## International Data Transfers {#international-transfers}

We operate the Services from the United States. Our object storage is in the EU, and our service providers process data in the countries listed on the [sub-processor page](/subprocessors). Hosts operate machines worldwide, and a Workload is processed in the country of the machine it runs on. Where data protection law requires it, we use safeguards such as the European Commission's Standard Contractual Clauses or the providers' certification under the EU-US Data Privacy Framework.

## US State Privacy Notice {#us-state-privacy}

This section gives residents of California and other US states with privacy laws the information those laws require.

- **Categories we collect:** identifiers (name, email, IP address, account and wallet IDs); customer records (billing name, address, tax ID); commercial information (usage, receipts, payments); internet activity (logs, audit logs, and analytics with consent); approximate geolocation (region and city level, not precise geolocation); professional information you choose to give; and sensitive personal information: account sign-in credentials and, for Hosts who must give a tax form, a taxpayer identification number. We use sensitive personal information only to provide and secure the Services and to comply with the law.
- **Sources:** you, your devices, your organization, sign-in and git providers, abuse reporters, public sources, the EU VIES service and the UK tax authority (HMRC), as described above.
- **Purposes:** those listed in "How We Use Data and Our Legal Bases".
- **Disclosure:** to the recipients listed in "Who We Share Data With", for business purposes. We do not sell or share personal information for cross-context behavioral advertising, and we have no actual knowledge of selling or sharing information of anyone under 16.
- **Retention:** as listed in "Data Retention".
- **Your rights:** to know, access, correct and delete your personal information, and to opt out of sale or sharing (which we do not do). We will not discriminate against you for using these rights. You can use an authorized agent, who must show that you authorized them; we may still ask you to confirm your identity. We confirm requests within 10 business days and answer within 45 days.
- **Do Not Track and Global Privacy Control:** see "Cookies and Similar Technologies". No third party collects personal information about your activity across other websites through the Services.

## Age Requirement {#age-requirement}

The Services are only for people who are at least 18 years old. We do not knowingly collect personal data from anyone under 18. If you believe someone under 18 has given us data, contact us and we will delete it.

## Changes to This Privacy Policy {#changes-to-policy}

We may update this Policy. We post the new version on this page with its effective date, and we tell you by email before any material change takes effect. Earlier versions are kept in the [version history](https://github.com/snapflowio/snapflow/commits/main/libs/legal/documents/privacy.md).

## Contact Us {#contact-us}

Questions about this Policy or our privacy practices: <support@snapflow.io>. Postal address: {{entity.address}}.
