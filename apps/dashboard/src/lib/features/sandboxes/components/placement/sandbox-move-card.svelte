<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { PlacementKind, type Sandbox } from '@snapflow/api-client';
import * as z from 'zod';
import type { ChipRadioCard } from '#lib/components/ui/chip/chip-radio-cards.svelte';
import {
	INVALID_PRICE_MESSAGE,
	isMaxHourlyPrice,
	MACHINE_REQUIRED_MESSAGE,
	maxHourlyPriceMicroUsd,
} from '#lib/features/workloads/lib/placement-form.ts';

const TARGET_CARDS: readonly ChipRadioCard<PlacementKind>[] = [
	{
		value: PlacementKind.Flexible,
		title: 'Best match',
		meta: 'Pick the best machine that fits',
	},
	{
		value: PlacementKind.Pinned,
		title: 'Specific machine',
		meta: 'Run on the machine you choose',
	},
];

const MAX_PRICE_HINTS: Readonly<Record<PlacementKind, string>> = {
	[PlacementKind.Flexible]:
		'Leave empty to pay no more than the current price.',
	[PlacementKind.Pinned]:
		'Leave empty to accept the price of the machine you choose, up to the maximum this sandbox already has.',
};

const MAX_PRICE_PLACEHOLDERS: Readonly<Record<PlacementKind, string>> = {
	[PlacementKind.Flexible]: 'Current price',
	[PlacementKind.Pinned]: 'Machine price',
};

const moveFormSchema = z
	.object({
		target: z.enum(PlacementKind),
		machineId: z.string(),
		maxHourlyPriceUsd: z
			.string()
			.refine(isMaxHourlyPrice, INVALID_PRICE_MESSAGE),
		allowContainerIsolation: z.boolean(),
	})
	.refine(
		({ target, machineId }) =>
			target !== PlacementKind.Pinned || machineId !== '',
		{ path: ['machineId'], message: MACHINE_REQUIRED_MESSAGE }
	);

function moveDefaults({
	placement,
}: Pick<Sandbox, 'placement'>): z.output<typeof moveFormSchema> {
	return {
		target: PlacementKind.Flexible,
		machineId: '',
		maxHourlyPriceUsd: '',
		allowContainerIsolation:
			placement?.kind === PlacementKind.Flexible &&
			placement.allowContainerIsolation,
	};
}
</script>

<script lang="ts">
import { ApiErrorCode, type PlacementAlternative } from '@snapflow/api-client';
import { revalidateLogic } from '@tanstack/svelte-form';
import { createMutation } from '@tanstack/svelte-query';
import { showApiError } from '#lib/api/errors/show-api-error.ts';
import { moveSandboxMutationOptions } from '#lib/api/sandboxes/sandbox-lifecycle.ts';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import FormCard from '#lib/components/form/form-card.svelte';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import SettingsNote from '#lib/components/settings/settings-note.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import SettingsRows from '#lib/components/settings/settings-rows.svelte';
import ChipRadioCards from '#lib/components/ui/chip/chip-radio-cards.svelte';
import SandboxAttentionNotice from '#lib/features/sandboxes/components/sandbox-attention-notice.svelte';
import {
	type PlacementError,
	placementError,
} from '#lib/features/sandboxes/lib/placement-errors.ts';
import { placementErrorAttention } from '#lib/features/sandboxes/lib/sandbox-attention.ts';
import {
	moveBlockedReason,
	SANDBOX_ACTION_PENDING_REASON,
} from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import ContainerIsolationField from '#lib/features/workloads/components/placement/container-isolation-field.svelte';
import MachineField from '#lib/features/workloads/components/placement/machine-field.svelte';
import MaxPriceField from '#lib/features/workloads/components/placement/max-price-field.svelte';

const detail = getSandboxDetail();
const blockedReason = $derived(
	detail.pending
		? SANDBOX_ACTION_PENDING_REASON
		: moveBlockedReason(detail.sandbox)
);
let failure = $state.raw<PlacementError | null>(null);
const move = createMutation(() => ({
	...moveSandboxMutationOptions(detail.sandbox.id),
	onMutate: () => {
		failure = null;
	},
	onError: (error: Error) => {
		const placement = placementError(error);
		if (placement?.kind === ApiErrorCode.MachineUnavailable) {
			failure = placement;
		} else {
			showApiError(error, 'Failed to move the sandbox');
		}
	},
}));

const form = createAppForm(() => ({
	defaultValues: moveDefaults(detail.sandbox),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: moveFormSchema },
	onSubmit: async ({ value, formApi }) => {
		const moved = await submitMutation(() =>
			move.mutateAsync({
				machineId:
					value.target === PlacementKind.Pinned ? value.machineId : undefined,
				maxHourlyPriceMicroUsd: maxHourlyPriceMicroUsd(value.maxHourlyPriceUsd),
				allowContainerIsolation:
					value.target === PlacementKind.Flexible
						? value.allowContainerIsolation
						: undefined,
			})
		);
		if (moved) formApi.reset();
	},
}));
const target = form.useSelector((state) => state.values.target);

function useMachine({ machineId }: PlacementAlternative): void {
	form.setFieldValue('target', PlacementKind.Pinned);
	form.setFieldValue('machineId', machineId);
}
</script>

<form.AppForm>
	<FormCard
		title="Move"
		description="Restores the latest backup on the new machine and runs at that machine's current price."
		footerNote={blockedReason ?? undefined}
		canSave={blockedReason === null}
		saveLabel="Move"
		saveUnchanged
		onsubmit={formSubmitHandler(form)}
	>
		<SettingsRows>
			<form.AppField name="target">
				{#snippet children(field)}
					<SettingsRow label="Move to" layout="stacked">
						<ChipRadioCards
							label="Move to"
							options={TARGET_CARDS}
							value={field.state.value}
							onValueChange={field.handleChange}
						/>
					</SettingsRow>
				{/snippet}
			</form.AppField>
			{#if target.current === PlacementKind.Pinned}
				<form.AppField name="machineId">
					{#snippet children()}
						<MachineField />
					{/snippet}
				</form.AppField>
			{:else}
				<form.AppField name="allowContainerIsolation">
					{#snippet children()}
						<ContainerIsolationField />
					{/snippet}
				</form.AppField>
			{/if}
			<form.AppField name="maxHourlyPriceUsd">
				{#snippet children()}
					<MaxPriceField
						hint={MAX_PRICE_HINTS[target.current]}
						placeholder={MAX_PRICE_PLACEHOLDERS[target.current]}
					/>
				{/snippet}
			</form.AppField>
			{#if failure}
				<SettingsNote>
					<SandboxAttentionNotice
						attention={placementErrorAttention(failure)}
						onUseMachine={useMachine}
					/>
				</SettingsNote>
			{/if}
		</SettingsRows>
	</FormCard>
</form.AppForm>
