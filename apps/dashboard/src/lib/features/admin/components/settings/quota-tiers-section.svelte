<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { QuotaTier, Settings } from '@snapflow/api-client';
import { createMutation, useQueryClient } from '@tanstack/svelte-query';
import { updateSettingsMutationOptions } from '#lib/api/admin/platform-settings.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import SettingsResourceRow from '#lib/components/settings/settings-resource-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { ConfirmTone, confirm } from '#lib/components/ui/modal/confirm.ts';
import { ModalSize } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import {
	appendedQuotaTier,
	quotaTierSummary,
	replacedQuotaTier,
} from '#lib/features/admin/lib/settings/quota-tier-fields.ts';
import { handleSettingsSaveError } from '#lib/features/admin/lib/settings/settings-save-error.ts';
import SettingsGroupCell from '#lib/features/organizations/components/settings/settings-group-cell.svelte';
import { tierLabel } from '#lib/features/organizations/lib/quota-tiers.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Pen from '~icons/keyline-icons/pen-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';
import QuotaTierModal from './quota-tier-modal.svelte';

interface QuotaTiersSectionProps {
	settings: Settings;
}

let { settings }: QuotaTiersSectionProps = $props();

const queryClient = useQueryClient();
const update = createMutation(() => updateSettingsMutationOptions(queryClient));
const tiers = $derived(settings.quotaTiers);
const lastTier = $derived(tiers.at(-1));

function save(quotaTiers: QuotaTier[]): Promise<unknown> {
	return update.mutateAsync(
		{ changes: { quotaTiers }, settings },
		{ onError: (error) => handleSettingsSaveError(queryClient, error) }
	);
}

function addTier(): void {
	update.mutate(
		{ changes: { quotaTiers: appendedQuotaTier(tiers) }, settings },
		{ onError: (error) => handleSettingsSaveError(queryClient, error) }
	);
}

function openEdit(tier: QuotaTier): void {
	void modals.open(
		QuotaTierModal,
		{
			tier,
			onSave: (edited: QuotaTier) => save(replacedQuotaTier(tiers, edited)),
		},
		{ size: ModalSize.Sheet }
	);
}

function tierActions(tier: QuotaTier): ResourceRowAction[] {
	const actions: ResourceRowAction[] = [
		{
			icon: Pen,
			label: 'Edit',
			onSelect: () => openEdit(tier),
		},
	];
	if (tier === lastTier && tiers.length > 1) {
		actions.push({
			icon: Bin2,
			label: 'Remove',
			destructive: true,
			onSelect: () => confirmRemove(tier),
		});
	}
	return actions;
}

function confirmRemove(removed: QuotaTier): void {
	void confirm({
		title: 'Remove quota tier',
		text: [
			'Are you sure you want to remove ',
			{ text: tierLabel(removed.tier), bold: true },
			'? ',
			{
				text: 'Organizations in it fall back to the tier below on the next sweep.',
				error: true,
			},
		],
		confirmLabel: 'Remove quota tier',
		tone: ConfirmTone.Danger,
		action: () => save(tiers.filter((tier) => tier.tier !== removed.tier)),
	});
}
</script>

<SectionCard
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
			onclick={addTier}
		>
			Add tier
		</Chip>
	</SettingsGroupCell>
</SectionCard>
