<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const ChangeEmailStage = {
	Address: 'address',
	CurrentCode: 'current-code',
	NewCode: 'new-code',
} as const;

type ChangeEmailStage =
	(typeof ChangeEmailStage)[keyof typeof ChangeEmailStage];

const TITLES: Record<ChangeEmailStage, string> = {
	[ChangeEmailStage.Address]: 'Change email',
	[ChangeEmailStage.CurrentCode]: 'Confirm it is you',
	[ChangeEmailStage.NewCode]: 'Confirm your new email',
};

const SEND_FAILED = 'Could not send the code';
const VERIFY_FAILED = 'Could not verify the code';
const CONFIRM_AGAIN_MESSAGE = 'Confirm your current email again';
const CONFIRM_AGAIN_DESCRIPTION =
	'For your security, every code sent to a new address needs a fresh code from your current one.';

function codeSentMessage(email: string): string {
	return `Code sent to ${email}`;
}
</script>

<script lang="ts">
import {
	confirmEmailChange,
	isEmailChangeConfirmationRequired,
	requestEmailChange,
} from '#lib/api/auth/account.ts';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import ChangeEmailAddressStage from './change-email-address-stage.svelte';
import ChangeEmailCodeStage from './change-email-code-stage.svelte';

const auth = getAuth();
const modal = useModal();
const currentEmail = $derived(auth.user?.email ?? '');
let stage = $state<ChangeEmailStage>(ChangeEmailStage.Address);
let newEmail = $state('');

modal.guard({ dirty: () => stage !== ChangeEmailStage.Address });

async function sendNewEmailCode(currentEmailCode?: string): Promise<void> {
	await modal.run(async () => {
		stage = await requestCode(currentEmailCode);
	}, SEND_FAILED);
}

async function requestCode(
	currentEmailCode?: string
): Promise<ChangeEmailStage> {
	try {
		await requestEmailChange(newEmail, currentEmailCode);
		return ChangeEmailStage.NewCode;
	} catch (error) {
		if (!isEmailChangeConfirmationRequired(error)) throw error;
		return ChangeEmailStage.CurrentCode;
	}
}

async function resendCode(): Promise<void> {
	const from = stage;
	await modal.run(async () => {
		const next = await requestCode();
		if (next === from) {
			toast.success(
				codeSentMessage(
					next === ChangeEmailStage.NewCode ? newEmail : currentEmail
				)
			);
		} else if (next === ChangeEmailStage.CurrentCode) {
			toast.info(CONFIRM_AGAIN_MESSAGE, {
				description: `${CONFIRM_AGAIN_DESCRIPTION} ${codeSentMessage(currentEmail)}.`,
			});
		}
		stage = next;
	}, SEND_FAILED);
}

async function submitAddress(email: string): Promise<void> {
	newEmail = email;
	await sendNewEmailCode();
}

async function verifyNewEmail(code: string): Promise<void> {
	await modal.run(async () => {
		await confirmEmailChange(newEmail, code);
		await auth.refetch();
		modal.settle();
		toast.success(`Your email is now ${newEmail}`);
	}, VERIFY_FAILED);
}
</script>

<ModalHeader>{TITLES[stage]}</ModalHeader>
{#if stage === ChangeEmailStage.Address}
	<ChangeEmailAddressStage {currentEmail} onSubmit={submitAddress} />
{:else if stage === ChangeEmailStage.CurrentCode}
	<ChangeEmailCodeStage
		email={currentEmail}
		onVerify={sendNewEmailCode}
		onResend={resendCode}
	/>
{:else}
	<ChangeEmailCodeStage
		email={newEmail}
		onVerify={verifyNewEmail}
		onResend={resendCode}
	/>
{/if}
