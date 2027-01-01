---
title: Terms of Service
description: Terms governing access to and use of the Snapflow platform.
version: "2026-11-25"
effectiveAt: "2026-12-24"
summary:
  - Snapflow sells you compute and buys the capacity from independent hosts. Your contract and payments are with Snapflow only.
  - You fund usage in advance with USDC in an escrow on Base. We list exactly what Snapflow can and cannot do with your balance.
  - Withdrawals take at least {{escrow.minWithdrawalDelayHours}} hours, never more than {{escrow.maxWithdrawalDelayDays}} days.
  - Your remedy for a service failure is a credit or a refund of the affected fees, and liability is capped at the greater of USD {{policy.liabilityCapUsd}} or {{policy.liabilityFeeMonths}} month of fees. Your escrow balance is never capped.
  - US customers and all businesses resolve disputes by individual arbitration and can opt out within {{policy.arbitrationOptOutDays}} days. Consumers in the EU, EEA, UK and Switzerland keep their home-country law and courts.
  - The acceptable use rules cover proxies, scanning, ban evasion, reselling raw compute and restricted data.
requiresAcceptance: true
---

These Terms of Service ("Terms") are a contract between {{entity.name}} ("Snapflow", "we" or "us") and the person or organization that creates an account or uses the Services ("Customer" or "you"). They also include the [Data Processing Addendum](/dpa) and, for consumers in the EU, the EEA, the UK and Switzerland, the [consumer information and withdrawal form](/consumer-information). You must be at least 18 years old to use the Services.

If you use the Services for a company or other organization, you confirm that you may accept these Terms for it, and "you" means that organization. Using a work email address does not on its own make you a business. You act as a business when you tell us so, for example when you choose a customer type before you first add funds.

You accept these Terms by ticking the box in the dashboard. Please read them first. Section 10 explains how disputes are resolved: for US customers and all business customers, by individual arbitration instead of in court, unless you opt out.

## Who You Contract With {#who-you-contract-with}

Snapflow is {{entity.name}}, a {{entity.form}} organized in {{entity.state}}, {{entity.address}}. Email: <{{entity.email}}>. The [legal notice](/legal) lists all of our contact details.

## 1. Definitions {#definitions}

- **"Balance"** means the USDC you have deposited into the Escrow that has not been spent or withdrawn.
- **"Customer Data"** means the code, files, images, environment variables, secrets, Volume contents, backups, logs and other data that you or your Users put into the Services.
- **"Documentation"** means Snapflow's user guides and other documentation for the Services.
- **"Escrow"** means the Snapflow escrow smart contract on the Base blockchain that holds your Balance and from which Snapflow is paid for your usage.
- **"Fees"** means the prices you pay Snapflow for the Services, including compute, disk and storage charges.
- **"Host"** means an independent person or company that operates a machine on which Snapflow runs Workloads. Hosts supply capacity to Snapflow. They are not parties to these Terms and are never the seller.
- **"Platform"** means the Snapflow platform for deploying applications, databases, compose stacks and Sandboxes, and its infrastructure.
- **"Sandbox"** means an isolated environment that runs a container image inside a hardware-isolated microVM or, only where you allow container isolation or choose a machine that uses it, inside a gVisor sandbox on the machine's Linux kernel.
- **"Services"** means everything Snapflow provides to you under these Terms, including the Platform, Workloads, Volumes and related features.
- **"Users"** means the people you allow to access the Services under your account or organization.
- **"Volume"** means persistent storage attached to a Workload that is kept independently of the Workload's lifecycle.
- **"Workload"** means any application, database, compose stack, Sandbox, build or other job that you run through the Platform.

## 2. The Services {#the-services}

### 2.1 Access {#grant-of-access}

Snapflow gives you a limited, non-exclusive, non-transferable right to use the Services under these Terms. Paid Services need a sufficient Balance, as described in section 4.

### 2.2 Ownership and Open Source {#ownership}

Snapflow and its licensors own the Platform, the Services and the Documentation. Snapflow's code is open source. The main repository at [github.com/snapflowio/snapflow](https://github.com/snapflowio/snapflow) is licensed under the GNU Affero General Public License v3.0 (AGPL-3.0), and the microVM library inside it is licensed under the Apache License 2.0. Those licences give you rights in the code that these Terms do not limit. These Terms cover your use of the Services that Snapflow operates.

### 2.3 Restrictions {#restrictions}

You must not, and must not let anyone else:

- reverse engineer, decompile or copy the Services, except as the open source licence of the relevant component allows;
- resell raw compute or access to the Platform as a standalone product without our written agreement. You may use the Services to run your own products for your own users;
- remove proprietary notices from the Services;
- damage, overload or impair the Services, or interfere with anyone else's use of them;
- try to gain unauthorized access to the Services or to related systems or networks; or
- use the Services for any illegal purpose.

### 2.4 Acceptable Use {#acceptable-use}

You are responsible for all activity under your account. You must not use the Services to:

- break any law, including copyright, trademark, privacy, consumer protection and export control laws;
- upload, store or share child sexual abuse material. We remove it, keep the evidence as the law requires, and report it to the National Center for Missing & Exploited Children (NCMEC) through its CyberTipline;
- distribute malware. Malware research is allowed only inside a Sandbox with all outbound network traffic blocked, and never against systems of others;
- attack other systems, including denial of service attacks, brute force attempts and similar activity;
- scan networks or ports of systems you do not own, unless you have the owner's written permission;
- sell or share a machine's bandwidth or IP address, including residential proxy apps, VPN exit nodes, open proxies and bandwidth sharing apps;
- send bulk or unsolicited email;
- mine cryptocurrency, or farm or plot for storage-proof coins;
- create several accounts to avoid a ban, quota, budget or free limit, or otherwise evade usage or billing limits;
- run Workloads that keep failing while they consume resources;
- process health data, payment card data, biometric data, data controlled for export beyond EAR99, or any ITAR data, unless Snapflow agrees in writing;
- use any AI practice that Article 5 of the EU AI Act prohibits;
- get around security, authentication, quotas or rate limits; or
- access the Services other than through our public interfaces.

### 2.5 Enforcement and Content Moderation {#content-moderation}

Snapflow acts on illegal content and on breaches of these Terms. Anyone can report content or activity through the abuse form on our website or at <abuse@snapflow.io>. We also run automated checks for network abuse, such as attacks, spam, scanning, proxying and mining.

Depending on how serious and how certain a problem is, we may warn you, limit a Workload's network traffic, block its outbound traffic, pause or stop Workloads, remove or restrict access to content, or suspend or close an account or organization. Automated checks can, on their own, limit network traffic, stop Workloads, and stop access to content that a recognized security service lists as phishing or malware. If they stop Workloads of the same organization for abuse repeatedly, they can suspend that organization for up to 7 days. Connections to known mining pools and outbound email are always blocked. Any longer suspension, and closing an account or organization, is decided or confirmed by a person, except where the law requires an immediate action, as with sanctions (section 4.12).

When we restrict your content, Workloads, account or payments, we send you a statement of reasons that says what we did, the facts and the legal or contractual ground we relied on, whether automated means were used, and how to appeal. You can appeal from the case page that the notice links to, whether a report or an automated check opened the case. A person who was not involved in the original decision reviews the appeal. You may also use any out-of-court dispute settlement body or court available to you.

### 2.6 Repeat Infringers {#repeat-infringers}

We end the accounts of repeat copyright infringers in appropriate circumstances. An account with three upheld copyright notices within 12 months is suspended and its contract is ended under section 5.3, unless a counter-notice succeeded or an appeal was granted.

### 2.7 Beta Features {#beta-features}

Features marked beta or preview are provided as they are, may change or stop at any time, and are not covered by any commitment in these Terms beyond the limits in section 7.

## 3. Customer Data {#customer-data}

### 3.1 Your Data {#customer-ownership}

You keep all rights in Customer Data. You are responsible for its accuracy and legality, and for having the right to use it with the Services.

### 3.2 How We Process It {#authorization}

You allow Snapflow to store, copy, transmit and otherwise process Customer Data only to provide the Services to you, to prevent or address security issues, abuse and support requests, at your direction, and as the law requires. For personal data in Customer Data, Snapflow is your processor or service provider under the [Data Processing Addendum](/dpa), which forms part of these Terms.

### 3.3 Security {#data-security}

Snapflow uses reasonable measures to protect the Services and Customer Data. Workloads run in hardware-isolated virtual machines or, only where you allow container isolation or choose a machine that uses it, in gVisor sandboxes that share the machine's Linux kernel, which is weaker isolation. Both have resource limits and network controls. No security boundary is absolute: isolation relies on the hypervisor or gVisor, the host operating system and the hardware. You are responsible for any extra controls your threat model needs.

### 3.4 Hosts' Machines {#third-party-hosts}

Workloads, their runtime state and attached Volumes run on machines operated by Hosts, who are independent third parties. Snapflow isolates each Workload from the Host's systems and from other Workloads, and Hosts must not access Customer Data. Still, a Host with physical access to a machine can technically read the data on it. Do not run Workloads that need confidentiality from the machine's operator. You can limit where your Workloads run with a project's placement policy, for example to certain countries or to verified Hosts.

### 3.5 Your Backups {#backups}

You are responsible for keeping your own backups of Customer Data. Volume backups are a feature of the Services, not a guarantee that data can always be restored.

## 4. Fees and Payment {#fees-and-payment}

### 4.1 Snapflow Is the Seller {#billing-model}

Snapflow sells you compute and the related services under these Terms, at the prices Snapflow sets. Snapflow buys capacity from independent Hosts to supply it. Your contract and your payments are with Snapflow only. Hosts are not parties to it and are never the seller. The dashboard shows the display name of the Host that operates a machine so that you can choose machines, but the Host supplies that machine to Snapflow, not to you.

You pay in advance by depositing USDC into the Escrow, with a minimum deposit of USD {{pricing.minimumDepositUsd}}. Usage is charged per second against your Balance. Prices are in US dollars and settled in USDC at one USDC per US dollar. Your Balance never goes negative. A Workload starts only if your Balance covers its expected usage, and compute stops when the Balance is nearly used up.

### 4.2 Prices and Metering {#prices-and-metering}

Snapflow shows one hourly price for each machine and Workload size before you start it. The following are charged:

- **Compute:** per second while a Workload is running, with a minimum of 10 seconds per start.
- **Disk on a Host:** per GiB of provisioned disk per month, prorated per second, while the Workload's disk is kept on the Host, whether it is running or stopped.
- **Snapflow storage:** per GiB of compressed stored data per month, prorated per second, at {{pricing.storagePricePerGibMonth}} per GiB per month, for archived Sandboxes, snapshots, templates and Volume backups. The first {{pricing.storageFreeGib}} GiB per organization are free.

Interruptible Workloads cost less and may be stopped or moved at any time. Network traffic is included and is not billed, within the rate and volume limits in the Documentation.

Snapflow does not charge for any time after a machine's last healthy report, and does not charge a session at all if its machine becomes unhealthy within {{billing.earlyFailureMinutes}} minutes of the start. Workloads in an error or destroyed state do not accrue charges.

Your Workloads run only on machines of other Hosts, never on machines your own organization enrolled. Snapflow storage is charged to all customers.

### 4.3 Quotas, Budgets and API Keys {#quotas-and-limits}

Snapflow may enforce operational quotas, such as concurrent capacity, per-Workload resource limits, storage limits and network limits. Each new organization starts with a monthly budget that blocks new Workloads once it is reached. You can change it in the dashboard. You can also set budgets on API keys: a key that reaches its budget cannot start new Workloads, and its running Workloads are stopped.

You are responsible for everything done with your account and your API keys, including by scripts, tools and AI agents you allow to use them. Budgets and key limits are your controls.

### 4.4 Stopped Workloads and Running Out of Funds {#sandbox-lifecycle}

A stopped Workload keeps its disk on the Host and is charged only for that disk. A stopped Sandbox is archived to Snapflow storage after 7 days (or another period from 0 to 30 days that your organization sets), or earlier if its Host goes offline for more than one hour or withdraws the machine. Sandboxes have no maximum lifetime.

If your Balance runs out, this happens in order, and we email you at each step:

1. We warn you before the Balance runs out.
2. Compute stops.
3. Disks on Hosts are kept for 7 days, then released.
4. Data in Snapflow storage is kept for 30 days. After that, the oldest data is deleted until only the newest {{pricing.storageFreeGib}} GiB remain.

Adding funds before a step stops the next one.

### 4.5 Deposits, Automatic Top-Up and Withdrawals {#deposits-and-withdrawals}

You may turn on automatic top-up by approving a USDC allowance and setting a top-up amount, a threshold and a minimum interval. Snapflow may then move that amount from your wallet into your own Balance, only while the Balance is below the threshold and at most once per interval, until you turn it off.

You can withdraw your unspent Balance at any time. A withdrawal request takes the amount out of your spendable Balance at once. It is paid to your own address after the withdrawal delay shown before you confirm, currently at least {{escrow.minWithdrawalDelayHours}} hours and never more than {{escrow.maxWithdrawalDelayDays}} days. During the delay, amounts already owed for usage may still be charged. If Snapflow uses the emergency freeze in section 4.6, the frozen time is added to the delay.

You pay the network fees and any relay fee shown before you confirm a deposit, top-up or withdrawal.

### 4.6 What Snapflow Can and Cannot Do With Your Balance {#escrow-powers}

Your Balance is held by the Escrow smart contract, not by Snapflow. The contract lets Snapflow do only these things:

- charge your Balance for metered usage, within the hourly cap you granted to Snapflow's signer and within the hourly limits in the contract;
- move your chosen top-up amount from your wallet into your Balance, within the allowance you approved (section 4.5);
- suspend your account once, for suspected fraud or unauthorized use, for a fixed {{escrow.fraudSuspensionDays}} days. The suspension ends by itself, cannot be extended or repeated, and Snapflow may lift it early. While it lasts, nobody can deposit, withdraw or charge your Balance;
- refuse new deposits to your account, for example for sanctions. This also ends Snapflow's power to charge your Balance, and does not stop your withdrawals;
- freeze all charging across the Escrow in an emergency for at most {{escrow.maxClaimsFreezeDays}} days, at most once every {{escrow.claimsFreezeCooldownDays}} days. The frozen time is added to withdrawal delays; and
- pause new deposits and new signer grants across the Escrow. This does not stop withdrawals.

Snapflow cannot:

- send your Balance anywhere except to its own revenue balance for usage;
- charge more than the usage records and the caps allow;
- stop you from withdrawing your Balance to your own address, other than through the suspension and emergency freeze above; or
- recover lost keys or passkeys for you.

### 4.7 Charges, Refunds and Credits {#payment-terms}

Charges for usage you already consumed are final, except that we correct confirmed metering errors and you keep the rights the law gives consumers. Your unused Balance is always yours and you can withdraw it at any time. When your account closes, we help you withdraw it. A consumer who withdraws from the contract under the [consumer information](/consumer-information) gets the unused Balance back and pays only for usage up to the withdrawal.

Your account can be deleted only once no Balance or other money is left in it. You can ask the dashboard to withdraw everything and delete your account: it records the wallet you name and deletes the account once your withdrawal is done. If only a small amount is left, the dashboard shows the exact amount and lets you give it up and delete at once. You give up an amount only by confirming it, and we keep a record of that. Goodwill credits that Snapflow grants as a courtesy end when your account is deleted. Credits from a refund or a corrected metering error are money we owe you, and your account stays open until we have paid them.

Refunds and credits are paid in USDC to your organization's team wallet. Snapflow recovers what it can from the Host responsible.

### 4.8 Records and Metering Disputes {#rounding-and-records}

Usage is calculated per second and converted to USDC amounts. Your ledger in the dashboard is the record of metered usage. If you think a charge is wrong, tell us at <support@snapflow.io> within {{policy.meteringDisputeDays}} days of the receipt that shows it. We keep the detailed usage evidence for 90 days, so disputes raised later may not be checkable.

### 4.9 Taxes {#taxes}

Prices do not include taxes. Where Snapflow must charge value added tax, goods and services tax or a similar tax, it adds the tax to the charge and shows it on your receipt. Business customers who give a valid VAT number in the EU or the UK are charged under the reverse charge where it applies. You pay any other taxes on your use of the Services, except taxes on Snapflow's income.

### 4.10 Price Changes {#price-changes}

Snapflow may change its prices, rates and quotas. A price increase applies to a running Workload only after we email you and 30 days pass. A stopped Workload uses the new price at its next start. You may set a maximum price for a Workload: if the price rises above it, the Workload is stopped and keeps its disk.

### 4.11 Blockchain Risks {#blockchain-risks}

Paying with USDC on a public blockchain has risks that Snapflow does not control:

- transfers on the Base blockchain are public and permanent. Snapflow cannot reverse a transfer, including one sent to a wrong address;
- USDC is issued by Circle. Circle can block addresses, including the Escrow, and USDC may lose its link to the US dollar;
- the Base network or its sequencer may stop or slow down, delaying deposits, charges and withdrawals;
- smart contracts may have bugs, even after testing;
- if you lose the passkeys or keys that control your wallet, nobody can recover your funds; and
- network fees can change.

### 4.12 Sanctions and Export {#sanctions}

You must not use Snapflow if you, or anyone who owns or controls you, is named on a US, UN, EU or UK sanctions list, or is in a place listed at [snapflow.io/legal/sanctions](/legal/sanctions). If you are a business, you confirm that no person or entity on a sanctions list owns 50% or more of you or controls you.

We check names, wallet addresses and locations when you sign up, when you pay and from time to time after that. If we find a likely match, we stop the Services at once, refuse new payments and stop charging your Balance. If a match is uncertain, we may refuse new payments and new Workloads while we check. If the match is wrong, tell us and we will review it within one business day.

Snapflow has no power to move or hold your Balance in the Escrow for sanctions, but the law may stop us from helping you withdraw it, and Circle, the issuer of USDC, may block it. We report to the authorities as the law requires. Money Snapflow owes you, such as a refund, is held as the law requires and paid when the law allows.

GPU machines are not available to customers in China, Hong Kong or Macau.

## 5. Term, Suspension and Termination {#term-and-termination}

### 5.1 Term {#term}

These Terms apply from when you accept them until the contract ends under this section.

### 5.2 Ending by You {#termination-by-you}

You may end the contract at any time by deleting your account or with the cancellation function on our [cancellation page](/cancel). Consumers in the EU, the EEA, the UK and Switzerland may also withdraw within {{consumer.withdrawalPeriodDays}} days, as the [consumer information](/consumer-information) explains.

### 5.3 Ending or Suspension by Snapflow {#termination-for-cause}

Snapflow may end the contract:

- for any reason, with {{policy.convenienceTerminationNoticeDays}} days' notice; or
- for your breach of these Terms, with {{policy.breachCureDays}} days' notice, if you have not fixed the breach by then.

Snapflow may suspend the Services at once, without ending the contract, for a security risk, sanctions, a legal order, or an emergency under section 2.5. We send a statement of reasons and you can appeal.

### 5.4 After the Contract Ends {#effect-of-termination}

When the contract ends, you have {{policy.exportWindowDays}} days to export your Customer Data, unless it ended because of illegal content or a legal order. After that, Snapflow may delete Customer Data, Volumes and Workloads. Database backups that contain it expire within 35 days. Your unused Balance stays yours and you can withdraw it at any time, including after the contract ends. Fees for usage before the end remain payable.

### 5.5 Switching and Exit {#switching-and-exit}

You may end the contract at any time, and in any case on no more than two months' notice, to switch to another provider or to your own infrastructure. After you ask to switch, Snapflow keeps Customer Data available for export for at least {{policy.exportWindowDays}} days, through the data export and the standard interfaces and formats described in the Documentation. Snapflow does not charge switching or data egress fees. Usage during that period is billed as usual.

## 6. Warranties and Disclaimers {#warranties}

### 6.1 Mutual Warranties {#mutual-warranties}

Each party confirms that it has the power to enter into these Terms and that they bind it.

### 6.2 Disclaimer {#disclaimer}

Snapflow does not offer a service level agreement. Not charging for time after a machine's last healthy report, and for sessions that fail within {{billing.earlyFailureMinutes}} minutes, is the remedy for a Host's downtime. Snapflow gives no warranty about any single machine's uptime, hardware, performance or location. The Services are not designed for high-risk uses such as medical devices, life support or critical infrastructure, where a failure could cause death, injury or serious damage.

**Except as these Terms say otherwise, the Services are provided "as is" and "as available". To the extent the law allows, Snapflow gives no other warranties, express or implied, including warranties of merchantability, fitness for a particular purpose and non-infringement, and does not warrant that the Services will be uninterrupted, error-free or completely secure.** Consumers in the EU, the EEA, the UK and Switzerland keep their statutory rights for services that do not conform to the contract.

## 7. Liability {#limitation-of-liability}

### 7.1 Your Remedy {#sole-remedy}

If the Services fail, your sole remedy is a credit or a refund of the Fees charged for the affected time. Snapflow funds credits and refunds first from the responsible Host's earnings, then from its own fee.

### 7.2 Exclusions {#exclusions}

**Snapflow is not liable for indirect or consequential loss, lost profits or revenue, lost data, or the conduct of Hosts.** You keep your own backups (section 3.5).

### 7.3 Cap {#liability-cap}

**Snapflow's total liability for all claims under or related to these Terms is limited to the greater of USD {{policy.liabilityCapUsd}} or the Fees you paid Snapflow in the {{policy.liabilityFeeMonths}} month before the event that caused the claim.** For free use, such as free storage, this means at most USD {{policy.liabilityCapUsd}}. The cap covers Snapflow and Hosts together.

### 7.4 What Is Never Capped {#not-capped}

The cap and exclusions never limit your ownership of your Balance or your right to withdraw it. They also do not limit your duty to pay for usage, your indemnity in section 8, or your duties under section 2.4.

### 7.5 Who Is Liable {#who-is-liable}

Claims run only against {{entity.name}}, never against its members, managers or staff personally.

### 7.6 Hosts {#hosts-protected}

Your remedies for any Workload run only against Snapflow. You waive direct claims against Hosts for Workloads Snapflow ran on their machines. Hosts may rely on sections 6 and 7 as if they were parties to them.

### 7.7 Where the Law Says Otherwise {#consumer-carve-outs}

Sections 7.1 to 7.6 do not limit liability for fraud or intent, gross negligence, or death or personal injury caused by negligence, or any other liability the law does not allow a contract to limit. For consumers in the EU, the EEA, the UK and Switzerland, Snapflow is also liable under the statutory rules for breach of obligations essential to the contract, limited to the damage typical and foreseeable when the contract was made, and those consumers keep any claim against a Host that the law does not let them waive.

## 8. Indemnification {#indemnification}

You will defend and indemnify Snapflow against claims by third parties, and the related losses and reasonable legal costs, that arise from your Customer Data, your Workloads, your breach of these Terms, or your violation of anyone's rights. This includes claims by Hosts and by Hosts' internet providers caused by your Workloads. Snapflow will tell you promptly about a claim, may join the defence with its own lawyers, and you will not settle a claim in a way that admits fault by Snapflow without its consent. For consumers in the EU, the EEA, the UK and Switzerland, this section applies only where you are at fault.

## 9. Confidentiality {#confidentiality}

Each party will keep the other's confidential information confidential and use it only to perform these Terms. This does not apply to information that is public through no breach of these Terms, that the receiving party got lawfully from someone else without a duty of confidence, or that it developed independently.

## 10. Governing Law and Disputes {#general}

### 10.1 Which Rules Apply to You {#dispute-tracks}

These Terms have two sets of dispute rules:

- **Track A** applies to customers in the United States and to all business customers, wherever they are.
- **Track B** applies to consumers who live in the EU, the EEA, the UK or Switzerland.

A consumer is a person who uses the Services outside their trade, business or profession. Which track applies follows the customer type and country you give us, normally before you first add funds. If we do not know them, Track B protections apply.

### 10.2 Governing Law {#governing-law}

These Terms are governed by the laws of the State of {{entity.state}}, without regard to its conflict of law rules, and the state and federal courts there have exclusive jurisdiction, except as sections 10.4 to 10.9 provide. Track B consumers also keep the protection of the mandatory laws of the country where they live, and may bring claims in the courts there.

### 10.3 Try to Resolve It First {#informal-resolution}

Before starting arbitration or a court case, the party with the dispute sends the other a written notice describing it and the relief wanted. Notices to Snapflow go to <{{entity.email}}>. Both sides then try in good faith to resolve it for {{policy.disputeNoticeDays}} days.

### 10.4 Arbitration (Track A) {#arbitration}

If the dispute is not resolved, it is decided by individual binding arbitration under the Federal Arbitration Act, administered by National Arbitration and Mediation (NAM) under its rules in force at the time, including its rules for mass filings. Hearings may be held remotely. **You and Snapflow each give up the right to a jury trial and to bring or join a class, collective or representative action.** The arbitrator may award relief only to the individual party.

Either side may instead bring an individual claim in small claims court, and either side may go to court to protect its intellectual property or to seek an injunction against misuse of the Services.

### 10.5 Mass Claims (Track A) {#mass-claims}

If {{policy.massClaimThreshold}} or more similar claims are brought against Snapflow by the same or coordinated counsel, they are handled in batches of up to {{policy.massClaimBatchSize}} claims, with one set of fees per batch. A small number of bellwether cases are decided first, and the parties then try to resolve the rest using their results.

### 10.6 Opting Out of Arbitration (Track A) {#arbitration-opt-out}

You may opt out of arbitration by emailing <{{entity.email}}> from your account email within {{policy.arbitrationOptOutDays}} days of first accepting these Terms. Say that you opt out of arbitration. We record your opt-out, and disputes then go to the courts in section 10.2.

### 10.7 Time Limit {#time-limit}

Any claim must be brought within {{policy.claimLimitationYears}} year of when it arose, except where the law of a Track B consumer's country does not allow this limit.

### 10.8 Consumers in the EU, EEA, UK and Switzerland (Track B) {#track-b}

Sections 10.4 to 10.6 do not apply to Track B consumers. You are not bound to arbitrate and do not waive class or representative actions. You keep the mandatory consumer law of the country where you live, and may sue in its courts. Your statutory withdrawal right and your rights for services that do not conform to the contract stay intact. The European Commission's online dispute resolution platform is closed, and Snapflow does not take part in consumer arbitration boards.

### 10.9 Consumers Elsewhere {#consumers-elsewhere}

Nothing in these Terms limits rights that the law of a consumer's country does not let a contract remove.

## 11. General Terms {#general-terms}

### 11.1 Changes to These Terms {#amendments}

Snapflow may change these Terms. We tell you about material changes by email at least {{policy.changeNoticeDays}} days before they take effect, except changes the law requires or that fix a security risk, which may take effect sooner. You can read the new version on our website before then. From the date it takes effect, the dashboard asks you to accept it before you continue. If you do not agree, you may close your account and withdraw your Balance before the change takes effect. A dispute is governed by the version of these Terms in force when the dispute arose. Earlier versions are kept in the [version history](https://github.com/snapflowio/snapflow/commits/main/libs/legal/documents/terms.md).

### 11.2 Notices {#notices}

We send notices to the email address of your account. You send notices to <{{entity.email}}>.

### 11.3 Events Outside Our Control {#force-majeure}

Neither party is liable for a delay or failure caused by events outside its reasonable control, such as outages of the Base network, its sequencer or the USDC issuer, outages of Hosts' machines or internet connections, natural disasters, war, or government action. This does not excuse paying for usage already consumed.

### 11.4 Feedback {#feedback}

If you send us ideas or feedback, Snapflow may use them freely and without paying you.

### 11.5 Third-Party Templates and Images {#third-party-content}

Templates, container images and other third-party software you deploy through the Services come under their own licences. Snapflow gives no warranty for them.

### 11.6 Entire Agreement {#entire-agreement}

These Terms, with the documents they refer to, are the whole agreement between you and Snapflow about the Services and replace any earlier agreement about them.

### 11.7 Assignment {#assignment}

You may not transfer these Terms without Snapflow's written consent. Snapflow may transfer them as part of a merger, acquisition or sale of all or most of its assets, and will tell you if it does.

### 11.8 Severability and Waiver {#severability}

If a court finds part of these Terms invalid, the rest stays in force. Not enforcing a part of these Terms is not a waiver of it.

### 11.9 Survival {#survival}

Sections 3.5, 4.7, 4.8, 5.4, 6, 7, 8, 9, 10 and 11 continue after the contract ends.

## 12. Contact {#contact}

Questions about these Terms: <support@snapflow.io>. Legal notices: <{{entity.email}}>.
