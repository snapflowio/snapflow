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
	SanctionsAccountCheckState,
	type SanctionsAppeal,
	SanctionsAppealDecision,
} from '@snapflow/api-client';
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';

const STATE_BADGE = {
	[SanctionsAccountCheckState.Locked]: { label: 'Locked', variant: 'error' },
	[SanctionsAccountCheckState.Review]: {
		label: 'In review',
		variant: 'warning',
	},
	[SanctionsAccountCheckState.Clear]: { label: 'Clear', variant: 'success' },
} as const satisfies Record<
	SanctionsAccountCheckState,
	{ label: string; variant: BadgeVariant }
>;

const APPEAL_DESCRIPTION =
	'Explain why your organization is not the listed person or company, for example a different date of birth, country or registration number. Do not include passwords or other secrets.';
const NO_PERMISSION_TITLE = "You can't send this request";
const NO_PERMISSION_DESCRIPTION =
	'Your role needs permission to manage billing. Ask an organization owner to send the request.';
const WAITING_TITLE = 'Your request is waiting for review';
const WAITING_DESCRIPTION =
	'A person reads it and answers by email. You can send another request once this one is answered.';
const REVIEW_DUE_LABEL = 'Review planned by';
const NO_APPEALS = 'No requests sent yet';

function appealVariant(appeal: SanctionsAppeal): BadgeVariant {
	if (appeal.decision === SanctionsAppealDecision.Upheld) return 'success';
	if (appeal.decision === SanctionsAppealDecision.Rejected) return 'error';
	return 'neutral';
}
</script>

<script lang="ts">
import { SANCTIONS_APPEAL_TEXT_MAX_LENGTH } from '@snapflow/schemas/billing/constants/compliance-text.constants';
import SectionCard from '#lib/components/detail/section-card.svelte';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import SettingsPage from '#lib/components/settings/settings-page.svelte';
import SettingsResourceRow from '#lib/components/settings/settings-resource-row.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import { SUPPORT_HREF } from '#lib/config/support.ts';
import SettingsGroupCell from '#lib/features/organizations/components/settings/settings-group-cell.svelte';
import {
	ACCOUNT_CHECK_COPY,
	SANCTIONS_APPEAL_DECISION_LABEL,
	SANCTIONS_APPEAL_PENDING_LABEL,
} from '#lib/features/sanctions/lib/account-check.ts';
import { AccountCheck } from '#lib/features/sanctions/state/account-check.svelte.ts';
import { formatDateTime } from '#lib/utils/format.ts';

const account = new AccountCheck();
</script>

<SettingsPage
	title="Account check"
	description="Snapflow checks every account against sanctions lists, as the law requires. A person reviews every request to correct an error."
	actions={account.actions}
	dirty={account.dirty}
	onDiscard={account.discard}
>
	{#if account.check}
		{const check = $derived(account.check)}
		{const badge = $derived(STATE_BADGE[check.state])}
		{const copy = $derived(ACCOUNT_CHECK_COPY[check.state])}
		<SectionCard title="Status">
			<SettingsRow
				label={copy.title}
				description={copy.description}
				layout="inline"
			>
				<Badge variant={badge.variant} size="sm" dot>{badge.label}</Badge>
				<Chip variant="secondary" size="compact" href={SUPPORT_HREF}>
					Contact support
				</Chip>
			</SettingsRow>
			{#if check.reviewDueAt}
				<SettingsRow label={REVIEW_DUE_LABEL} layout="inline">
					<span class="text-(--text-secondary) text-sm">
						{formatDateTime(check.reviewDueAt)}
					</span>
				</SettingsRow>
			{/if}
		</SectionCard>
		{#if account.open}
			<form novalidate onsubmit={formSubmitHandler(account.form)}>
				<SectionCard title="Correct an error" description={APPEAL_DESCRIPTION}>
					<account.form.AppField name="text">
						{#snippet children(field)}
							<field.TextareaField
								label="Why is this account not the listed party?"
								maxlength={SANCTIONS_APPEAL_TEXT_MAX_LENGTH}
								disabled={account.sending}
							/>
						{/snippet}
					</account.form.AppField>
				</SectionCard>
			</form>
		{:else if account.underCheck}
			<SectionCard title="Correct an error">
				{#if check.openAppeal}
					<SettingsRow
						label={WAITING_TITLE}
						description={WAITING_DESCRIPTION}
						layout="inline"
					>
						<Badge variant="neutral" size="sm">
							{`Sent on ${formatDateTime(check.openAppeal.submittedAt)}`}
						</Badge>
					</SettingsRow>
				{:else}
					<SettingsRow
						label={NO_PERMISSION_TITLE}
						description={NO_PERMISSION_DESCRIPTION}
						layout="inline"
					/>
				{/if}
			</SectionCard>
		{/if}
		{#if account.canRead}
			<SectionCard title="Sent requests">
				<QueryView
					query={account.appealsQuery}
					errorMessage="Couldn't load your requests"
					variant="inline"
				>
					{#snippet children(appeals)}
						{#each appeals as appeal (appeal.id)}
							{#snippet decision()}
								<Badge variant={appealVariant(appeal)} size="sm">
									{appeal.decision
										? SANCTIONS_APPEAL_DECISION_LABEL[appeal.decision]
										: SANCTIONS_APPEAL_PENDING_LABEL}
								</Badge>
							{/snippet}
							<SettingsResourceRow
								title={`Sent on ${formatDateTime(appeal.submittedAt)}`}
								meta={appeal.text}
								badge={decision}
							/>
						{:else}
							<SettingsGroupCell tone="muted">{NO_APPEALS}</SettingsGroupCell>
						{/each}
					{/snippet}
				</QueryView>
			</SectionCard>
		{/if}
	{:else if account.checkQuery.isError}
		<FeedbackState
			variant="inline"
			tone="error"
			resource="the account check"
			retrying={account.checkQuery.isFetching}
			onRetry={() => void account.checkQuery.refetch()}
		/>
	{:else}
		<Skeleton class="h-32 rounded-2xl" />
		<Skeleton class="h-10" repeat={SKELETON_SECTION_ROWS} fade />
	{/if}
</SettingsPage>
