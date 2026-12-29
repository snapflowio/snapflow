<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const SKIP_FAILED = 'Could not skip setup';

interface SkipSetupModalProps {
	onSkip: () => Promise<void>;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';

let { onSkip }: SkipSetupModalProps = $props();

const modal = useModal();

async function skip(): Promise<void> {
	let skipped = false;
	await modal.run(async () => {
		await onSkip();
		skipped = true;
	}, SKIP_FAILED);
	if (skipped) modal.settle();
}
</script>

<ModalHeader>Skip setup?</ModalHeader>
<ModalBody class="gap-3">
	<p class="text-(--text-muted) text-sm">
		You can finish it any time from the checklist on Home.
	</p>
	<p class="text-(--text-subtle) text-xs">
		Nothing can deploy until you allow spending and add funds.
	</p>
</ModalBody>
<ModalFooter cancelLabel="Keep going">
	{#snippet primary()}
		<Chip variant="primary" loading={modal.pending} onclick={() => void skip()}>
			Skip for now
		</Chip>
	{/snippet}
</ModalFooter>
