<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { hostTaxProfileQueryOptions } from '#lib/api/host-tax-profile.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import QueryView from '#lib/components/feedback/query-view.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';
import {
	TAX_FORM_KIND_LABELS,
	TAX_PROFILE_STATUS_LABELS,
	TAX_PROFILE_STATUS_STATES,
} from '#lib/features/tax/lib/tax-profile.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import ArrowRight from '~icons/keyline-icons/arrow-right-two-tone';

const permission = getOrganizationPermission();
const readable = $derived(permission.can({ payouts: ['read'] }));
const query = createQuery(() => ({
	...hostTaxProfileQueryOptions(),
	enabled: readable,
}));
</script>

{#if readable}
	<QueryView {query} errorMessage="Couldn't load the tax form" pending={null}>
		{#snippet children(profile)}
			<SectionCard title="Tax form">
				<SettingsRow
					label="Status"
					description="Snapflow needs a tax form on file before it pays out earnings past the yearly reporting threshold."
					layout="inline"
				>
					<ResourceStateBadge
						state={TAX_PROFILE_STATUS_STATES[profile.status]}
						label={TAX_PROFILE_STATUS_LABELS[profile.status]}
					/>
					{#if profile.formKind}
						<span class="text-(--text-muted) text-sm"
							>{TAX_FORM_KIND_LABELS[profile.formKind]}</span
						>
					{/if}
					<Chip
						size="compact"
						rightIcon={ArrowRight}
						href={resolvePath(Path.HOST_TAX)}
						aria-label="Manage tax form"
					>
						Manage
					</Chip>
				</SettingsRow>
			</SectionCard>
		{/snippet}
	</QueryView>
{/if}
