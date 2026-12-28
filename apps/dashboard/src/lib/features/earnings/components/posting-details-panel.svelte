<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { HostPosting } from '@snapflow/api-client';
import SectionCard from '#lib/components/detail/section-card.svelte';
import KeyValueList from '#lib/components/page/key-value-list.svelte';
import KeyValueRow from '#lib/components/page/key-value-row.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import AddressDisplay from '#lib/components/ui/address/address-display.svelte';
import Money from '#lib/components/ui/money.svelte';
import StatusLabel from '#lib/components/ui/status/status-label.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import { CHARGE_KIND_LABELS } from '#lib/features/billing/lib/overview/charges.ts';
import {
	postingStatus,
	statusLabelProps,
} from '#lib/features/earnings/lib/earnings-status.ts';
import { minuteClock } from '#lib/utils/clock.svelte.ts';

interface PostingDetailsPanelProps {
	posting: HostPosting | null;
	machineName: (machineId: string | null) => string;
	onClose: () => void;
}

let { posting, machineName, onClose }: PostingDetailsPanelProps = $props();
</script>

<ResourceDetailsPanel
	open={posting !== null}
	title={posting ? machineName(posting.machineId) : 'Posting'}
	resourceId={posting?.id}
	resourceIdLabel="Posting ID"
	{onClose}
>
	{#if posting}
		<div class="flex flex-col gap-y-6 pt-2">
			<SectionCard title="Posting">
				<KeyValueList framed={false}>
					<KeyValueRow label="Status">
						<StatusLabel
							{...statusLabelProps(postingStatus(posting, minuteClock.now))}
						/>
					</KeyValueRow>
					<KeyValueRow label="Amount">
						<Money microUsd={posting.amountMicroUsd} />
					</KeyValueRow>
					{#if posting.postedAt}
						<KeyValueRow label="Posted">
							<Timestamp value={posting.postedAt} />
						</KeyValueRow>
					{/if}
					<KeyValueRow label="Unlocks">
						<Timestamp value={posting.unlockAt} />
					</KeyValueRow>
					<KeyValueRow label="Machine key">
						<AddressDisplay value={posting.hostAddress} />
					</KeyValueRow>
				</KeyValueList>
			</SectionCard>
			{#if posting.charges.length > 0}
				<SectionCard title="Work paid for">
					<KeyValueList framed={false}>
						{#each posting.charges as charge (charge.chargeId)}
							<KeyValueRow label={CHARGE_KIND_LABELS[charge.kind]}>
								<Money microUsd={charge.amountMicroUsd} />
							</KeyValueRow>
						{/each}
					</KeyValueList>
				</SectionCard>
			{/if}
		</div>
	{/if}
</ResourceDetailsPanel>
