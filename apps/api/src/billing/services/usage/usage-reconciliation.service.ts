/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	LockMode,
	RequestContext,
	TransactionPropagation,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
	MILLISECONDS_PER_HOUR,
	SECONDS_PER_HOUR,
} from '@snapflow/schemas/common/constants/time.constants';
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { apiError } from '../../../common/utils/error/api-error.util';
import { addMilliseconds } from '../../../common/utils/time.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { MACHINE_USAGE_RECONCILIATION_DEADLINE_MILLISECONDS } from '../../../machine/constants/machine-usage.constants';
import { MachineUsageReceipt } from '../../../machine/entities/machine-usage-receipt.entity';
import { MachineUsageEvidenceError } from '../../../machine/exceptions/machine-usage-evidence.exception';
import { SettlementAlertKind } from '../../../settlement/constants/settlement-alert.constants';
import { SettlementAlertService } from '../../../settlement/services/alerts/settlement-alert.service';
import { USAGE_RECONCILIATION } from '../../../usage/constants/usage-accounting.constants';
import { SandboxBillableUsage } from '../../../usage/entities/sandbox-billable-usage.entity';
import { verifyMachineUsageReceipt } from '../../../usage/utils/evidence/machine-usage-evidence.util';
import {
	deferFailedReconciliation,
	scheduleNextReconciliation,
} from '../../../usage/utils/reconciliation-schedule.util';
import {
	BILLING_EVIDENCE_HOLD_REALERT,
	BillingEvidenceStatus,
} from '../../constants/billing.constants';
import type { BillingLineItem } from '../../entities/billing-line-item.entity';
import { BillingErrorCode } from '../../enums/billing-error-code.enum';
import {
	type PricedPlacement,
	pricedPlacement,
} from '../../queries/placement-price.query';
import {
	computeEvidenceBundle,
	type StoredVerifiedReceipt,
} from '../../utils/evidence/compute-evidence.util';
import {
	attestUsageWindow,
	type UsageAttestation,
} from '../../utils/evidence/usage-attestation.util';
import { BillingEvidenceBundleService } from '../evidence/billing-evidence-bundle.service';
import { UsageBillingService } from './usage-billing.service';

type ReconcileCursor = Pick<SandboxBillableUsage, 'id' | 'nextReconcileAt'>;

interface UsageEvidence {
	line: BillingLineItem;
	receipts: StoredVerifiedReceipt[];
	priced: PricedPlacement;
	attestation: UsageAttestation;
}

@Injectable()
export class UsageReconciliationService {
	private readonly logger = new Logger(UsageReconciliationService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly billing: UsageBillingService,
		private readonly evidenceBundles: BillingEvidenceBundleService,
		private readonly alerts: SettlementAlertService,
		private readonly locks: RedisLockProvider
	) {}

	async reconcilePending(): Promise<void> {
		await RequestContext.create(this.entityManager, async () => {
			const observedAt = await databaseNow(this.entityManager);
			let after: ReconcileCursor | null = null;
			for (;;) {
				scopedAbortSignal()?.throwIfAborted();
				const candidates: ReconcileCursor[] = await this.entityManager.find(
					SandboxBillableUsage,
					{
						evidenceStatus: BillingEvidenceStatus.PENDING,
						evidenceHeldAt: null,
						nextReconcileAt: { $lte: observedAt },
						...(after && {
							$or: [
								{ nextReconcileAt: { $gt: after.nextReconcileAt } },
								{
									nextReconcileAt: after.nextReconcileAt,
									id: { $gt: after.id },
								},
							],
						}),
					},
					{
						fields: ['id', 'nextReconcileAt'],
						orderBy: { nextReconcileAt: 'ASC', id: 'ASC' },
						limit: USAGE_RECONCILIATION.BATCH_SIZE,
					}
				);
				const last = candidates.at(-1);
				const next: ReconcileCursor | undefined = last && {
					id: last.id,
					nextReconcileAt: last.nextReconcileAt,
				};
				for (const candidate of candidates) {
					try {
						await this.reconcile(candidate.id);
					} catch (error) {
						this.logger.error(
							`Failed to reconcile billable usage ${candidate.id}`,
							error
						);
						await this.deferAfterFailure(candidate.id);
					}
				}
				if (!next || candidates.length < USAGE_RECONCILIATION.BATCH_SIZE) {
					break;
				}
				after = next;
			}
			await this.raiseHeldReminders(observedAt);
		});
	}

	async reconcile(billableId: string): Promise<SandboxBillableUsage> {
		let held = 0;
		const reconciled = await this.entityManager.transactional(
			async (manager) => {
				const billable = await manager.findOne(
					SandboxBillableUsage,
					{ id: billableId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (!billable) throw new Error('Billable usage record was not found');
				if (billable.evidenceStatus !== BillingEvidenceStatus.PENDING) {
					return billable;
				}
				const evidence = await this.evidence(manager, billable);
				const { attestation } = evidence;
				const observedAt = await databaseNow(manager);
				const deadline = addMilliseconds(
					billable.endAt,
					MACHINE_USAGE_RECONCILIATION_DEADLINE_MILLISECONDS
				);
				if (attestation.creditMicroUsd.isPositive() && observedAt < deadline) {
					scheduleNextReconciliation(billable, observedAt);
					return billable;
				}
				if (
					attestation.creditMicroUsd.isPositive() &&
					attestation.mismatchedReceiptCount > 0
				) {
					billable.evidenceHeldAt = observedAt;
					held = attestation.mismatchedReceiptCount;
					return billable;
				}
				return this.settle(manager, billable, evidence, observedAt);
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
		if (held > 0) await this.raiseHeld(reconciled, held);
		return reconciled;
	}

	async resolveHeld(billableId: string, actorId: string): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const billable = await manager.findOne(
				SandboxBillableUsage,
				{
					id: billableId,
					evidenceStatus: BillingEvidenceStatus.PENDING,
					evidenceHeldAt: { $ne: null },
				},
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!billable) {
				throw new NotFoundException(
					apiError(
						BillingErrorCode.USAGE_NOT_FOUND,
						'No billable usage with this id is held for review. Check the id from the alert.'
					)
				);
			}
			await this.settle(
				manager,
				billable,
				await this.evidence(manager, billable),
				await databaseNow(manager)
			);
		});
		this.logger.warn(
			`Operator ${actorId} resolved held billable usage ${billableId}: the attested charge is posted and the shortfall credited`
		);
	}

	private async raiseHeldReminders(observedAt: Date): Promise<void> {
		if (
			!(await this.locks.claim(
				BILLING_EVIDENCE_HOLD_REALERT.CLAIM_KEY,
				BILLING_EVIDENCE_HOLD_REALERT.HOURS * SECONDS_PER_HOUR
			))
		) {
			return;
		}
		const held = await this.entityManager.find(
			SandboxBillableUsage,
			{
				evidenceStatus: BillingEvidenceStatus.PENDING,
				evidenceHeldAt: {
					$lte: addMilliseconds(
						observedAt,
						-BILLING_EVIDENCE_HOLD_REALERT.HOURS * MILLISECONDS_PER_HOUR
					),
				},
			},
			{
				fields: ['id', 'machineId', 'evidenceHeldAt'],
				orderBy: { evidenceHeldAt: 'ASC', id: 'ASC' },
				limit: USAGE_RECONCILIATION.BATCH_SIZE,
			}
		);
		for (const billable of held) {
			await this.alerts.raise(
				SettlementAlertKind.BILLING_EVIDENCE_HELD,
				`Billable usage ${billable.id} of machine ${billable.machineId} is still held uncharged since ${billable.evidenceHeldAt?.toISOString()}; resolve it from the admin billing API`,
				billable.id
			);
		}
	}

	private async raiseHeld(
		billable: SandboxBillableUsage,
		mismatchedReceiptCount: number
	): Promise<void> {
		await this.alerts.raise(
			SettlementAlertKind.BILLING_EVIDENCE_HELD,
			`Billable usage ${billable.id} of machine ${billable.machineId} is held for review: ${mismatchedReceiptCount} signed usage receipts do not meter the allocated resources, so the line is held uncharged until an operator resolves it`,
			billable.id
		);
	}

	private async evidence(
		manager: EntityManager,
		billable: SandboxBillableUsage
	): Promise<UsageEvidence> {
		const line = await this.billing.lockLine(manager, billable);
		const receipts = await this.verifiedReceipts(manager, billable);
		const priced = await pricedPlacement(manager, billable.placementPriceId);
		const attestation = attestUsageWindow(
			billable,
			priced.terms,
			receipts.map(({ verified }) => verified)
		);
		return { line, receipts, priced, attestation };
	}

	private async settle(
		manager: EntityManager,
		billable: SandboxBillableUsage,
		{ line, receipts, priced, attestation }: UsageEvidence,
		observedAt: Date
	): Promise<SandboxBillableUsage> {
		const bundle = await this.evidenceBundles.record(
			manager,
			computeEvidenceBundle(
				billable,
				line,
				receipts,
				attestation,
				observedAt,
				priced.placementPrice
			)
		);
		return this.billing.corroborate(
			manager,
			billable,
			line,
			bundle,
			attestation,
			observedAt,
			priced
		);
	}

	private async verifiedReceipts(
		manager: EntityManager,
		billable: SandboxBillableUsage
	): Promise<StoredVerifiedReceipt[]> {
		const rows = await manager.find(
			MachineUsageReceipt,
			{
				placementId: billable.placementId,
				machineId: billable.machineId,
				assignmentGeneration: billable.assignmentGeneration,
				sampledAt: { $gt: billable.startAt },
				intervalStartAt: { $lt: billable.endAt },
			},
			{ orderBy: { sequence: 'ASC', id: 'ASC' } }
		);
		const predecessorIds = rows.flatMap(({ predecessorId }) =>
			predecessorId ? [predecessorId] : []
		);
		const predecessors = new Map(
			(
				await manager.find(MachineUsageReceipt, {
					id: { $in: predecessorIds },
				})
			).map((row) => [row.id, row])
		);
		return rows.flatMap((row) => {
			const predecessor = row.predecessorId
				? (predecessors.get(row.predecessorId) ?? null)
				: null;
			try {
				return [
					{
						id: row.id,
						verified: verifyMachineUsageReceipt(
							billable.machineId,
							row,
							predecessor
						),
					},
				];
			} catch (error) {
				if (!(error instanceof MachineUsageEvidenceError)) throw error;
				this.logger.warn(
					`Usage receipt ${row.id} does not verify and attests nothing: ${error.message}`
				);
				return [];
			}
		});
	}

	private async deferAfterFailure(billableId: string): Promise<void> {
		try {
			await this.entityManager.fork().transactional(async (manager) => {
				const billable = await manager.findOne(
					SandboxBillableUsage,
					{ id: billableId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (!billable) return;
				deferFailedReconciliation(billable, await databaseNow(manager));
			});
		} catch (error) {
			this.logger.error(
				`Failed to defer reconciliation of billable usage ${billableId}`,
				error
			);
		}
	}
}
