<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { EgressTier } from '@snapflow/api-client';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import { EGRESS_TIER_LABEL } from '#lib/features/organizations/lib/egress-tiers.ts';

const AUTOMATIC = 'automatic';
const NEVER_CHANGED_LABEL = 'never';

type EgressOverrideChoice = EgressTier | typeof AUTOMATIC;

const OVERRIDE_OPTIONS: readonly ChipOption<EgressOverrideChoice>[] = [
	{ value: AUTOMATIC, label: 'Automatic' },
	...Object.values(EgressTier).map((tier) => ({
		value: tier,
		label: EGRESS_TIER_LABEL[tier],
	})),
];
</script>

<script lang="ts">
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminOrganizationEgressTierQueryOptions,
	updateOrganizationEgressTierMutationOptions,
} from '#lib/api/admin/organizations.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import {
	currentEgressLimits,
	egressRateLabel,
	egressUsageText,
} from '#lib/features/organizations/lib/egress-tiers.ts';
import { formatOptionalDateTime } from '#lib/utils/format.ts';

let { organizationId }: { organizationId: string } = $props();

const egressQuery = createQuery(() =>
	adminOrganizationEgressTierQueryOptions(organizationId)
);
const updateEgressTier = createMutation(() =>
	updateOrganizationEgressTierMutationOptions(organizationId)
);

function choose(choice: EgressOverrideChoice): void {
	updateEgressTier.mutate({ tier: choice === AUTOMATIC ? null : choice });
}
</script>

<SectionCard
	title="Egress tier"
	description="Outbound rate and monthly volume of every workload. Verified lifts both to the machine limit."
>
	<QueryView
		query={egressQuery}
		errorMessage="Couldn't load the egress tier"
		variant="inline"
		pending={null}
	>
		{#snippet children(standing)}
			<SettingsRow
				label="Tier"
				description={`Automatic tier: ${EGRESS_TIER_LABEL[standing.automaticTier]}. Last staff change: ${formatOptionalDateTime(standing.overrideSetAt, NEVER_CHANGED_LABEL)}.`}
			>
				<ChipDropdown
					size="compact"
					aria-label="Egress tier"
					options={OVERRIDE_OPTIONS}
					value={standing.override ?? AUTOMATIC}
					disabled={updateEgressTier.isPending}
					onChange={choose}
				/>
			</SettingsRow>
			<SettingsRow label="Outbound rate">
				<span class="text-(--text-primary) text-sm tabular-nums">
					{egressRateLabel(standing.bandwidthMbps)}
				</span>
			</SettingsRow>
			{@const monthlyGib = currentEgressLimits(standing)?.monthlyGib ?? null}
			{#if monthlyGib !== null}
				<SettingsRow label="This month">
					<span class="text-(--text-primary) text-sm tabular-nums">
						{egressUsageText(standing, monthlyGib)}
					</span>
				</SettingsRow>
			{/if}
		{/snippet}
	</QueryView>
</SectionCard>
