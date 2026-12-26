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
import { AUTH_CODE_LENGTH } from '#lib/features/auth/lib/auth-security.ts';

const CODE_PATTERN = new RegExp(`^\\d{${AUTH_CODE_LENGTH}}$`);
const codeSchema = z.object({
	code: z.string().regex(CODE_PATTERN, 'Enter the six-digit code'),
});

interface ChangeEmailCodeStageProps {
	email: string;
	onVerify: (code: string) => Promise<void>;
	onResend: () => Promise<void>;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { focusFirstTextInputIn } from '#lib/components/ui/modal/auto-focus.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';

let { email, onVerify, onResend }: ChangeEmailCodeStageProps = $props();

const modal = useModal();

const form = createAppForm(() => ({
	defaultValues: { code: '' },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: codeSchema },
	onSubmit: ({ value }) => onVerify(value.code),
}));

function focusCode(element: HTMLElement): void {
	focusFirstTextInputIn(element);
}
</script>

<form class="contents" onsubmit={formSubmitHandler(form)} {@attach focusCode}>
	<ModalBody>
		<p class="wrap-break-word text-(--text-secondary) text-sm">
			Enter the code we sent to
			<span class="text-(--text-primary)">{email}</span>.
		</p>
		<form.AppField name="code">
			{#snippet children(field)}
				<field.TextField
					id="change-email-code"
					label="Code"
					autocomplete="one-time-code"
					inputmode="numeric"
					placeholder="000000"
					maxlength={AUTH_CODE_LENGTH}
				/>
			{/snippet}
		</form.AppField>
	</ModalBody>
	<form.Subscribe
		selector={(state) => [state.canSubmit, state.isSubmitting] as const}
	>
		{#snippet children([canSubmit, isSubmitting])}
			<ModalFooter>
				{#snippet secondary()}
					<Chip
						variant="secondary"
						disabled={modal.pending}
						onclick={() => void onResend()}
					>
						Resend code
					</Chip>
				{/snippet}
				{#snippet primary()}
					<Chip
						loading={isSubmitting}
						type="submit"
						variant="primary"
						disabled={!canSubmit}
					>
						Verify
					</Chip>
				{/snippet}
			</ModalFooter>
		{/snippet}
	</form.Subscribe>
</form>
