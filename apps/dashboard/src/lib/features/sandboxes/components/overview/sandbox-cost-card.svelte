<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
interface SandboxCostCardProps {
	sandboxId: string;
}

const RATE_INFO =
	'Charged per second while it runs. Its disk keeps a smaller charge while it is stopped on the host.';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { sandboxUsageSummaryQueryOptions } from '#lib/api/billing/usage.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Money from '#lib/components/ui/money.svelte';
import { sandboxUsageHref } from '#lib/features/billing/lib/usage/billing-usage-period.ts';

let { sandboxId }: SandboxCostCardProps = $props();

const usageQuery = createQuery(() => ({
	...sandboxUsageSummaryQueryOptions(sandboxId),
	retry: false,
}));
</script>

{#snippet actions()}
	<Chip size="compact" variant="ghost" href={sandboxUsageHref(sandboxId)}>
		View charges
	</Chip>
{/snippet}

<SectionCard title="Cost" description={RATE_INFO} {actions} body="flush">
	<SettingsRows>
		<SettingsRow label="Cost so far">
			{#if usageQuery.data}
				<Money microUsd={usageQuery.data.totalMicroUsd} />
			{:else}
				<EmptyCell />
			{/if}
		</SettingsRow>
	</SettingsRows>
</SectionCard>
