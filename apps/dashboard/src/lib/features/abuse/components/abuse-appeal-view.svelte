<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const APPEAL_RECEIVED_DESCRIPTION =
	'A person reviews every appeal. We email the organization owners when there is a decision.';
const RESUME_DESCRIPTION =
	'Find and fix the cause first. If the same traffic comes back, it is stopped again and you wait longer to release it.';
const NOT_APPEALABLE_DESCRIPTION =
	'If you think this is wrong, contact support.';
const NO_PERMISSION_DESCRIPTION =
	'Your role needs write access to the affected resource. Ask an organization owner to send the appeal.';
const CASE_DESCRIPTION = 'What was reported and what Snapflow did about it.';
const APPEAL_DESCRIPTION =
	'Explain what you run there and why the report or detection is wrong. Do not include passwords or other secrets.';
</script>

<script lang="ts">
import {
	type AbuseAppeal,
	AbuseAppealDecision,
	type AbuseAppealOutcome,
} from '@snapflow/api-client';
import { isNotFoundError } from '#lib/api/errors/snapflow-error.ts';
import PageSection from '#lib/components/detail/page-section.svelte';
import StatusBlock from '#lib/components/detail/status-block.svelte';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import PageColumn from '#lib/components/page/page-column.svelte';
import { useUnsavedChanges } from '#lib/components/settings/unsaved-changes.svelte.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import { SUPPORT_HREF } from '#lib/config/support.ts';
import AbuseAppealTextField from '#lib/features/abuse/components/abuse-appeal-text-field.svelte';
import AbuseCaseSummary from '#lib/features/abuse/components/abuse-case-summary.svelte';
import CounterNoticeFields from '#lib/features/abuse/components/counter-notice-fields.svelte';
import { AbuseAppealForm } from '#lib/features/abuse/state/abuse-appeal-form.svelte.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import CircleCheck from '~icons/keyline-icons/circle-check-two-tone';
import CircleX from '~icons/keyline-icons/circle-x-two-tone';
import Info from '~icons/keyline-icons/info-two-tone';
import ShieldQuestion from '~icons/keyline-icons/shield-question-two-tone';
import TriangleAlert from '~icons/keyline-icons/triangle-alert-two-tone';

interface AbuseAppealViewProps {
	caseId: string;
}

let { caseId }: AbuseAppealViewProps = $props();

const appeal = new AbuseAppealForm(() => caseId);
const notFound = $derived(isNotFoundError(appeal.query.error));

useUnsavedChanges(() => ({ dirty: appeal.dirty, discard: appeal.discard }));
</script>

{#snippet contactSupport()}
	<Chip variant="secondary" size="compact" href={SUPPORT_HREF}>
		Contact support
	</Chip>
{/snippet}

{#snippet appealOutcome(outcome: AbuseAppealOutcome)}
	{#if outcome.decision === AbuseAppealDecision.Granted && outcome.decidedAt}
		<StatusBlock
			icon={CircleCheck}
			tone="success"
			title={`Appeal granted on ${formatDateTime(outcome.decidedAt)}`}
			description={outcome.decisionReason ?? undefined}
		/>
	{:else if outcome.decision === AbuseAppealDecision.Rejected &&
		outcome.decidedAt}
		<StatusBlock
			icon={CircleX}
			tone="error"
			title={`Appeal rejected on ${formatDateTime(outcome.decidedAt)}`}
			description={outcome.decisionReason ?? undefined}
		/>
	{:else}
		<StatusBlock
			icon={CircleCheck}
			tone="success"
			title={`Appeal received on ${formatDateTime(outcome.submittedAt)}`}
			description={APPEAL_RECEIVED_DESCRIPTION}
		/>
	{/if}
{/snippet}

{#snippet releaseWorkload()}
	<Chip
		variant="primary"
		size="compact"
		disabled={appeal.resuming}
		onclick={appeal.resume}
	>
		Release
	</Chip>
{/snippet}

{#snippet appealStatus(detail: AbuseAppeal)}
	{#if detail.resumeAvailableAt}
		{const releasable = $derived(
			Date.parse(detail.resumeAvailableAt) <= Date.now()
		)}
		<StatusBlock
			icon={TriangleAlert}
			tone="warning"
			title={releasable
				? 'Stopped by automatic abuse detection'
				: `You can release it from ${formatDateTime(detail.resumeAvailableAt)}`}
			description={RESUME_DESCRIPTION}
			actions={releasable && appeal.canWrite ? releaseWorkload : undefined}
		/>
	{/if}
	{#if detail.appeal}
		{@render appealOutcome(detail.appeal)}
	{/if}
	{#if !detail.appealable && !detail.appeal}
		<StatusBlock
			icon={Info}
			title={detail.resolvedAt
				? 'This case is resolved'
				: 'This decision cannot be appealed here'}
			description={NOT_APPEALABLE_DESCRIPTION}
			actions={contactSupport}
		/>
	{:else if detail.appealable && !appeal.canWrite}
		<StatusBlock
			icon={TriangleAlert}
			tone="warning"
			title="You can't send this appeal"
			description={NO_PERMISSION_DESCRIPTION}
		/>
	{/if}
{/snippet}

<PageColumn
	title={appeal.counterNoticeRequired ? 'Counter-notice' : 'Appeal'}
	description="Tell us why an action taken against something you run was a mistake. A person reviews every appeal."
	back={{ label: 'Overview', href: resolvePath(Path.OVERVIEW) }}
	actions={appeal.actions}
	class="max-w-160 gap-y-12"
>
	{#if appeal.query.data}
		{const detail = $derived(appeal.query.data)}
		{#if appeal.query.isError}
			<RefreshNotice
				retrying={appeal.query.isFetching}
				onRetry={appeal.query.refetch}
			/>
		{/if}
		<PageSection title="Case" info={CASE_DESCRIPTION}>
			{@render appealStatus(detail)}
			<AbuseCaseSummary appeal={detail} />
		</PageSection>
		{#if appeal.open}
			<form
				novalidate
				class="flex flex-col gap-y-12"
				onsubmit={formSubmitHandler(appeal.form)}
			>
				<PageSection title="Your appeal" description={APPEAL_DESCRIPTION}>
					<AbuseAppealTextField
						{appeal}
						name="appeal"
						label="Why should this decision be reversed?"
						multiline
					/>
				</PageSection>
				{#if appeal.counterNoticeRequired}
					<CounterNoticeFields {appeal} />
				{/if}
			</form>
		{/if}
	{:else if notFound}
		<EmptyState icon={ShieldQuestion} title="This case doesn't exist">
			{#snippet actions()}
				<Chip variant="secondary" href={resolvePath(Path.OVERVIEW)}>
					Back to overview
				</Chip>
			{/snippet}
		</EmptyState>
	{:else if appeal.query.isError}
		<FeedbackState
			class="flex-1"
			tone="error"
			resource="this case"
			retrying={appeal.query.isFetching}
			onRetry={() => void appeal.query.refetch()}
		/>
	{:else}
		<Skeleton class="h-40 rounded-2xl" />
		<Skeleton class="h-10" repeat={SKELETON_SECTION_ROWS} fade />
	{/if}
</PageColumn>
