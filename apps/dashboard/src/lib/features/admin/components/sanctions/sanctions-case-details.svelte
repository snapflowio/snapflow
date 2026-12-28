<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	type BlockedPropertyBatch,
	SanctionsAppealDecision,
} from '@snapflow/api-client';

const OVERDUE_SUFFIX = ' (overdue)';
const APPEAL_STATE = {
	[SanctionsAppealDecision.Upheld]: 'resolved',
	[SanctionsAppealDecision.Rejected]: 'denied',
} as const satisfies Record<SanctionsAppealDecision, string>;
const APPEAL_PENDING_STATE = 'pending_review';
const BATCH_OPEN_LABEL = 'Waiting to be executed';
const BATCH_EXECUTED_LABEL = 'Executed';
const NEVER_SCREENED = 'Not screened yet';
const NOT_SCREENED =
	'This case was not opened by screening, so there are no screened details.';
const MACHINES_INFO =
	'Confirming the case orders every machine that is not retired to erase its workloads and volumes once its evacuation has ended. Clearing the case withdraws orders that a machine has not carried out yet. Erased machines stay erased.';

function usdc(microUsd: string): string {
	return `${formatUsd(microUsd)} USDC`;
}

function batchTotal(batch: BlockedPropertyBatch): string {
	return usdc(
		(BigInt(batch.earningsMicroUsd) + BigInt(batch.unpostedMicroUsd)).toString()
	);
}
</script>

<script lang="ts">
import type { SanctionsCase } from '@snapflow/api-client';
import PanelSection from '#lib/components/detail/panel-section.svelte';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import SanctionsMatchComparison from '#lib/features/admin/components/sanctions/sanctions-match-comparison.svelte';
import { countryLabel } from '#lib/features/admin/lib/billing-country.ts';
import { organizationMachinesHref } from '#lib/features/admin/lib/lists/machines-list.ts';
import {
	BLOCKED_PROPERTY_BATCH_KIND_LABEL,
	organizationHasMachines,
	reviewOverdue,
	sanctionsMatchKey,
	showsBlockedProperty,
} from '#lib/features/admin/lib/lists/sanctions-cases-list.ts';
import {
	SANCTIONS_CASE_SIDE_LABEL,
	SANCTIONS_CASE_STATUS_LABEL,
	SANCTIONS_CASE_STRENGTH_LABEL,
	sanctionsSubjectLabel,
} from '#lib/features/admin/lib/sanctions-labels.ts';
import { SanctionsCaseBatches } from '#lib/features/admin/state/sanctions-case-batches.svelte.ts';
import {
	SANCTIONS_APPEAL_DECISION_LABEL,
	SANCTIONS_APPEAL_PENDING_LABEL,
} from '#lib/features/sanctions/lib/account-check.ts';
import { formatCount, formatDateTime } from '#lib/utils/format.ts';
import { formatUsd } from '#lib/utils/usd.ts';

interface SanctionsCaseDetailsProps {
	sanctionsCase: SanctionsCase;
	onRejectAppeal: (sanctionsCase: SanctionsCase) => void;
}

let { sanctionsCase, onRejectAppeal }: SanctionsCaseDetailsProps = $props();

const property = $derived(showsBlockedProperty(sanctionsCase));
const batches = new SanctionsCaseBatches(
	() => sanctionsCase.id,
	() => property
);
const reviewDue = $derived(
	`${formatDateTime(sanctionsCase.reviewDueAt)}${
		reviewOverdue(sanctionsCase, Date.now()) ? OVERDUE_SUFFIX : ''
	}`
);
const appeal = $derived(sanctionsCase.appeal);
const subject = $derived(sanctionsCase.subject);
const machines = $derived(sanctionsCase.machines);
</script>

{#snippet machinesAction()}
	{#if sanctionsCase.organizationId}
		<Chip
			variant="secondary"
			size="compact"
			href={organizationMachinesHref(sanctionsCase.organizationId)}
		>
			Open machines
		</Chip>
	{/if}
{/snippet}

{#snippet rejectAppealAction()}
	{#if appeal && appeal.decision === null}
		<Chip
			variant="secondary"
			size="compact"
			onclick={() => onRejectAppeal(sanctionsCase)}
		>
			Reject appeal
		</Chip>
	{/if}
{/snippet}

<div class="flex flex-col">
	<PanelSection title="Case">
		<KeyValueList framed={false}>
			<KeyValueRow label="Status">
				<ResourceStateBadge
					state={sanctionsCase.status}
					label={SANCTIONS_CASE_STATUS_LABEL[sanctionsCase.status]}
				/>
			</KeyValueRow>
			<KeyValueRow
				label="Side"
				value={SANCTIONS_CASE_SIDE_LABEL[sanctionsCase.side]}
			/>
			<KeyValueRow
				label="Strength"
				value={SANCTIONS_CASE_STRENGTH_LABEL[sanctionsCase.strength]}
			/>
			<KeyValueRow
				label="Organization"
				value={sanctionsCase.organizationName}
			/>
			<KeyValueRow
				label="Organization ID"
				value={sanctionsCase.organizationId}
				mono
				copy={sanctionsCase.organizationId}
			/>
			<KeyValueRow
				label="Opened"
				value={formatDateTime(sanctionsCase.openedAt)}
			/>
			<KeyValueRow label="Review due" value={reviewDue} />
		</KeyValueList>
	</PanelSection>
	<PanelSection title="Screened">
		{#if subject}
			<KeyValueList framed={false}>
				<KeyValueRow
					label="Names"
					value={[...new Set(subject.names)].join(', ')}
				/>
				<KeyValueRow
					label={`Reference (${sanctionsSubjectLabel(sanctionsCase.subjectType)})`}
					value={subject.reference}
					mono
					copy={subject.reference}
				/>
				{#if subject.address}
					<KeyValueRow
						label="Wallet address"
						value={subject.address}
						mono
						copy={subject.address}
					/>
				{/if}
				<KeyValueRow
					label="Countries"
					value={subject.countries.map(countryLabel).join(', ')}
				/>
				<KeyValueRow
					label="Last screened"
					value={subject.lastScreenedAt
						? formatDateTime(subject.lastScreenedAt)
						: null}
					empty={NEVER_SCREENED}
				/>
			</KeyValueList>
		{:else}
			<KeyValueList framed={false}>
				<KeyValueRow
					label={`Subject (${sanctionsSubjectLabel(sanctionsCase.subjectType)})`}
					value={sanctionsCase.subjectId}
					mono
					copy={sanctionsCase.subjectId}
				/>
			</KeyValueList>
			<FeedbackState variant="inline" message={NOT_SCREENED} />
		{/if}
	</PanelSection>
	<PanelSection title="List matches">
		{#each sanctionsCase.sources as match (sanctionsMatchKey(match))}
			<SanctionsMatchComparison {sanctionsCase} {match} />
		{:else}
			<FeedbackState variant="inline" message="No list entry; region match" />
		{/each}
	</PanelSection>
	{#if organizationHasMachines(machines)}
		<PanelSection title="Machines" info={MACHINES_INFO} action={machinesAction}>
			<KeyValueList framed={false}>
				<KeyValueRow label="Not retired" value={formatCount(machines.active)} />
				<KeyValueRow
					label="Held for evacuation"
					value={formatCount(machines.held)}
				/>
				<KeyValueRow
					label="Erase ordered"
					value={formatCount(machines.eraseOrdered)}
				/>
				<KeyValueRow label="Erased" value={formatCount(machines.erased)} />
			</KeyValueList>
		</PanelSection>
	{/if}
	<PanelSection title="Appeal" action={rejectAppealAction}>
		{#if appeal}
			<KeyValueList framed={false}>
				<KeyValueRow label="Answer">
					<ResourceStateBadge
						state={appeal.decision
							? APPEAL_STATE[appeal.decision]
							: APPEAL_PENDING_STATE}
						label={appeal.decision
							? SANCTIONS_APPEAL_DECISION_LABEL[appeal.decision]
							: SANCTIONS_APPEAL_PENDING_LABEL}
					/>
				</KeyValueRow>
				<KeyValueRow label="Sent" value={formatDateTime(appeal.submittedAt)} />
				<KeyValueRow
					label="Sent by"
					value={appeal.submittedByUserId}
					mono
					copy={appeal.submittedByUserId}
				/>
				{#if appeal.decidedAt}
					<KeyValueRow
						label="Answered"
						value={formatDateTime(appeal.decidedAt)}
					/>
					<KeyValueRow
						label="Answered by"
						value={appeal.decidedByUserId}
						mono
						copy={appeal.decidedByUserId}
					/>
				{/if}
			</KeyValueList>
			<p
				class="wrap-break-word whitespace-pre-wrap text-(--text-secondary) text-sm"
			>
				{appeal.text}
			</p>
		{:else}
			<FeedbackState variant="inline" message="No appeal sent" />
		{/if}
	</PanelSection>
	<PanelSection title="Actions taken">
		<KeyValueList framed={false}>
			<KeyValueRow
				label="Service stopped"
				value={sanctionsCase.servicesStoppedAt
					? formatDateTime(sanctionsCase.servicesStoppedAt)
					: null}
			/>
			<KeyValueRow
				label="Deposits denied"
				value={sanctionsCase.depositsDeniedTxHash}
				mono
				copy={sanctionsCase.depositsDeniedTxHash}
			/>
		</KeyValueList>
	</PanelSection>
	{#if property}
		<PanelSection
			title="Blocked property"
			info="Move blocked earnings to the Blocked Property Safe with a transfer batch. After the case is cleared, delisted or licensed, pay them back with a release batch. Record every batch the Safe executed."
		>
			<KeyValueList framed={false}>
				<KeyValueRow
					label="Blocked"
					value={usdc(sanctionsCase.blockedPropertyMicroUsd)}
				/>
				<KeyValueRow
					label="Of which not posted"
					value={usdc(sanctionsCase.blockedUnpostedMicroUsd)}
				/>
				<KeyValueRow
					label="In the Blocked Property Safe"
					value={usdc(sanctionsCase.blockedPropertyTransferredMicroUsd)}
				/>
				<KeyValueRow
					label="Released"
					value={sanctionsCase.blockedPropertyReleasedAt
						? formatDateTime(sanctionsCase.blockedPropertyReleasedAt)
						: null}
					empty="Not released"
				/>
			</KeyValueList>
			<QueryView
				query={batches.query}
				errorMessage="Couldn't load the Safe batches"
				variant="inline"
			>
				{#snippet children(found)}
					{#each found as batch (batch.id)}
						{const batchName = $derived(
							`${BLOCKED_PROPERTY_BATCH_KIND_LABEL[batch.kind]}, built ${formatDateTime(batch.builtAt)}`
						)}
						<div
							class="flex flex-col gap-2 rounded-lg border border-border p-3"
						>
							<KeyValueList framed={false}>
								<KeyValueRow
									label={BLOCKED_PROPERTY_BATCH_KIND_LABEL[batch.kind]}
									value={batchTotal(batch)}
								/>
								<KeyValueRow
									label="Built"
									value={formatDateTime(batch.builtAt)}
								/>
								<KeyValueRow
									label="Safe"
									value={batch.safeAddress}
									mono
									copy={batch.safeAddress}
								/>
								<KeyValueRow
									label="Pays to"
									value={batch.recipientAddress}
									mono
									copy={batch.recipientAddress}
								/>
								<KeyValueRow
									label={batch.executedAt
										? BATCH_EXECUTED_LABEL
										: BATCH_OPEN_LABEL}
									value={batch.executedAt
										? formatDateTime(batch.executedAt)
										: null}
								/>
								{#if batch.executedTxHash}
									<KeyValueRow
										label="Transaction"
										value={batch.executedTxHash}
										mono
										copy={batch.executedTxHash}
									/>
								{/if}
							</KeyValueList>
							<div class="flex flex-wrap items-center gap-2">
								<Chip
									variant="secondary"
									size="compact"
									aria-label={`Download file: ${batchName}`}
									onclick={() => batches.download(batch)}
								>
									Download file
								</Chip>
								{#if batch.executedAt === null}
									<Chip
										variant="primary"
										size="compact"
										aria-label={`Record executed: ${batchName}`}
										onclick={() => batches.record(batch)}
									>
										Record executed
									</Chip>
									<Chip
										variant="destructive"
										size="compact"
										aria-label={`Discard: ${batchName}`}
										onclick={() => batches.discard(batch)}
									>
										Discard
									</Chip>
								{/if}
							</div>
						</div>
					{:else}
						<FeedbackState variant="inline" message="No Safe batch built yet" />
					{/each}
				{/snippet}
			</QueryView>
		</PanelSection>
	{/if}
	{#if sanctionsCase.decidedAt}
		<PanelSection title="Decision">
			<KeyValueList framed={false}>
				<KeyValueRow
					label="Decided"
					value={formatDateTime(sanctionsCase.decidedAt)}
				/>
				<KeyValueRow
					label="Decided by"
					value={sanctionsCase.decidedByUserId}
					mono
					copy={sanctionsCase.decidedByUserId}
				/>
				<KeyValueRow label="Note" value={sanctionsCase.decisionNote} />
				<KeyValueRow
					label="Licence number"
					value={sanctionsCase.licenceNumber}
				/>
			</KeyValueList>
		</PanelSection>
	{/if}
</div>
