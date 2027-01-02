<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import ModalFooter from '#lib/components/ui/modal/modal-footer.svelte';
import type { UsdcSend } from '#lib/features/wallet/state/usdc-send.svelte.ts';

interface UsdcSendFooterProps {
	send: UsdcSend;
	onSend: () => void;
}

let { send, onSend }: UsdcSendFooterProps = $props();

const sending = $derived(send.mutation.isPending);
</script>

{#snippet backAction()}
	<Chip variant="secondary" disabled={sending} onclick={send.cancel}>Back</Chip>
{/snippet}

{#if send.prepared}
	<ModalFooter secondary={backAction}>
		{#snippet primary()}
			<Chip variant="primary" loading={sending} onclick={onSend}>
				Approve with passkey
			</Chip>
		{/snippet}
	</ModalFooter>
{:else}
	<ModalFooter>
		{#snippet primary()}
			<Chip
				variant="primary"
				loading={send.preparation.isPending}
				disabled={!send.ready}
				onclick={onSend}
			>
				Review
			</Chip>
		{/snippet}
	</ModalFooter>
{/if}
