<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { USER_ACCESS_DECISION_MAXIMUM } from '@snapflow/schemas/user/constants/user-access.constants';
import * as z from 'zod';
import { wholeNumberText } from '#lib/utils/format.ts';

const DEFAULT_APPROVAL_COUNT = 10;

function approvalSchema(pending: number) {
	const maximum = Math.max(1, Math.min(pending, USER_ACCESS_DECISION_MAXIMUM));
	return z.object({
		count: wholeNumberText()
			.refine((value) => Number(value) >= 1, 'Approve at least one person')
			.refine(
				(value) => Number(value) <= maximum,
				`Approve at most ${maximum} at a time`
			),
	});
}

interface ApproveWaitlistModalProps {
	pending: number;
	onApprove: (count: number) => Promise<unknown>;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { untrack } from 'svelte';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import {
	formSubmitHandler,
	submitMutation,
} from '#lib/components/form/submit.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

let { pending, onApprove }: ApproveWaitlistModalProps = $props();

const modal = useModal();
const waiting = untrack(() => pending);
const maximum = Math.min(waiting, USER_ACCESS_DECISION_MAXIMUM);
const form = createAppForm(() => ({
	defaultValues: {
		count: String(Math.min(waiting, DEFAULT_APPROVAL_COUNT, maximum)),
	},
	validationLogic: revalidateLogic(),
	validators: { onDynamic: approvalSchema(waiting) },
	onSubmit: async ({ value }) => {
		const approved = await submitMutation(() => onApprove(Number(value.count)));
		if (approved) modal.settle();
	},
}));
const submitting = form.useSelector((state) => state.isSubmitting);

modal.guard({ pending: () => submitting.current });
</script>

<ModalHeader>Approve from the waitlist</ModalHeader>
<form class="contents" novalidate onsubmit={formSubmitHandler(form)}>
	<form.AppForm>
		<ModalBody>
			<p class="text-(--text-muted) text-sm">
				<strong class="font-medium text-(--text-primary)"
					>{waiting === 1 ? '1 person is' : `${waiting} people are`}</strong
				>
				waiting. Earliest sign-ups go first and get an email.
			</p>
			<form.AppField name="count">
				{#snippet children(field)}
					<field.TextField
						label="How many people"
						inputmode="numeric"
						hint={`Up to ${maximum} at a time`}
					/>
				{/snippet}
			</form.AppField>
		</ModalBody>
		<ModalFooter>
			{#snippet primary()}
				<form.SubmitButton disabled={waiting === 0}
					>Approve users</form.SubmitButton
				>
			{/snippet}
		</ModalFooter>
	</form.AppForm>
</form>
