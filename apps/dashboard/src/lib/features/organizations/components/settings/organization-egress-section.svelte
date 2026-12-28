<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { OrganizationEgressTier } from '@snapflow/api-client';
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Meter from '#lib/components/ui/meter.svelte';
import {
	currentEgressLimits,
	EGRESS_TIER_LABEL,
	egressNextStep,
	egressRateLabel,
	egressTierSummary,
	egressUsageBytes,
	egressUsageText,
	egressVolumeBytes,
} from '#lib/features/organizations/lib/egress-tiers.ts';

interface OrganizationEgressSectionProps {
	standing: OrganizationEgressTier;
}

let { standing }: OrganizationEgressSectionProps = $props();

const limits = $derived(currentEgressLimits(standing));
</script>

<SectionCard
	title="Egress"
	info="Outbound traffic of every workload is limited by the organization's egress tier. New organizations move to the trusted tier on their own once they are old enough and have been charged enough with no open abuse case."
>
	<SettingsRow label="Egress tier" description={egressNextStep(standing)}>
		<span class="text-(--text-primary) text-sm">
			{EGRESS_TIER_LABEL[standing.tier]}
		</span>
		{#if standing.override !== null}
			<Badge size="sm" variant="neutral">Set by Snapflow</Badge>
		{/if}
	</SettingsRow>
	<SettingsRow
		label="Outbound rate"
		description="Per workload. Raw SMTP stays blocked on every tier."
	>
		<span class="text-(--text-primary) text-sm tabular-nums">
			{egressRateLabel(standing.bandwidthMbps)}
		</span>
		{#if standing.overQuota}
			<Badge size="sm" variant="warning">Monthly volume used</Badge>
		{/if}
	</SettingsRow>
	{#if limits?.monthlyGib != null}
		<SettingsRow label="This month" layout="stacked">
			<Meter
				label="Outbound traffic this month"
				value={egressUsageBytes(standing)}
				maximum={egressVolumeBytes(limits.monthlyGib)}
				valueText={egressUsageText(standing, limits.monthlyGib)}
				tone="auto"
			/>
			<span class="text-(--text-muted) text-sm">
				{egressUsageText(standing, limits.monthlyGib)}. Past the volume, the
				rate drops to {standing.overQuotaMbps} Mbit/s until the month ends.
			</span>
		</SettingsRow>
	{/if}
	<SettingsRow label="Tiers" layout="stacked">
		<ul class="flex flex-col gap-1 text-sm">
			{#each standing.tiers as tier (tier.tier)}
				<li class="flex justify-between gap-4">
					<span class="text-(--text-primary)"
						>{EGRESS_TIER_LABEL[tier.tier]}</span
					>
					<span class="text-(--text-muted) tabular-nums"
						>{egressTierSummary(tier)}</span
					>
				</li>
			{/each}
		</ul>
	</SettingsRow>
</SectionCard>
