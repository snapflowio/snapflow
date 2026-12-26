<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { AdminEarningsReduction } from '@snapflow/api-client';

const AUTOMATIC_LABEL = 'Automatic';
const NOT_SETTLED_LABEL = 'Not settled yet';
const NO_MACHINE_LABEL = 'No machine';
const NO_HOST_KEY_LABEL = 'Nothing was locked';
const CARRIED_OVER_NOTE =
	"Nothing was locked on chain when this was recorded. The whole amount is taken from the host's next earnings.";
const QUEUED_NOTE =
	'Waiting to be taken on chain. If less is locked when it is sent, only what is locked is taken.';

interface EarningsReductionDetailsProps {
	reduction: AdminEarningsReduction;
}
</script>

<script lang="ts">
import { EarningsReductionStatus } from '@snapflow/api-client';
import PanelSection from '#lib/components/detail/panel-section.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import {
	REDUCTION_REASON_LABEL,
	REDUCTION_STATUS_LABEL,
	REDUCTION_STATUS_STATE,
	sanctionsCaseHref,
} from '#lib/features/admin/lib/lists/earnings-reductions-list.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import { formatUsd } from '#lib/utils/usd.ts';

let { reduction }: EarningsReductionDetailsProps = $props();

function usdc(microUsd: string): string {
	return `${formatUsd(microUsd)} USDC`;
}
</script>

<div class="flex flex-col">
	{#if reduction.status === EarningsReductionStatus.CarriedOver}
		<Notice tone="info" title={CARRIED_OVER_NOTE} />
	{:else if reduction.status === EarningsReductionStatus.Queued}
		<Notice tone="info" title={QUEUED_NOTE} />
	{/if}
	<PanelSection title="Reduction">
		<KeyValueList framed={false}>
			<KeyValueRow label="Status">
				<ResourceStateBadge
					state={REDUCTION_STATUS_STATE[reduction.status]}
					label={REDUCTION_STATUS_LABEL[reduction.status]}
				/>
			</KeyValueRow>
			<KeyValueRow
				label="Host organization"
				value={reduction.hostOrganizationName}
			/>
			<KeyValueRow
				label="Organization ID"
				value={reduction.hostOrganizationId}
				mono
				copy={reduction.hostOrganizationId}
			/>
			<KeyValueRow
				label="Machine"
				value={reduction.machineName}
				copy={reduction.machineId}
				copyLabel="Copy machine ID"
				empty={NO_MACHINE_LABEL}
			/>
			<KeyValueRow
				label="Host key"
				value={reduction.hostAddress}
				mono
				copy={reduction.hostAddress}
				empty={NO_HOST_KEY_LABEL}
			/>
			<KeyValueRow
				label="Reason"
				value={REDUCTION_REASON_LABEL[reduction.reason]}
			/>
			{#if reduction.sanctionsCaseId}
				<KeyValueRow
					label="Sanctions case"
					value={reduction.sanctionsCaseId}
					mono
					copy={reduction.sanctionsCaseId}
					href={sanctionsCaseHref(reduction.sanctionsCaseId)}
				/>
			{/if}
			{#if reduction.customerRefundId}
				<KeyValueRow
					label="Customer refund"
					value={reduction.customerRefundId}
					mono
					copy={reduction.customerRefundId}
				/>
			{/if}
			<KeyValueRow
				label="Created by"
				value={reduction.createdByEmail ?? reduction.createdByUserId}
				copy={reduction.createdByUserId}
				copyLabel="Copy user ID"
				empty={AUTOMATIC_LABEL}
			/>
			<KeyValueRow
				label="Created"
				value={formatDateTime(reduction.createdAt)}
			/>
			<KeyValueRow
				label="Settled"
				value={reduction.settledAt ? formatDateTime(reduction.settledAt) : null}
				empty={NOT_SETTLED_LABEL}
			/>
		</KeyValueList>
	</PanelSection>
	<PanelSection
		title="Amounts"
		info="Requested is what was asked. Taken is what the payouts contract really took from locked earnings. Carried over is netted from the host's next earnings."
	>
		<KeyValueList framed={false}>
			<KeyValueRow
				label="Requested"
				value={usdc(reduction.requestedMicroUsd)}
			/>
			<KeyValueRow
				label="Queued against locked earnings"
				value={usdc(reduction.lockedMicroUsd)}
			/>
			<KeyValueRow
				label="Taken on chain"
				value={reduction.reducedMicroUsd === null
					? null
					: usdc(reduction.reducedMicroUsd)}
				empty={NOT_SETTLED_LABEL}
			/>
			<KeyValueRow
				label="Carried over"
				value={usdc(reduction.offsetMicroUsd)}
			/>
		</KeyValueList>
	</PanelSection>
</div>
