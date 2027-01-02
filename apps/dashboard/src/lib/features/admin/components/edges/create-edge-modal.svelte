<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { CreateEdgeValues } from '#lib/features/admin/lib/forms/edge-form.ts';

const CreateEdgeStep = {
	Details: 'details',
	Network: 'network',
} as const;

type CreateEdgeStep = (typeof CreateEdgeStep)[keyof typeof CreateEdgeStep];

const STEP_TITLES = {
	[CreateEdgeStep.Details]: 'New edge',
	[CreateEdgeStep.Network]: 'Ports and protocols',
} as const satisfies Record<CreateEdgeStep, string>;

const CREATED_TITLE = 'Edge created';
const CREATED_VIEW = 'created';

const DETAILS_FIELDS: readonly (keyof CreateEdgeValues)[] = [
	'name',
	'publicHost',
	'publicAddress',
];

const NETWORK_FIELDS: readonly (keyof CreateEdgeValues)[] = [
	'tunnelPort',
	'protocols',
	'tcpPorts',
	'udpPorts',
];
</script>

<script lang="ts">
import type { EdgeEnrollmentSecret } from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { createEdgeMutationOptions } from '#lib/api/admin/edges.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import {
	CREATE_EDGE_DEFAULT_VALUES,
	createEdgeBody,
	createEdgeSchema,
	EDGE_PROTOCOL_OPTIONS,
} from '#lib/features/admin/lib/forms/edge-form.ts';
import EdgeEnrollmentSecretView from './edge-enrollment-secret.svelte';

const modal = useModal();
const steps = new ModalSteps<CreateEdgeStep>(CreateEdgeStep.Details);
const create = createMutation(() => createEdgeMutationOptions());
let secret = $state.raw<EdgeEnrollmentSecret | null>(null);
const form = createAppForm(() => ({
	defaultValues: CREATE_EDGE_DEFAULT_VALUES,
	canSubmitWhenInvalid: true,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: createEdgeSchema },
	onSubmit: async ({ value }) => {
		await submitMutation(async () => {
			const edge = await create.mutateAsync(createEdgeBody(value));
			secret = {
				edgeId: edge.id,
				enrollmentSecret: edge.enrollmentSecret,
				enrollmentSecretExpiresAt: edge.enrollmentSecretExpiresAt,
			};
		});
	},
}));
const status = form.useSelector((state) => ({
	dirty: !state.isDefaultValue,
	submitting: state.isSubmitting,
}));
const submitForm = formSubmitHandler(form);
const title = $derived(secret ? CREATED_TITLE : STEP_TITLES[steps.current]);

modal.guard({
	pending: () => status.current.submitting,
	dirty: () => !secret && status.current.dirty,
});

function hasErrors(fields: readonly (keyof CreateEdgeValues)[]): boolean {
	return fields.some(
		(field) => (form.getFieldMeta(field)?.errors.length ?? 0) > 0
	);
}

async function submit(
	event: SubmitEvent & { currentTarget: EventTarget & HTMLFormElement }
): Promise<void> {
	if (secret) return;
	await submitForm(event);
	const detailsInvalid = hasErrors(DETAILS_FIELDS);
	const networkInvalid = hasErrors(NETWORK_FIELDS);
	if (steps.current === CreateEdgeStep.Details) {
		if (networkInvalid && !detailsInvalid) steps.go(CreateEdgeStep.Network);
	} else if (detailsInvalid && !networkInvalid) {
		steps.back();
	}
}
</script>

{#snippet backAction()}
	<Chip
		variant="secondary"
		disabled={status.current.submitting}
		onclick={steps.back}
		>Back</Chip
	>
{/snippet}

{#snippet networkAction()}
	<Chip
		disabled={status.current.submitting}
		onclick={() => steps.go(CreateEdgeStep.Network)}
	>
		Ports and protocols
	</Chip>
{/snippet}

<ModalHeader back={!secret && steps.canGoBack ? steps.back : undefined}>
	{title}
</ModalHeader>
<form class="contents" novalidate onsubmit={submit}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport
				key={secret ? CREATED_VIEW : steps.current}
				direction={steps.direction}
			>
				{#if secret}
					<EdgeEnrollmentSecretView {secret} />
				{:else if steps.current === CreateEdgeStep.Details}
					<form.AppField name="name">
						{#snippet children(field)}
							<field.TextField label="Name" placeholder="titan" />
						{/snippet}
					</form.AppField>
					<form.AppField name="publicHost">
						{#snippet children(field)}
							<field.TextField
								label="Public host"
								placeholder="edge.snapflow.run"
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="publicAddress">
						{#snippet children(field)}
							<field.TextField
								label="Public IP address"
								placeholder="203.0.113.10"
								monospace
							/>
						{/snippet}
					</form.AppField>
				{:else}
					<form.AppField name="tunnelPort">
						{#snippet children(field)}
							<field.TextField label="Tunnel port" inputmode="numeric" />
						{/snippet}
					</form.AppField>
					<form.AppField name="protocols">
						{#snippet children(field)}
							<field.MultiSelectField
								label="Protocols"
								options={EDGE_PROTOCOL_OPTIONS}
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="tcpPorts">
						{#snippet children(field)}
							<field.TextField
								label="TCP ports (optional)"
								placeholder="20000-20099"
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="udpPorts">
						{#snippet children(field)}
							<field.TextField
								label="UDP ports (optional)"
								placeholder="20000-20099"
							/>
						{/snippet}
					</form.AppField>
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if secret}
			<ModalFooter cancel={false}>
				{#snippet primary()}
					<Chip variant="primary" onclick={() => modal.settle()}>Done</Chip>
				{/snippet}
			</ModalFooter>
		{:else}
			<ModalFooter
				leading={steps.current === CreateEdgeStep.Details
					? networkAction
					: undefined}
				secondary={steps.current === CreateEdgeStep.Details
					? undefined
					: backAction}
			>
				{#snippet primary()}
					<form.SubmitButton>Create edge</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{/if}
	</form.AppForm>
</form>
