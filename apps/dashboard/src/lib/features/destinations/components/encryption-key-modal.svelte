<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Destination } from '@snapflow/api-client';

interface EncryptionKeyModalProps {
	destination: Destination;
	takesFocus?: boolean;
}

const TITLE = 'Encryption key';
</script>

<script lang="ts">
import { createQuery } from '@tanstack/svelte-query';
import { onMount } from 'svelte';
import { destinationEncryptionKeyQueryOptions } from '#lib/api/destinations.ts';
import QueryView from '#lib/components/feedback/query-view.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { CopyToClipboard } from '#lib/components/ui/clipboard/copy-to-clipboard.svelte.ts';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Check from '~icons/keyline-icons/check-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';

let { destination, takesFocus = false }: EncryptionKeyModalProps = $props();

const modal = useModal();
const query = createQuery(() =>
	destinationEncryptionKeyQueryOptions(destination.id)
);

const clipboard = new CopyToClipboard();
let doneButton = $state<HTMLButtonElement | HTMLAnchorElement | null>(null);
onMount(() => {
	if (takesFocus) doneButton?.focus();
});

function copy(): void {
	if (query.data) void clipboard.copy(query.data.encryptionKey);
}
</script>

<ModalHeader>{TITLE}</ModalHeader>
<ModalBody>
	<Notice
		tone="warning"
		title="Save this key outside Snapflow"
		description={`It opens every encrypted backup in ${destination.name}, even after this destination is deleted.`}
	/>
	<QueryView
		{query}
		errorMessage={query.error?.message ?? "Couldn't load the key"}
		loadingMessage="Loading the key"
		variant="inline"
	>
		{#snippet children({ encryptionKey })}
			<code
				class="break-all surface-well p-3 font-mono text-(--text-primary) text-xs leading-5"
			>
				{encryptionKey}
			</code>
		{/snippet}
	</QueryView>
</ModalBody>
<ModalFooter>
	{#snippet secondary()}
		<Chip
			variant="secondary"
			leftIcon={clipboard.copied ? Check : Copy}
			disabled={!query.data}
			onclick={copy}
		>
			{clipboard.label('Copy key')}
		</Chip>
	{/snippet}
	{#snippet primary()}
		<Chip
			bind:ref={doneButton}
			variant="primary"
			onclick={() => modal.settle()}
		>
			Done
		</Chip>
	{/snippet}
</ModalFooter>
