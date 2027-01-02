<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const NONE_YET = 'None yet';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { listingHostQueryOptions } from '#lib/api/host-profile.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import IdentityTile from '#lib/components/ui/avatar/identity-tile.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import { MACHINE_TIER_LABELS } from '#lib/features/listings/lib/listing-format.ts';
import { getListingDetail } from '#lib/features/listings/state/listing-detail.svelte.ts';
import { formatCount } from '#lib/utils/format.ts';
import BadgeCheck from '~icons/keyline-icons/badge-check-two-tone';

const detail = getListingDetail();
const listing = $derived(detail.loaded);
const host = createQuery(() => listingHostQueryOptions(listing.machineId));
const profile = $derived(host.data);
const hostName = $derived(profile?.displayName ?? listing.hostName);
</script>

<SectionCard
	title="Host"
	description={profile?.description ?? undefined}
	body="flush"
>
	<SettingsRows>
		<SettingsRow label="Name">
			<IdentityTile name={hostName} size="sm" />
			<span class="min-w-0 truncate">{hostName}</span>
			{#if listing.hostVerified}
				<Badge size="sm" variant="success" icon={BadgeCheck}>Verified</Badge>
			{/if}
		</SettingsRow>
		{#if profile?.stats}
			{const stats = $derived(profile.stats)}
			<SettingsRow label="Listed machines">
				{formatCount(stats.listedMachines)}
			</SettingsRow>
			<SettingsRow label="Top tier">
				{stats.topTier ? MACHINE_TIER_LABELS[stats.topTier] : NONE_YET}
			</SettingsRow>
		{/if}
	</SettingsRows>
</SectionCard>
