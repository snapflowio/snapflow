<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import {
	SECOND_FACTOR_PURPOSE,
	SECURITY_SETTINGS_LINK,
	type SecondFactorPurpose,
} from '#lib/api/auth/second-factor.ts';
import type { ModalResult } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import { AUTH_CODE_LENGTH } from '#lib/features/auth/lib/auth-security.ts';

const STEP_UP_METHOD = {
	TOTP: 'totp',
	BACKUP_CODE: 'backup-code',
} as const;

type StepUpMethod = (typeof STEP_UP_METHOD)[keyof typeof STEP_UP_METHOD];

const NON_DIGITS = /\D/g;
const PASSKEY_FAILED = 'Could not verify with your passkey';
const SIGN_OUT_FAILED = 'Could not sign out';

interface PurposeCopy {
	title: string;
	description: string;
	cancelLabel: string;
}

const PURPOSE_COPY = {
	admin: {
		title: 'Verify it’s you',
		description: 'Admin actions need a recently verified session.',
		cancelLabel: 'Cancel',
	},
	'sign-in': {
		title: 'Two-factor code',
		description:
			'Enter the code from your authenticator app to finish signing in.',
		cancelLabel: 'Sign out',
	},
} as const satisfies Record<SecondFactorPurpose, PurposeCopy>;

const CODE_FIELD_COPY = {
	totp: {
		inputMode: 'numeric',
		label: 'Authenticator code',
		maxLength: AUTH_CODE_LENGTH,
		placeholder: '000000',
		toggle: 'Use a recovery code',
	},
	recovery: {
		inputMode: 'text',
		label: 'Recovery code',
		maxLength: undefined,
		placeholder: 'Enter a recovery code',
		toggle: 'Use an authenticator code',
	},
} as const;

interface SecondFactorViewProps extends ModalResult<boolean> {
	purpose: SecondFactorPurpose;
}
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { signOutMutationOptions } from '#lib/api/auth/session.ts';
import { signInWithPasskey } from '#lib/api/auth/sign-in.ts';
import { verifyBackupCode, verifyTotp } from '#lib/api/auth/two-factor.ts';
import { userErrorMessage } from '#lib/api/errors/api-error-details.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { supportsPasskeys } from '#lib/features/auth/lib/sign-in/passkey-support.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';

let { purpose }: SecondFactorViewProps = $props();

const modal = useModal<boolean>();
const codeInputId = $props.id();
const auth = getAuth();
const signingOut = createMutation(() => signOutMutationOptions());
const passkeysSupported = supportsPasskeys();
let method = $state<StepUpMethod>(STEP_UP_METHOD.TOTP);
let code = $state('');
let codeError = $state<string | null>(null);
const finishesSignIn = $derived(purpose === SECOND_FACTOR_PURPOSE.SIGN_IN);
const purposeCopy = $derived(PURPOSE_COPY[purpose]);
const hasAuthenticator = $derived(
	finishesSignIn || auth.user?.twoFactorEnabled === true
);
const isTotp = $derived(method === STEP_UP_METHOD.TOTP);
const codeReady = $derived(
	isTotp ? code.length === AUTH_CODE_LENGTH : code.trim().length > 0
);
const copy = $derived(isTotp ? CODE_FIELD_COPY.totp : CODE_FIELD_COPY.recovery);

modal.guard({ dismissible: () => !finishesSignIn });

async function verified(): Promise<void> {
	await auth.refetch();
	modal.settle(true);
}

async function verifyCode(): Promise<void> {
	if (!codeReady || modal.pending) return;
	codeError = null;
	await modal.run(async () => {
		try {
			await (isTotp ? verifyTotp(code) : verifyBackupCode(code.trim()));
		} catch (error) {
			codeError = userErrorMessage(error);
			return;
		}
		await verified();
	}, null);
}

async function verifyPasskey(): Promise<void> {
	codeError = null;
	await modal.run(async () => {
		await signInWithPasskey();
		await verified();
	}, PASSKEY_FAILED);
}

async function signOut(): Promise<void> {
	let signedOut = false;
	await modal.run(async () => {
		await signingOut.mutateAsync();
		signedOut = true;
	}, SIGN_OUT_FAILED);
	if (signedOut) modal.settle(false);
}

function toggleMethod(): void {
	method = isTotp ? STEP_UP_METHOD.BACKUP_CODE : STEP_UP_METHOD.TOTP;
	code = '';
	codeError = null;
}

function setCode(nextCode: string): void {
	code = isTotp ? nextCode.replace(NON_DIGITS, '') : nextCode;
}
</script>

<ModalHeader>{purposeCopy.title}</ModalHeader>
<ModalBody>
	<p class="wrap-break-word text-(--text-muted) text-sm">
		{purposeCopy.description}
	</p>
	{#if hasAuthenticator}
		<ModalField
			label={copy.label}
			for={codeInputId}
			error={codeError}
			errorId={`${codeInputId}-error`}
		>
			{#snippet labelAccessory()}
				<button
					type="button"
					class="cursor-pointer text-link text-sm outline-none focus-visible:focus-ring"
					onclick={toggleMethod}
				>
					{copy.toggle}
				</button>
			{/snippet}
			<ChipInput
				aria-describedby={`${codeInputId}-error`}
				id={codeInputId}
				bind:value={() => code, setCode}
				autocomplete="one-time-code"
				inputmode={copy.inputMode}
				maxlength={copy.maxLength}
				placeholder={copy.placeholder}
				error={Boolean(codeError)}
			/>
		</ModalField>
		{#if passkeysSupported}
			<button
				type="button"
				class="w-fit cursor-pointer text-link text-sm outline-none focus-visible:focus-ring disabled:opacity-50"
				disabled={modal.pending}
				onclick={() => void verifyPasskey()}
			>
				Use a passkey instead
			</button>
		{/if}
	{:else}
		<p class="text-(--text-muted) text-sm">
			{passkeysSupported ? 'Confirm with your passkey, or' : 'To continue,'}
			<a
				href={SECURITY_SETTINGS_LINK.to}
				onclick={() => modal.settle(false)}
				class="rounded-xs text-link outline-none focus-visible:focus-ring"
				>set up an authenticator app</a
			>.
		</p>
	{/if}
</ModalBody>
<ModalFooter>
	{#snippet secondary()}
		{#if finishesSignIn}
			<Chip
				variant="secondary"
				loading={signingOut.isPending}
				onclick={() => void signOut()}
			>
				{purposeCopy.cancelLabel}
			</Chip>
		{:else}
			<Chip
				variant="secondary"
				disabled={modal.pending}
				onclick={() => modal.settle(false)}
			>
				{purposeCopy.cancelLabel}
			</Chip>
		{/if}
	{/snippet}
	{#snippet primary()}
		{#if hasAuthenticator}
			<Chip
				variant="primary"
				loading={modal.pending}
				disabled={!codeReady}
				onclick={() => void verifyCode()}
			>
				Verify
			</Chip>
		{:else if passkeysSupported}
			<Chip
				variant="primary"
				loading={modal.pending}
				onclick={() => void verifyPasskey()}
			>
				Use passkey
			</Chip>
		{/if}
	{/snippet}
</ModalFooter>
