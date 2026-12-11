<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const NOTHING_RUNNING = 'Nothing running';
const VIEW_LABEL = 'View';
</script>

<script lang="ts">
import Well from '#lib/components/detail/well.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Money from '#lib/components/ui/money.svelte';
import { formatRunway } from '#lib/features/billing/lib/billing-overview.ts';
import { HomeOverview } from '#lib/features/home/state/home-overview.svelte.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';

const overview = new HomeOverview();
const account = $derived(overview.account.data);
const runway = $derived(
	account && BigInt(account.burnMicroUsdPerHour) > 0n
		? formatRunway(account.runwaySeconds)
		: null
);
const titleId = $props.id();
</script>

{#snippet viewLink(path: Path)}
	<Chip variant="secondary" size="compact" href={resolvePath(path)}>
		{VIEW_LABEL}
	</Chip>
{/snippet}

<section aria-labelledby={titleId} class="flex flex-col gap-3">
	<h2 id={titleId} class="heading-xxs">Overview</h2>
	<div class="@container/wells">
		<div class="grid gap-4 @min-[44rem]/wells:grid-cols-3">
			{#if overview.canReadBilling}
				<Well title="Available balance" loading={!account}>
					{#snippet actions()}
						{@render viewLink(Path.BILLING)}
					{/snippet}
					{#if account}
						<Money size="heading-s" microUsd={account.availableMicroUsd} />
					{/if}
					{#snippet footer()}
						<p>{runway ? `≈ ${runway} left` : NOTHING_RUNNING}</p>
					{/snippet}
				</Well>
			{/if}
			<Well
				title="Running sandboxes"
				loading={overview.runningLabel === undefined}
			>
				{#snippet actions()}
					{@render viewLink(Path.SANDBOXES)}
				{/snippet}
				<p class="heading-s tabular-nums">{overview.runningLabel}</p>
			</Well>
			{#if overview.hosting}
				<Well
					title="Machines online"
					loading={overview.machinesLabel === undefined}
				>
					{#snippet actions()}
						{@render viewLink(Path.MACHINES)}
					{/snippet}
					<p class="heading-s tabular-nums">{overview.machinesLabel}</p>
				</Well>
			{/if}
		</div>
	</div>
</section>
