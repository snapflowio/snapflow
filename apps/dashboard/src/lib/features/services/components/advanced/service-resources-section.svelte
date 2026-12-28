<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { CpuClass } from '@snapflow/api-client';
import { BYTES_PER_MIB } from '@snapflow/schemas/common/constants/byte.constants';
import { MAXIMUM_SANDBOX_GPUS } from '@snapflow/schemas/sandbox/constants/sandbox.constants';
import * as z from 'zod';
import { wholeNumberText } from '#lib/utils/format.ts';

const MINIMUM_RESOURCE = 1;

const resourcesFormSchema = z.object({
	cpu: wholeNumberText({ minimum: MINIMUM_RESOURCE }),
	cpuClass: z.enum(CpuClass),
	memoryGiB: wholeNumberText({ minimum: MINIMUM_RESOURCE }),
	diskGiB: wholeNumberText({ minimum: MINIMUM_RESOURCE }),
	gpu: z.boolean(),
	gpuType: z.string(),
	interruptible: z.boolean(),
	sharedMemoryMiB: wholeNumberText({
		minimum: MINIMUM_RESOURCE,
		optional: true,
	}),
});
</script>

<script lang="ts">
import { ServiceKind } from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createQuery } from '@tanstack/svelte-query';
import { organizationUsageQueryOptions } from '#lib/api/organizations/limits.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import { mebibytes } from '#lib/components/form/unit-adornments.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import {
	appliesNote,
	type ServiceResourcesSectionProps,
} from '#lib/features/services/lib/service-settings.ts';
import CpuClassField from '#lib/features/workloads/components/cpu-class-field.svelte';
import RentalTypeField from '#lib/features/workloads/components/rental-type-field.svelte';
import ResourceSizeFields from '#lib/features/workloads/components/resource-size-fields.svelte';
import {
	ANY_GPU_MODEL,
	gpuModelOptions,
} from '#lib/features/workloads/lib/gpu.ts';
import { toOptionalNumber } from '#lib/utils/format.ts';

let { settings, canWrite, onSave }: ServiceResourcesSectionProps = $props();

const usage = createQuery(() => ({
	...organizationUsageQueryOptions(),
	enabled: settings.kind !== ServiceKind.Database,
}));
const isDatabase = $derived(settings.kind === ServiceKind.Database);
const isCompose = $derived(settings.kind === ServiceKind.Compose);
const sharedMemoryBytes = $derived(
	'shmSizeBytes' in settings ? settings.shmSizeBytes : null
);

const form = createAppForm(() => ({
	defaultValues: {
		cpu: String(settings.resources.cpu),
		cpuClass: settings.resources.cpuClass,
		memoryGiB: String(settings.resources.memoryGiB),
		diskGiB: String(settings.resources.diskGiB),
		gpu: settings.resources.gpu > 0,
		gpuType: settings.resources.gpuType ?? ANY_GPU_MODEL,
		interruptible: settings.resources.interruptible,
		sharedMemoryMiB: sharedMemoryBytes
			? String(Math.round(sharedMemoryBytes / BYTES_PER_MIB))
			: '',
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: resourcesFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const sharedMemoryMiB = toOptionalNumber(value.sharedMemoryMiB);
		const saved = await submitMutation(() =>
			onSave({
				cpu: Number(value.cpu),
				cpuClass: value.cpuClass,
				memoryGiB: Number(value.memoryGiB),
				diskGiB: Number(value.diskGiB),
				...(!isDatabase && {
					gpu: value.gpu ? MAXIMUM_SANDBOX_GPUS : 0,
					gpuType: (value.gpu && value.gpuType) || null,
					interruptible: value.gpu && value.interruptible,
				}),
				...(!isCompose && {
					shmSizeBytes:
						sharedMemoryMiB === undefined
							? null
							: sharedMemoryMiB * BYTES_PER_MIB,
				}),
			})
		);
		if (saved) formApi.reset(value);
	},
}));
const usesGpu = form.useSelector((state) => state.values.gpu);
</script>

<form.AppForm>
	<FormCard
		title="Limits"
		description={isCompose
			? 'All containers of the project share this.'
			: 'The most each replica can use.'}
		footerNote={appliesNote(settings.kind)}
		canSave={canWrite}
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			{#if !usesGpu.current}
				<form.AppField name="cpuClass">
					{#snippet children()}
						<CpuClassField />
					{/snippet}
				</form.AppField>
			{/if}
			<ResourceSizeFields>
				{#snippet field(name, control)}
					<form.AppField {name}>
						{#snippet children()}
							{@render control()}
						{/snippet}
					</form.AppField>
				{/snippet}
			</ResourceSizeFields>
			{#if !isCompose}
				<form.AppField name="sharedMemoryMiB">
					{#snippet children(field)}
						<field.TextField
							label="Shared memory (optional)"
							width="short"
							inputmode="numeric"
							placeholder="64"
							endAdornment={mebibytes}
							hint="Size of /dev/shm. Databases and browsers often need more."
						/>
					{/snippet}
				</form.AppField>
			{/if}
		</SettingsRows>
		{#if !isDatabase}
			<SettingsRows title="GPU">
				<form.AppField name="gpu">
					{#snippet children(field)}
						<field.SwitchField
							label="Use a GPU"
							description={isCompose
								? 'Services that ask for a GPU in the Compose file share one GPU.'
								: 'Each replica gets a whole GPU.'}
						/>
					{/snippet}
				</form.AppField>
				{#if usesGpu.current}
					<form.AppField name="gpuType">
						{#snippet children(field)}
							<field.SelectField
								label="GPU model"
								options={gpuModelOptions(
									usage.data?.quotaUsage.allowedGpuTypes
								)}
								searchable
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="interruptible">
						{#snippet children()}
							<RentalTypeField />
						{/snippet}
					</form.AppField>
				{/if}
			</SettingsRows>
		{/if}
	</FormCard>
</form.AppForm>
