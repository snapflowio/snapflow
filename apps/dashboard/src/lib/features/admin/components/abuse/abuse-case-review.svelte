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
const NOT_SET = 'Not set';
const PROPOSAL_DESCRIPTION =
	'Workloads of this organization were stopped repeatedly, but only on machines of one host. Check that the host is honest, then suspend the organization or reject.';
</script>

<script lang="ts">
import type { AbuseAppealRecord, AbuseCase } from '@snapflow/api-client';
import PanelSection from '#lib/components/detail/panel-section.svelte';
import StatusBlock from '#lib/components/detail/status-block.svelte';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import {
	ABUSE_APPEAL_OUTCOME_LABEL,
	CSAM_RESPONSE_STEPS,
	hasPendingProposal,
	isCsamCase,
	isOpenAppeal,
} from '#lib/features/admin/lib/abuse-case-review.ts';
import { AbuseCaseReview } from '#lib/features/admin/state/abuse-case-review.svelte.ts';
import { formatDateTime, formatOptionalDateTime } from '#lib/utils/format.ts';
import TriangleAlert from '~icons/keyline-icons/triangle-alert-two-tone';

interface AbuseCaseReviewProps {
	abuseCase: AbuseCase;
}

let { abuseCase }: AbuseCaseReviewProps = $props();

const review = new AbuseCaseReview(() => abuseCase.id);
const detail = $derived(review.detailQuery.data);
</script>

{#snippet proposalActions()}
	<Chip
		variant="destructive"
		size="compact"
		onclick={() => review.confirmProposal(abuseCase)}
	>
		Suspend organization
	</Chip>
	<Chip
		variant="secondary"
		size="compact"
		onclick={() => review.rejectProposal(abuseCase)}
	>
		Reject
	</Chip>
{/snippet}

{#snippet appealRows(appeal: AbuseAppealRecord)}
	<KeyValueRow label="Filed" value={formatDateTime(appeal.submittedAt)} />
	<KeyValueRow
		label="Filed by"
		value={appeal.submittedBy}
		mono
		copy={appeal.submittedBy}
	/>
	{#if appeal.decision}
		<KeyValueRow
			label={ABUSE_APPEAL_OUTCOME_LABEL[appeal.decision]}
			value={formatOptionalDateTime(appeal.decidedAt, NOT_YET)}
		/>
		<KeyValueRow label="Reason" value={appeal.decisionReason} />
	{/if}
{/snippet}

{#if hasPendingProposal(abuseCase)}
	<StatusBlock
		icon={TriangleAlert}
		tone="warning"
		title="Suspension proposed"
		description={PROPOSAL_DESCRIPTION}
		actions={proposalActions}
	/>
{/if}

{#if detail}
	{#if isCsamCase(detail)}
		<PanelSection title="Child safety">
			<ol class="list-decimal pl-5 text-(--text-primary) text-sm">
				{#each CSAM_RESPONSE_STEPS as step (step)}
					<li>{step}</li>
				{/each}
			</ol>
			<KeyValueList framed={false}>
				<KeyValueRow
					label="NCMEC report"
					value={detail.abuseCase.ncmecReportId}
					mono
					copy={detail.abuseCase.ncmecReportId}
					empty="Not recorded"
				/>
				{#if detail.abuseCase.ncmecReportedAt}
					<KeyValueRow
						label="Reported"
						value={formatDateTime(detail.abuseCase.ncmecReportedAt)}
					/>
				{/if}
				<KeyValueRow
					label="Evidence kept until"
					value={formatOptionalDateTime(detail.evidenceRetainUntil, NOT_SET)}
				/>
			</KeyValueList>
			{#snippet action()}
				<Chip
					variant="secondary"
					size="compact"
					onclick={review.recordNcmecReport}
				>
					Record report
				</Chip>
			{/snippet}
		</PanelSection>
	{/if}

	<PanelSection
		title="Repeat infringer"
		info="Upheld copyright notices against the organization that count toward the repeat infringer policy"
	>
		<KeyValueList framed={false}>
			<KeyValueRow
				label="Upheld notices"
				value={`${detail.repeatInfringer.upheldCopyrightNotices} of ${detail.repeatInfringer.threshold}`}
			/>
		</KeyValueList>
		{#snippet action()}
			{#if detail.repeatInfringer.flagged}
				<Chip
					variant="destructive-secondary"
					size="compact"
					onclick={() => review.terminateRepeatInfringer(detail)}
				>
					Terminate account
				</Chip>
			{/if}
		{/snippet}
	</PanelSection>

	<PanelSection title="Appeals">
		{#each detail.appeals as appeal (appeal.id)}
			<KeyValueList framed={false}> {@render appealRows(appeal)} </KeyValueList>
			<p
				class="wrap-break-word whitespace-pre-wrap px-1 py-2 text-(--text-primary) text-sm"
			>
				{appeal.text}
			</p>
			{#if isOpenAppeal(appeal)}
				<Chip
					variant="primary"
					size="compact"
					aria-label={`Decide appeal filed ${formatDateTime(appeal.submittedAt)}`}
					onclick={() => review.decideAppeal(appeal)}
				>
					Decide appeal
				</Chip>
			{/if}
		{:else}
			<FeedbackState variant="inline" message="No appeals filed" />
		{/each}
	</PanelSection>
{:else if review.detailQuery.isError}
	<FeedbackState
		variant="inline"
		tone="error"
		resource="the case review"
		retrying={review.detailQuery.isFetching}
		onRetry={() => void review.detailQuery.refetch()}
	/>
{:else}
	<Skeleton class="h-24" />
{/if}
