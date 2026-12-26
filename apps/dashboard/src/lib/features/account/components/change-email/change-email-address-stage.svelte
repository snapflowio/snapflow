<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import * as z from 'zod';

const INVALID_EMAIL_MESSAGE = 'Enter a valid email address';
const SAME_EMAIL_MESSAGE = 'Enter an email different from your current one';

function newEmailSchema(currentEmail: string) {
	return z.object({
		email: z
			.email(INVALID_EMAIL_MESSAGE)
			.refine(
				(email) => email.toLowerCase() !== currentEmail.toLowerCase(),
				SAME_EMAIL_MESSAGE
			),
	});
}

interface ChangeEmailAddressStageProps {
	currentEmail: string;
	onSubmit: (email: string) => Promise<void>;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';

let { currentEmail, onSubmit }: ChangeEmailAddressStageProps = $props();

const form = createAppForm(() => ({
	defaultValues: { email: '' },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: newEmailSchema(currentEmail) },
	onSubmit: ({ value }) => onSubmit(value.email.trim()),
}));
</script>

<form class="contents" onsubmit={formSubmitHandler(form)}>
	<ModalBody>
		<p class="text-(--text-secondary) text-sm">
			We send a code to the new address to confirm it.
		</p>
		<form.AppField name="email">
			{#snippet children(field)}
				<field.TextField
					id="change-email-address"
					label="New email"
					type="email"
					autocomplete="email"
					autocapitalize="none"
					spellcheck={false}
				/>
			{/snippet}
		</form.AppField>
	</ModalBody>
	<form.Subscribe
		selector={(state) => [state.canSubmit, state.isSubmitting] as const}
	>
		{#snippet children([canSubmit, isSubmitting])}
			<ModalFooter>
				{#snippet primary()}
					<Chip
						loading={isSubmitting}
						type="submit"
						variant="primary"
						disabled={!canSubmit}
					>
						Send code
					</Chip>
				{/snippet}
			</ModalFooter>
		{/snippet}
	</form.Subscribe>
</form>
