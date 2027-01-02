<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const NO_RATES_REASON = 'Set rates first';
const LISTING_WRITE_REASON = 'Ask a member who manages listings';
const MACHINE_WRITE_REASON = 'Ask a member who manages machines';
const PAYOUT_MANAGE_REASON = 'Ask a member who manages payouts';
const MACHINE_HOUR_UNIT = 'hour';
</script>

<script lang="ts">
import { getWebsiteLinks } from '#lib/api/public-config.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import StatusBlock from '#lib/components/detail/status-block.svelte';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import { FIELD_WIDTH_CLASS } from '#lib/components/form/field-layout.ts';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import EmptyCell from '#lib/components/resource/table/empty-cell.svelte';
import { EMPTY_CELL_PLACEHOLDER } from '#lib/components/resource/table/resource-table.ts';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import Badge from '#lib/components/ui/badge.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import ChipSwitch from '#lib/components/ui/chip/chip-switch.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Skeleton, {
	SKELETON_SECTION_ROWS,
} from '#lib/components/ui/skeleton/skeleton.svelte';
import Switch from '#lib/components/ui/switch.svelte';
import { statusBadgeVariant } from '#lib/features/earnings/lib/earnings-status.ts';
import {
	formatRatePer,
	hostRateFields,
} from '#lib/features/host-pricing/lib/rate-fields.ts';
import MachinePageFrame from '#lib/features/machines/components/detail/machine-page-frame.svelte';
import MachineVerificationSections from '#lib/features/machines/components/listing/machine-verification-sections.svelte';
import {
	rentedCapacityLabel,
	UTILIZATION_WINDOWS,
	utilizationInfo,
} from '#lib/features/machines/lib/detail/machine-utilization.ts';
import { verificationSummary } from '#lib/features/machines/lib/detail/machine-verification.ts';
import { MACHINE_SCHEDULING_OPTIONS } from '#lib/features/machines/lib/list/machine-list-params.ts';
import {
	formatTrafficBytes,
	LISTING_SWITCH,
} from '#lib/features/machines/lib/listing/host-listing.ts';
import {
	isListed,
	machineListingStatusCopy,
} from '#lib/features/machines/lib/listing/machine-listing-status.ts';
import { MachinePage } from '#lib/features/machines/lib/machine-routes.ts';
import { getMachineDetail } from '#lib/features/machines/state/machine-detail.svelte.ts';
import {
	LISTING_BLOCKER_REASON,
	ListingBlocker,
	MachineListingState,
} from '#lib/features/machines/state/machine-listing.svelte.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import ArrowRight from '~icons/keyline-icons/arrow-right-two-tone';
import Globe from '~icons/keyline-icons/globe-two-tone';
import Store from '~icons/keyline-icons/store-two-tone';

const detail = getMachineDetail();
const listing = new MachineListingState();
const host = $derived(listing.host);
const status = $derived(host ? machineListingStatusCopy(host) : null);
const { hostTermsHref } = getWebsiteLinks();
const writeReason = $derived(
	listing.canWrite ? undefined : LISTING_WRITE_REASON
);
const ratesReason = $derived(
	writeReason ??
		(listing.blocker === ListingBlocker.Benchmark
			? LISTING_BLOCKER_REASON[ListingBlocker.Benchmark]
			: undefined)
);
</script>

{#snippet editRatesAction()}
	<Chip
		variant="secondary"
		size="compact"
		disabledReason={ratesReason}
		onclick={listing.editRates}
	>
		{host?.currentPriceCard ? 'Edit rates' : 'Set rates'}
	</Chip>
{/snippet}

{#snippet verificationAction()}
	{#if listing.verification.data}
		<Chip
			variant="ghost"
			size="compact"
			aria-label="Verification details"
			onclick={() => (listing.verificationOpen = true)}
		>
			Details
		</Chip>
	{/if}
{/snippet}

{#snippet capSuffix()}
	<ChipInputSuffix>GB/month</ChipInputSuffix>
{/snippet}

{#snippet setRatesNoticeAction()}
	<Chip
		variant="secondary"
		size="compact"
		disabledReason={writeReason}
		onclick={listing.editRates}
	>
		Set rates
	</Chip>
{/snippet}

{#snippet setWalletNoticeAction()}
	<Chip
		variant="secondary"
		size="compact"
		disabledReason={listing.payout.canManage ? undefined : PAYOUT_MANAGE_REASON}
		onclick={listing.changeWallet}
	>
		Set payout wallet
	</Chip>
{/snippet}

{#snippet termsNoticeAction()}
	<Chip
		variant="secondary"
		size="compact"
		href={hostTermsHref}
		target="_blank"
		rel="noopener noreferrer"
	>
		Host terms
	</Chip>
{/snippet}

{#snippet notListedAction()}
	<Chip variant="primary" rightIcon={ArrowRight} onclick={listing.openPublish}>
		List machine
	</Chip>
{/snippet}

<MachinePageFrame page={MachinePage.Listing}>
	{#if listing.loading}
		<Skeleton class="h-7" repeat={SKELETON_SECTION_ROWS} fade />
	{:else if listing.loadError && !host}
		<FeedbackState
			variant="inline"
			tone="error"
			resource="the listing"
			onRetry={() => void detail.hostMachines.refetch()}
		/>
	{:else if !host}
		<StatusBlock
			bordered
			icon={Store}
			title="Not listed yet"
			description="The listing appears once the machine reports its hardware."
		/>
	{:else}
		{#if listing.blocker === ListingBlocker.Benchmark}
			<Notice
				tone="warning"
				title={LISTING_BLOCKER_REASON[ListingBlocker.Benchmark]}
				action={verificationAction}
			/>
		{:else if listing.blocker === ListingBlocker.Rates}
			<Notice
				tone="warning"
				title={LISTING_BLOCKER_REASON[ListingBlocker.Rates]}
				action={setRatesNoticeAction}
			/>
		{:else if listing.blocker === ListingBlocker.PayoutWallet}
			<Notice
				tone="warning"
				title={LISTING_BLOCKER_REASON[ListingBlocker.PayoutWallet]}
				action={setWalletNoticeAction}
			/>
		{:else if listing.blocker === ListingBlocker.HostTerms}
			<Notice
				tone="warning"
				title={LISTING_BLOCKER_REASON[ListingBlocker.HostTerms]}
				action={termsNoticeAction}
			/>
		{/if}
		{#if !isListed(host) && listing.canList}
			<StatusBlock
				bordered
				icon={Globe}
				title="Not listed"
				description="List the machine to let renters run sandboxes and services on it at your rates."
				actions={notListedAction}
			/>
		{/if}

		<SectionCard title="Access" body="flush">
			<SettingsRows>
				<SettingsRow label="Status">
					{#if status}
						<Badge
							size="sm"
							variant={statusBadgeVariant(status)}
							tooltip={status.description ?? undefined}
						>
							{status.label}
						</Badge>
					{/if}
				</SettingsRow>
				<SettingsRow
					label="Availability"
					description="A paused machine takes no new sandboxes or services. What already runs on it keeps running."
					disabledReason={listing.canPause
						? listing.availabilityReason
						: MACHINE_WRITE_REASON}
				>
					<ChipSwitch
						aria-label="Machine availability"
						size="compact"
						options={MACHINE_SCHEDULING_OPTIONS}
						value={listing.availability}
						disabled={!listing.canPause ||
							listing.availabilityReason !== undefined}
						onChange={(availability) => {
							if (!listing.pausePending) listing.setAvailability(availability);
						}}
					/>
				</SettingsRow>
				<SettingsRow
					label="Listing"
					description="A listed machine can be rented by other teams at your rates."
					disabledReason={writeReason ?? listing.listReason}
				>
					<ChipSwitch
						aria-label="Listing"
						size="compact"
						options={LISTING_SWITCH}
						bind:value={
							() => host.listing.visibility,
							(visibility) => {
	if (!listing.saving) listing.setVisibility(visibility);
}
						}
						disabled={!listing.canWrite || listing.listReason !== undefined}
					/>
				</SettingsRow>
			</SettingsRows>
		</SectionCard>
	{/if}
	{#if host}
		<SectionCard
			title="Rates"
			info="What Snapflow pays you per resource. Snapflow sets its own prices for customers."
			actions={editRatesAction}
			body="flush"
		>
			<SettingsRows>
				<SettingsRow label="Whole machine">
					{#if host.currentPriceCard}
						<span class="tabular-nums">
							{formatRatePer(
								host.currentPriceCard.machineHourMicroUsd,
								MACHINE_HOUR_UNIT
							)}
						</span>
					{:else}
						<span class="text-(--text-subtle)">{NO_RATES_REASON}</span>
					{/if}
				</SettingsRow>
				{#if host.currentPriceCard}
					{const card = $derived(host.currentPriceCard)}
					{#each hostRateFields(card.gpuCount > 0) as field (field.key)}
						<SettingsRow label={field.label}>
							{formatRatePer(card[field.key], field.unit)}
						</SettingsRow>
					{/each}
				{/if}
			</SettingsRows>
			{#if !host.currentPriceCard}
				<StatusBlock
					icon={Store}
					title="No rates yet"
					description="Set what you keep per vCPU, memory, GPU and disk before listing."
				/>
			{/if}
		</SectionCard>

		<SectionCard
			title="Utilization"
			info={utilizationInfo(host.utilization)}
			body="flush"
		>
			<SettingsRows>
				{#each UTILIZATION_WINDOWS as window (window.key)}
					<SettingsRow label={window.label}>
						{rentedCapacityLabel(host.utilization, window.key) ??
							EMPTY_CELL_PLACEHOLDER}
					</SettingsRow>
				{/each}
				<SettingsRow label="Egress this month">
					{#if listing.egressBytes === null}
						<EmptyCell />
					{:else}
						{formatTrafficBytes(listing.egressBytes)}
					{/if}
				</SettingsRow>
			</SettingsRows>
		</SectionCard>

		<SectionCard title="Rental" body="flush">
			<SettingsRows>
				<SettingsRow
					label="Interruptible sandboxes"
					description="Rent idle capacity at your interruptible share. On-demand sandboxes stop them when they need the machine."
					disabledReason={writeReason}
				>
					{#snippet control(id, describedBy)}
						<Switch
							{id}
							aria-describedby={describedBy}
							bind:checked={
								() => host.listing.interruptibleEnabled,
								(interruptibleEnabled) => {
	if (!listing.saving) listing.save({ interruptibleEnabled });
}
							}
							disabled={!listing.canWrite}
						/>
					{/snippet}
				</SettingsRow>
				<SettingsRow
					label="Monthly traffic cap"
					description="After this much monthly traffic the machine takes no new sandboxes or services."
					error={listing.trafficCapError}
					disabledReason={writeReason}
				>
					{#snippet control(id, describedBy)}
						<ChipInput
							class={FIELD_WIDTH_CLASS.medium}
							{id}
							aria-describedby={describedBy}
							inputmode="numeric"
							placeholder="No cap"
							disabled={!listing.canWrite}
							readonly={listing.saving}
							error={listing.trafficCapError !== null}
							aria-invalid={listing.trafficCapError !== null || undefined}
							value={listing.trafficCapText}
							oninput={(event) =>
								(listing.trafficCapDraft = event.currentTarget.value)}
							onblur={listing.commitTrafficCap}
							onkeydown={(event) => {
								if (event.key === 'Enter') event.currentTarget.blur();
							}}
							endAdornment={capSuffix}
						/>
					{/snippet}
				</SettingsRow>
				{#if host.listing.trafficCapReachedAt}
					<SettingsRow label="Cap reached">
						<span class="text-(--warning)">
							{formatDateTime(host.listing.trafficCapReachedAt)}
						</span>
					</SettingsRow>
				{/if}
			</SettingsRows>
		</SectionCard>

		<SectionCard title="Verification" actions={verificationAction} body="flush">
			<SettingsRows>
				<SettingsRow label="Tier">
					{#if listing.verification.data}
						<span class="truncate">
							{verificationSummary(listing.verification.data)}
						</span>
					{:else if listing.verification.isError}
						<span class="text-(--text-subtle)">Unavailable</span>
					{:else}
						<Skeleton class="h-4 w-32" />
					{/if}
				</SettingsRow>
			</SettingsRows>
		</SectionCard>
	{/if}
</MachinePageFrame>

<ResourceDetailsPanel
	open={listing.verificationOpen && listing.verification.data !== undefined}
	title="Verification"
	onClose={() => (listing.verificationOpen = false)}
>
	{#if listing.verification.data}
		<MachineVerificationSections
			verification={listing.verification.data}
			canRequestBenchmark={listing.canWrite}
			requesting={listing.benchmark.isPending}
			onRequestBenchmark={listing.requestBenchmark}
		/>
	{/if}
</ResourceDetailsPanel>
