<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { DeployTarget, type EnvironmentSummary } from '@snapflow/api-client';
import * as z from 'zod';
import MapPin from '~icons/keyline-icons/map-pin-two-tone';
import Server from '~icons/keyline-icons/server-two-tone';

const TARGET_CHOICES = [
	{
		value: DeployTarget.Auto,
		title: 'Automatic',
		meta: 'Pick the nearest machine that fits',
		icon: MapPin,
	},
	{
		value: DeployTarget.Machine,
		title: 'Specific machine',
		meta: 'Always run on the machine you choose',
		icon: Server,
	},
] as const;

const TARGET_TITLES = {
	[DeployTarget.Auto]: 'Move automatically',
	[DeployTarget.Machine]: 'Move to a machine',
} as const satisfies Record<DeployTarget, string>;

const relocationFormSchema = z
	.object({ target: z.enum(DeployTarget), machineId: z.string() })
	.refine(
		({ target, machineId }) =>
			target !== DeployTarget.Machine || machineId !== '',
		{ path: ['machineId'], message: 'Select a machine' }
	);

const RelocateStep = {
	Target: 'target',
	Details: 'details',
} as const;

type RelocateStep = (typeof RelocateStep)[keyof typeof RelocateStep];

interface RelocateEnvironmentModalProps {
	environment: EnvironmentSummary;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { relocateEnvironmentMutationOptions } from '#lib/api/environments.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalChoice from '#lib/components/ui/modal/modal-choice.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import MachineField from '#lib/features/workloads/components/placement/machine-field.svelte';

let { environment }: RelocateEnvironmentModalProps = $props();

const modal = useModal();
const steps = new ModalSteps<RelocateStep>(RelocateStep.Target);
const relocate = createMutation(() => relocateEnvironmentMutationOptions());
const form = createAppForm(() => ({
	defaultValues: {
		target: DeployTarget.Auto as DeployTarget,
		machineId: '',
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: relocationFormSchema },
	onSubmit: async ({ value }) => {
		const started = await submitMutation(() =>
			relocate.mutateAsync({
				environment,
				body: {
					machineId:
						value.target === DeployTarget.Machine ? value.machineId : null,
				},
			})
		);
		if (started) modal.settle();
	},
}));
const target = form.useSelector((state) => state.values.target);
const submitting = form.useSelector((state) => state.isSubmitting);
const title = $derived(
	steps.current === RelocateStep.Details
		? TARGET_TITLES[target.current]
		: `Move ${environment.name}`
);
modal.guard({ pending: () => submitting.current });

function choose(value: DeployTarget): void {
	form.setFieldValue('target', value);
	steps.go(RelocateStep.Details);
}
</script>

<ModalHeader back={steps.canGoBack ? steps.back : undefined}>
	{title}
</ModalHeader>
<form class="contents" onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={steps.current} direction={steps.direction}>
				{#if steps.current === RelocateStep.Details}
					{#if target.current === DeployTarget.Machine}
						<form.AppField name="machineId">
							{#snippet children()}
								<MachineField />
							{/snippet}
						</form.AppField>
					{/if}
					<p class="text-pretty text-(--text-muted) text-sm">
						Services are redeployed in their current version. Services with data
						are offline while it is copied.
						{#if environment.sandboxCount > 0}
							Sandboxes stay on their machine and lose the environment network.
						{/if}
					</p>
				{:else}
					<div class="flex flex-col gap-2">
						{#each TARGET_CHOICES as choice (choice.value)}
							<ModalChoice
								icon={choice.icon}
								title={choice.title}
								meta={choice.meta}
								onSelect={() => choose(choice.value)}
							/>
						{/each}
					</div>
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if steps.current === RelocateStep.Details}
			<ModalFooter>
				{#snippet secondary()}
					<Chip
						variant="secondary"
						disabled={modal.pending}
						onclick={steps.back}
						>Back</Chip
					>
				{/snippet}
				{#snippet primary()}
					<form.SubmitButton>Move environment</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{:else}
			<ModalFooter />
		{/if}
	</form.AppForm>
</form>
