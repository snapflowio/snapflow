/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { PaymentWallet } from '../../entities/wallets/payment-wallet.entity';
import type { PayoutReadiness } from '../../enums/payouts/payout-readiness.enum';
import { hasOpenSanctionsCase } from '../../queries/sanctions/open-sanctions-case.query';
import { payoutReadiness } from '../../utils/payouts/payout-readiness.util';
import { HostTaxStatusService } from './host-tax-status.service';

@Injectable()
export class PayoutReadinessService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly taxStatuses: HostTaxStatusService
	) {}

	async forOrganization(
		organizationId: string,
		manager: EntityManager = this.entityManager
	): Promise<PayoutReadiness> {
		const [wallet, sanctionsCaseOpen, taxStatus] = await Promise.all([
			manager.findOne(PaymentWallet, { organizationId }),
			hasOpenSanctionsCase(manager, organizationId),
			this.taxStatuses.status(manager, organizationId),
		]);
		return payoutReadiness({ wallet, sanctionsCaseOpen, taxStatus });
	}
}
