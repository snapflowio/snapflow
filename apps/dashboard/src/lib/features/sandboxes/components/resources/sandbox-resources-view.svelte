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
import { createMutation, createQuery } from '@tanstack/svelte-query';
import { organizationLimitsQueryOptions } from '#lib/api/organizations/limits.ts';
import { resizeSandboxMutationOptions } from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import { sandboxResourcesSchema } from '#lib/features/sandboxes/lib/sandbox-configuration.ts';
import { sandboxGpuLabel } from '#lib/features/sandboxes/lib/sandbox-gpu.ts';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import {
	resizeBlockedReason,
	SANDBOX_ACTION_PENDING_REASON,
} from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import CpuClassField from '#lib/features/workloads/components/cpu-class-field.svelte';
import ResourceSizeFields from '#lib/features/workloads/components/resource-size-fields.svelte';

const detail = getSandboxDetail();
const sandbox = $derived(detail.sandbox);
const limitsQuery = createQuery(() => organizationLimitsQueryOptions());
const resize = createMutation(() => resizeSandboxMutationOptions(sandbox.id));
const blockedReason = $derived.by(() => {
	if (!detail.canWrite) return null;
	return detail.pending
		? SANDBOX_ACTION_PENDING_REASON
		: resizeBlockedReason(sandbox);
});

const form = createAppForm(() => ({
	defaultValues: {
		cpu: String(sandbox.cpu),
		cpuClass: sandbox.cpuClass,
		memoryGiB: String(sandbox.memory),
		diskGiB: String(sandbox.disk),
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: sandboxResourcesSchema(limitsQuery.data) },
	onSubmit: async ({ value, formApi }) => {
		const saved = await submitMutation(() =>
			resize.mutateAsync({
				cpu: Number(value.cpu),
				cpuClass: value.cpuClass,
				memory: Number(value.memoryGiB),
				disk: Number(value.diskGiB),
			})
		);
		if (saved) formApi.reset(value);
	},
}));
</script>

<SandboxPageFrame page={SandboxPage.Resources}>
	<form.AppForm>
		<FormCard
			title="Size"
			description="The most the sandbox can use. Resizing needs a stopped sandbox."
			footerNote={blockedReason ?? undefined}
			canSave={detail.canWrite && blockedReason === null}
			onsubmit={formSubmitHandler(form)}
		>
			<SettingsRows>
				{#if sandbox.gpu === 0}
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
				<SettingsRow label="GPU">{sandboxGpuLabel(sandbox)}</SettingsRow>
			</SettingsRows>
		</FormCard>
	</form.AppForm>
</SandboxPageFrame>
