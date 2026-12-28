<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { CustomerRefund } from '@snapflow/api-client';
import PanelSection from '#lib/components/detail/panel-section.svelte';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import {
	REFUND_REASON_LABEL,
	REFUND_REMEDY_LABEL,
	REFUND_STATUS_LABEL,
} from '#lib/features/admin/lib/lists/refunds-list.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import { formatUsd } from '#lib/utils/usd.ts';

interface RefundDetailsProps {
	refund: CustomerRefund;
}

let { refund }: RefundDetailsProps = $props();

const AUTOMATIC_LABEL = 'Automatic metering credit';
const NO_HOST_LABEL = 'No host';

function usdc(microUsd: string): string {
	return `${formatUsd(microUsd)} USDC`;
}
</script>

<div class="flex flex-col">
	<PanelSection title="Refund">
		<KeyValueList framed={false}>
			<KeyValueRow label="Status">
				<ResourceStateBadge
					state={refund.status}
					label={REFUND_STATUS_LABEL[refund.status]}
				/>
			</KeyValueRow>
			<KeyValueRow
				label="Organization"
				value={refund.organizationId}
				mono
				copy={refund.organizationId}
			/>
			<KeyValueRow label="Reason" value={REFUND_REASON_LABEL[refund.reason]} />
			<KeyValueRow label="Remedy" value={REFUND_REMEDY_LABEL[refund.remedy]} />
			<KeyValueRow label="Note" value={refund.note} />
			<KeyValueRow
				label="Requested by"
				value={refund.requestedByUserId}
				mono
				copy={refund.requestedByUserId}
				empty={AUTOMATIC_LABEL}
			/>
			<KeyValueRow label="Created" value={formatDateTime(refund.createdAt)} />
			<KeyValueRow
				label="Paid"
				value={refund.paidAt ? formatDateTime(refund.paidAt) : null}
			/>
			<KeyValueRow
				label="Treasury transaction"
				value={refund.treasuryTransactionHash}
				mono
				copy={refund.treasuryTransactionHash}
			/>
		</KeyValueList>
	</PanelSection>
	<PanelSection title="Split">
		<KeyValueList framed={false}>
			<KeyValueRow label="Amount" value={usdc(refund.amountMicroUsd)} />
			<KeyValueRow
				label="From host earnings"
				value={usdc(refund.hostReductionMicroUsd)}
			/>
			<KeyValueRow label="From margin" value={usdc(refund.marginMicroUsd)} />
			<KeyValueRow
				label="Collected but never billed"
				info="Collected above the metered usage. It is given back and is not a refund of billed usage."
				value={usdc(refund.unbilledMicroUsd)}
			/>
		</KeyValueList>
	</PanelSection>
	<PanelSection
		title="Charges"
		info="Per charge: what the customer gets back, the part taken from host earnings that were not posted yet, and the part taken back from posted earnings."
	>
		{#each refund.lines as line (line.chargeId)}
			<KeyValueList framed={false}>
				<KeyValueRow
					label="Charge"
					value={line.chargeId}
					mono
					copy={line.chargeId}
				/>
				<KeyValueRow label="Refunded" value={usdc(line.amountMicroUsd)} />
				<KeyValueRow
					label="Host"
					value={line.hostOrganizationId ?? line.hostAddress}
					mono
					copy={line.hostOrganizationId ?? line.hostAddress}
					empty={NO_HOST_LABEL}
				/>
				<KeyValueRow
					label="From unposted earnings"
					value={usdc(line.supplyReleasedMicroUsd)}
				/>
				<KeyValueRow
					label="From posted earnings"
					value={usdc(line.reclaimedMicroUsd)}
				/>
			</KeyValueList>
		{:else}
			<FeedbackState variant="inline" message="Amount only, no charges" />
		{/each}
	</PanelSection>
</div>
