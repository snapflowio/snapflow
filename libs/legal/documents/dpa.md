---
title: Data Processing Addendum
description: How Snapflow processes personal data in customer workloads on the customer's behalf.
version: "2026-12-21"
effectiveAt: "2026-12-21"
summary:
  - The customer is the controller of personal data in its Workloads and Snapflow is its processor or service provider.
  - Snapflow may use the sub-processors on its public list, including Hosts as a category, and announces new ones {{policy.subprocessorNoticeDays}} days ahead.
  - The EU Standard Contractual Clauses, the UK Addendum and the Swiss amendments are included for transfers.
  - This addendum is part of the Terms of Service, so accepting the Terms accepts it.
requiresAcceptance: false
---

This Data Processing Addendum ("DPA") is part of the [Terms of Service](/terms) between {{entity.name}} ("Snapflow") and the customer ("Customer"). Accepting the Terms accepts this DPA, and no separate signature is needed. Terms with capital letters that are not defined here have the meaning given in the Terms of Service.

## 1. Scope and Roles {#scope}

This DPA applies when Snapflow processes personal data contained in Customer Data ("Customer Personal Data") to provide the Services. The Customer is the controller of Customer Personal Data, or a processor acting for its own customers. Snapflow is the Customer's processor, or sub-processor where the Customer is itself a processor. Annex 1 describes the processing.

"Data Protection Law" means every law on the protection of personal data that applies to the processing, including the EU General Data Protection Regulation ("GDPR"), the UK GDPR and Data Protection Act 2018, the Swiss Federal Act on Data Protection ("FADP"), and US state privacy laws such as the California Consumer Privacy Act ("CCPA").

Snapflow's processing of personal data for its own purposes, such as accounts, billing, security and sanctions screening, is covered by the [Privacy Policy](/privacy), not by this DPA.

## 2. Instructions {#instructions}

Snapflow processes Customer Personal Data only on the Customer's documented instructions. The Terms, this DPA, and the Customer's configuration and use of the Services are the Customer's complete instructions. Snapflow may also process Customer Personal Data where the law requires, and then tells the Customer first unless the law forbids it. Snapflow tells the Customer if it believes an instruction breaks Data Protection Law.

## 3. US Service Provider Terms {#service-provider}

Where the CCPA or a similar US state law applies, Snapflow is a service provider or processor and will not:

- sell or share Customer Personal Data;
- keep, use or disclose it for any purpose other than providing the Services, or outside its direct business relationship with the Customer;
- combine it with personal data Snapflow receives from other sources, except as the law allows.

Snapflow will comply with the obligations that apply to it under those laws, give the same level of protection they require, and tell the Customer if it can no longer meet them. The Customer may then take reasonable steps to stop and fix unauthorized use.

## 4. Confidentiality {#confidentiality}

Snapflow makes sure that its staff and contractors who can access Customer Personal Data are bound by a duty of confidentiality. Hosts are bound by the confidentiality duties in section 4 of the [Host Terms](/host-terms).

## 5. Security {#security}

Snapflow maintains the technical and organizational measures in Annex 2. The Customer is responsible for the security of its own Workloads, code and configuration, and for deciding whether the measures fit its data. Snapflow may update the measures, as long as it does not lower the overall level of protection.

## 6. Sub-processors {#subprocessors}

The Customer gives Snapflow general authorization to use sub-processors. The current list is on the [sub-processor page](/subprocessors). It includes Hosts as a category: Workloads run on machines operated by Hosts, who are bound by the Host Terms to the same data protection duties as this DPA.

Snapflow publishes a new sub-processor on that page at least {{policy.subprocessorNoticeDays}} days before it starts processing Customer Personal Data, and emails the owners of the Customer's organization. The Customer may object by email to <{{entity.email}}> within {{policy.subprocessorObjectionDays}} days of the notice, on reasonable data protection grounds. If Snapflow cannot resolve the objection, the Customer may end the affected Services without penalty before the change takes effect.

Snapflow imposes data protection terms on each sub-processor that are no less protective than this DPA, and is liable to the Customer for each sub-processor's performance as Data Protection Law requires.

## 7. Where Data Is Processed {#location}

A Workload is processed in the country of the machine it runs on. The machine list shows each machine's country, and the Customer can limit a project's Workloads to certain countries or to verified Hosts with the project's placement policy. Snapflow keeps a record of the machine each Workload ran on and, on request, gives the Customer a record of the countries where its Workloads ran. Snapflow's own servers are in the United States and its object storage is in the EU.

## 8. International Transfers {#transfers}

Where Customer Personal Data subject to the GDPR is transferred to a country without an adequacy decision, the Standard Contractual Clauses adopted by the European Commission in Decision 2021/914 ("SCCs") are incorporated into this DPA as follows:

- Module 2 (controller to processor) applies where the Customer is a controller, and Module 3 (processor to processor) where it is a processor. The Customer is the data exporter and Snapflow the data importer.
- Clause 7 (docking clause) applies.
- In Clause 9, option 2 (general written authorization) applies, with the notice period in section 6 of this DPA.
- The optional wording in Clause 11 does not apply.
- In Clause 13, the competent supervisory authority is the one that Clause 13 designates for the data exporter.
- In Clauses 17 and 18, the SCCs are governed by the law of Ireland, and disputes go to the courts of Ireland.
- Annex I of the SCCs is completed by Annex 1 of this DPA, Annex II by Annex 2, and Annex III by the sub-processor page.

For transfers subject to the UK GDPR, the International Data Transfer Addendum to the EU Commission Standard Contractual Clauses issued by the UK Information Commissioner ("UK Addendum") is incorporated. Its Table 1 is completed with the parties' details in Annex 1, Tables 2 and 3 with the SCC choices and annexes above, and in Table 4 either party may end the UK Addendum as its section 19 allows.

For transfers subject to the FADP, the SCCs apply with these changes: references to the GDPR mean the FADP, the competent supervisory authority is the Swiss Federal Data Protection and Information Commissioner, the term "member state" includes Switzerland so that data subjects in Switzerland can sue at their place of habitual residence, and Swiss law applies where the FADP requires.

Where Hosts in other countries process Customer Personal Data, Snapflow relies on the SCCs it has with the Customer and on the Host Terms. If the SCCs and this DPA conflict, the SCCs prevail.

## 9. Personal Data Breaches {#breaches}

Snapflow notifies the Customer without undue delay after becoming aware of a personal data breach affecting Customer Personal Data. The notice describes, as far as Snapflow knows at the time, the nature of the breach, the categories and approximate number of people and records concerned, the likely consequences, and the measures taken or proposed. Snapflow adds information as it becomes available, and takes reasonable steps to contain the breach. A notice is not an admission of fault.

## 10. Assistance {#assistance}

Taking into account the nature of the processing, Snapflow helps the Customer:

- answer requests from people exercising their rights under Data Protection Law. The Services let the Customer access, export, correct and delete Customer Data itself. Snapflow passes on any such request it receives that concerns Customer Personal Data and does not answer it unless the Customer instructs it to;
- carry out data protection impact assessments and prior consultations with supervisory authorities, by providing the information Snapflow has; and
- meet its security and breach notification duties, as sections 5 and 9 describe.

## 11. Deletion and Return {#deletion}

The Customer can export and delete Customer Data with the Services at any time. When the Terms end, the Customer has {{policy.exportWindowDays}} days to export Customer Data, after which Snapflow may delete it. Database backups containing it expire within 35 days. Snapflow may keep Customer Personal Data only where the law requires, and keeps it confidential while it does.

## 12. Audits {#audits}

Snapflow makes available the information needed to show that it meets this DPA, including answers to reasonable security questionnaires. If that is not enough, or a supervisory authority requires it, the Customer or an independent auditor it appoints may audit Snapflow's processing of Customer Personal Data, at the Customer's cost, with at least 30 days' notice, during business hours, no more than once a year except after a personal data breach, and under a confidentiality agreement. Audits do not extend to Hosts' premises; Snapflow enforces the Host Terms instead.

## 13. Liability and Order of Precedence {#liability}

Each party's liability under this DPA is subject to the limits in the Terms of Service, except where Data Protection Law or the SCCs do not allow a limit. If this DPA and the Terms conflict, this DPA prevails for the processing of Customer Personal Data. If the SCCs and this DPA conflict, the SCCs prevail.

## 14. Changes {#changes}

Snapflow may update this DPA under the change process in section 11.1 of the Terms of Service. Earlier versions are in the [version history](https://github.com/snapflowio/snapflow/commits/main/libs/legal/documents/dpa.md).

## Annex 1: Details of the Processing {#annex-1}

- **Data exporter:** the Customer, as identified in its account. Role: controller or processor.
- **Data importer:** {{entity.name}}, {{entity.address}}, <{{entity.email}}>. Role: processor or sub-processor.
- **People whose data is processed:** whoever the Customer's Workloads hold data about, for example the Customer's own users, customers, employees and contractors.
- **Categories of personal data:** any personal data the Customer puts into Customer Data, such as names, contact details, account data, content and usage data of the Customer's own services.
- **Sensitive data:** the Terms do not allow health, payment card, biometric or export-controlled data without Snapflow's written agreement. Any other sensitive data is protected by the measures in Annex 2.
- **Frequency of transfer:** continuous, for as long as the Customer uses the Services.
- **Nature of the processing:** hosting, running, storing, backing up, transmitting and deleting Customer Data, as the Customer configures.
- **Purpose:** to provide the Services under the Terms of Service.
- **Duration:** the term of the Terms of Service, plus the export period and backup expiry in section 11.
- **Sub-processors:** as listed on the [sub-processor page](/subprocessors), for the same nature and duration of processing.

## Annex 2: Technical and Organizational Measures {#annex-2}

- **Workload isolation:** every Workload runs in its own hardware-isolated microVM or, only where the Customer allows container isolation or chooses a machine that uses it, in its own gVisor sandbox on the machine's Linux kernel, which is weaker isolation. Both have resource limits and per-Workload network controls. Each Workload is isolated from other Workloads and from the Host's systems.
- **Encryption:** data is encrypted in transit between Snapflow, machines and users. Environment variables, secrets and credentials are stored with envelope encryption. Each volume backup is encrypted with its own data key, which is itself encrypted. Database backups are encrypted.
- **Access control:** staff access to a customer organization needs a support access grant from an owner of that organization, or, in an emergency, the approval of a second staff member, and every session is recorded in the organization's audit log. Accounts are protected with passkeys and two-factor authentication. Secrets for Snapflow's own systems are kept in a dedicated secrets store (OpenBao).
- **Logging and monitoring:** audit logs of actions in each organization, API logs, and monitoring of Snapflow's systems.
- **Abuse and integrity checks:** network abuse detection on Workloads, benchmarks and spot checks of machines, signed usage records, and hardware identity checks.
- **Hosts:** Hosts are bound by section 4 of the [Host Terms](/host-terms) to process Guest Data only to run the Workload, keep it confidential, keep system logs with Guest Data no longer than 24 hours, let the Snapflow software delete it at teardown, and report incidents within 24 hours. Disks on a Host's machine are not encrypted against the Host, and a determined Host with physical access can read them. The Customer can limit Workloads to verified Hosts or to certain countries.
- **Deletion:** data on a machine is deleted when a Workload ends or moves, and data retention follows the periods in the [Privacy Policy](/privacy).
- **Resilience:** database backups are taken daily and kept for 30 days, with a locked copy for up to 35 days.
