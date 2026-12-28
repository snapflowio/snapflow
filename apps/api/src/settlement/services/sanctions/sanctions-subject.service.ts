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
import { type Address, getAddress } from 'viem';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SanctionsSubject } from '../../entities/sanctions/sanctions-subject.entity';
import { PaymentWallet } from '../../entities/wallets/payment-wallet.entity';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';
import { decidedAddressMatches } from '../../queries/sanctions/decided-address-matches.query';
import { ownedOrganizationIds } from '../../queries/sanctions/member-organizations.query';
import type {
	PartyDelta,
	SanctionsClearedMatch,
	SanctionsScreening,
} from '../../types/sanctions.types';
import { sanctionsStatusOf } from '../../utils/sanctions/sanctions-strength.util';
import { SanctionsScreeningService } from '../wallets/sanctions-screening.service';
import { SanctionsCaseService } from './sanctions-case.service';

export type SubjectObservation = Pick<
	SanctionsSubject,
	'kind' | 'reference' | 'organizationId' | 'side'
> &
	Partial<Pick<SanctionsSubject, 'names' | 'countries' | 'dataVersionAt'>> & {
		address?: Address | null;
	};

@Injectable()
export class SanctionsSubjectService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly screening: SanctionsScreeningService,
		private readonly cases: SanctionsCaseService
	) {}

	observe(observation: SubjectObservation): Promise<SanctionsScreening> {
		return this.entityManager
			.fork()
			.transactional((manager) => this.observeIn(manager, observation));
	}

	async observeIn(
		manager: EntityManager,
		observation: SubjectObservation
	): Promise<SanctionsScreening> {
		const subject = await this.upsert(manager, observation);
		return this.screenSubject(manager, subject);
	}

	async screenSubject(
		manager: EntityManager,
		subject: SanctionsSubject,
		delta?: PartyDelta
	): Promise<SanctionsScreening> {
		const result = await this.screening.screen(manager, subject, {
			delta,
			cleared: await this.decidedFor(manager, subject),
		});
		if (!delta) await this.recordFullScreening(manager, subject, result);
		if (result.strength !== null) {
			await this.cases.openForSubject(
				manager,
				subject,
				result,
				await this.organizationsOf(manager, subject)
			);
		}
		await manager.flush();
		return result;
	}

	private async decidedFor(
		manager: EntityManager,
		subject: SanctionsSubject
	): Promise<SanctionsClearedMatch[]> {
		if (!subject.organizationId || !subject.address) {
			return subject.clearedMatches;
		}
		return [
			...subject.clearedMatches,
			...(await decidedAddressMatches(
				manager,
				subject.organizationId,
				subject.address
			)),
		];
	}

	private async recordFullScreening(
		manager: EntityManager,
		subject: SanctionsSubject,
		result: SanctionsScreening
	): Promise<void> {
		const now = await databaseNow(manager);
		subject.lastScreenedAt = now;
		if (
			subject.kind !== SanctionsSubjectKind.PAYOUT_WALLET ||
			!subject.organizationId ||
			!subject.address
		) {
			return;
		}
		await manager.nativeUpdate(
			PaymentWallet,
			{
				organizationId: subject.organizationId,
				address: getAddress(subject.address),
			},
			{ sanctionsStatus: sanctionsStatusOf(result), sanctionsCheckedAt: now }
		);
	}

	private async organizationsOf(
		manager: EntityManager,
		subject: SanctionsSubject
	): Promise<(string | null)[]> {
		if (subject.organizationId) return [subject.organizationId];
		if (subject.kind !== SanctionsSubjectKind.USER) return [null];
		const organizations = await ownedOrganizationIds(
			manager,
			subject.reference
		);
		return organizations.length > 0 ? organizations : [null];
	}

	private async upsert(
		manager: EntityManager,
		{
			address,
			names,
			countries,
			dataVersionAt,
			...identity
		}: SubjectObservation
	): Promise<SanctionsSubject> {
		const observed = {
			...(names ? { names: distinct(names) } : {}),
			...(countries ? { countries: distinct(countries) } : {}),
			...(dataVersionAt ? { dataVersionAt } : {}),
			...(address === undefined
				? {}
				: { address: address ? (address.toLowerCase() as Address) : null }),
		};
		return manager.upsert(
			SanctionsSubject,
			{
				...identity,
				names: [],
				countries: [],
				address: null,
				...observed,
				updatedAt: await databaseNow(manager),
			},
			{
				onConflictFields: ['kind', 'reference', 'organizationId'],
				onConflictAction: 'merge',
				onConflictMergeFields: ['side', ...keysOf(observed), 'updatedAt'],
			}
		);
	}
}

function distinct(values: readonly string[]): string[] {
	return [...new Set(values)];
}

function keysOf<Value extends object>(value: Value): (keyof Value)[] {
	return Object.keys(value) as (keyof Value)[];
}
