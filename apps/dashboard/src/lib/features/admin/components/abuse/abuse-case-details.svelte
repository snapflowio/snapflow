<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { AbuseCase } from '@snapflow/api-client';
import type { Snippet } from 'svelte';
import PanelSection from '#lib/components/detail/panel-section.svelte';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import AdminDetailCard from '#lib/features/admin/components/shared/admin-detail-card.svelte';
import AdminDetailRow from '#lib/features/admin/components/shared/admin-detail-row.svelte';
import {
	ABUSE_CASE_OWNER_LABEL,
	abuseCaseOpenedBy,
	findingsSummary,
} from '#lib/features/admin/lib/lists/abuse-cases-list.ts';
import {
	ABUSE_CASE_ACTION_LABEL,
	appliedCaseActions,
} from '#lib/features/admin/lib/lists/abuse-reports-list.ts';
import { formatDateTime } from '#lib/utils/format.ts';

type AbuseCaseDetailsLayout = 'panel' | 'page';

interface AbuseCaseDetailsProps {
	abuseCase: AbuseCase;
	layout?: AbuseCaseDetailsLayout;
}

let { abuseCase, layout = 'panel' }: AbuseCaseDetailsProps = $props();

const paged = $derived(layout === 'page');
const Row = $derived(paged ? AdminDetailRow : KeyValueRow);

const applied = $derived(appliedCaseActions(abuseCase));
</script>

{#snippet section(title: string, rows: Snippet)}
	{#if paged}
		<AdminDetailCard {title}>{@render rows()}</AdminDetailCard>
	{:else}
		<PanelSection {title}>
			<KeyValueList framed={false}>{@render rows()}</KeyValueList>
		</PanelSection>
	{/if}
{/snippet}

{#snippet caseRows()}
	<Row label="Status">
		<ResourceStateBadge state={abuseCase.status} />
	</Row>
	<Row label="Signals" value={findingsSummary(abuseCase)} />
	<Row label="Opened by" value={abuseCaseOpenedBy(abuseCase)} />
	<Row label="First seen" value={formatDateTime(abuseCase.firstSeenAt)} />
	<Row label="Last seen" value={formatDateTime(abuseCase.lastSeenAt)} />
	{#if abuseCase.proposedAction && abuseCase.proposedAt}
		<Row
			label={`Proposed: ${ABUSE_CASE_ACTION_LABEL[abuseCase.proposedAction]}`}
			value={formatDateTime(abuseCase.proposedAt)}
		/>
	{/if}
	{#if abuseCase.reviewedAt}
		<Row label="Reviewed" value={formatDateTime(abuseCase.reviewedAt)} />
		<Row
			label="Reviewed by"
			value={abuseCase.reviewedBy}
			mono
			copy={abuseCase.reviewedBy}
		/>
	{/if}
	{#if abuseCase.resolvedAt}
		<Row label="Resolved" value={formatDateTime(abuseCase.resolvedAt)} />
		<Row
			label="Resolved by"
			value={abuseCase.resolvedBy}
			mono
			copy={abuseCase.resolvedBy}
		/>
	{/if}
{/snippet}

{#snippet resourceRows()}
	<Row
		label={ABUSE_CASE_OWNER_LABEL[abuseCase.ownerKind]}
		value={abuseCase.ownerId}
		mono
		copy={abuseCase.ownerId}
	/>
	{#if abuseCase.sandboxId !== abuseCase.ownerId}
		<Row
			label="Last reported workload"
			value={abuseCase.sandboxId}
			mono
			copy={abuseCase.sandboxId}
		/>
	{/if}
	<Row
		label="Organization"
		value={abuseCase.organizationId}
		mono
		copy={abuseCase.organizationId}
	/>
	<Row
		label="Machine"
		value={abuseCase.machineId}
		mono
		copy={abuseCase.machineId}
	/>
{/snippet}

{#snippet actionRows()}
	{#each applied as action (action.label)}
		<Row label={action.label} value={action.appliedAt} />
	{/each}
{/snippet}

{#snippet noActions()}
	<FeedbackState variant="inline" message="No actions applied" />
{/snippet}

<div class={paged ? 'contents' : 'flex flex-col'}>
	{@render section('Case', caseRows)}
	{@render section('Resources', resourceRows)}
	{#if applied.length > 0}
		{@render section('Actions', actionRows)}
	{:else if paged}
		<AdminDetailCard title="Actions">{@render noActions()}</AdminDetailCard>
	{:else}
		<PanelSection title="Actions">{@render noActions()}</PanelSection>
	{/if}
</div>
