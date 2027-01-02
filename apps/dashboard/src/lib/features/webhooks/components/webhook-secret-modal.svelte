<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { WebhookEndpoint } from '@snapflow/api-client';
import type {
	RevealedWebhookSecret,
	WebhookEndpointActions,
} from '#lib/features/webhooks/state/webhook-endpoint-actions.svelte.ts';

const COPY_FIRST_REASON = 'Copy the secret first';
const PREVIOUS_SECRET_GRACE =
	'The previous secret keeps signing deliveries for 24 hours.';
const ROTATE_FAILED = 'Could not rotate the secret';

interface WebhookSecretModalProps {
	actions: WebhookEndpointActions;
	endpoint: WebhookEndpoint;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import SecretReveal from '#lib/components/ui/clipboard/secret-reveal.svelte';
import ModalBody from '#lib/components/ui/modal/modal-body.svelte';
import { useModal } from '#lib/components/ui/modal/modal-entry.svelte.ts';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import ModalHeader from '#lib/components/ui/modal/modal-header.svelte';
import ModalViewport from '#lib/components/ui/modal/modal-viewport.svelte';

let { actions, endpoint }: WebhookSecretModalProps = $props();

const modal = useModal();
let revealed = $state.raw<RevealedWebhookSecret | null>(null);
let copied = $state(false);
const title = $derived(
	revealed === null ? 'Rotate signing secret' : 'New signing secret'
);

modal.guard({ dismissible: () => revealed === null || copied });

async function rotate(): Promise<void> {
	const result = await modal.run(() => actions.rotate(endpoint), ROTATE_FAILED);
	if (result) revealed = result;
}
</script>

<ModalHeader>{title}</ModalHeader>
<ModalBody>
	<ModalViewport key={revealed === null ? 'confirm' : 'reveal'}>
		{#if revealed === null}
			<p class="wrap-break-word text-(--text-primary) text-sm">
				A new secret signs deliveries to
				<strong class="font-medium">{endpoint.url}</strong>.
				{PREVIOUS_SECRET_GRACE}
			</p>
		{:else}
			<SecretReveal value={revealed.secret} onCopied={() => (copied = true)} />
			<p class="text-(--text-subtle) text-xs">{PREVIOUS_SECRET_GRACE}</p>
		{/if}
	</ModalViewport>
</ModalBody>
{#if revealed === null}
	<ModalFooter>
		{#snippet primary()}
			<Chip
				variant="primary"
				loading={modal.pending}
				onclick={() => void rotate()}
			>
				Rotate secret
			</Chip>
		{/snippet}
	</ModalFooter>
{:else}
	<ModalFooter cancel={false}>
		{#snippet primary()}
			<Chip
				variant="primary"
				disabledReason={copied ? undefined : COPY_FIRST_REASON}
				onclick={() => modal.settle()}
			>
				Done
			</Chip>
		{/snippet}
	</ModalFooter>
{/if}
