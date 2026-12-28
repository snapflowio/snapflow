<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup, { statColumns } from '#lib/components/stat/stat-group.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import ListingPageFrame from '#lib/features/listings/components/listing-page-frame.svelte';
import {
	MACHINE_TIER_LABELS,
	MACHINE_UNAVAILABLE_REASON_LABELS,
	tierBadgeVariant,
} from '#lib/features/listings/lib/listing-format.ts';
import { ListingPage } from '#lib/features/listings/lib/listing-navigation.ts';
import { getListingDetail } from '#lib/features/listings/state/listing-detail.svelte.ts';
import { formatBasisPointsPercent } from '#lib/utils/format.ts';

const detail = getListingDetail();
const listing = $derived(detail.loaded);
const benchmark = $derived(listing.latestBenchmark);
const availability = $derived.by(() => {
	if (listing.available) return 'Available';
	return listing.unavailableReason
		? MACHINE_UNAVAILABLE_REASON_LABELS[listing.unavailableReason]
		: 'Unavailable';
});
const record = $derived([
	{
		title: 'Reliability',
		value: formatBasisPointsPercent(listing.reliabilityBasisPoints),
		caption: 'Completed rentals',
	},
	{
		title: 'Uptime',
		value: formatBasisPointsPercent(listing.uptimeBasisPoints),
		caption: 'Time online',
	},
]);
</script>

<ListingPageFrame page={ListingPage.Reliability}>
	<StatGroup label="Track record" columns={statColumns(record.length)}>
		{#each record as item (item.title)}
			<Stat label={item.title} value={item.value} caption={item.caption} />
		{/each}
	</StatGroup>
	<SectionCard title="Standing" body="flush">
		<SettingsRows>
			<SettingsRow label="Tier" info="Earned by track record">
				<Badge size="pill" variant={tierBadgeVariant(listing.tier)}>
					{MACHINE_TIER_LABELS[listing.tier]}
				</Badge>
			</SettingsRow>
			<SettingsRow label="Availability">{availability}</SettingsRow>
			<SettingsRow label="Latest benchmark">
				{#if benchmark}
					<ResourceStateBadge state={benchmark.state} />
				{:else}
					<span class="text-(--text-muted)">Not measured</span>
				{/if}
			</SettingsRow>
			{#if benchmark?.completedAt}
				<SettingsRow label="Benchmarked">
					<Timestamp value={benchmark.completedAt} />
				</SettingsRow>
			{/if}
		</SettingsRows>
	</SectionCard>
</ListingPageFrame>
