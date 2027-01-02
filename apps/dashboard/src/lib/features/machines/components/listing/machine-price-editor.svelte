<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type {
	CreatePriceCard,
	HostMachine,
	MachineMarket,
} from '@snapflow/api-client';
import { createMutation } from '@tanstack/svelte-query';
import { watch } from 'runed';
import { tick } from 'svelte';
import { IdempotentSubmission } from '#lib/api/client/api-client.ts';
import { quietMutation } from '#lib/api/client/mutation-meta.ts';
import { publishPriceCardMutationOptions } from '#lib/api/listings.ts';
import SectionCard from '#lib/components/detail/section-card.svelte';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import { focusStepContent } from '#lib/components/ui/modal/modal-focus.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import RateExamplesList from '#lib/features/host-pricing/components/rate-examples-list.svelte';
import RateInput from '#lib/features/host-pricing/components/rate-input.svelte';
import {
	FAT_FINGER_MULTIPLIER,
	hostMachineSpec,
	INTERRUPTIBLE_PERCENT_ERROR,
	initialInterruptiblePercent,
	parseInterruptibleBasisPoints,
	parseRateInputs,
	priceCardBody,
	rateInputError,
	rateInputs,
	ratesFarAboveMarket,
} from '#lib/features/host-pricing/lib/host-rates.ts';
import { rateExamples } from '#lib/features/host-pricing/lib/rate-examples.ts';
import {
	HOST_PRICE_SHARE_NOTE,
	HOST_RATE_FIELDS,
	hostRateFields,
	marketRateHint,
} from '#lib/features/host-pricing/lib/rate-fields.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import Calculator from '~icons/keyline-icons/calculator-two-tone';
import MachinePriceHistory from './machine-price-history.svelte';

const PUBLISH_FAILED = 'Could not publish the rates';

interface MachinePriceEditorProps {
	machine: HostMachine;
	market: MachineMarket;
	reviewing?: CreatePriceCard | null;
}

let {
	machine,
	market,
	reviewing = $bindable(null),
}: MachinePriceEditorProps = $props();

const modal = useModal();
const id = $props.id();
const priceCardPublication = new IdempotentSubmission();
const publish = createMutation(() =>
	quietMutation(publishPriceCardMutationOptions(priceCardPublication))
);
const hasGpus = $derived(machine.gpuCount > 0);
const interruptible = $derived(machine.listing.interruptibleEnabled);
const spec = $derived(hostMachineSpec(machine));
const fields = $derived(hostRateFields(hasGpus));

const form = createAppForm(() => ({
	defaultValues: {
		...rateInputs(machine.currentPriceCard),
		interruptiblePercent: initialInterruptiblePercent(machine.currentPriceCard),
	},
	onSubmit: ({ value }) => {
		const parsed = parseRateInputs(value, hasGpus);
		const interruptibleBasisPoints = interruptible
			? parseInterruptibleBasisPoints(value.interruptiblePercent)
			: undefined;
		if (parsed === null || interruptibleBasisPoints === null) return;
		reviewing = priceCardBody(parsed, hasGpus, interruptibleBasisPoints);
	},
}));
let body = $state<HTMLDivElement | null>(null);

watch(
	() => reviewing !== null,
	() => void focusStep(),
	{ lazy: true }
);

async function focusStep(): Promise<void> {
	await tick();
	if (body) focusStepContent(body);
}

const values = form.useSelector((state) => state.values);
const pristine = form.useSelector((state) => state.isDefaultValue);
const rates = $derived(parseRateInputs(values.current, hasGpus));
const interruptibleError = $derived(
	interruptible &&
		parseInterruptibleBasisPoints(values.current.interruptiblePercent) === null
		? INTERRUPTIBLE_PERCENT_ERROR
		: null
);
const examples = $derived(rates && spec ? rateExamples(rates, spec) : []);
const wholeMachine = $derived(examples.at(-1) ?? null);
const farAboveLabels = $derived(
	rates
		? ratesFarAboveMarket(rates, market.rates).map(
				(key) =>
					HOST_RATE_FIELDS.find((field) => field.key === key)?.label ?? key
			)
		: []
);
modal.guard({
	pending: () => publish.isPending,
	dirty: () => !pristine.current || reviewing !== null,
});

function back(): void {
	if (!modal.pending) reviewing = null;
}

async function confirmPublish(): Promise<void> {
	const price = reviewing;
	if (!price) return;
	let published = false;
	await modal.run(async () => {
		await publish.mutateAsync({ machineId: machine.machineId, price });
		published = true;
	}, PUBLISH_FAILED);
	if (published) modal.settle();
}
</script>

{#if reviewing}
	<ModalBody bind:ref={body} tabindex={-1}>
		<p class="text-(--text-muted) text-sm">{HOST_PRICE_SHARE_NOTE}</p>
		{#if farAboveLabels.length > 0}
			<Notice
				tone="warning"
				title={`${farAboveLabels.join(', ')} ${farAboveLabels.length === 1 ? 'is' : 'are'} over ${FAT_FINGER_MULTIPLIER}× the high ask of comparable machines`}
			/>
		{/if}
		{#if wholeMachine}
			<RateExamplesList examples={[wholeMachine]} />
		{/if}
	</ModalBody>
	<ModalFooter>
		{#snippet secondary()}
			<Chip variant="secondary" disabled={modal.pending} onclick={back}
				>Back</Chip
			>
		{/snippet}
		{#snippet primary()}
			<Chip
				variant="primary"
				loading={modal.pending}
				onclick={() => void confirmPublish()}
			>
				Publish rates
			</Chip>
		{/snippet}
	</ModalFooter>
{:else}
	<form class="contents" onsubmit={formSubmitHandler(form)}>
		<form.AppForm>
			<ModalBody bind:ref={body} tabindex={-1}>
				{#each fields as rateField (rateField.key)}
					<form.Field name={rateField.key}>
						{#snippet children(field)}
							{const fieldError = $derived(rateInputError(field.state.value))}
							<ModalField
								label={`${rateField.label} rate`}
								for={`${id}-${rateField.key}`}
								required
								hint={marketRateHint(market, rateField.key, rateField.unit)}
								error={fieldError}
								errorId={`${id}-${rateField.key}-error`}
								hintId={`${id}-${rateField.key}-hint`}
							>
								<RateInput
									id={`${id}-${rateField.key}`}
									name={field.name}
									required
									suffix={`/${rateField.unit}`}
									error={fieldError !== null}
									aria-invalid={fieldError !== null || undefined}
									aria-describedby={fieldError
										? `${id}-${rateField.key}-error`
										: `${id}-${rateField.key}-hint`}
									value={field.state.value}
									onblur={field.handleBlur}
									oninput={(event) =>
										field.handleChange(event.currentTarget.value)}
								/>
							</ModalField>
						{/snippet}
					</form.Field>
				{/each}
				{#if interruptible}
					<form.Field name="interruptiblePercent">
						{#snippet children(field)}
							<ModalField
								label="Interruptible share"
								for={`${id}-interruptible`}
								required
								hint="Share of your compute rates interruptible sandboxes pay."
								error={interruptibleError}
								errorId={`${id}-interruptible-error`}
								hintId={`${id}-interruptible-hint`}
							>
								<RateInput
									id={`${id}-interruptible`}
									name={field.name}
									required
									prefix=""
									suffix="%"
									inputmode="decimal"
									error={interruptibleError !== null}
									aria-invalid={interruptibleError !== null || undefined}
									aria-describedby={interruptibleError
										? `${id}-interruptible-error`
										: `${id}-interruptible-hint`}
									value={field.state.value}
									onblur={field.handleBlur}
									oninput={(event) =>
										field.handleChange(event.currentTarget.value)}
								/>
							</ModalField>
						{/snippet}
					</form.Field>
				{/if}
				<div class="flex flex-col gap-7 pt-2">
					{#if examples.length > 0}
						<SectionCard
							title="Snapflow pays you"
							info="Per hour while each runs. Disk is paid on top at your disk rate."
						>
							<RateExamplesList {examples} />
						</SectionCard>
					{/if}
					<MachinePriceHistory machineId={machine.machineId} />
				</div>
			</ModalBody>
			<ModalFooter>
				{#snippet leading()}
					<Chip
						size="compact"
						leftIcon={Calculator}
						href={resolvePath(Path.HOST_PRICING)}
						onclick={() => modal.settle()}
					>
						Rate calculator
					</Chip>
				{/snippet}
				{#snippet primary()}
					<form.SubmitButton
						disabled={rates === null || interruptibleError !== null}
					>
						Review
					</form.SubmitButton>
				{/snippet}
			</ModalFooter>
		</form.AppForm>
	</form>
{/if}
