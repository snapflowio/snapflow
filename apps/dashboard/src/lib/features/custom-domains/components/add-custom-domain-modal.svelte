<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { NETWORKING_INPUT_LIMITS } from '@snapflow/schemas/networking/constants/networking.constants';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { addCustomDomainMutationOptions } from '#lib/api/sandboxes/custom-domains.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import ChipModal from '#lib/components/ui/chip-modal/chip-modal.svelte';
import ChipModalBody from '#lib/components/ui/chip-modal/chip-modal-body.svelte';
import ChipModalFooter from '#lib/components/ui/chip-modal/chip-modal-footer.svelte';
import ChipModalHeader from '#lib/components/ui/chip-modal/chip-modal-header.svelte';
import {
	addCustomDomainSchema,
	addExposureCustomDomainSchema,
} from '#lib/features/custom-domains/lib/custom-domain-format.ts';
import { DEFAULT_PREVIEW_PORT } from '#lib/features/sandboxes/lib/sandbox-port-preview.ts';

interface AddCustomDomainModalProps {
	open?: boolean;
	sandboxId: string;
	exposures?: readonly ChipOption[];
}

let {
	open = $bindable(false),
	sandboxId,
	exposures,
}: AddCustomDomainModalProps = $props();

const domainCreation = new IdempotentSubmission();
const add = createMutation(() =>
	addCustomDomainMutationOptions(sandboxId, domainCreation)
);
const form = createAppForm(() => ({
	defaultValues: {
		exposureId: exposures?.length === 1 ? (exposures[0]?.value ?? '') : '',
		port: '',
		hostname: '',
	},
	validationLogic: revalidateLogic(),
	validators: {
		onDynamic: exposures
			? addExposureCustomDomainSchema
			: addCustomDomainSchema,
	},
	onSubmit: async ({ value }) => {
		const hostname = value.hostname.trim();
		await submitMutation(() =>
			add.mutateAsync(
				exposures
					? { exposureId: value.exposureId, hostname }
					: { port: Number(value.port), hostname },
				{
					onSuccess: () => {
						open = false;
					},
				}
			)
		);
	},
}));

function changeOpen(next: boolean): void {
	if (!next) form.reset();
}
</script>

<ChipModal
	bind:open
	onOpenChange={changeOpen}
	onsubmit={formSubmitHandler(form)}
	dismissDisabled={add.isPending}
	srTitle="Add custom domain"
	variant="sheet"
>
	<ChipModalHeader onClose={() => (open = false)}>
		Add custom domain
	</ChipModalHeader>
	<ChipModalBody>
		<form.AppField name="hostname">
			{#snippet children(field)}
				<field.TextField label="Hostname" placeholder="app.example.com" />
			{/snippet}
		</form.AppField>
		{#if exposures}
			<form.AppField name="exposureId">
				{#snippet children(field)}
					<field.SelectField label="Serves" options={exposures} />
				{/snippet}
			</form.AppField>
		{:else}
			<form.AppField name="port">
				{#snippet children(field)}
					<field.TextField
						label="Sandbox port"
						type="number"
						min={NETWORKING_INPUT_LIMITS.minimumPort}
						max={NETWORKING_INPUT_LIMITS.maximumPort}
						placeholder={DEFAULT_PREVIEW_PORT}
					/>
				{/snippet}
			</form.AppField>
		{/if}
	</ChipModalBody>
	<ChipModalFooter
		onCancel={() => (open = false)}
		cancelDisabled={add.isPending}
	>
		{#snippet primaryAction(initialFocus)}
			<Chip
				loading={add.isPending}
				type="submit"
				variant="primary"
				disabled={add.isPending}
				{@attach initialFocus}
			>
				Add domain
			</Chip>
		{/snippet}
	</ChipModalFooter>
</ChipModal>
