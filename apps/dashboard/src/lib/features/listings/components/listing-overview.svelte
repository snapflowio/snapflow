<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const RUNNING_INFO = 'For the requested shape';
const STOPPED_INFO = 'Disk kept on the machine';
const TILE_COUNT = 3;
</script>

<script lang="ts">
import SectionCard from '#lib/components/detail/section-card.svelte';
import SettingsCopyRow from '#lib/components/settings/settings-copy-row.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup, { statColumns } from '#lib/components/stat/stat-group.svelte';
import Money from '#lib/components/ui/money.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import ListingHostCard from '#lib/features/listings/components/listing-host-card.svelte';
import ListingPageFrame from '#lib/features/listings/components/listing-page-frame.svelte';
import {
	CONTAINER_ISOLATION_INFO,
	formatCpu,
	formatGpu,
	GPU_CONNECTION_INFO,
	GPU_CONNECTION_LABELS,
	MACHINE_CATEGORY_LABELS,
	VIRTUAL_MACHINE_ISOLATION_INFO,
	VIRTUAL_MACHINE_ISOLATION_LABEL,
} from '#lib/features/listings/lib/listing-format.ts';
import { ListingPage } from '#lib/features/listings/lib/listing-navigation.ts';
import { getListingDetail } from '#lib/features/listings/state/listing-detail.svelte.ts';
import { locationLabel } from '#lib/features/locations/lib/location-format.ts';
import { formatBasisPointsPercent, formatDateTime } from '#lib/utils/format.ts';

const detail = getListingDetail();
const listing = $derived(detail.loaded);
const specs = $derived([
	{ label: 'CPU', value: formatCpu(listing.vcpu, listing.cpuModel) },
	{ label: 'Memory', value: `${listing.memoryGiB} GiB` },
	{ label: 'Disk', value: `${listing.diskGiB} GiB` },
	{ label: 'GPU', value: formatGpu(listing) },
]);
</script>

<ListingPageFrame page={ListingPage.Overview}>
	<StatGroup columns={statColumns(TILE_COUNT)} label="Machine summary">
		<Stat label="Price per hour">
			<Money microUsd={listing.hourlyPriceMicroUsd} />
		</Stat>
		<Stat
			label="Reliability"
			value={formatBasisPointsPercent(listing.reliabilityBasisPoints)}
		/>
		<Stat
			label="Uptime"
			value={formatBasisPointsPercent(listing.uptimeBasisPoints)}
		/>
	</StatGroup>
	<SectionCard
		title="Specs"
		info={`Measured by the platform benchmark on ${formatDateTime(listing.measuredAt)}.`}
		body="flush"
	>
		<SettingsRows>
			{#each specs as spec (spec.label)}
				<SettingsRow label={spec.label}>{spec.value}</SettingsRow>
			{/each}
			<SettingsRow
				label="Isolation"
				info={listing.containerIsolation
					? CONTAINER_ISOLATION_INFO
					: VIRTUAL_MACHINE_ISOLATION_INFO}
			>
				{listing.containerIsolation
					? 'gVisor containers'
					: VIRTUAL_MACHINE_ISOLATION_LABEL}
			</SettingsRow>
			{#if listing.gpuConnection}
				<SettingsRow
					label="GPU connection"
					info={GPU_CONNECTION_INFO[listing.gpuConnection]}
				>
					{GPU_CONNECTION_LABELS[listing.gpuConnection]}
				</SettingsRow>
			{/if}
		</SettingsRows>
	</SectionCard>
	<SectionCard
		title="Pricing"
		info="Snapflow price. Billed per second of use; traffic is included."
		body="flush"
	>
		<SettingsRows>
			<SettingsRow label="Running" info={RUNNING_INFO}>
				<Money microUsd={listing.hourlyPriceMicroUsd} unit="/h" />
			</SettingsRow>
			<SettingsRow label="Stopped" info={STOPPED_INFO}>
				<Money microUsd={listing.stoppedHourlyPriceMicroUsd} unit="/h" />
			</SettingsRow>
			<SettingsRow
				label="Whole machine"
				info="Rented only while nothing else runs on it"
			>
				<Money microUsd={listing.wholeMachineHourlyPriceMicroUsd} unit="/h" />
			</SettingsRow>
			{#if listing.gpuCount > 0 && listing.gpuOnly}
				<SettingsRow
					label="Work"
					info="A machine that rents out its GPU takes no other work"
				>
					GPU work only
				</SettingsRow>
			{/if}
			{#if listing.interruptibleOnly}
				<SettingsRow
					label="Rental type"
					info="The GPU draws the screen of its host, so its work can be stopped at any time. The price shown is the interruptible price"
				>
					Interruptible only
				</SettingsRow>
			{/if}
		</SettingsRows>
	</SectionCard>
	<ListingHostCard />
	<SectionCard title="Details" body="flush">
		<SettingsRows>
			<SettingsCopyRow
				label="ID"
				value={listing.machineId}
				copyLabel="Copy machine ID"
			/>
			<SettingsRow label="Location">
				{locationLabel(listing.location)}
			</SettingsRow>
			<SettingsRow label="Category">
				{MACHINE_CATEGORY_LABELS[listing.category]}
			</SettingsRow>
			<SettingsRow label="Measured">
				<Timestamp value={listing.measuredAt} />
			</SettingsRow>
		</SettingsRows>
	</SectionCard>
</ListingPageFrame>
