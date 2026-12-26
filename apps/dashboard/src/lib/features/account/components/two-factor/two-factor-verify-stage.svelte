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

const TOTP_SECRET_PARAM = 'secret';

const VERIFICATION_CODE_PATTERN = new RegExp(`^\\d{${AUTH_CODE_LENGTH}}$`);
const verificationCodeSchema = z.object({
	code: z
		.string()
		.regex(VERIFICATION_CODE_PATTERN, 'Enter the six-digit authenticator code'),
});

function getTotpSecret(uri: string): string | null {
	try {
		return new URL(uri).searchParams.get(TOTP_SECRET_PARAM);
	} catch {
		return null;
	}
}

interface TwoFactorVerifyStageProps {
	onVerify: (code: string) => Promise<void>;
	totpUri: string;
}
</script>

<script lang="ts">
import { revalidateLogic } from '@tanstack/svelte-form';
import { createAppForm } from '#lib/components/form/create-app-form.ts';
import { formSubmitHandler } from '#lib/components/form/submit.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipCopyInput from '#lib/components/ui/chip/chip-copy-input.svelte';
import { focusFirstTextInputIn } from '#lib/components/ui/modal/auto-focus.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import QrCode from '#lib/components/ui/qr-code.svelte';

let { onVerify, totpUri }: TwoFactorVerifyStageProps = $props();

const secret = $derived(getTotpSecret(totpUri));
const secretId = $props.id();

const form = createAppForm(() => ({
	defaultValues: { code: '' },
	validationLogic: revalidateLogic(),
	validators: { onDynamic: verificationCodeSchema },
	onSubmit: ({ value }) => onVerify(value.code),
}));

function focusCode(element: HTMLElement): void {
	focusFirstTextInputIn(element);
}
</script>

<form class="contents" onsubmit={formSubmitHandler(form)} {@attach focusCode}>
	<ModalBody>
		<ModalField label="Scan with your authenticator app">
			<QrCode value={totpUri} label="Authenticator setup QR code" />
		</ModalField>
		{#if secret}
			<ModalField label="Or enter this setup key" for={secretId}>
				<ChipCopyInput
					id={secretId}
					value={secret}
					copyLabel="Copy setup key"
					class="font-mono"
				/>
			</ModalField>
		{/if}
		<form.AppField name="code">
			{#snippet children(field)}
				<field.TextField
					id="two-factor-verification-code"
					label="Authenticator code"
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
