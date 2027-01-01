<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const PENDING_LABEL = 'Machine';
</script>

<script lang="ts">
import type { Snippet } from 'svelte';
import { isNotFoundError } from '#lib/api/errors/snapflow-error.ts';
import SectionError from '#lib/components/app/section-error.svelte';
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import { useSidebarPane } from '#lib/components/page/sidebar-pane.svelte.ts';
import ResourceWorkspace from '#lib/components/resource/resource-workspace.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { provideModalContext } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import {
	MACHINE_TIER_LABELS,
	MACHINE_UNAVAILABLE_REASON_LABELS,
	tierBadgeVariant,
} from '#lib/features/listings/lib/listing-format.ts';
import {
	ListingDetail,
	setListingDetail,
} from '#lib/features/listings/state/listing-detail.svelte.ts';
import ServerIcon from '~icons/keyline-icons/server-two-tone';

let { machineId, children }: { machineId: string; children: Snippet } =
	$props();

const detail = setListingDetail(new ListingDetail(() => machineId));
const listing = $derived(detail.listing);
const title = $derived(listing?.name ?? PENDING_LABEL);

useSidebarPane(() =>
	detail.query.isLoadingError
		? null
		: {
				label: title,
				back: detail.marketplaceCrumb,
				groups: detail.paneGroups,
			}
);
provideModalContext();
</script>

<svelte:head>
	{#if !listing}
		<title>{PENDING_LABEL} · Marketplace · Snapflow</title>
	{/if}
</svelte:head>

{#if detail.query.isPending}
	<ResourceWorkspace breadcrumbs={detail.crumbs} {title}>
		<QueryFeedbackState
			query={detail.query}
			errorMessage="Couldn't load this machine"
			loadingMessage="Loading the machine"
		/>
	</ResourceWorkspace>
{:else if !listing && isNotFoundError(detail.query.error)}
	<EmptyState
		level={1}
		size="lg"
		bordered={false}
		icon={ServerIcon}
		title="This machine is not available"
		description="It is no longer listed, or it is too small for the size you picked."
	>
		{#snippet actions()}
			<Chip variant="secondary" href={detail.marketplaceCrumb.href}>
				Back to marketplace
			</Chip>
		{/snippet}
	</EmptyState>
{:else if !listing}
	<SectionError
		level={1}
		title="Couldn't load this machine"
		details={detail.query.error?.message}
		backHref={detail.marketplaceCrumb.href}
		backLabel="Back to marketplace"
		onRetry={detail.query.refetch}
	/>
{:else}
	<ResourceWorkspace
		breadcrumbs={detail.crumbs}
		{title}
		query={detail.query}
		actions={detail.actions}
	>
		{#snippet status()}
			{#if listing.available}
				<Badge variant={tierBadgeVariant(listing.tier)}>
					{MACHINE_TIER_LABELS[listing.tier]}
				</Badge>
			{:else}
				<Badge variant="warning" dot>
					{listing.unavailableReason
						? MACHINE_UNAVAILABLE_REASON_LABELS[listing.unavailableReason]
						: 'Unavailable'}
				</Badge>
			{/if}
		{/snippet}
		{@render children()}
	</ResourceWorkspace>
{/if}
