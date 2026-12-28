<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
export type TwoFactorAction = 'enable' | 'disable' | 'regenerate';

interface ConfirmCopy {
	text: string;
	consequence?: string;
	label: string;
}

const CONFIRM_COPY: Record<TwoFactorAction, ConfirmCopy> = {
	enable: {
		text: 'You scan a new secret with your authenticator app.',
		label: 'Continue',
	},
	disable: {
		text: 'Your authenticator app is removed. ',
		consequence: 'Administrator actions will need a passkey to verify you.',
		label: 'Turn off',
	},
	regenerate: {
		text: 'New recovery codes replace the current ones. ',
		consequence: 'Your existing recovery codes stop working immediately.',
		label: 'Regenerate',
	},
};

interface TwoFactorConfirmStageProps {
	action: TwoFactorAction;
	onConfirm: () => Promise<void>;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';

let { action, onConfirm }: TwoFactorConfirmStageProps = $props();

const modal = useModal();
const copy = $derived(CONFIRM_COPY[action]);
</script>

<ModalBody>
	<p class="wrap-break-word text-(--text-primary) text-sm">
		{copy.text}
		{#if copy.consequence}
			<span class="text-(--text-error)">{copy.consequence}</span>
		{/if}
	</p>
</ModalBody>
<ModalFooter>
	{#snippet primary()}
		<Chip
			variant={action === 'disable' ? 'destructive' : 'primary'}
			loading={modal.pending}
			onclick={() => void onConfirm()}
		>
			{copy.label}
		</Chip>
	{/snippet}
</ModalFooter>
