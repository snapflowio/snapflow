<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Pencil from '@lucide/svelte/icons/pencil';
import Plus from '@lucide/svelte/icons/plus';
import type { QuotaTier, Settings } from '@snapflow/api-client';
import { createMutation, useQueryClient } from '@tanstack/svelte-query';
import { updateSettingsMutationOptions } from '#lib/api/admin/platform-settings.ts';
import Trash from '#lib/components/icons/trash.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import SettingsResourceRow from '#lib/components/settings/settings-resource-row.svelte';
import SettingsSection from '#lib/components/settings/settings-section.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipModalConfirm from '#lib/components/ui/chip-modal/chip-modal-confirm.svelte';
import {
	appendedQuotaTier,
	quotaTierSummary,
	replacedQuotaTier,
} from '#lib/features/admin/lib/settings/quota-tier-fields.ts';
import { handleSettingsSaveError } from '#lib/features/admin/lib/settings/settings-save-error.ts';
import SettingsGroupCell from '#lib/features/organizations/components/settings/settings-group-cell.svelte';
import { tierLabel } from '#lib/features/organizations/lib/quota-tiers.ts';
import QuotaTierModal from './quota-tier-modal.svelte';

interface QuotaTiersSectionProps {
	settings: Settings;
}

let { settings }: QuotaTiersSectionProps = $props();

const queryClient = useQueryClient();
const update = createMutation(() => updateSettingsMutationOptions(queryClient));
let editing = $state.raw<QuotaTier | null>(null);
let removing = $state.raw<QuotaTier | null>(null);
const tiers = $derived(settings.quotaTiers);
const lastTier = $derived(tiers.at(-1));

function save(quotaTiers: QuotaTier[], onSaved?: () => void) {
	update.mutate(
		{ changes: { quotaTiers }, settings },
		{
			onSuccess: onSaved,
			onError: (error) => handleSettingsSaveError(queryClient, error),
		}
	);
}

function tierActions(tier: QuotaTier): ResourceRowAction[] {
	const actions: ResourceRowAction[] = [
		{
			icon: Pencil,
			label: 'Edit',
			onSelect: () => {
				editing = tier;
			},
		},
	];
	if (tier === lastTier && tiers.length > 1) {
		actions.push({
			icon: Trash,
			label: 'Remove',
			destructive: true,
			onSelect: () => {
				removing = tier;
			},
		});
	}
	return actions;
}

function confirmRemove() {
	if (!removing) return;
	const removed = removing.tier;
	save(
		tiers.filter((tier) => tier.tier !== removed),
		() => {
			removing = null;
		}
	);
}
</script>

<SettingsSection
	title="Quota tiers"
	description="Limits organizations earn from a verified email and confirmed deposits. Existing organizations move tiers on the next sweep."
>
	{#each tiers as tier (tier.tier)}
		<SettingsResourceRow
			title={tierLabel(tier.tier)}
			meta={quotaTierSummary(tier)}
			actionsLabel={`${tierLabel(tier.tier)} actions`}
			actions={tierActions(tier)}
		/>
	{/each}
	<SettingsGroupCell>
		<Chip
			variant="secondary"
			size="compact"
			leftIcon={Plus}
			disabled={update.isPending}
			onclick={() => save(appendedQuotaTier(tiers))}
		>
			Add tier
		</Chip>
	</SettingsGroupCell>
</SettingsSection>
{#if editing}
	<QuotaTierModal
		bind:open={
			() => editing !== null,
			(open) => {
	if (!open) editing = null;
}
		}
		tier={editing}
		pending={update.isPending}
		onSave={(tier) =>
			save(replacedQuotaTier(tiers, tier), () => {
				editing = null;
			})}
	/>
{/if}
<ChipModalConfirm
	bind:open={
		() => removing !== null,
		(open) => {
	if (!open) removing = null;
}
	}
	title="Remove quota tier"
	text={[
		'Are you sure you want to remove ',
		{ text: removing ? tierLabel(removing.tier) : 'this tier', bold: true },
		'? ',
		{
			text: 'Organizations in it fall back to the tier below on the next sweep.',
			error: true,
		},
	]}
	pending={update.isPending}
	onsubmit={confirmRemove}
>
	{#snippet confirm()}
		<Chip
			loading={update.isPending}
			type="submit"
			variant="destructive"
			disabled={update.isPending}
		>
			Remove
		</Chip>
	{/snippet}
</ChipModalConfirm>
