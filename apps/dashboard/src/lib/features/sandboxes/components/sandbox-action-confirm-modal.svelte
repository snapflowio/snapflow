<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type {
	SandboxBulkAction,
	SandboxReference,
	SandboxStopOptions,
} from '#lib/api/sandboxes/sandboxes.ts';

export type SandboxActionTarget = SandboxReference;

export interface SandboxActionRequest {
	action: SandboxBulkAction;
	targets: readonly SandboxActionTarget[];
	stop?: SandboxStopOptions;
}

interface SandboxActionConfirmModalProps {
	request: SandboxActionRequest | null;
	pending: boolean;
	onClose: () => void;
	onConfirm: (request: SandboxActionRequest) => void;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { untrack } from 'svelte';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipModalConfirm from '#lib/components/ui/chip-modal/chip-modal-confirm.svelte';
import {
	SANDBOX_ACTION_COPY,
	sandboxCountLabel,
} from '#lib/features/sandboxes/lib/sandbox-list-actions.ts';
import {
	STOP_GRACE_HINT,
	STOP_GRACE_LABEL,
	STOP_GRACE_PLACEHOLDER,
	stopSandboxSchema,
	stopSandboxValues,
	toStopOptions,
} from '#lib/features/sandboxes/lib/sandbox-stop.ts';

let { request, pending, onClose, onConfirm }: SandboxActionConfirmModalProps =
	$props();

const isStop = $derived(request?.action === 'stop');
const form = createAppForm(() => ({
	defaultValues: stopSandboxValues(undefined),
	validationLogic: revalidateLogic(),
	validators: { onDynamic: stopSandboxSchema },
	onSubmit: ({ value }) => {
		if (!request) return;
		onConfirm(isStop ? { ...request, stop: toStopOptions(value) } : request);
	},
}));

$effect(() => {
	const values = stopSandboxValues(request?.stop);
	untrack(() => form.reset(values));
});

const copy = $derived(request ? SANDBOX_ACTION_COPY[request.action] : null);
const count = $derived(request?.targets.length ?? 0);
const subject = $derived(
	count === 1
		? (request?.targets[0]?.name ?? 'this sandbox')
		: sandboxCountLabel(count)
);
const isDelete = $derived(request?.action === 'delete');
const title = $derived(
	copy ? `${copy.label} ${count === 1 ? 'sandbox' : 'sandboxes'}` : ''
);
const text = $derived(
	isDelete
		? [
				'Are you sure you want to delete ',
				{ text: subject, bold: true },
				'? ',
				{
					text:
						count === 1 ? 'It will be destroyed.' : 'They will be destroyed.',
					error: true,
				},
				' Accounting and audit evidence is retained.',
			]
		: [
				`${copy?.label ?? ''} `,
				{ text: subject, bold: true },
				'?',
				copy?.consequence ? ` ${copy.consequence}` : '',
				count > 1
					? ' Selected sandboxes that cannot change are left as is.'
					: '',
			]
);
</script>

<ChipModalConfirm
	bind:open={
		() => request !== null,
		(open) => {
	if (!open) onClose();
}
	}
	onsubmit={formSubmitHandler(form)}
	{title}
	{text}
	{pending}
>
	{#if isStop}
		<form.AppField name="gracePeriodSeconds">
			{#snippet children(field)}
				<field.TextField
					label={STOP_GRACE_LABEL}
					hint={STOP_GRACE_HINT}
					inputmode="numeric"
					placeholder={STOP_GRACE_PLACEHOLDER}
				/>
			{/snippet}
		</form.AppField>
	{/if}
	{#snippet confirm()}
		<Chip
			type="submit"
			variant={isDelete ? 'destructive' : 'primary'}
			loading={pending}
			disabled={count === 0}
		>
			{copy?.label}
		</Chip>
	{/snippet}
</ChipModalConfirm>
