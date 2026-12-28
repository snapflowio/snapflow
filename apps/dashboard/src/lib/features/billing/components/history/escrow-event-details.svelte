<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { EscrowEvent } from '@snapflow/api-client';
import PanelSection from '#lib/components/detail/panel-section.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import AddressDisplay from '#lib/components/ui/address/address-display.svelte';
import Money from '#lib/components/ui/money.svelte';
import StatusLabel from '#lib/components/ui/status/status-label.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import {
	escrowEventDetail,
	escrowEventLabel,
	escrowEventReverted,
	escrowEventSigned,
	escrowEventSignedMicroUsd,
	escrowEventStatus,
} from '#lib/features/billing/lib/escrow/escrow-event.ts';

interface EscrowEventDetailsProps {
	escrowEvent: EscrowEvent;
}

let { escrowEvent }: EscrowEventDetailsProps = $props();

const status = $derived(escrowEventStatus(escrowEvent));
const amount = $derived(escrowEventSignedMicroUsd(escrowEvent));
const detail = $derived(escrowEventDetail(escrowEvent));
</script>

<PanelSection>
	<KeyValueList framed={false}>
		<KeyValueRow label="Event">
			<StatusLabel
				label={escrowEventLabel(escrowEvent)}
				shape={status.shape}
				tone={status.tone}
			/>
		</KeyValueRow>
		<KeyValueRow label="Amount">
			{#if amount !== null}
				<Money
					microUsd={amount}
					signed={escrowEventSigned(escrowEvent)}
					struck={escrowEventReverted(escrowEvent)}
					precise
				/>
			{/if}
		</KeyValueRow>
		{#if detail}
			<KeyValueRow label="Details" value={detail} />
		{/if}
		<KeyValueRow label="Date">
			<Timestamp value={escrowEvent.blockTimestamp} />
		</KeyValueRow>
		<KeyValueRow label="Hash">
			<AddressDisplay value={escrowEvent.transactionHash} kind="tx" />
		</KeyValueRow>
		<KeyValueRow
			label="Block"
			mono
			value={escrowEvent.blockNumber}
			copy={String(escrowEvent.blockNumber)}
		/>
	</KeyValueList>
</PanelSection>
