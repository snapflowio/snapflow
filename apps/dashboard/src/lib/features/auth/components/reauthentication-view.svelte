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
import { signOutMutationOptions } from '#lib/api/auth/session.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

const SIGN_OUT_FAILED = 'Could not sign out';

const modal = useModal();
const signingOut = createMutation(() => signOutMutationOptions());

async function signInAgain(): Promise<void> {
	let signedOut = false;
	await modal.run(async () => {
		await signingOut.mutateAsync();
		signedOut = true;
	}, SIGN_OUT_FAILED);
	if (signedOut) modal.settle();
}
</script>

<ModalHeader>Sign in again</ModalHeader>
<ModalBody>
	<p class="text-(--text-muted) text-sm">
		This action needs a recent sign-in. Sign in again, then retry it.
	</p>
</ModalBody>
<ModalFooter>
	{#snippet primary()}
		<Chip
			variant="primary"
			loading={modal.pending}
			onclick={() => void signInAgain()}
		>
			Sign in again
		</Chip>
	{/snippet}
</ModalFooter>
