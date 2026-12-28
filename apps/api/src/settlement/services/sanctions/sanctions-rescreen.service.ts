/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type FilterQuery, LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { chunks } from '../../../common/utils/array-chunks.util';
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { addSeconds } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	SANCTIONS_LIST_LABEL,
	SANCTIONS_RESCREEN,
} from '../../constants/sanctions.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { SanctionedAddress } from '../../entities/sanctions/sanctioned-address.entity';
import { SanctionedParty } from '../../entities/sanctions/sanctioned-party.entity';
import { SanctionsListSource } from '../../entities/sanctions/sanctions-list-source.entity';
import { SanctionsSubject } from '../../entities/sanctions/sanctions-subject.entity';
import { deletedOrganizationIds } from '../../queries/sanctions/unobserved-subjects.query';
import type { PartyDelta } from '../../types/sanctions.types';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { SanctionsSubjectService } from './sanctions-subject.service';

@Injectable()
export class SanctionsRescreenService {
	private readonly logger = new Logger(SanctionsRescreenService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly subjects: SanctionsSubjectService,
		private readonly alerts: SettlementAlertService
	) {}

	async rescreenChangedLists(): Promise<void> {
		const sources = await this.entityManager
			.fork()
			.find(SanctionsListSource, {});
		for (const source of sources) {
			if (source.rescreenedAt && source.rescreenedAt >= source.changedAt) {
				continue;
			}
			await this.rescreenChanges(source);
		}
	}

	async rescreenDueSubjects(): Promise<void> {
		const now = await databaseNow(this.entityManager.fork());
		const due = addSeconds(
			now,
			-this.config.get('sanctions.fullRescreenIntervalSeconds')
		);
		const screened = await this.eachSubject({
			$or: [{ lastScreenedAt: null }, { lastScreenedAt: { $lt: due } }],
		});
		if (screened.subjects === 0) return;
		this.logger.log(
			`Rescreened ${screened.subjects} sanctions subjects against every list, ${screened.failed.length} failed and stay due`
		);
		await this.alertFailed(screened.failed);
	}

	private async rescreenChanges(source: SanctionsListSource): Promise<void> {
		const manager = this.entityManager.fork();
		const delta: PartyDelta = {
			source: source.source,
			changedAfter: source.rescreenedAt,
		};
		const changedAfter = delta.changedAfter
			? { $gt: delta.changedAfter }
			: undefined;
		const changedParties = await manager.count(SanctionedParty, {
			source: delta.source,
			...(changedAfter ? { updatedAt: changedAfter } : {}),
		});
		const addedAddresses = await manager.find(
			SanctionedAddress,
			{
				source: delta.source,
				...(changedAfter ? { listedAt: changedAfter } : {}),
			},
			{ fields: ['address'] }
		);
		const failed = new Set<string>();
		if (changedParties > 0) {
			const screened = await this.eachSubject({ names: { $ne: [] } }, delta);
			for (const id of screened.failed) failed.add(id);
		}
		if (addedAddresses.length > 0) {
			const screened = await this.eachSubject({
				address: { $in: addedAddresses.map(({ address }) => address) },
			});
			for (const id of screened.failed) failed.add(id);
		}
		const label = SANCTIONS_LIST_LABEL[source.source];
		if (failed.size > 0) {
			await this.makeDue([...failed]);
			this.logger.error(
				`Rescreening against the changed ${label} failed for ${failed.size} subjects; they are due for a screening against every list`
			);
		}
		await manager.nativeUpdate(
			SanctionsListSource,
			{ source: source.source, changedAt: source.changedAt },
			{ rescreenedAt: source.changedAt }
		);
		this.logger.log(
			`Rescreened subjects against ${changedParties} changed parties and ${addedAddresses.length} added EVM addresses of the ${label}`
		);
	}

	private async makeDue(subjectIds: readonly string[]): Promise<void> {
		const manager = this.entityManager.fork();
		for (const ids of chunks(subjectIds, SANCTIONS_RESCREEN.BATCH_SIZE)) {
			await manager.nativeUpdate(
				SanctionsSubject,
				{ id: { $in: ids } },
				{ lastScreenedAt: null }
			);
		}
	}

	private async alertFailed(subjectIds: readonly string[]): Promise<void> {
		if (subjectIds.length === 0) return;
		const sample = subjectIds
			.slice(0, SANCTIONS_RESCREEN.ALERT_SUBJECT_SAMPLE)
			.join(', ');
		await this.alerts.raise(
			SettlementAlertKind.SANCTIONS_RESCREEN_FAILED,
			`Sanctions screening failed for ${subjectIds.length} subjects (${sample}). They have no current screening and are tried again on every list sync run; the API log has the error of each.`
		);
	}

	private async eachSubject(
		where: FilterQuery<SanctionsSubject>,
		delta?: PartyDelta
	): Promise<{ subjects: number; failed: string[] }> {
		let after: string | null = null;
		let subjects = 0;
		const failed: string[] = [];
		for (;;) {
			scopedAbortSignal()?.throwIfAborted();
			const manager = this.entityManager.fork();
			const batch: Pick<SanctionsSubject, 'id' | 'organizationId'>[] =
				await manager.find(
					SanctionsSubject,
					after ? { $and: [where, { id: { $gt: after } }] } : where,
					{
						fields: ['id', 'organizationId'],
						orderBy: { id: QueryOrder.ASC },
						limit: SANCTIONS_RESCREEN.BATCH_SIZE,
					}
				);
			const closed = await deletedOrganizationIds(
				manager,
				batch.flatMap(({ organizationId }) => organizationId ?? [])
			);
			for (const subject of batch) {
				if (subject.organizationId && closed.has(subject.organizationId)) {
					continue;
				}
				subjects += 1;
				await manager
					.transactional(async (transaction) => {
						const current = await transaction.findOne(
							SanctionsSubject,
							{ id: subject.id },
							{ lockMode: LockMode.PESSIMISTIC_WRITE }
						);
						if (current) {
							await this.subjects.screenSubject(transaction, current, delta);
						}
					})
					.catch((error: unknown) => {
						failed.push(subject.id);
						this.logger.error(
							`Rescreening sanctions subject ${subject.id} failed: ${errorMessage(error)}`
						);
					});
			}
			const last = batch.at(-1);
			if (!last || batch.length < SANCTIONS_RESCREEN.BATCH_SIZE) {
				return { subjects, failed };
			}
			after = last.id;
		}
	}
}
