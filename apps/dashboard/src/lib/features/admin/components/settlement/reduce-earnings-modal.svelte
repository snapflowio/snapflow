<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { CreateEarningsReduction } from '@snapflow/api-client';

const DESCRIPTION =
	"Takes earnings back from a host. The amount comes from the earnings one machine still has locked on chain; what is no longer locked is carried over to the host's next earnings.";
const NO_HOST_KEYS = 'This organization has no machine with a host key.';
const HOST_KEYS_RESOURCE = 'the machines of this organization';
const ORGANIZATION_FIRST = 'Choose the host organization first.';
const MACHINE_HINT =
	'Earnings are locked per machine. A reduction takes from one machine.';
const CONSEQUENCE_TITLE = 'What happens when you confirm';
const ORGANIZATION_SEARCH_LIMIT = 20;

const ReduceEarningsStep = {
	Details: 'details',
	Review: 'review',
} as const;

type ReduceEarningsStep =
	(typeof ReduceEarningsStep)[keyof typeof ReduceEarningsStep];

const STEP_TITLES = {
	[ReduceEarningsStep.Details]: 'Reduce earnings',
	[ReduceEarningsStep.Review]: 'Confirm the reduction',
} as const satisfies Record<ReduceEarningsStep, string>;

interface ReduceEarningsModalProps {
	onReduce: (reduction: CreateEarningsReduction) => Promise<unknown>;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createInfiniteQuery, createQuery } from '@tanstack/svelte-query';
import { adminHostKeysQueryOptions } from '#lib/api/admin/earnings-reductions.ts';
import { adminOrganizationsInfiniteQueryOptions } from '#lib/api/admin/organizations.ts';
import {
	cursorPageItems,
	cursorPages,
} from '#lib/api/client/cursor-pagination.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { SearchSelect } from '#lib/components/form/search-select.svelte.ts';
import SearchSelectField from '#lib/components/form/search-select-field.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ModalReviewSection from '#lib/components/ui/modal/modal-review-section.svelte';
import { ModalSteps } from '#lib/components/ui/modal/modal-steps.svelte.ts';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { adminLoadErrorMessage } from '#lib/features/admin/lib/admin-load-error.ts';
import {
	EMPTY_REDUCTION,
	hostKeyOptions,
	isSanctionsBlock,
	REDUCTION_NOTE_MAX_LENGTH,
	REDUCTION_REASON_LABEL,
	REDUCTION_REASON_OPTIONS,
	reduceEarningsSchema,
	reductionConsequence,
	toCreateEarningsReduction,
} from '#lib/features/admin/lib/lists/earnings-reductions-list.ts';
import { formatMicroUsd } from '#lib/utils/usd.ts';

let { onReduce }: ReduceEarningsModalProps = $props();

const modal = useModal();
const steps = new ModalSteps<ReduceEarningsStep>(ReduceEarningsStep.Details);
let organizationName = $state('');

const form = createAppForm(() => ({
	defaultValues: EMPTY_REDUCTION,
	validationLogic: revalidateLogic(),
	validators: { onDynamic: reduceEarningsSchema },
	onSubmit: async ({ value }) => {
		if (steps.current === ReduceEarningsStep.Details) {
			steps.go(ReduceEarningsStep.Review);
			return;
		}
		const reduced = await submitMutation(() =>
			onReduce(toCreateEarningsReduction(value))
		);
		if (reduced) modal.settle();
	},
}));
const status = form.useSelector((state) => ({
	dirty: !state.isDefaultValue,
	submitting: state.isSubmitting,
	values: state.values,
}));
const values = $derived(status.current.values);
const reviewing = $derived(steps.current === ReduceEarningsStep.Review);

const organizationSelect = new SearchSelect();
const organizationsQuery = createInfiniteQuery(() => ({
	...adminOrganizationsInfiniteQueryOptions({
		limit: ORGANIZATION_SEARCH_LIMIT,
		query: organizationSelect.term || undefined,
	}),
	...cursorPages,
	enabled: organizationSelect.open,
}));
const organizations = $derived(cursorPageItems(organizationsQuery.data));

const hostKeysQuery = createQuery(() => ({
	...adminHostKeysQueryOptions(values.organizationId),
	enabled: values.organizationId !== '',
}));
const hostKeys = $derived(hostKeysQuery.data?.items ?? []);
const machineOptions = $derived(hostKeyOptions(hostKeys));
const machineName = $derived(
	hostKeys.find((key) => key.address === values.hostAddress)?.machineName ?? ''
);
const machineHint = $derived.by(() => {
	if (values.organizationId === '') return ORGANIZATION_FIRST;
	if (hostKeysQuery.isSuccess && hostKeys.length === 0) return NO_HOST_KEYS;
	return MACHINE_HINT;
});
const amount = $derived(
	formatMicroUsd(toCreateEarningsReduction(values).amountMicroUsd || '0')
);

modal.guard({
	pending: () => status.current.submitting,
	dirty: () => status.current.dirty,
});

function chooseOrganization(organizationId: string): void {
	organizationName =
		organizations.find(({ id }) => id === organizationId)?.name ?? '';
	form.setFieldValue('hostAddress', EMPTY_REDUCTION.hostAddress);
}
</script>

{#snippet backAction()}
	<Chip disabled={status.current.submitting} onclick={steps.back}>Back</Chip>
{/snippet}

<ModalHeader back={reviewing ? steps.back : undefined}>
	{STEP_TITLES[steps.current]}
</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<ModalViewport key={steps.current} direction={steps.direction}>
				{#if reviewing}
					<ModalReviewSection title="Reduction">
						<KeyValueRow
							align="end"
							label="Host organization"
							value={organizationName}
						/>
						<KeyValueRow align="end" label="Machine" value={machineName} />
						<KeyValueRow
							align="end"
							label="Host key"
							value={values.hostAddress}
							mono
						/>
						<KeyValueRow align="end" label="Amount" value={amount} />
						<KeyValueRow
							align="end"
							label="Reason"
							value={REDUCTION_REASON_LABEL[values.reason]}
						/>
						{#if isSanctionsBlock(values.reason)}
							<KeyValueRow
								align="end"
								label="Sanctions case"
								value={values.sanctionsCaseId}
								mono
							/>
						{/if}
						<KeyValueRow align="end" label="Note" value={values.note} />
					</ModalReviewSection>
					<section class="flex flex-col gap-y-2">
						<h3 class="card-title">{CONSEQUENCE_TITLE}</h3>
						<ul
							class="flex list-disc flex-col gap-y-1 pl-5 text-(--text-muted) text-sm"
						>
							{#each reductionConsequence(values.reason) as line (line)}
								<li class="wrap-break-word">{line}</li>
							{/each}
						</ul>
					</section>
				{:else}
					<p class="wrap-break-word text-(--text-muted) text-sm">
						{DESCRIPTION}
					</p>
					<form.AppField
						name="organizationId"
						listeners={{ onChange: ({ value }) => chooseOrganization(value) }}
					>
						{#snippet children()}
							<SearchSelectField
								label="Host organization"
								placeholder="Choose an organization"
								searchPlaceholder="Search organizations..."
								select={organizationSelect}
								query={organizationsQuery}
								valueLabel={organizationName}
								options={organizations.map(({ id, name, slug }) => ({
									value: id,
									label: name,
									description: slug,
								}))}
							/>
						{/snippet}
					</form.AppField>
					{#if hostKeysQuery.isError}
						<Notice
							tone="error"
							title={adminLoadErrorMessage(
								hostKeysQuery.error,
								HOST_KEYS_RESOURCE
							)}
						/>
					{/if}
					<form.AppField name="hostAddress">
						{#snippet children(field)}
							<field.SelectField
								label="Machine"
								options={machineOptions}
								placeholder="Choose a machine"
								hint={machineHint}
								disabled={machineOptions.length === 0}
								searchable
							/>
						{/snippet}
					</form.AppField>
					<form.AppField name="amountUsd">
						{#snippet children(field)}
							<field.TextField label="Amount (USD)" placeholder="0.00" />
						{/snippet}
					</form.AppField>
					<form.AppField name="reason">
						{#snippet children(field)}
							<field.SelectField
								label="Reason"
								options={REDUCTION_REASON_OPTIONS}
							/>
						{/snippet}
					</form.AppField>
					{#if isSanctionsBlock(values.reason)}
						<form.AppField name="sanctionsCaseId">
							{#snippet children(field)}
								<field.TextField
									label="Sanctions case ID"
									hint="The case that holds the blocked property of this organization."
									monospace
								/>
							{/snippet}
						</form.AppField>
					{/if}
					<form.AppField name="note">
						{#snippet children(field)}
							<field.TextareaField
								label="Note"
								hint="Why the earnings are reduced. Kept in the audit log."
								maxlength={REDUCTION_NOTE_MAX_LENGTH}
							/>
						{/snippet}
					</form.AppField>
				{/if}
			</ModalViewport>
		</ModalBody>
		{#if reviewing}
			<ModalFooter secondary={backAction}>
				{#snippet primary()}
					<form.SubmitButton>Reduce earnings</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{:else}
			<ModalFooter>
				{#snippet primary()}
					<form.SubmitButton>Continue</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		{/if}
	</form.AppForm>
</form>
