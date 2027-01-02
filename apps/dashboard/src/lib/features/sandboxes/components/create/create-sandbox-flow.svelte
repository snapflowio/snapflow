<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->
<script lang="ts" module>
import { PlacementKind } from '@snapflow/api-client';
import { PLACEMENT_KIND_LABELS } from '#lib/features/sandboxes/lib/create/create-sandbox-placement.ts';
import {
	type CreateSandboxValues,
	SOURCE,
} from '#lib/features/sandboxes/lib/create/create-sandbox-schema.ts';
import { CreateSandboxStep } from '#lib/features/sandboxes/lib/create/create-sandbox-steps.ts';
import Camera from '~icons/keyline-icons/camera-two-tone';
import Container from '~icons/keyline-icons/container-two-tone';
import Globe from '~icons/keyline-icons/globe-two-tone';
import MapPin from '~icons/keyline-icons/map-pin-two-tone';
import Network from '~icons/keyline-icons/network-two-tone';
import Server from '~icons/keyline-icons/server-two-tone';
import Timer from '~icons/keyline-icons/timer-two-tone';
import Variable from '~icons/keyline-icons/variable-two-tone';

const BASICS_TITLES = {
	[SOURCE.SNAPSHOT]: 'Sandbox from a snapshot',
	[SOURCE.IMAGE]: 'Sandbox from an image',
} as const satisfies Record<CreateSandboxValues['source'], string>;

const STEP_TITLES = {
	[CreateSandboxStep.Source]: 'New sandbox',
	[CreateSandboxStep.Placement]: 'Where it runs',
	[CreateSandboxStep.PlacementAny]:
		PLACEMENT_KIND_LABELS[PlacementKind.Flexible],
	[CreateSandboxStep.PlacementMachine]:
		PLACEMENT_KIND_LABELS[PlacementKind.Pinned],
	[CreateSandboxStep.Lifecycle]: 'Lifecycle and capabilities',
	[CreateSandboxStep.Network]: 'Network',
	[CreateSandboxStep.Data]: 'Variables and storage',
	[CreateSandboxStep.Review]: 'Review sandbox',
} as const satisfies Record<
	Exclude<CreateSandboxStep, typeof CreateSandboxStep.Basics>,
	string
>;

const SOURCE_CHOICES = [
	{
		source: SOURCE.SNAPSHOT,
		icon: Camera,
		title: 'Snapshot',
		meta: 'Start from the default image or a saved snapshot',
	},
	{
		source: SOURCE.IMAGE,
		icon: Container,
		title: 'Container image',
		meta: 'Run any image with the resources you choose',
	},
] as const;

const PLACEMENT_CHOICES = [
	{
		kind: PlacementKind.Flexible,
		icon: Globe,
		meta: 'Filter by location, tier and price',
	},
	{
		kind: PlacementKind.Pinned,
		icon: Server,
		meta: 'Always runs on one machine you pick',
	},
] as const;

const SETTINGS_CHOICES = [
	{
		step: CreateSandboxStep.Lifecycle,
		icon: Timer,
		meta: 'Auto stop, archive and capabilities',
	},
	{
		step: CreateSandboxStep.Network,
		icon: Network,
		meta: 'Outbound access and bandwidth',
	},
	{
		step: CreateSandboxStep.Data,
		icon: Variable,
		meta: 'Environment variables, secrets, volumes and labels',
	},
] as const;

const SETTINGS_STEPS: ReadonlySet<CreateSandboxStep> = new Set([
	CreateSandboxStep.PlacementAny,
	CreateSandboxStep.PlacementMachine,
	CreateSandboxStep.Lifecycle,
	CreateSandboxStep.Network,
	CreateSandboxStep.Data,
]);

const JOINED_TITLE = 'Runs on the machine of the environment';
const JOINED_INFO = 'Turn off the environment network to choose a machine.';
</script>

<script lang="ts">
import { onDestroy, untrack } from 'svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalChoice from '#lib/components/ui/modal/modal-choice.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { placementLabel } from '#lib/features/sandboxes/lib/create/create-sandbox-placement.ts';
import { previousStep } from '#lib/features/sandboxes/lib/create/create-sandbox-steps.ts';
import {
	SANDBOX_CREATED,
	SandboxCreation,
	type SandboxCreationOptions,
	type SandboxCreationSetup,
} from '#lib/features/sandboxes/state/sandbox-creation.svelte.ts';
import CreateSandboxBasicsFields from './create-sandbox-basics-fields.svelte';
import CreateSandboxDataFields from './create-sandbox-data-fields.svelte';
import CreateSandboxNetworkFields from './create-sandbox-network-fields.svelte';
import CreateSandboxPlacementFields from './create-sandbox-placement-fields.svelte';
import CreateSandboxReview from './create-sandbox-review.svelte';
import CreateSandboxRuntimeFields from './create-sandbox-runtime-fields.svelte';

interface CreateSandboxFlowProps
	extends Omit<SandboxCreationOptions, 'close'>,
		Pick<SandboxCreationSetup, 'drafts'> {}

let {
	draft,
	drafts,
	limits,
	pinnedMachineId,
	presetEnvironment,
	presetSnapshot,
	snapshots,
	usage,
}: CreateSandboxFlowProps = $props();

const modal = useModal<typeof SANDBOX_CREATED>();
const creation = new SandboxCreation(() => ({
	close: () => modal.settle(SANDBOX_CREATED),
	draft,
	limits,
	pinnedMachineId,
	presetEnvironment,
	presetSnapshot,
	snapshots,
	usage,
}));
const isSubmitting = creation.form.useSelector((state) => state.isSubmitting);
const step = $derived(creation.step);
const title = $derived(
	step === CreateSandboxStep.Basics
		? BASICS_TITLES[creation.values.source]
		: STEP_TITLES[step]
);
const previous = $derived(previousStep(step));
const showsBack = $derived(
	previous !== null &&
		!(SETTINGS_STEPS.has(step) && previous === CreateSandboxStep.Basics)
);

onDestroy(untrack(() => drafts).track(creation));

modal.guard({
	pending: () => isSubmitting.current,
	dirty: () => creation.hasDraft,
});

function submit(
	event: SubmitEvent & { currentTarget: EventTarget & HTMLFormElement }
): void {
	event.preventDefault();
	creation.submit(event);
}
</script>

{#snippet backAction()}
	<Chip
		variant="secondary"
		disabled={isSubmitting.current}
		onclick={creation.back}
		>Back</Chip
	>
{/snippet}

<ModalHeader
	back={showsBack && !isSubmitting.current ? creation.back : undefined}
>
	{title}
</ModalHeader>
<form class="contents" novalidate onsubmit={submit}>
	<ModalBody>
		<ModalViewport key={step} direction={creation.direction}>
			{#if step === CreateSandboxStep.Source}
				<div class="flex flex-col gap-2">
					{#each SOURCE_CHOICES as choice (choice.source)}
						<ModalChoice
							icon={choice.icon}
							title={choice.title}
							meta={choice.meta}
							onSelect={() => creation.chooseSource(choice.source)}
						/>
					{/each}
				</div>
			{:else if step === CreateSandboxStep.Basics}
				<CreateSandboxBasicsFields {creation} />
				<section class="flex flex-col gap-y-2">
					<h3 class="card-title">More settings</h3>
					<ModalChoice
						icon={MapPin}
						title={STEP_TITLES[CreateSandboxStep.Placement]}
						meta={placementLabel(creation.values)}
						onSelect={() => creation.openStep(CreateSandboxStep.Placement)}
					/>
					{#each SETTINGS_CHOICES as choice (choice.step)}
						<ModalChoice
							icon={choice.icon}
							title={STEP_TITLES[choice.step]}
							meta={choice.meta}
							onSelect={() => creation.openStep(choice.step)}
						/>
					{/each}
				</section>
			{:else if step === CreateSandboxStep.Placement}
				{#if creation.joinsNetwork}
					<Notice title={JOINED_TITLE} info={JOINED_INFO} announce={false} />
				{:else}
					<div class="flex flex-col gap-2">
						{#each PLACEMENT_CHOICES as choice (choice.kind)}
							<ModalChoice
								icon={choice.icon}
								title={PLACEMENT_KIND_LABELS[choice.kind]}
								meta={choice.meta}
								selected={creation.values.placementKind === choice.kind}
								onSelect={() => creation.choosePlacement(choice.kind)}
							/>
						{/each}
					</div>
				{/if}
			{:else if step === CreateSandboxStep.PlacementAny ||
				step === CreateSandboxStep.PlacementMachine}
				<CreateSandboxPlacementFields {creation} />
			{:else if step === CreateSandboxStep.Lifecycle}
				<CreateSandboxRuntimeFields {creation} />
			{:else if step === CreateSandboxStep.Network}
				<CreateSandboxNetworkFields {creation} />
			{:else if step === CreateSandboxStep.Data}
				<CreateSandboxDataFields {creation} />
			{:else}
				<CreateSandboxReview {creation} />
			{/if}
		</ModalViewport>
	</ModalBody>
	{#if step === CreateSandboxStep.Source}
		<ModalFooter />
	{:else if step === CreateSandboxStep.Placement}
		<ModalFooter secondary={backAction} />
	{:else}
		<ModalFooter secondary={showsBack ? backAction : undefined} cancel={false}>
			{#snippet primary()}
				{#if step === CreateSandboxStep.Review}
					<Chip
						type="submit"
						variant="primary"
						disabled={creation.quoting}
						loading={isSubmitting.current}
					>
						Create sandbox
					</Chip>
				{:else if step === CreateSandboxStep.Basics}
					<Chip type="submit" variant="primary">Review</Chip>
				{:else}
					<Chip type="submit" variant="primary">Done</Chip>
				{/if}
			{/snippet}
		</ModalFooter>
	{/if}
</form>
