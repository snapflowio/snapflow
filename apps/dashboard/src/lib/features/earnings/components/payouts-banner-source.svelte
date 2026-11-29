<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const UNAPPROVED_COUNTDOWN_SUFFIX = 'left to cancel';
</script>

<script lang="ts">
import { MachinePayoutState, PayoutReadiness } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { hostEscrowBalanceQueryOptions } from '#lib/api/settlement/escrow.ts';
import {
	PageBannerKind,
	usePageBanner,
} from '#lib/components/page-banner/page-banner-state.svelte.ts';
import { SUPPORT_HREF } from '#lib/config/support.ts';
import { earningsViewHref } from '#lib/features/earnings/lib/earnings-links.ts';
import { EarningsView } from '#lib/features/earnings/lib/earnings-params.ts';
import { HostPayoutReadiness } from '#lib/features/machines/state/host-payout-readiness.svelte.ts';

const payout = new HostPayoutReadiness();
const balance = createQuery(() => ({
	...hostEscrowBalanceQueryOptions(),
	enabled: payout.canRead,
}));
const unapprovedEndsAt = $derived.by(() => {
	const effective = (balance.data?.machines ?? []).flatMap((machine) =>
		machine.payoutState === MachinePayoutState.UnapprovedChange &&
		machine.payoutEffectiveAt
			? [Date.parse(machine.payoutEffectiveAt)]
			: []
	);
	return effective.length > 0 ? Math.min(...effective) : null;
});

usePageBanner(() =>
	unapprovedEndsAt === null
		? null
		: {
				kind: PageBannerKind.PayoutChangeUnapproved,
				variant: 'destructive',
				message: 'Unexpected payout change scheduled',
				description:
					"A machine's earnings will go to an address that is not your payout wallet. Cancel it from the current payout wallet before it takes effect.",
				countdown: {
					endsAt: unapprovedEndsAt,
					suffix: UNAPPROVED_COUNTDOWN_SUFFIX,
				},
				action: {
					label: 'Review',
					href: earningsViewHref(EarningsView.Machines),
				},
			}
);

usePageBanner(() =>
	payout.readiness === PayoutReadiness.Blocked
		? {
				kind: PageBannerKind.PayoutsBlocked,
				variant: 'destructive',
				message: 'Payouts blocked',
				description:
					'Your payout wallet failed sanctions screening, so public listings are paused.',
				action: { label: 'Contact support', href: SUPPORT_HREF },
			}
		: null
);
</script>
