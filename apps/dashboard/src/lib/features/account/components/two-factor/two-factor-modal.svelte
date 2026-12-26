<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { TwoFactorAction } from './two-factor-confirm-stage.svelte';

const TwoFactorStage = {
	Confirm: 'confirm',
	Verify: 'verify',
	Recovery: 'recovery',
} as const;

type TwoFactorStage = (typeof TwoFactorStage)[keyof typeof TwoFactorStage];

const CONFIRM_TITLES: Record<TwoFactorAction, string> = {
	enable: 'Set up two-factor',
	disable: 'Turn off two-factor',
	regenerate: 'Regenerate recovery codes',
};

const VERIFY_TITLE = 'Set up authenticator app';
const ENABLED_TITLE = 'Two-factor is on';
const CODES_TITLE = 'Your recovery codes';
const ACTION_FAILED = 'Could not update two-factor';
const VERIFY_FAILED = 'Could not verify the code';
const UNSUPPORTED_METHOD_MESSAGE =
	'The server returned an unsupported two-factor setup method';
const NO_RECOVERY_CODES_MESSAGE = 'The server returned no recovery codes';
const FAILURE_VARIANT = 'error';

interface TwoFactorModalProps {
	action: TwoFactorAction;
}
</script>

<script lang="ts">
import {
	disableTwoFactor,
	enableTwoFactor,
	generateBackupCodes,
	TOTP_METHOD,
	verifyTotp,
} from '#lib/api/auth/two-factor.ts';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import { toast } from '#lib/components/ui/toast/toasts.svelte.ts';
import { getAuth } from '#lib/features/auth/state/auth.svelte.ts';
import TwoFactorConfirmStage from './two-factor-confirm-stage.svelte';
import TwoFactorRecoveryCodesStage from './two-factor-recovery-codes-stage.svelte';
import TwoFactorVerifyStage from './two-factor-verify-stage.svelte';

let { action }: TwoFactorModalProps = $props();

const auth = getAuth();
const modal = useModal();
let stage = $state<TwoFactorStage>(TwoFactorStage.Confirm);
let totpUri = $state('');
let codes = $state.raw<readonly string[]>([]);
let enabled = $state(false);

const title = $derived.by(() => {
	if (stage === TwoFactorStage.Verify) return VERIFY_TITLE;
	if (stage === TwoFactorStage.Recovery) {
		return enabled ? ENABLED_TITLE : CODES_TITLE;
	}
	return CONFIRM_TITLES[action];
});

function failWith(message: string): void {
	modal.fail({
		message: ACTION_FAILED,
		description: message,
		variant: FAILURE_VARIANT,
	});
}

async function enable(): Promise<void> {
	const setup = await enableTwoFactor();
	if (setup?.method !== TOTP_METHOD) {
		failWith(UNSUPPORTED_METHOD_MESSAGE);
		return;
	}
	totpUri = setup.totpURI;
	codes = setup.backupCodes;
	stage = TwoFactorStage.Verify;
}

async function disable(): Promise<void> {
	await disableTwoFactor();
	await auth.refetch();
	modal.settle();
	toast.success('Two-factor authentication disabled');
}

async function regenerate(): Promise<void> {
	const generated = await generateBackupCodes();
	if (!generated) {
		failWith(NO_RECOVERY_CODES_MESSAGE);
		return;
	}
	codes = generated.backupCodes;
	stage = TwoFactorStage.Recovery;
}

const ACTIONS: Record<TwoFactorAction, () => Promise<void>> = {
	enable,
	disable,
	regenerate,
};

async function confirmAction(): Promise<void> {
	await modal.run(ACTIONS[action], ACTION_FAILED);
}

async function verify(code: string): Promise<void> {
	await modal.run(async () => {
		await verifyTotp(code);
		await auth.refetch();
		enabled = true;
		stage = TwoFactorStage.Recovery;
	}, VERIFY_FAILED);
}
</script>

<ModalHeader>{title}</ModalHeader>
{#if stage === TwoFactorStage.Confirm}
	<TwoFactorConfirmStage {action} onConfirm={confirmAction} />
{:else if stage === TwoFactorStage.Verify}
	<TwoFactorVerifyStage {totpUri} onVerify={verify} />
{:else}
	<TwoFactorRecoveryCodesStage {codes} />
{/if}
