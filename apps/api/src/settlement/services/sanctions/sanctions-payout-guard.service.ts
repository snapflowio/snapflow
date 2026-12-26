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
import type { Address } from 'viem';
import { SANCTIONS_PROPERTY_DESCRIPTION } from '../../constants/sanctions.constants';
import { SanctionsCaseSide } from '../../enums/sanctions/sanctions-case-side.enum';
import { SanctionsRejectionKind } from '../../enums/sanctions/sanctions-rejection-kind.enum';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';
import { hostKeyOwner, hostKeyOwners } from '../../queries/host-keys.query';
import {
	hasOpenSanctionsCase,
	organizationsWithOpenSanctionsCase,
} from '../../queries/sanctions/open-sanctions-case.query';
import { SanctionsScreeningService } from '../wallets/sanctions-screening.service';
import { SanctionsRejectionService } from './sanctions-rejection.service';
import { SanctionsSubjectService } from './sanctions-subject.service';

export interface PayableHost {
	readonly hostAddress: Address;
	readonly hostOrganizationId: string | null;
}

@Injectable()
export class SanctionsPayoutGuardService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly screening: SanctionsScreeningService,
		private readonly subjects: SanctionsSubjectService,
		private readonly rejections: SanctionsRejectionService
	) {}

	async pinRefused(
		organizationId: string,
		payoutAddress: Address
	): Promise<boolean> {
		const held = await hasOpenSanctionsCase(
			this.entityManager.fork(),
			organizationId
		);
		if (!held) {
			const screening = await this.screening.screenAddress(
				payoutAddress,
				organizationId
			);
			if (screening.strength === null) return false;
			await this.subjects.observe({
				kind: SanctionsSubjectKind.PAYOUT_PIN,
				reference: payoutAddress.toLowerCase(),
				organizationId,
				side: SanctionsCaseSide.HOST,
				address: payoutAddress,
			});
		}
		await this.rejections.record({
			kind: SanctionsRejectionKind.PAYOUT_PIN,
			party: payoutAddress,
			propertyDescription: SANCTIONS_PROPERTY_DESCRIPTION.PAYOUT_PIN,
			organizationId,
		});
		return true;
	}

	async payoutHeldHosts(
		manager: EntityManager,
		hosts: readonly PayableHost[]
	): Promise<Set<Address>> {
		const keyOwners = await hostKeyOwners(
			manager,
			hosts.flatMap(({ hostAddress, hostOrganizationId }) =>
				hostOrganizationId === null ? [hostAddress] : []
			)
		);
		const owners = new Map(
			hosts.map(({ hostAddress, hostOrganizationId }) => [
				hostAddress,
				hostOrganizationId ?? keyOwners.get(hostAddress),
			])
		);
		const held = await organizationsWithOpenSanctionsCase(manager, [
			...new Set([...owners.values()].flatMap((owner) => owner ?? [])),
		]);
		return new Set(
			hosts.flatMap(({ hostAddress }) => {
				const owner = owners.get(hostAddress);
				return owner === undefined || held.has(owner) ? [hostAddress] : [];
			})
		);
	}

	async withdrawalRefused(hostAddress: Address): Promise<boolean> {
		const manager = this.entityManager.fork();
		const owner = await hostKeyOwner(manager, hostAddress);
		if (!owner) return false;
		if (!(await hasOpenSanctionsCase(manager, owner.organizationId))) {
			return false;
		}
		await this.rejections.record({
			kind: SanctionsRejectionKind.WITHDRAWAL_RELAY,
			party: hostAddress,
			propertyDescription: SANCTIONS_PROPERTY_DESCRIPTION.WITHDRAWAL_RELAY,
			organizationId: owner.organizationId,
		});
		return true;
	}
}
