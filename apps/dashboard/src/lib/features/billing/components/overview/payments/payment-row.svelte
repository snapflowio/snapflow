<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Snippet } from 'svelte';
import {
	hasVisibleRowActions,
	type ResourceRowAction,
} from '#lib/components/resource/resource-row-action.ts';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Skeleton from '#lib/components/ui/skeleton/skeleton.svelte';
import StatusLabel from '#lib/components/ui/status/status-label.svelte';
import type { PaymentStatus } from '#lib/features/billing/lib/funding/payment-status.ts';

interface PaymentRowQuery {
	readonly isLoadingError: boolean;
	readonly isFetching: boolean;
	refetch: () => unknown;
}

interface PaymentRowProps {
	label: string;
	description: string;
	info?: string;
	status: PaymentStatus | null;
	query?: PaymentRowQuery;
	actions?: readonly ResourceRowAction[];
	children?: Snippet;
}

let {
	label,
	description,
	info,
	status,
	query,
	actions = [],
	children,
}: PaymentRowProps = $props();
</script>

<SettingsRow {label} {description} {info}>
	<span class="flex min-w-0 flex-wrap items-center gap-2 sm:justify-end">
		{#if status}
			<StatusLabel
				class="max-w-full"
				label={status.label}
				shape={status.shape}
				tone={status.tone}
				live={status.live}
			/>
			{#if hasVisibleRowActions(actions)}
				<ResourceRowActions label={`${label} actions`} {actions} />
			{/if}
			{@render children?.()}
		{:else if query?.isLoadingError}
			<StatusLabel label="Unavailable" shape="alert" tone="warning" />
			<Chip
				size="compact"
				variant="secondary"
				loading={query.isFetching}
				aria-label={`Try again: ${label}`}
				onclick={() => query.refetch()}
			>
				Try again
			</Chip>
		{:else}
			<Skeleton class="h-5 w-28" label={`Loading ${label}`} />
		{/if}
	</span>
</SettingsRow>
