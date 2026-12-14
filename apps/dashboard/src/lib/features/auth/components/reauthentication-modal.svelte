<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { reauthentication } from '#lib/api/auth/reauthentication.svelte.ts';
import { signOutMutationOptions } from '#lib/api/auth/session.ts';
import { inlineFailureMutation } from '#lib/api/client/mutation-meta.ts';
import { userErrorMessage } from '#lib/api/errors/api-error-details.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ChipModal from '#lib/components/ui/chip-modal/chip-modal.svelte';
import ChipModalBody from '#lib/components/ui/chip-modal/chip-modal-body.svelte';
import ChipModalError from '#lib/components/ui/chip-modal/chip-modal-error.svelte';
import ChipModalFooter from '#lib/components/ui/chip-modal/chip-modal-footer.svelte';
import ChipModalHeader from '#lib/components/ui/chip-modal/chip-modal-header.svelte';

const signingOut = createMutation(() =>
	inlineFailureMutation(signOutMutationOptions())
);
const pending = $derived(signingOut.isPending);
const errorMessage = $derived(
	signingOut.isError ? userErrorMessage(signingOut.error) : null
);

function signInAgain(): void {
	signingOut.mutate(undefined, { onSuccess: reauthentication.dismiss });
}
</script>

<ChipModal
	open
	onOpenChange={(nextOpen) => !nextOpen && reauthentication.dismiss()}
	size="sm"
	srTitle="Sign in again"
	dismissDisabled={pending}
>
	<ChipModalHeader onClose={reauthentication.dismiss}>
		Sign in again
	</ChipModalHeader>
	<ChipModalBody>
		<p class="text-(--text-secondary) text-sm">
			This action needs a recent sign-in. Sign in again, then retry it.
		</p>
		<ChipModalError message={errorMessage} />
	</ChipModalBody>
	<ChipModalFooter onCancel={reauthentication.dismiss} cancelDisabled={pending}>
		{#snippet primaryAction(initialFocus)}
			<Chip
				variant="primary"
				loading={pending}
				onclick={signInAgain}
				{@attach initialFocus}
			>
				Sign in again
			</Chip>
		{/snippet}
	</ChipModalFooter>
</ChipModal>
