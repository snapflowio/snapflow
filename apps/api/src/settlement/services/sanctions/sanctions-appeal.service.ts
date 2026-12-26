/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	Logger,
	NotFoundException,
} from '@nestjs/common';
import { errorMessage } from '../../../common/utils/error/error.util';
import { SanctionsCaseErrorCode } from '../../constants/sanctions.constants';
import { SANCTIONS_APPEAL_ERROR } from '../../constants/sanctions-enforcement.constants';
import {
	type CreateSanctionsAppealDto,
	type SanctionsAccountCheckDto,
	type SanctionsAppealDto,
	toSanctionsAppealDto,
} from '../../dto/sanctions/sanctions-appeal.dto';
import { SanctionsAppeal } from '../../entities/sanctions/sanctions-appeal.entity';
import { SanctionsCase } from '../../entities/sanctions/sanctions-case.entity';
import { SanctionsAccountCheckState } from '../../enums/sanctions/sanctions-account-check-state.enum';
import { SanctionsAppealDecision } from '../../enums/sanctions/sanctions-appeal-decision.enum';
import { SanctionsCaseStatus } from '../../enums/sanctions/sanctions-case-status.enum';
import { decideOpenAppeals } from '../../queries/sanctions/sanctions-appeal.query';
import {
	caseIsOpen,
	caseStopsService,
} from '../../utils/sanctions/sanctions-enforcement.util';
import { SanctionsEnforcementService } from './sanctions-enforcement.service';

interface OrganizationCheck {
	readonly open: SanctionsCase[];
	readonly undecided: SanctionsAppeal[];
}

function checkState(
	open: readonly SanctionsCase[]
): SanctionsAccountCheckState {
	if (open.some(caseStopsService)) return SanctionsAccountCheckState.LOCKED;
	return open.length > 0
		? SanctionsAccountCheckState.REVIEW
		: SanctionsAccountCheckState.CLEAR;
}

@Injectable()
export class SanctionsAppealService {
	private readonly logger = new Logger(SanctionsAppealService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly enforcement: SanctionsEnforcementService
	) {}

	async list(organizationId: string): Promise<SanctionsAppealDto[]> {
		const manager = this.entityManager.fork();
		const cases = await manager.find(
			SanctionsCase,
			{ organizationId },
			{ fields: ['id'] }
		);
		if (cases.length === 0) return [];
		const appeals = await manager.find(
			SanctionsAppeal,
			{ caseId: { $in: cases.map(({ id }) => id) } },
			{ orderBy: { submittedAt: QueryOrder.DESC, id: QueryOrder.DESC } }
		);
		return appeals.map(toSanctionsAppealDto);
	}

	async check(organizationId: string): Promise<SanctionsAccountCheckDto> {
		const { open, undecided } = await this.organizationCheck(
			this.entityManager.fork(),
			organizationId
		);
		const reviewDue = open
			.filter(({ status }) => status === SanctionsCaseStatus.PENDING_REVIEW)
			.map(({ reviewDueAt }) => reviewDueAt.getTime());
		const openAppeal = undecided.at(-1);
		return {
			state: checkState(open),
			reviewDueAt:
				reviewDue.length > 0
					? new Date(Math.max(...reviewDue)).toISOString()
					: null,
			appealAllowed: this.appealable({ open, undecided }).length > 0,
			openAppeal: openAppeal ? toSanctionsAppealDto(openAppeal) : null,
		};
	}

	async create(
		organizationId: string,
		userId: string,
		input: CreateSanctionsAppealDto
	): Promise<SanctionsAppealDto> {
		const created = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const check = await this.organizationCheck(
					manager,
					organizationId,
					true
				);
				const [first, ...rest] = this.appealable(check);
				if (!first) {
					throw new ConflictException(
						check.open.length > 0
							? {
									code: SANCTIONS_APPEAL_ERROR.PENDING,
									message:
										'An appeal is already waiting for an answer; Snapflow replies to it before another can be sent',
								}
							: {
									code: SanctionsCaseErrorCode.APPEAL_NOT_ALLOWED,
									message: 'This organization has no open check to appeal',
								}
					);
				}
				const [appeal] = [first, ...rest].map((found) =>
					manager.create(SanctionsAppeal, {
						id: randomUUID(),
						caseId: found.id,
						submittedByUserId: userId,
						text: input.text,
						decision: null,
						decidedByUserId: null,
						decidedAt: null,
					})
				);
				await manager.flush();
				return toSanctionsAppealDto(appeal);
			});
		try {
			await this.enforcement.alertStaff();
		} catch (error) {
			this.logger.error(
				`Alerting staff about the appeal of organization ${organizationId} failed; the enforcement job repeats it: ${errorMessage(error)}`
			);
		}
		return created;
	}

	reject(caseId: string, userId: string): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const found = await manager.findOne(
				SanctionsCase,
				{ id: caseId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!found) {
				throw new NotFoundException({
					code: SanctionsCaseErrorCode.NOT_FOUND,
					message: 'No sanctions case has this id',
				});
			}
			const rejected = await decideOpenAppeals(
				manager,
				caseId,
				SanctionsAppealDecision.REJECTED,
				userId
			);
			if (rejected === 0) {
				throw new NotFoundException({
					code: SanctionsCaseErrorCode.APPEAL_NOT_FOUND,
					message: 'This sanctions case has no appeal waiting for an answer',
				});
			}
		});
	}

	private appealable({ open, undecided }: OrganizationCheck): SanctionsCase[] {
		const waiting = new Set(undecided.map(({ caseId }) => caseId));
		return open.filter(({ id }) => !waiting.has(id));
	}

	private async organizationCheck(
		manager: EntityManager,
		organizationId: string,
		lock = false
	): Promise<OrganizationCheck> {
		const cases = await manager.find(
			SanctionsCase,
			{ organizationId },
			{
				orderBy: { openedAt: QueryOrder.ASC, id: QueryOrder.ASC },
				...(lock ? { lockMode: LockMode.PESSIMISTIC_WRITE } : {}),
			}
		);
		const open = cases.filter(caseIsOpen);
		const undecided =
			open.length > 0
				? await manager.find(
						SanctionsAppeal,
						{ caseId: { $in: open.map(({ id }) => id) }, decision: null },
						{
							orderBy: { submittedAt: QueryOrder.ASC, id: QueryOrder.ASC },
						}
					)
				: [];
		return { open, undecided };
	}
}
