<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { type Domain, DomainOwnerKind } from '@snapflow/api-client';
import type { ModalResult } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import type { DomainFormValues } from '#lib/features/domains/lib/domain-form.ts';

interface DomainModalProps extends ModalResult<Domain> {
	owner: DomainOwner;
	composeId: string | null;
	domain: Domain | null;
	host: string;
}

const PORT_HINT: Readonly<Record<DomainOwner['kind'], string>> = {
	[DomainOwnerKind.Service]:
		'The port the service listens on inside the container.',
	[DomainOwnerKind.Sandbox]:
		'The port your program listens on inside the sandbox.',
};
const NEW_COMPOSE_PORT_HINT =
	'A port that is not in the Compose file works after the next deployment.';

const DomainStep = {
	Domain: 'domain',
	Routing: 'routing',
} as const;

type DomainStep = (typeof DomainStep)[keyof typeof DomainStep];

const ROUTING_TITLE = 'HTTPS and routing';
const ROUTING_FIELDS: readonly (keyof DomainFormValues)[] = [
	'path',
	'internalPath',
	'stripPath',
	'https',
	'noIndex',
];
const DOMAIN_FIELDS: readonly (keyof DomainFormValues)[] = [
	'host',
	'serviceName',
	'port',
];
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import {
	createDomainMutationOptions,
	type DomainOwner,
	generateServiceDomainMutationOptions,
	updateDomainMutationOptions,
} from '#lib/api/domains.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FieldGrid from '#lib/components/form/field-grid.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import IconButton from '#lib/components/ui/icon-button.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import {
	domainBody,
	domainFormSchema,
	domainFormValues,
} from '#lib/features/domains/lib/domain-form.ts';
import ComposeServiceField from '#lib/features/services/components/compose-service-field.svelte';
import Dice5 from '~icons/keyline-icons/dice-5-two-tone';

let { owner, composeId, domain, host }: DomainModalProps = $props();

const modal = useModal<Domain>();
const steps = new ModalSteps<DomainStep>(DomainStep.Domain);
const isService = $derived(owner.kind === DomainOwnerKind.Service);
const portHint = $derived(
	composeId
		? `${PORT_HINT[owner.kind]} ${NEW_COMPOSE_PORT_HINT}`
		: PORT_HINT[owner.kind]
);
const title = $derived.by(() => {
	if (steps.current === DomainStep.Routing) return ROUTING_TITLE;
	return domain ? 'Update domain' : 'Add domain';
});

const create = createMutation(() => createDomainMutationOptions(owner));
const update = createMutation(() => updateDomainMutationOptions());
const generate = createMutation(() =>
	generateServiceDomainMutationOptions(owner.id)
);

const form = createAppForm(() => ({
	defaultValues: domainFormValues(
		{ isCompose: composeId !== null },
		domain,
		host
	),
	canSubmitWhenInvalid: true,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: domainFormSchema },
	onSubmit: async ({ value }) => {
		const body = domainBody(value);
		let created: Domain | undefined;
		const saved = await submitMutation(async () => {
			if (domain) await update.mutateAsync({ domain, body });
			else created = await create.mutateAsync(body);
		});
		if (saved) modal.settle(created);
	},
}));
const isDefault = form.useSelector((state) => state.isDefaultValue);
const submitting = form.useSelector((state) => state.isSubmitting);
const submitForm = formSubmitHandler(form);

modal.guard({
	pending: () => submitting.current,
	dirty: () => !isDefault.current,
});

function hasErrors(fields: readonly (keyof DomainFormValues)[]): boolean {
	return fields.some(
		(field) => (form.getFieldMeta(field)?.errors.length ?? 0) > 0
	);
}

async function submit(
	event: SubmitEvent & { currentTarget: HTMLFormElement }
): Promise<void> {
	await submitForm(event);
	if (form.state.isValid) return;
	if (steps.current === DomainStep.Domain && !hasErrors(DOMAIN_FIELDS)) {
		if (hasErrors(ROUTING_FIELDS)) steps.go(DomainStep.Routing);
		return;
	}
	if (steps.current === DomainStep.Routing && hasErrors(DOMAIN_FIELDS)) {
		steps.back();
	}
}

function generateHost(): void {
	generate.mutate(undefined, {
		onSuccess: ({ host: generatedHost }) => {
			form.setFieldValue('host', generatedHost);
			announcer.announce(`Generated ${generatedHost}`);
		},
	});
}
</script>

{#snippet generateButton()}
	<IconButton
		label="Generate a free domain"
		icon={Dice5}
		disabledReason={generate.isPending ? 'Generating a domain' : undefined}
		onclick={generateHost}
	/>
{/snippet}

{#snippet routingChip()}
	<Chip
		size="compact"
		variant="ghost"
		disabled={submitting.current}
		onclick={() => steps.go(DomainStep.Routing)}
	>
		{ROUTING_TITLE}
	</Chip>
{/snippet}

{#snippet backChip()}
	<Chip variant="secondary" disabled={submitting.current} onclick={steps.back}
		>Back</Chip
	>
{/snippet}

<ModalHeader back={steps.canGoBack ? steps.back : undefined}>
	{title}
</ModalHeader>
<form class="contents" onsubmit={(event) => void submit(event)}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={steps.current} direction={steps.direction}>
				{#if steps.current === DomainStep.Domain}
					<p class="text-pretty text-(--text-muted) text-sm">
						{`Send traffic from a hostname to this ${owner.kind}.`}
					</p>
					<form.AppField name="host">
						{#snippet children(field)}
							<field.TextField
								label="Host"
								placeholder="app.example.com"
								autocomplete="off"
								endAdornment={isService ? generateButton : undefined}
								hint={isService
									? 'Use a domain you own, or generate a free one.'
									: 'Use a domain you own.'}
							/>
						{/snippet}
					</form.AppField>
					{#if composeId}
						<form.AppField name="serviceName">
							{#snippet children()}
								<ComposeServiceField
									{composeId}
									hint="The container that receives the traffic."
								/>
							{/snippet}
						</form.AppField>
					{/if}
					<form.AppField name="port">
						{#snippet children(field)}
							<field.TextField
								label={isService ? 'Container port' : 'Port'}
								inputmode="numeric"
								placeholder="3000"
								hint={portHint}
							/>
						{/snippet}
					</form.AppField>
				{:else}
					<FieldGrid>
						<form.AppField name="path">
							{#snippet children(field)}
								<field.TextField
									label="Path"
									placeholder="/"
									autocomplete="off"
									hint={`Only requests under this path reach the ${owner.kind}.`}
								/>
							{/snippet}
						</form.AppField>
						<form.AppField name="internalPath">
							{#snippet children(field)}
								<field.TextField
									label="Internal path"
									placeholder="/"
									autocomplete="off"
									hint="Added in front of the request path. Turn on Strip path to replace the external path."
								/>
							{/snippet}
						</form.AppField>
					</FieldGrid>
					<form.AppField name="stripPath">
						{#snippet children(field)}
							<field.SwitchField
								label="Strip path"
								description={`Remove the external path from the request before the ${owner.kind} receives it.`}
							/>
						{/snippet}
					</form.AppField>
					{#if isService}
						<form.AppField name="https">
							{#snippet children(field)}
								<field.SwitchField
									label="HTTPS"
									description="Redirect plain HTTP to HTTPS. Always on for your own domains."
								/>
							{/snippet}
						</form.AppField>
					{/if}
					<form.AppField name="noIndex">
						{#snippet children(field)}
							<field.SwitchField
								label="Hide from search engines"
								description="Ask Google and other search engines not to list this domain."
							/>
						{/snippet}
					</form.AppField>
				{/if}
			</ModalViewport>
		</ModalBody>
		<ModalFooter
			leading={steps.current === DomainStep.Domain ? routingChip : undefined}
			secondary={steps.current === DomainStep.Routing ? backChip : undefined}
		>
			{#snippet primary()}
				<form.SubmitButton
					>{domain ? 'Update domain' : 'Add domain'}</form.SubmitButton
				>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
