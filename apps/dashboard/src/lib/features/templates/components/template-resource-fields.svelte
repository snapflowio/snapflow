<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Template } from '@snapflow/api-client';
import type { TemplateResourceFloors } from '#lib/features/templates/lib/template-resources.ts';
import type { TemplateDeployForm } from '#lib/features/templates/state/template-deploy.svelte.ts';

const VOLUME_UNIT = 'GiB';
const BACKED_UP_NOTE = 'Backed up automatically.';

interface TemplateResourceFieldsProps {
	form: TemplateDeployForm;
	template: Template;
	floors: TemplateResourceFloors;
	disabled: boolean;
}
</script>

<script lang="ts">
import { TemplateGpuMode } from '@snapflow/api-client';
import { TEMPLATE_NO_GPU } from '@snapflow/schemas/template/constants/template.constants';
import ChipInputSuffix from '#lib/components/ui/chip/chip-input-suffix.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import {
	TEMPLATE_RESOURCE_KEYS,
	TEMPLATE_RESOURCE_LABEL,
	TEMPLATE_RESOURCE_UNIT,
} from '#lib/features/templates/lib/template-resources.ts';
import { sentenceCase } from '#lib/utils/text.ts';

let { form, template, floors, disabled }: TemplateResourceFieldsProps =
	$props();

const gpu = $derived(template.resources.gpu);
</script>

{#snippet unit(text: string)}
	<ChipInputSuffix>{text}</ChipInputSuffix>
{/snippet}

<div class="grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-3">
	{#each TEMPLATE_RESOURCE_KEYS as key (key)}
		{#snippet suffix()}
			{@render unit(TEMPLATE_RESOURCE_UNIT[key])}
		{/snippet}
		<form.AppField name={`resources.${key}`}>
			{#snippet children(field)}
				<field.TextField
					label={TEMPLATE_RESOURCE_LABEL[key]}
					hint={`Minimum ${floors[key]}`}
					inputmode="numeric"
					endAdornment={suffix}
					{disabled}
				/>
			{/snippet}
		</form.AppField>
	{/each}
</div>

{#each template.volumes as volume (volume.name)}
	{#snippet volumeSuffix()}
		{@render unit(VOLUME_UNIT)}
	{/snippet}
	<form.AppField name={`volumes.${volume.name}`}>
		{#snippet children(field)}
			<field.TextField
				label={`${sentenceCase(volume.name)} volume`}
				hint={volume.backup
					? `${volume.description} ${BACKED_UP_NOTE}`
					: volume.description}
				inputmode="numeric"
				endAdornment={volumeSuffix}
				{disabled}
			/>
		{/snippet}
	</form.AppField>
{/each}

{#if gpu !== TEMPLATE_NO_GPU}
	<Notice
		title={gpu.mode === TemplateGpuMode.Required
			? `Needs a GPU with at least ${gpu.minimumMemoryGiB} GiB of memory`
			: 'A GPU is used when you pick a GPU option above'}
	/>
{/if}
