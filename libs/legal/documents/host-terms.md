---
title: Host Terms
description: Terms for hosts who supply machine capacity to Snapflow.
version: "2026-12-21"
effectiveAt: "2026-12-21"
summary:
  - Snapflow is the seller of all compute. You supply capacity to Snapflow under funded orders and are paid only from what Snapflow collected for your supply.
  - Earnings are locked for at least {{payouts.earningsLockHours}} hours, then paid to your payout address automatically each day once they reach the payout minimum shown on your Earnings page. You can also withdraw released earnings sooner.
  - Snapflow may reduce locked earnings for failed or falsified supply and set off what you owe against later earnings.
  - You bear the wear, power and internet costs of your machines, and you indemnify Snapflow for claims from your provider, landlord or local authorities.
  - Liability is capped at the greater of USD {{policy.liabilityCapUsd}} or what Snapflow paid you in the last {{policy.liabilityFeeMonths}} month, and disputes go to individual arbitration unless you opt out.
requiresAcceptance: true
---

These Host Terms are a contract between {{entity.name}} ("Snapflow", "we" or "us") and the person or organization that enrolls a machine and offers its capacity to Snapflow ("Host" or "you"). They apply in addition to the [Terms of Service](/terms), which govern your account. If the two conflict, these Host Terms apply to your activity as a Host. How we handle personal data is described in the [Privacy Policy](/privacy).

You accept these Host Terms by ticking the box in the dashboard before you list a machine. You must be at least 18 years old to be a Host.

## 1. Definitions {#definitions}

- **"Machine"** means a computer you enroll with the Snapflow software so that it can run Workloads.
- **"Listing"** means a Machine whose capacity you offer to Snapflow for its customers.
- **"Workload"** means any application, database, Sandbox, build or other job that Snapflow runs on a Machine for a customer, including its code, files, volumes, environment variables, secrets and network traffic ("Guest Data").
- **"Supply rates"** means the rates you set for a Machine's capacity.
- **"Earnings"** means the USDC that Snapflow owes you for capacity you supplied, once it is posted to the payouts contract.
- **"Payouts contract"** means the Snapflow supplier payouts smart contract on the Base blockchain that holds posted Earnings until they are paid to you.

## 2. Your Relationship with Snapflow {#relationship}

You act in your trade or business when you list a Machine. You are an independent supplier, not an employee, agent, partner or joint venturer of Snapflow. You decide whether, when and at what supply rates to offer your Machines, and you provide your own hardware, electricity and internet connection at your own cost. You are responsible for having the right to run a Machine at its location and on its network, including under your internet provider's terms and any rental or building rules.

Snapflow is the seller of all compute to its customers. You supply capacity to Snapflow, not to customers, under funded orders: an order exists only while a customer has paid for the Workload it runs. Your pay is your price for capacity you actually supplied under a funded order, paid only from amounts Snapflow has collected for that supply. If a customer's payment falls short, your pay for that supply is limited to what was collected.

## 3. Your Machines {#machine-obligations}

You agree to:

- run only the unmodified Snapflow software to host Workloads, keep it updated, and not interfere with its isolation, metering, monitoring or update mechanisms;
- describe each Machine truthfully, and not misrepresent its hardware, performance, location or availability;
- not run the Snapflow software inside a virtual machine or emulator, spoof hardware or location, or route the Machine's traffic through a VPN or proxy to hide its location, unless the Documentation allows it;
- keep the Machine's operating system and firmware patched and protect it against unauthorized access;
- not enroll hardware that you do not own or are not allowed to use for this purpose; and
- not mine cryptocurrency, or farm or plot for storage-proof coins, through the Snapflow software or on capacity you offer to Snapflow.

Sustained load wears hardware. You bear the wear and any damage to your Machines, and the costs of power, cooling and internet access. Snapflow is not liable for them. We recommend, but do not require, that you put each Machine on a network segment separate from your personal devices.

Support for Windows Machines is labelled beta. Windows Machines can be listed for all customers, but their support may change faster than for Linux.

## 4. Guest Data {#guest-data}

Customers trust Snapflow with their Workloads, and Snapflow relies on Hosts to run them. When a Workload runs on your Machine, you process Guest Data on behalf of Snapflow and its customers, and you agree to:

- process Guest Data only to run the Workload through the Snapflow software, and not access, inspect, copy, modify, disclose, sell or use it for any other purpose;
- keep Guest Data confidential, and make sure anyone with access to your Machine is bound by the same duty;
- maintain appropriate technical and organizational security measures for the Machine and its surroundings;
- let the Snapflow software delete Guest Data when a Workload ends or moves, and not keep copies of disks, memory or volumes after teardown;
- not keep system logs that may contain Guest Data for more than 24 hours, unless Snapflow asks you to keep them for an incident;
- report to Snapflow at <support@snapflow.io> within 24 hours of becoming aware of any theft, loss, compromise or unauthorized access to a Machine or Guest Data;
- cooperate with Snapflow in investigating incidents and in answering requests from customers, authorities and the people the Guest Data is about; and
- pass these obligations on to anyone you allow to operate a Machine for you.

If you receive a legal request for Guest Data, tell Snapflow before responding unless the law prohibits it.

## 5. Listings, Supply Rates and Placement {#listings}

You set supply rates for each Machine: compute rates and a disk rate, and the share of your rates that interruptible Workloads pay. Snapflow sets the price it charges customers: your supply rate plus a platform fee that Snapflow sets and may change. The platform fee is added on top of your supply rate and is never taken out of it. Customers see only Snapflow's price. You see only your supply rates and what you earn.

Snapflow shows customers your Host display name (or your organization name if you have not set one), your Machine's country and region, its hardware, benchmark results, reliability score and uptime, and whether you are a verified Host. Customers never see your contact details, and you never see who the customer is. Snapflow places Workloads on Machines automatically using the customer's choices, price, fit, distance and reliability. Snapflow does not accept payment for better placement.

## 6. Earnings and Payouts {#payouts}

### 6.1 How Earnings Are Posted {#earnings-posted}

Your supply is measured by the Snapflow software's signed usage records. Nothing is earned for periods after a Machine's last healthy report, for sessions that fail within {{billing.earlyFailureMinutes}} minutes of starting, or for usage that was falsified or caused by a breach of these Host Terms. Snapflow posts Earnings to the payouts contract once it has collected the customer's payment for that supply. Posting stops while you have no payout address, while a sanctions case about you is open, or while a tax form is required and missing (section 7).

### 6.2 Locks and Automatic Payouts {#automatic-payouts}

Each posting is locked in the payouts contract for at least {{payouts.earningsLockHours}} hours. Locks are released in batches, so a posting may stay locked a few hours longer. Released Earnings are sent to your payout address automatically at least once a day when they reach the payout minimum. The Earnings page in the dashboard shows the payout minimum that applies now, and Snapflow may change it. Snapflow pays the network fee for automatic payouts. You can also ask for released Earnings sooner with Withdraw on the Earnings page, once a Machine holds at least the smaller amount shown there. Snapflow sends that withdrawal to your payout address, pays its network fee and takes no fee from the amount. Snapflow sends no payouts while a sanctions case about you is open. Apart from Snapflow's payouts, anyone can send the payouts contract's withdrawal call from any wallet at any time and pay the network fee. It pays all released Earnings of that Machine, whatever the amount, and only to your payout address.

### 6.3 Payout Address {#payout-address}

Earnings are paid only to the payout address pinned in the payouts contract. Your first payout address takes effect at once. A change takes effect only after {{payouts.payoutChangeDelayHours}} hours, and your current payout address can cancel it during that time. Payouts are recorded on a public blockchain, where they are permanent and visible to anyone.

### 6.4 Reductions and Set-Off {#set-off}

Snapflow may reduce Earnings that are still locked, and set off amounts you owe Snapflow against Earnings posted later, for:

- refunds and credits Snapflow gives customers for capacity you failed to supply, or for metering errors on your Machines;
- usage that was falsified, or that was caused by fraud or a breach of these Host Terms; and
- the cost of abuse caused by your breach of sections 3 or 4.

Snapflow does not charge fixed penalties for downtime. Reductions of locked Earnings are recorded on the blockchain with their reason, and every reduction and set-off is shown in the dashboard. Snapflow cannot take Earnings that have already been released to you.

### 6.5 Disputes About Payouts {#payout-disputes}

If you think a posting, reduction or payout is wrong, tell us at <support@snapflow.io> within {{policy.hostPayoutDisputeDays}} days of it.

### 6.6 If You Are Treated as the Seller {#payment-agent}

Snapflow buys your capacity and resells it under its own name. If a court or authority ever treats you, and not Snapflow, as the seller to a customer, you appoint Snapflow as your limited agent to receive that customer's payment for your supply, and the customer's payment to Snapflow fully settles what the customer owes you. Snapflow then pays you under this section 6.

## 7. Taxes {#taxes}

You are responsible for reporting and paying all taxes on your Earnings, including income tax, self-employment tax, and value added or sales tax, in every country where you owe them. Hosts in the EU handle their own VAT and income tax. Tax authorities generally treat USDC you receive as income at its US dollar value on the day you receive it. Keep your own records. Your payout history is in the dashboard.

Snapflow asks every Host for a tax form once your Earnings in a calendar year reach USD {{pricing.hostTaxFormRequestUsd}}. A US person signs IRS Form W-9. Any other Host signs IRS Form W-8BEN, or W-8BEN-E for a company, gets no US tax form from Snapflow, and handles its own local taxes, wherever its Machines are. Without a valid form, posting stops at the yearly reporting threshold until you provide one. Snapflow reports payments to tax authorities where the law requires. Snapflow does not give tax advice. Talk to a tax professional about your situation.

## 8. Data We Collect About Hosts and Machines {#data-about-hosts}

To place Workloads, pay you, and prevent fraud and abuse, Snapflow collects and keeps the following about you and your Machines, as the Privacy Policy describes:

- the public IP addresses each Machine reports, with when each was first and last seen, used to answer abuse complaints from internet providers;
- the approximate location of each Machine (country, region, city, and coordinates rounded to about 11 km) derived from its IP address. Customers see only the country and region;
- hashed hardware identifiers, used to recognize hardware that is enrolled again, including hardware banned under section 9;
- hardware details, benchmark results, network latency, uptime and reliability events, used to score and rank Machines;
- network connection records and other abuse signals from Workloads on your Machines;
- your tax form, if one is required; and
- your payout address, postings, reductions and payouts.

## 9. Checks, Restrictions and Appeals {#enforcement}

Snapflow runs automated checks on Machines and Workloads, including benchmarks, spot checks, hardware identity checks, reliability tracking and network abuse detection. Based on these checks, Snapflow may lower a Machine's reliability score, limit its network traffic, move Workloads away, or stop renting it out until a person reviews it. A Machine that fails a spot check or matches banned hardware is taken off the market automatically while it is reviewed. Suspending a Host account or permanently delisting a Machine is decided or confirmed by a person, except for sanctions (section 10).

Hardware removed for fraud or abuse is banned and cannot be enrolled again under any account.

When we restrict a Listing, your account or your Earnings, we tell you in writing what we did, the facts and the rule we relied on, whether automated means were involved, and how to appeal. A person who was not involved in the original decision reviews your appeal. Abuse handling is described further in the Acceptable Use Policy in our Documentation.

## 10. Sanctions {#sanctions}

You must not supply to Snapflow if you, or anyone who owns or controls you, is named on a US, UN, EU or UK sanctions list, or if your Machine is in a place listed at [snapflow.io/legal/sanctions](/legal/sanctions). You confirm that no person or entity on a sanctions list owns 50% or more of you or controls you.

If we find a match, we stop using your Machines at once, move our customers' Workloads away and delete them from your Machines. Earnings we have not yet paid, including locked Earnings, are held by Snapflow as the law requires, reported to the authorities and paid only when the law allows. Earnings already released to you stay payable to your payout address. Snapflow cannot take them back, but it stops paying them out for you, and the law or the USDC issuer may block them. If the match is wrong, tell us and we will review it within one business day.

## 11. Term, Withdrawal and Termination {#term}

You can pause or withdraw a Machine at any time in the dashboard. Withdrawing a Machine moves Workloads away as described in the Documentation, and Earnings already posted remain payable. Snapflow may end these Host Terms or delist a Machine for any reason with {{policy.convenienceTerminationNoticeDays}} days' notice, or at once for a serious breach, fraud, a legal requirement, or a risk to customers, with written reasons in each case. If you leave or are removed, released Earnings stay payable to your payout address and locked Earnings are released as normal unless they are reduced under section 6.4.

## 12. Liability {#liability}

### 12.1 Your Indemnity {#host-indemnity}

You will defend and indemnify Snapflow against claims, and the related losses and reasonable legal costs, that arise from:

- your internet provider, landlord or power company;
- the law at the location of your Machines;
- your taxes; or
- your breach of sections 3, 4 or 10.

Snapflow will tell you promptly about a claim, may join the defence with its own lawyers, and you will not settle a claim in a way that admits fault by Snapflow without its consent.

### 12.2 Snapflow's Liability to You {#snapflow-liability}

**Snapflow is not liable to you for indirect or consequential loss, lost profits or revenue, lost data, or the conduct of customers. Snapflow's total liability to you for all claims under or related to these Host Terms is limited to the greater of USD {{policy.liabilityCapUsd}} or the Earnings Snapflow paid you in the {{policy.liabilityFeeMonths}} month before the event that caused the claim.** Claims run only against {{entity.name}}, never against its members, managers or staff personally.

These limits do not apply to liability for fraud or intent, gross negligence, or death or personal injury caused by negligence, or any other liability the law does not allow a contract to limit. They also do not limit Earnings Snapflow owes you under section 6. If the law of your country treats you as a consumer despite section 2, you keep the protections that section 7.7 of the Terms of Service gives consumers in the EU, the EEA, the UK and Switzerland.

The disclaimers in section 6 of the Terms of Service apply to the Snapflow software and Services you use as a Host.

## 13. Disputes {#disputes}

Section 10 of the Terms of Service applies to disputes under these Host Terms in the same way, including the written notice and {{policy.disputeNoticeDays}}-day informal step, individual arbitration, the opt-out within {{policy.arbitrationOptOutDays}} days of first accepting these Host Terms, mass-claim batching, and the {{policy.claimLimitationYears}}-year time limit. If the law of your country treats you as a consumer, the rules for Track B consumers apply to you instead.

## 14. Changes to These Host Terms {#changes}

Snapflow tells you about changes to these Host Terms by email at least {{policy.hostChangeNoticeDays}} days before they take effect, unless the law requires a shorter period or the change fixes a security risk. If you do not agree, you can withdraw your Machines before the change takes effect. From the date it takes effect, the dashboard asks you to accept the new version before you list a Machine again.

## 15. Contact {#contact}

Questions about these Host Terms: <support@snapflow.io>. Legal notices: <{{entity.email}}>.
