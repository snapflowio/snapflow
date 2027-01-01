<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import {
	newUlimitRow,
	ulimitOptions,
	ulimitRows,
	ulimitsFormSchema,
	ulimitsFromRows,
} from '#lib/features/services/lib/forms/ulimits-form.ts';
import { recoverFocus } from '#lib/features/services/lib/recover-focus.ts';
import {
	APPLIES_ON_RELOAD_NOTE,
	type ServiceSettingsSectionProps,
} from '#lib/features/services/lib/service-settings.ts';
import Bin2 from '~icons/keyline-icons/bin-2-two-tone';
import Plus from '~icons/keyline-icons/plus-two-tone';

let { settings, canWrite, onSave }: ServiceSettingsSectionProps = $props();

let addButton = $state<HTMLButtonElement | HTMLAnchorElement | null>(null);

const form = createAppForm(() => ({
	defaultValues: { ulimits: ulimitRows(settings.ulimits) },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: ulimitsFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const saved = await submitMutation(() =>
			onSave({ ulimits: ulimitsFromRows(value.ulimits) })
		);
		if (saved) formApi.reset(value);
	},
}));
</script>

<form.AppForm>
	<FormCard
		title="Ulimits"
		description="Linux limits for the processes in each container. Databases often need more open files. Use -1 for no limit."
		footerNote={APPLIES_ON_RELOAD_NOTE}
		body="padded"
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<form.AppField name="ulimits" mode="array">
			{#snippet children(list)}
				{const rows = $derived(list.state.value)}
				{#each rows as _, index (index)}
					<fieldset
						aria-label={`Limit ${index + 1}`}
						class="grid min-w-0 grid-cols-2 items-start gap-x-3 gap-y-3 border-border not-first:border-t not-first:pt-4 @xl/card:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] @xl/card:not-first:border-t-0 @xl/card:not-first:pt-0"
					>
						<form.AppField name={`ulimits[${index}].name`}>
							{#snippet children(field)}
								<field.SelectField
									class="col-span-2 @xl/card:col-span-1"
									label="Limit"
									options={ulimitOptions(rows)}
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name={`ulimits[${index}].soft`}>
							{#snippet children(field)}
								<field.TextField label="Soft" />
							{/snippet}
						</form.AppField>
						<form.AppField name={`ulimits[${index}].hard`}>
							{#snippet children(field)}
								<field.TextField label="Hard" />
							{/snippet}
						</form.AppField>
						<IconButton
							size="md"
							class="@xl/card:mt-6.5"
							label={`Remove limit ${index + 1}`}
							icon={Bin2}
							onclick={() => {
								void list.removeValue(index);
								void recoverFocus(() => addButton);
							}}
						/>
					</fieldset>
				{:else}
					<p class="text-(--text-muted) text-sm">
						No limits set. The container uses the defaults.
					</p>
				{/each}
				{#if canWrite}
					<Chip
						bind:ref={addButton}
						class="self-start"
						variant="secondary"
						size="compact"
						leftIcon={Plus}
						onclick={() => list.pushValue(newUlimitRow(rows))}
					>
						Add limit
					</Chip>
				{/if}
			{/snippet}
		</form.AppField>
	</FormCard>
</form.AppForm>
