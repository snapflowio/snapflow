/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { BadRequestException, Injectable } from '@nestjs/common';
import { MACHINE_USAGE_PLACEMENT_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import type { CursorPage } from '../../../common/dto/cursor-page.dto';
import { apiError } from '../../../common/utils/error/api-error.util';
import {
	decodeTimestampIdCursor,
	encodeTimestampIdCursor,
} from '../../../common/utils/pagination/timestamp-id-cursor.util';
import { millisecondsBetween } from '../../../common/utils/time.util';
import { addWorkloadEgress } from '../../../egress/queries/organization-egress-month.query';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import {
	databaseNow,
	parseDatabaseTimestamp,
} from '../../../infra/database/utils/database-time.util';
import {
	type VerifiedMachineUsageReceipt,
	verifyMachineUsageReceipt,
} from '../../../usage/utils/evidence/machine-usage-evidence.util';
import { machineUsagePayloadDigest } from '../../../usage/utils/evidence/machine-usage-signature.util';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadPlacement } from '../../../workload/entities/workload-placement.entity';
import { MACHINE_USAGE_GENESIS_DIGEST } from '../../constants/machine-usage.constants';
import type {
	AcceptedMachineUsageReceiptDto,
	MachineReportablePlacementDto,
	MachineUsageReceiptDto,
} from '../../dto/machine-usage.dto';
import { Machine } from '../../entities/machine.entity';
import { MachineSession } from '../../entities/machine-session.entity';
import { MachineUsageReceipt } from '../../entities/machine-usage-receipt.entity';
import { MachineApiErrorCode } from '../../enums/machine-api-error-code.enum';
import { MachineUsageEvidenceError } from '../../exceptions/machine-usage-evidence.exception';
import { reportablePlacements } from '../../queries/machine-reportable-placement.query';
import {
	clampNetworkDeltas,
	type NetworkLinkLimits,
	networkLinkLimits,
} from '../../utils/usage/machine-network-clamp.util';
import { assertMachineUsageClock } from '../../utils/usage/machine-usage-clock.util';
import { machineUsageReceipt } from '../../utils/usage/machine-usage-receipt.util';
import { MachineSessionService } from '../connection/machine-session.service';

@Injectable()
export class MachineUsageService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly machineSessionService: MachineSessionService
	) {}

	async listReportablePlacements(
		machineId: string,
		limit: number,
		cursor?: string
	): Promise<CursorPage<MachineReportablePlacementDto>> {
		const decodedCursor = cursor ? decodeTimestampIdCursor(cursor) : null;
		const placements = await reportablePlacements(
			this.entityManager,
			machineId,
			decodedCursor,
			limit + 1
		);
		const hasNextPage = placements.length > limit;
		const page = hasNextPage ? placements.slice(0, limit) : placements;
		const items = page.map((placement) => ({
			placementId: placement.placementId,
			workloadId: placement.workloadId,
			assignmentGeneration: placement.assignmentGeneration,
			fencingToken: placement.fencingToken,
			placedAt: parseDatabaseTimestamp(placement.placedAt).toISOString(),
			releasedAt:
				placement.releasedAt === null || placement.releasedAt === undefined
					? null
					: parseDatabaseTimestamp(placement.releasedAt).toISOString(),
			usageHeads: placement.usageHeads,
		}));
		const lastPlacement = page.at(-1);
		return {
			items,
			nextCursor:
				hasNextPage && lastPlacement
					? encodeTimestampIdCursor({
							timestamp: parseDatabaseTimestamp(lastPlacement.placedAt),
							id: lastPlacement.placementId,
						})
					: null,
		};
	}

	async record(
		machineId: string,
		session: MachineSession,
		input: MachineUsageReceiptDto
	): Promise<AcceptedMachineUsageReceiptDto> {
		return this.entityManager.transactional(
			async (manager) => {
				const observedAt = await databaseNow(manager);
				await this.machineSessionService.assertCurrent(
					manager,
					machineId,
					session.id,
					observedAt
				);
				await lockAdvisoryKey(
					manager,
					input.placementId,
					MACHINE_USAGE_PLACEMENT_LOCK_NAMESPACE
				);
				const machine = await manager.findOne(Machine, { id: machineId });
				if (!machine?.identityPublicKey) {
					throw new BadRequestException(
						apiError(
							MachineApiErrorCode.IDENTITY_KEY_INVALID,
							'The machine has no enrolled identity key. Re-enroll the machine.'
						)
					);
				}
				const placement = await this.fencedPlacement(manager, machineId, input);
				const existing = await manager.findOne(MachineUsageReceipt, {
					payloadDigest: machineUsagePayloadDigest(machineId, input),
				});
				if (existing) return this.toAccepted(existing);
				const predecessor = await this.predecessor(manager, placement, input);
				const verified = this.verify(
					machineId,
					machine.identityPublicKey,
					placement,
					input,
					predecessor,
					observedAt
				);
				const workload = await manager.findOne(Workload, {
					id: placement.workloadId,
				});
				const receipt = machineUsageReceipt({
					machineId,
					sessionId: session.id,
					placement,
					input,
					predecessor,
					verified,
					network: clampNetworkDeltas(
						verified.networkDeltas,
						this.networkWindowMillis(placement, verified),
						this.linkLimits(machine, workload)
					),
					signerPublicKey: machine.identityPublicKey,
					receivedAt: observedAt,
				});
				manager.persist(receipt);
				await manager.flush();
				await addWorkloadEgress(manager, receipt.sampledAt, [
					{
						workloadId: placement.workloadId,
						egressBytes: receipt.acceptedInternetEgressDeltaBytes,
					},
				]);
				return this.toAccepted(receipt);
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private async fencedPlacement(
		manager: EntityManager,
		machineId: string,
		input: MachineUsageReceiptDto
	): Promise<WorkloadPlacement> {
		const placement = await manager.findOne(
			WorkloadPlacement,
			{ id: input.placementId },
			{ lockMode: LockMode.PESSIMISTIC_READ }
		);
		if (
			!placement ||
			placement.machineId !== machineId ||
			placement.workloadId !== input.workloadId ||
			placement.assignmentGeneration !== input.assignmentGeneration ||
			placement.fencingToken !== input.fencingToken
		) {
			throw new BadRequestException(
				apiError(
					MachineApiErrorCode.USAGE_RECEIPT_INVALID,
					'The placement of this usage receipt has ended. Stop reporting usage for it.'
				)
			);
		}
		return placement;
	}

	private async predecessor(
		manager: EntityManager,
		placement: WorkloadPlacement,
		input: MachineUsageReceiptDto
	): Promise<MachineUsageReceipt | null> {
		const head = await manager.findOne(
			MachineUsageReceipt,
			{ placementId: placement.id, generationId: input.generationId },
			{ orderBy: { sequence: 'DESC' } }
		);
		const expected = head?.payloadDigest ?? MACHINE_USAGE_GENESIS_DIGEST;
		if (input.previousDigest !== expected) {
			throw new BadRequestException(
				apiError(
					MachineApiErrorCode.USAGE_RECEIPT_INVALID,
					'The usage receipt does not extend the last accepted receipt. Resend the receipts in order.'
				)
			);
		}
		if (head) return head;
		const opener = await manager.findOne(
			MachineUsageReceipt,
			{ placementId: placement.id, generationId: { $ne: input.generationId } },
			{ orderBy: { sequence: 'DESC' } }
		);
		return opener && BigInt(opener.sequence) < BigInt(input.sequence)
			? opener
			: null;
	}

	private verify(
		machineId: string,
		signerPublicKey: string,
		placement: WorkloadPlacement,
		input: MachineUsageReceiptDto,
		predecessor: MachineUsageReceipt | null,
		observedAt: Date
	): VerifiedMachineUsageReceipt {
		try {
			const verified = verifyMachineUsageReceipt(
				machineId,
				{ signerPublicKey, envelope: { ...input } },
				predecessor && {
					signerPublicKey: predecessor.signerPublicKey,
					envelope: predecessor.envelope,
				}
			);
			assertMachineUsageClock(placement, verified.reading, observedAt);
			return verified;
		} catch (error) {
			if (error instanceof MachineUsageEvidenceError) {
				throw new BadRequestException(
					apiError(
						MachineApiErrorCode.USAGE_RECEIPT_INVALID,
						`The usage receipt is invalid: ${error.message}`
					),
					{ cause: error }
				);
			}
			throw error;
		}
	}

	private networkWindowMillis(
		placement: WorkloadPlacement,
		verified: VerifiedMachineUsageReceipt
	): bigint {
		const startedAt =
			verified.predecessor?.reading.sampledAt ?? placement.placedAt;
		return BigInt(
			Math.max(0, millisecondsBetween(startedAt, verified.reading.sampledAt))
		);
	}

	private linkLimits(
		machine: Machine,
		workload: Workload | null
	): NetworkLinkLimits {
		return networkLinkLimits(machine, [
			workload?.egressBandwidthBps ?? null,
			workload?.networkThrottleBandwidthBps ?? null,
			workload?.egressTierBandwidthBps ?? null,
		]);
	}

	private toAccepted(
		receipt: MachineUsageReceipt
	): AcceptedMachineUsageReceiptDto {
		return {
			id: receipt.id,
			payloadDigest: receipt.payloadDigest,
			acceptedComputeDeltaMillis: receipt.acceptedComputeDeltaMillis,
			acceptedStorageDeltaMillis: receipt.acceptedStorageDeltaMillis,
			acceptedInternetEgressDeltaBytes:
				receipt.acceptedInternetEgressDeltaBytes,
			acceptedInternetIngressDeltaBytes:
				receipt.acceptedInternetIngressDeltaBytes,
		};
	}
}
