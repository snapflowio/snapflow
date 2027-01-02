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
import QueryView from '#lib/components/feedback/query-view.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import {
	HOST_VERIFICATION_KIND_LABELS,
	HOST_VERIFICATION_KIND_OPTIONS,
	HOST_VERIFICATION_STATUS_LABELS,
} from '#lib/features/listings/lib/host-verification.ts';
import { HostVerificationRequest } from '#lib/features/listings/state/host-verification-request.svelte.ts';
import { formatDate } from '#lib/utils/format.ts';

const verification = new HostVerificationRequest();
const writeReason = $derived(
	verification.canWrite ? undefined : 'Ask a member who manages listings'
);
</script>

<SectionCard title="Verification">
	<QueryView
		query={verification.query}
		errorMessage="Couldn't load the verification"
	>
		{#snippet children(current)}
			<SettingsRow
				label="Status"
				description="Staff check your business, and for datacenter hosts where your machines run. Verified hosts get a badge on their listings and can serve projects that only use Verified machines."
				layout="inline"
			>
				<ResourceStateBadge
					state={current.status}
					label={HOST_VERIFICATION_STATUS_LABELS[current.status]}
				/>
				{#if current.kind}
					<span class="text-(--text-muted) text-sm"
						>{HOST_VERIFICATION_KIND_LABELS[current.kind]}</span
					>
				{/if}
			</SettingsRow>
			{#if current.expiresAt}
				<SettingsRow
					label="Valid until"
					description="Staff check Verified hosts again every year."
					layout="inline"
				>
					{formatDate(current.expiresAt)}
				</SettingsRow>
			{/if}
			{#if current.note}
				<SettingsRow label="Staff note" layout="inline">
					{current.note}
				</SettingsRow>
			{/if}
			{#if verification.canRequest}
				<SettingsRow
					label="Request verification"
					description="Staff contact you to collect what the review needs."
					layout="inline"
					disabledReason={writeReason}
				>
					<ChipDropdown
						size="compact"
						aria-label="Verification kind"
						options={HOST_VERIFICATION_KIND_OPTIONS}
						value={verification.kind}
						onChange={verification.select}
						disabled={!verification.canWrite || verification.requesting}
					/>
					<Chip
						variant="primary"
						size="compact"
						aria-label="Request verification"
						loading={verification.requesting}
						disabled={!verification.canWrite}
						onclick={verification.request}
					>
						Request
					</Chip>
				</SettingsRow>
			{/if}
		{/snippet}
	</QueryView>
</SectionCard>
