/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { errorMessage } from '../../../common/utils/error/error.util';
import { findCursorPage } from '../../../common/utils/pagination/cursor-page.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	SETTLEMENT_ALERT,
	SettlementAlertErrorCode,
	type SettlementAlertKind,
} from '../../constants/settlement-alert.constants';
import {
	type AcknowledgeSettlementAlertDto,
	type ListSettlementAlertsQueryDto,
	type SettlementAlertDto,
	type SettlementAlertPageDto,
	settlementAlertStateFilter,
	toSettlementAlertDto,
} from '../../dto/alerts/settlement-alert.dto';
import { SettlementAlert } from '../../entities/alerts/settlement-alert.entity';
import {
	clearSettlementAlert,
	clearSettlementAlertsExcept,
	raiseSettlementAlert,
} from '../../queries/alerts/settlement-alert.query';

@Injectable()
export class SettlementAlertService {
	private readonly logger = new Logger(SettlementAlertService.name);

	constructor(private readonly entityManager: EntityManager) {}

	async raise(
		kind: SettlementAlertKind,
		message: string,
		subject: string = SETTLEMENT_ALERT.NO_SUBJECT
	): Promise<void> {
		try {
			await this.record(this.entityManager.fork(), kind, message, subject);
		} catch (error) {
			this.logger.error(
				`Could not store the ${kind} settlement alert (${errorMessage(error)}): ${message}`
			);
		}
	}

	async record(
		manager: EntityManager,
		kind: SettlementAlertKind,
		message: string,
		subject: string = SETTLEMENT_ALERT.NO_SUBJECT
	): Promise<void> {
		const opened = await raiseSettlementAlert(manager, kind, subject, message);
		if (opened) this.logger.error(message);
	}

	async clear(
		kind: SettlementAlertKind,
		subject: string = SETTLEMENT_ALERT.NO_SUBJECT
	): Promise<void> {
		await clearSettlementAlert(this.entityManager.fork(), kind, subject);
	}

	async settle(
		kind: SettlementAlertKind,
		standingSubjects: readonly string[]
	): Promise<void> {
		await clearSettlementAlertsExcept(
			this.entityManager.fork(),
			kind,
			standingSubjects
		);
	}

	async list(
		query: ListSettlementAlertsQueryDto
	): Promise<SettlementAlertPageDto> {
		const page = await findCursorPage(
			this.entityManager.fork(),
			SettlementAlert,
			{
				where: {
					...settlementAlertStateFilter(query.state),
					...(query.kind === undefined ? {} : { kind: query.kind }),
				},
				orderBy: { raisedAt: QueryOrder.DESC, id: QueryOrder.DESC },
				cursor: query.cursor,
				limit: query.limit,
			}
		);
		return {
			items: page.items.map(toSettlementAlertDto),
			nextCursor: page.nextCursor,
		};
	}

	acknowledge(
		alertId: string,
		{ note }: AcknowledgeSettlementAlertDto,
		userId: string
	): Promise<SettlementAlertDto> {
		return this.entityManager.fork().transactional(async (manager) => {
			const alert = await manager.findOne(
				SettlementAlert,
				{ id: alertId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!alert) {
				throw new NotFoundException({
					code: SettlementAlertErrorCode.NOT_FOUND,
					message: 'No alert has this id',
				});
			}
			if (alert.acknowledgedAt === null && alert.clearedAt === null) {
				manager.assign(alert, {
					acknowledgedAt: await databaseNow(manager),
					acknowledgedByUserId: userId,
					acknowledgementNote: note ?? null,
				});
			}
			return toSettlementAlertDto(alert);
		});
	}
}
