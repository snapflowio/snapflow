/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { RETENTION_POLICY } from '../../../common/constants/retention-policy.constants';
import { errorMessage } from '../../../common/utils/error/error.util';
import { pruneInBatches } from '../../../infra/database/utils/batched-prune.util';
import { MachineUsageReceipt } from '../../../machine/entities/machine-usage-receipt.entity';
import { EdgeUsageCheckpoint } from '../../../networking/entities/edge-usage-checkpoint.entity';
import { PaymentVoucher } from '../../../settlement/entities/vouchers/payment-voucher.entity';
import { MachineVolumeReading } from '../../../usage/entities/machine-volume-reading.entity';
import { BILLING_EVIDENCE_RETENTION } from '../../constants/billing.constants';
import { BillingEvidenceBundle } from '../../entities/billing-evidence-bundle.entity';
import {
	PRUNABLE_RECEIPT_PLACEMENTS_SQL,
	placementReceipts,
	postedEvidenceBundles,
	reconciledVolumeReadings,
	supersededEdgeCheckpoints,
	supersededVouchers,
} from '../../queries/billing-evidence-retention.query';

const BATCH_LIMITS = {
	batchSize: BILLING_EVIDENCE_RETENTION.batchSize,
	maximumBatches: BILLING_EVIDENCE_RETENTION.maximumBatches,
};

interface PrunedBillingEvidence {
	evidenceBundles: number;
	edgeCheckpoints: number;
	usageReceipts: number;
	volumeReadings: number;
	paymentVouchers: number;
}

@Injectable()
export class BillingEvidenceRetentionService {
	private readonly logger = new Logger(BillingEvidenceRetentionService.name);

	constructor(private readonly entityManager: EntityManager) {}

	async prune(): Promise<void> {
		const failures: Error[] = [];
		const pruned = await this.prunePostedEvidence(failures);
		if (Object.values(pruned).some((count) => count > 0)) {
			this.logger.log(
				`Pruned posted billing evidence: ${JSON.stringify(pruned)}`
			);
		}
		if (failures.length > 0) {
			throw new AggregateError(
				failures,
				`Billing evidence retention failed for ${failures.length} targets`
			);
		}
	}

	private async prunePostedEvidence(
		failures: Error[]
	): Promise<PrunedBillingEvidence> {
		const retentionDays = RETENTION_POLICY.billingEvidenceDays;
		const attempt = async (
			evidence: string,
			prune: () => Promise<number>
		): Promise<number> => {
			try {
				return await prune();
			} catch (error) {
				failures.push(
					new Error(
						`Failed to prune posted ${evidence}: ${errorMessage(error)}`,
						{ cause: error }
					)
				);
				return 0;
			}
		};
		return {
			evidenceBundles: await attempt('evidence bundles', () =>
				pruneInBatches(this.entityManager, {
					...BATCH_LIMITS,
					...postedEvidenceBundles(retentionDays),
					entity: BillingEvidenceBundle,
				})
			),
			edgeCheckpoints: await attempt('Edge usage checkpoints', () =>
				pruneInBatches(this.entityManager, {
					...BATCH_LIMITS,
					...supersededEdgeCheckpoints(retentionDays),
					entity: EdgeUsageCheckpoint,
				})
			),
			usageReceipts: await attempt('usage receipts', () =>
				this.pruneUsageReceipts(retentionDays)
			),
			volumeReadings: await attempt('volume readings', () =>
				pruneInBatches(this.entityManager, {
					...BATCH_LIMITS,
					...reconciledVolumeReadings(
						BILLING_EVIDENCE_RETENTION.volumeReadingHours
					),
					entity: MachineVolumeReading,
				})
			),
			paymentVouchers: await attempt('payment vouchers', () =>
				pruneInBatches(this.entityManager, {
					...BATCH_LIMITS,
					...supersededVouchers(retentionDays),
					entity: PaymentVoucher,
				})
			),
		};
	}

	private async pruneUsageReceipts(retentionDays: number): Promise<number> {
		const placements = await this.entityManager
			.getConnection()
			.execute<{ placementId: string }[]>(PRUNABLE_RECEIPT_PLACEMENTS_SQL, [
				retentionDays,
				retentionDays,
				BILLING_EVIDENCE_RETENTION.maximumPlacementsPerRun,
			]);
		let deleted = 0;
		for (const { placementId } of placements) {
			deleted += await pruneInBatches(this.entityManager, {
				...BATCH_LIMITS,
				...placementReceipts(placementId),
				entity: MachineUsageReceipt,
			});
		}
		return deleted;
	}
}
