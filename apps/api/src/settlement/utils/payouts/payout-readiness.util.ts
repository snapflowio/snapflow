/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { PaymentWallet } from '../../entities/wallets/payment-wallet.entity';
import { HostTaxStatus } from '../../enums/payouts/host-tax-status.enum';
import { PayoutReadiness } from '../../enums/payouts/payout-readiness.enum';
import { walletFlagged } from '../sanctions/sanctions-strength.util';

export interface PayoutReadinessFacts {
	wallet: Pick<PaymentWallet, 'sanctionsStatus'> | null;
	sanctionsCaseOpen: boolean;
	taxStatus: HostTaxStatus;
}

export function payoutReadiness(facts: PayoutReadinessFacts): PayoutReadiness {
	if (!facts.wallet) return PayoutReadiness.NOT_SET_UP;
	if (facts.sanctionsCaseOpen || walletFlagged(facts.wallet.sanctionsStatus)) {
		return PayoutReadiness.BLOCKED;
	}
	return facts.taxStatus === HostTaxStatus.FORM_REQUIRED
		? PayoutReadiness.TAX_FORM_REQUIRED
		: PayoutReadiness.READY;
}
