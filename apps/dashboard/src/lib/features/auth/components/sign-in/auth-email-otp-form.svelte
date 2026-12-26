<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { userNameSchema } from '@snapflow/schemas/auth/constants/identity.constants';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import * as z from 'zod';
import type { HumanVerification } from '#lib/features/auth/state/human-verification.svelte.ts';

const RESEND_COOLDOWN_SECONDS = 30;
const FORM_ERROR_ID = 'email-form-error';
const CODE_HINT_ID = 'email-code-hint';
const CODE_ERROR_ID = 'email-code-error';

const emailSchema = z.email();

export type EmailOtpStage = 'email' | 'code' | 'verified' | 'waitlisted';

interface AuthEmailOtpFormProps {
	collectName: boolean;
	humanVerification: HumanVerification;
	disabled: boolean;
	submitLabel: string;
	onSignedIn: () => Promise<void>;
	stage?: EmailOtpStage;
	email?: string;
}

function validateName(value: string): string[] {
	const result = userNameSchema.safeParse(value);
	return result.success
		? []
		: result.error.issues.map((issue) => issue.message);
}

function validateEmail(value: string): string[] {
	const trimmed = value.trim();
	if (!trimmed) return ['Email is required.'];
	if (!emailSchema.safeParse(trimmed).success) {
		return ['Please enter a valid email address.'];
	}
	return [];
}
</script>

<script lang="ts">
import { tick } from 'svelte';
import { sendSignInOtp, signInWithEmailOtp } from '#lib/api/auth/sign-in.ts';
import { userErrorMessage } from '#lib/api/errors/api-error-details.ts';
import { focusFirstInvalidField } from '#lib/components/form/focus-first-invalid-field.ts';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import AuthFormMessage from '#lib/features/auth/components/layout/auth-form-message.svelte';
import AuthNavPrompt from '#lib/features/auth/components/layout/auth-nav-prompt.svelte';
import { isAwaitingApprovalError } from '#lib/features/auth/lib/account-access.ts';
import { AUTH_CODE_LENGTH } from '#lib/features/auth/lib/auth-security.ts';
import { LOGIN_METHOD } from '#lib/features/auth/lib/sign-in/login-method.ts';
import { Clock } from '#lib/utils/clock.svelte.ts';
import AuthField from './auth-field.svelte';
import AuthInput from './auth-input.svelte';
import AuthLastUsedBadge from './auth-last-used-badge.svelte';
import AuthOtpInput from './auth-otp-input.svelte';
import AuthSubmitButton from './auth-submit-button.svelte';
import AuthTextLink from './auth-text-link.svelte';

let {
	collectName,
	humanVerification,
	disabled,
	submitLabel,
	onSignedIn,
	stage = $bindable('email'),
	email = $bindable(''),
}: AuthEmailOtpFormProps = $props();

let name = $state('');
let code = $state('');
let errorMessage = $state<string | null>(null);
let pending = $state(false);
let resending = $state(false);
let resendAt = $state(0);
let showFieldErrors = $state(false);
let emailForm = $state<HTMLFormElement | null>(null);
let emailInput = $state<HTMLInputElement | null>(null);
let codeInput = $state<HTMLInputElement | null>(null);
const nameErrors = $derived(
	showFieldErrors && collectName ? validateName(name) : []
);
const emailErrors = $derived(showFieldErrors ? validateEmail(email) : []);
const emailDescribedBy = $derived.by(() => {
	if (emailErrors.length > 0) return 'email-error';
	return errorMessage ? FORM_ERROR_ID : undefined;
});
const canSubmit = $derived(
	email.trim().length > 0 && (!collectName || name.trim().length > 0)
);
const codeComplete = $derived(code.length === AUTH_CODE_LENGTH);
const busy = $derived(disabled || pending || resending);
const clock = new Clock(MILLISECONDS_PER_SECOND);
const countdown = $derived(
	Math.max(0, Math.ceil((resendAt - clock.now) / MILLISECONDS_PER_SECOND))
);

async function requestCode(): Promise<void> {
	await sendSignInOtp(email.trim(), await humanVerification.token());
	resendAt = Date.now() + RESEND_COOLDOWN_SECONDS * MILLISECONDS_PER_SECOND;
}

async function focusCode(): Promise<void> {
	await tick();
	codeInput?.focus();
}

async function sendCode() {
	showFieldErrors = true;
	if (nameErrors.length > 0 || emailErrors.length > 0) {
		focusFirstInvalidField(emailForm);
		return;
	}
	errorMessage = null;
	pending = true;
	try {
		await requestCode();
		code = '';
		showFieldErrors = false;
		stage = 'code';
	} catch (sendError) {
		errorMessage = userErrorMessage(sendError);
	} finally {
		pending = false;
	}
	await focusCode();
}

async function resendCode() {
	errorMessage = null;
	resending = true;
	try {
		await requestCode();
		announcer.announce(`New code sent to ${email.trim()}`);
	} catch {
		errorMessage =
			'Failed to resend verification code. Please try again later.';
	} finally {
		resending = false;
	}
	await focusCode();
}

async function verifyCode() {
	if (!codeComplete || pending) return;
	errorMessage = null;
	pending = true;
	try {
		await signInWithEmailOtp({
			email: email.trim(),
			otp: code,
			name: collectName ? name.trim() : undefined,
		});
		stage = 'verified';
		await onSignedIn();
	} catch (verifyError) {
		code = '';
		if (isAwaitingApprovalError(verifyError)) {
			stage = 'waitlisted';
			return;
		}
		errorMessage = userErrorMessage(verifyError);
		stage = 'code';
	} finally {
		pending = false;
	}
	await focusCode();
}

function submit(event: SubmitEvent) {
	event.preventDefault();
	void (stage === 'email' ? sendCode() : verifyCode());
}

async function useDifferentEmail() {
	stage = 'email';
	code = '';
	resendAt = 0;
	errorMessage = null;
	await tick();
	emailInput?.focus();
}
</script>

{#snippet verification()}
	<div
		class={humanVerification.interactive ? 'mb-6' : undefined}
		{@attach humanVerification.widget}
	></div>
{/snippet}

{#if stage === 'email'}
	<form bind:this={emailForm} novalidate onsubmit={submit} class="space-y-6">
		<div class="space-y-5">
			{#if collectName}
				<AuthField id="name" label="Full name" errors={nameErrors}>
					<AuthInput
						id="name"
						name="name"
						required
						aria-describedby={nameErrors.length > 0 ? 'name-error' : undefined}
						autocapitalize="words"
						autocomplete="name"
						placeholder="Enter your name"
						error={nameErrors.length > 0}
						oninput={() => (showFieldErrors = false)}
						bind:value={name}
					/>
				</AuthField>
			{/if}
			<AuthField id="email" label="Email" errors={emailErrors}>
				{#snippet action()}
					<AuthLastUsedBadge method={LOGIN_METHOD.EMAIL_OTP} />
				{/snippet}
				<AuthInput
					id="email"
					bind:ref={emailInput}
					name="email"
					type="email"
					required
					aria-describedby={emailDescribedBy}
					autocapitalize="none"
					autocomplete="email webauthn"
					spellcheck={false}
					placeholder="Enter your email"
					error={emailErrors.length > 0 || Boolean(errorMessage)}
					oninput={() => (showFieldErrors = false)}
					bind:value={email}
				/>
			</AuthField>
		</div>
		{#if errorMessage}
			<AuthFormMessage id={FORM_ERROR_ID} type="error">
				{errorMessage}
			</AuthFormMessage>
		{/if}
		<div class="space-y-6">
			<div>
				{@render verification()}
				<AuthSubmitButton loading={pending} disabled={disabled || !canSubmit}>
					{submitLabel}
				</AuthSubmitButton>
			</div>
		</div>
	</form>
{:else if stage === 'code'}
	<form novalidate onsubmit={submit} class="space-y-6">
		<div class="space-y-5">
			<p id={CODE_HINT_ID} class="text-center text-(--text-muted) text-sm">
				Enter the {AUTH_CODE_LENGTH}-digit code to continue. If you don't see it
				in your inbox, check your spam folder.
			</p>
			<AuthOtpInput
				bind:inputRef={codeInput}
				id="email-code"
				describedBy={errorMessage
					? `${CODE_ERROR_ID} ${CODE_HINT_ID}`
					: CODE_HINT_ID}
				name="code"
				label={`${AUTH_CODE_LENGTH}-digit verification code`}
				disabled={pending || resending}
				invalid={Boolean(errorMessage)}
				bind:value={code}
				onComplete={() => {
					if (!busy) void verifyCode();
				}}
			/>
			{#if errorMessage}
				<AuthFormMessage id={CODE_ERROR_ID} type="error" align="center">
					{errorMessage}
				</AuthFormMessage>
			{/if}
		</div>
		<div>
			{@render verification()}
			<AuthSubmitButton
				loading={pending || resending}
				disabled={disabled || !codeComplete}
			>
				Verify email
			</AuthSubmitButton>
		</div>
		<p class="text-center text-(--text-muted) text-sm">
			Didn't receive a code?
			{#if countdown > 0}
				<span>
					Resend in <span class="text-(--text-primary)">{countdown}s</span>
				</span>
			{:else}
				<AuthTextLink disabled={busy} onclick={() => void resendCode()}>
					Resend
				</AuthTextLink>
			{/if}
		</p>
		<AuthNavPrompt
			linkLabel="Use a different email"
			disabled={pending}
			onSelect={() => void useDifferentEmail()}
		/>
	</form>
{/if}
