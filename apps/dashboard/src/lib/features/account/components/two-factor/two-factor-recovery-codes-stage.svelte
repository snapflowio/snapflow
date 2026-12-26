<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Check from '@lucide/svelte/icons/check';
import Copy from '@lucide/svelte/icons/copy';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { chipFieldSurfaceClass } from '#lib/components/ui/chip/chip-chrome.ts';
import { CopyToClipboard } from '#lib/components/ui/clipboard/copy-to-clipboard.svelte.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalField from '#lib/components/ui/modal/modal-field.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import { cn } from '#lib/utils/utils.ts';

const CODE_SEPARATOR = '\n';

interface TwoFactorRecoveryCodesStageProps {
	codes: readonly string[];
}

let { codes }: TwoFactorRecoveryCodesStageProps = $props();

const modal = useModal();

const clipboard = new CopyToClipboard();

function takeFocus(element: HTMLElement): void {
	element.focus();
}
</script>

<ModalBody>
	<ModalField
		label="Copy these now. You won't see them again."
		hint="Each code signs you in once if you lose your authenticator app."
	>
		<section
			aria-label="Recovery codes"
			tabindex="-1"
			{@attach takeFocus}
			class={cn(
				'grid grid-cols-2 gap-x-6 gap-y-2 p-4 outline-none',
				chipFieldSurfaceClass
			)}
		>
			{#each codes as code (code)}
				<code class="font-mono text-(--text-body) text-sm">{code}</code>
			{/each}
		</section>
	</ModalField>
</ModalBody>
<ModalFooter>
	{#snippet secondary()}
		<Chip
			leftIcon={clipboard.copied ? Check : Copy}
			onclick={() => void clipboard.copy(codes.join(CODE_SEPARATOR))}
		>
			{clipboard.label('Copy all')}
		</Chip>
	{/snippet}
	{#snippet primary()}
		<Chip variant="primary" onclick={() => modal.settle()}>Done</Chip>
	{/snippet}
</ModalFooter>
