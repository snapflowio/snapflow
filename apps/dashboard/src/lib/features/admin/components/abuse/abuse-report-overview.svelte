<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const NOT_YET = 'Not yet';
const YES = 'Yes';
const NO = 'No';
const DMCA_NOTICE_LABEL = 'DMCA takedown';
const ISP_NOTICE_LABEL = 'ISP complaint';
</script>

<script lang="ts">
import type { AbuseReportDetail } from '@snapflow/api-client';
import { getPublicConfig } from '#lib/api/public-config.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import AdminDetailCard from '#lib/features/admin/components/shared/admin-detail-card.svelte';
import AdminDetailRow from '#lib/features/admin/components/shared/admin-detail-row.svelte';
import { ABUSE_CASE_OWNER_LABEL } from '#lib/features/admin/lib/lists/abuse-cases-list.ts';
import {
	ABUSE_REPORT_CATEGORY_LABEL,
	ABUSE_REPORTER_TYPE_LABEL,
	COUNTER_NOTICE_STATE_LABEL,
	counterNoticeAlert,
	counterNoticeState,
	ISP_COMPLAINT_OUTCOME_LABEL,
	WITHHELD_DESCRIPTION,
	WITHHELD_LABEL,
} from '#lib/features/admin/lib/lists/abuse-reports-list.ts';
import { formatDateTime, formatOptionalDateTime } from '#lib/utils/format.ts';

interface AbuseReportOverviewProps {
	detail: AbuseReportDetail;
}

let { detail }: AbuseReportOverviewProps = $props();
const report = $derived(detail.report);
const abuseCase = $derived(detail.abuseCase);
const { legal } = getPublicConfig();
const counterNotice = $derived(counterNoticeState(report));
const alert = $derived(counterNoticeAlert(report, legal));
const restorationInfo = $derived(
	`Restored ${legal.dmcaRestoreAfterBusinessDays} business days after the complainant gets a copy and within ${legal.dmcaRestoreByBusinessDays} business days of receipt, unless the complainant files a court action first.`
);
</script>

{#snippet textBlock(text: string | null)}
	{#if text === null}
		<p class="text-(--text-muted) text-sm">{WITHHELD_DESCRIPTION}</p>
	{:else}
		<p
			class="wrap-break-word whitespace-pre-wrap text-(--text-body) text-sm leading-6"
		>
			{text}
		</p>
	{/if}
{/snippet}

{#if alert}
	<Notice tone={alert.tone} title={alert.title} info={alert.info} />
{/if}
<AdminDetailCard title="Report">
	<AdminDetailRow
		label="Category"
		value={ABUSE_REPORT_CATEGORY_LABEL[report.category]}
	/>
	<AdminDetailRow
		label="Source"
		value={ABUSE_REPORTER_TYPE_LABEL[report.reporterType]}
	/>
	<AdminDetailRow label="Restricted" value={report.restricted ? YES : NO} />
	<AdminDetailRow label="Reporter" value={report.reporterName} />
	<AdminDetailRow label="Reporter email" value={report.reporterEmail} />
</AdminDetailCard>
<AdminDetailCard title="Timeline">
	<AdminDetailRow label="Received" value={formatDateTime(report.createdAt)} />
	<AdminDetailRow label="Due" value={formatDateTime(report.dueAt)} />
	<AdminDetailRow
		label="Acknowledged"
		value={formatOptionalDateTime(report.acknowledgedAt, NOT_YET)}
	/>
	<AdminDetailRow
		label="Decided"
		value={formatOptionalDateTime(report.decidedAt, NOT_YET)}
	/>
</AdminDetailCard>
<AdminDetailCard title="Reported resources">
	{#if abuseCase}
		{const ownerLabel = $derived(ABUSE_CASE_OWNER_LABEL[abuseCase.ownerKind])}
		<AdminDetailRow
			label={ownerLabel}
			mono
			copy={abuseCase.ownerId}
			copyLabel={`Copy ${ownerLabel.toLowerCase()} ID`}
		/>
	{/if}
	<AdminDetailRow
		label="Reported workload"
		mono
		copy={report.sandboxId}
		copyLabel="Copy workload ID"
	/>
	<AdminDetailRow
		label="Organization"
		mono
		copy={report.organizationId}
		copyLabel="Copy organization ID"
	/>
	<AdminDetailRow
		label="Machine"
		mono
		copy={report.machineId}
		copyLabel="Copy machine ID"
	/>
	<AdminDetailRow
		label="Case"
		mono
		copy={report.abuseCaseId}
		copyLabel="Copy case ID"
	/>
</AdminDetailCard>
<AdminDetailCard title="Reported content">
	<AdminDetailRow
		label="URL"
		value={report.withheld ? WITHHELD_LABEL : report.url}
		mono={!report.withheld}
		copy={report.withheld ? null : report.url}
	/>
	<AdminDetailRow
		label="Hostname"
		value={report.withheld ? WITHHELD_LABEL : report.hostname}
		mono={!report.withheld}
		copy={report.withheld ? null : report.hostname}
	/>
	{#if report.decisionNote}
		<AdminDetailRow label="Decision note" value={report.decisionNote} />
	{/if}
</AdminDetailCard>
<SectionCard title="Description">
	{@render textBlock(report.description)}
</SectionCard>
{#if report.dmca}
	<AdminDetailCard title="Notice">
		<AdminDetailRow label="Type" value={DMCA_NOTICE_LABEL} />
		<AdminDetailRow
			label="Copyrighted work"
			value={report.dmca.copyrightedWork}
		/>
		<AdminDetailRow
			label="Infringing material"
			value={report.dmca.infringingMaterial}
		/>
		<AdminDetailRow label="Address" value={report.dmca.address} />
		<AdminDetailRow label="Telephone" value={report.dmca.phone} />
		<AdminDetailRow
			label="Good faith belief"
			value={report.dmca.goodFaithBelief ? YES : NO}
		/>
		<AdminDetailRow
			label="Accurate and authorized"
			value={report.dmca.accurateAndAuthorized ? YES : NO}
		/>
		<AdminDetailRow label="Signature" value={report.dmca.signature} />
	</AdminDetailCard>
{:else if report.ispComplaint}
	<AdminDetailCard title="Notice">
		<AdminDetailRow label="Type" value={ISP_NOTICE_LABEL} />
		<AdminDetailRow
			label="Outcome"
			value={report.ispOutcome
				? ISP_COMPLAINT_OUTCOME_LABEL[report.ispOutcome]
				: null}
		/>
		<AdminDetailRow
			label="Source address"
			value={report.ispComplaint.sourceAddress}
			mono
			copy={report.ispComplaint.sourceAddress}
		/>
		<AdminDetailRow
			label="Destination"
			value={report.ispComplaint.destinationPort
				? `${report.ispComplaint.destinationAddress}:${report.ispComplaint.destinationPort}`
				: report.ispComplaint.destinationAddress}
			mono
		/>
		<AdminDetailRow
			label="Protocol"
			value={report.ispComplaint.protocol.toUpperCase()}
		/>
		<AdminDetailRow
			label="Observed from"
			value={formatDateTime(report.ispComplaint.observedFrom)}
		/>
		<AdminDetailRow
			label="Observed until"
			value={formatDateTime(report.ispComplaint.observedUntil)}
		/>
	</AdminDetailCard>
{/if}
{#if report.counterNotice}
	<AdminDetailCard title="Counter-notice" info={restorationInfo}>
		<AdminDetailRow
			label="Status"
			value={COUNTER_NOTICE_STATE_LABEL[counterNotice](legal)}
		/>
		<AdminDetailRow
			label="Received"
			value={formatOptionalDateTime(report.counterNoticeReceivedAt, NOT_YET)}
		/>
		<AdminDetailRow
			label="Complainant copy sent"
			value={formatOptionalDateTime(report.counterNoticeForwardedAt, NOT_YET)}
		/>
		<AdminDetailRow
			label="Restore after"
			value={formatOptionalDateTime(report.restoreAfter, NOT_YET)}
		/>
		<AdminDetailRow
			label="Restore by"
			value={formatOptionalDateTime(report.restoreBy, NOT_YET)}
		/>
		<AdminDetailRow
			label="Court action filed"
			value={formatOptionalDateTime(report.courtActionFiledAt, NOT_YET)}
		/>
		<AdminDetailRow
			label="Restored"
			value={formatOptionalDateTime(report.restoredAt, NOT_YET)}
		/>
		<AdminDetailRow
			label="Removed material"
			value={report.counterNotice.removedMaterial}
		/>
		<AdminDetailRow label="Address" value={report.counterNotice.address} />
		<AdminDetailRow label="Telephone" value={report.counterNotice.phone} />
		<AdminDetailRow label="Signature" value={report.counterNotice.signature} />
	</AdminDetailCard>
{/if}
