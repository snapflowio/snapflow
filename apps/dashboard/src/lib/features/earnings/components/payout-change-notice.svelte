<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const CHANGE_INFO = `A machine registered a new payout address. It takes effect after the payouts contract's ${PAYOUT_CHANGE_DELAY_HOURS} hour waiting period, and until then the current payout address can cancel it on the payouts contract.`;
const UNAPPROVED_INFO =
	'A change goes to an address that is not your payout wallet. If you did not make it, cancel it from the current payout address before it takes effect and contact support.';
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { SUPPORT_HREF } from '#lib/config/support.ts';
import {
	PAYOUT_CHANGE_DELAY_HOURS,
	shortDate,
} from '#lib/features/earnings/lib/earnings-copy.ts';
import type { PayoutChange } from '#lib/features/earnings/lib/payout-changes.ts';
import { pluralize } from '#lib/utils/text.ts';

interface PayoutChangeNoticeProps {
	changes: readonly PayoutChange[];
}

let { changes }: PayoutChangeNoticeProps = $props();

const unapproved = $derived(changes.some((change) => change.unapproved));
const firstEffective = $derived(
	changes.map((change) => change.effectiveAt).toSorted()[0]
);
const title = $derived(
	`${unapproved ? 'Unexpected payout' : 'Payout'} change scheduled on ${pluralize(changes.length, 'machine')}${firstEffective ? `, takes effect ${shortDate(firstEffective)}` : ''}`
);
</script>

{#snippet supportAction()}
	<Chip variant="secondary" size="compact" href={SUPPORT_HREF}>
		Contact support
	</Chip>
{/snippet}

{#if changes.length > 0}
	<Notice
		tone={unapproved ? 'error' : 'warning'}
		{title}
		info={unapproved ? UNAPPROVED_INFO : CHANGE_INFO}
		action={unapproved ? supportAction : undefined}
	/>
{/if}
