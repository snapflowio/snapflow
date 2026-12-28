<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Edge, EdgeEnrollmentSecret } from '@snapflow/api-client';

const CONFIRM_TITLE = 'Reissue enrollment secret';
const ISSUED_TITLE = 'New enrollment secret';

interface ReissueEdgeSecretModalProps {
	edge: Edge;
}
</script>

<script lang="ts">
import { createMutation } from '@tanstack/svelte-query';
import { reissueEdgeSecretMutationOptions } from '#lib/api/admin/edges.ts';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter, {
	ModalFooterFocus,
} from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';
import EdgeEnrollmentSecretView from './edge-enrollment-secret.svelte';

let { edge }: ReissueEdgeSecretModalProps = $props();

const modal = useModal();
const reissue = createMutation(() => reissueEdgeSecretMutationOptions());
let secret = $state.raw<EdgeEnrollmentSecret | null>(null);

async function submit(): Promise<void> {
	if (secret) return;
	const issued = await modal.run(() => reissue.mutateAsync(edge), null);
	if (issued) secret = issued;
}
</script>

<ModalHeader>{secret ? ISSUED_TITLE : CONFIRM_TITLE}</ModalHeader>
<ModalBody>
	<ModalViewport key={secret ? ISSUED_TITLE : CONFIRM_TITLE}>
		{#if secret}
			<EdgeEnrollmentSecretView {secret} />
		{:else}
			<p class="wrap-break-word text-(--text-muted) text-sm">
				<strong class="font-medium text-(--text-primary)">{edge.name}</strong>
				<span class="text-(--text-error)"
					>stops serving traffic until it enrolls again with the new
					secret.</span
				>
			</p>
		{/if}
	</ModalViewport>
</ModalBody>
{#if secret}
	<ModalFooter cancel={false}>
		{#snippet primary()}
			<Chip variant="primary" onclick={() => modal.settle()}>Done</Chip>
		{/snippet}
	</ModalFooter>
{:else}
	<ModalFooter focus={ModalFooterFocus.Cancel}>
		{#snippet primary()}
			<Chip
				variant="destructive"
				loading={modal.pending}
				onclick={() => void submit()}
			>
				Reissue
			</Chip>
		{/snippet}
	</ModalFooter>
{/if}
