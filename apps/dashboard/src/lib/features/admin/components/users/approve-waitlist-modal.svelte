<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { DECIMAL_STRING_PATTERN } from '@snapflow/schemas/common/constants/string-patterns.constants';
import { USER_ACCESS_DECISION_MAXIMUM } from '@snapflow/schemas/user/constants/user-access.constants';
import * as z from 'zod';

const DEFAULT_APPROVAL_COUNT = 10;

function approvalSchema(pending: number) {
	const maximum = Math.max(1, Math.min(pending, USER_ACCESS_DECISION_MAXIMUM));
	return z.object({
		count: z
			.string()
			.trim()
			.regex(DECIMAL_STRING_PATTERN, 'Enter a whole number')
			.refine((value) => Number(value) >= 1, 'Approve at least one person')
			.refine(
				(value) => Number(value) <= maximum,
				`Approve at most ${maximum} at a time`
			),
	});
}

interface ApproveWaitlistModalProps {
	open: boolean;
	pending: number;
	busy: boolean;
	onApprove: (count: number) => Promise<unknown>;
	onClose: () => void;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipModalConfirm from '#lib/components/ui/chip-modal/chip-modal-confirm.svelte';

let { open, pending, busy, onApprove, onClose }: ApproveWaitlistModalProps =
	$props();

const defaultCount = $derived(
	String(
		Math.min(pending, DEFAULT_APPROVAL_COUNT, USER_ACCESS_DECISION_MAXIMUM)
	)
);

const form = createAppForm(() => ({
	defaultValues: { count: defaultCount },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: approvalSchema(pending) },
	onSubmit: async ({ value }) => {
		const approved = await submitMutation(() => onApprove(Number(value.count)));
		if (approved) form.reset();
	},
}));

function setOpen(next: boolean) {
	if (next) return;
	form.reset();
	onClose();
}
</script>

<form.Subscribe
	selector={(state) => [state.canSubmit, state.isSubmitting] as const}
>
	{#snippet children([canSubmit, isSubmitting])}
		{const working = $derived(busy || isSubmitting)}
		<ChipModalConfirm
			bind:open={() => open, setOpen}
			title="Approve from the waitlist"
			text={[
				{
					text: pending === 1 ? '1 person is' : `${pending} people are`,
					bold: true,
				},
				' waiting. The people who signed up first are approved first, and each one gets an email saying they can sign in.',
			]}
			pending={working}
			onsubmit={formSubmitHandler(form)}
		>
			{#snippet confirm()}
				<Chip
					loading={working}
					type="submit"
					variant="primary"
					disabled={!canSubmit || working || pending === 0}
				>
					Approve
				</Chip>
			{/snippet}
			<form.AppField name="count">
				{#snippet children(field)}
					<field.TextField
						label="How many people"
						inputmode="numeric"
						hint={`Up to ${Math.min(pending, USER_ACCESS_DECISION_MAXIMUM)} at a time`}
					/>
				{/snippet}
			</form.AppField>
		</ChipModalConfirm>
	{/snippet}
</form.Subscribe>
