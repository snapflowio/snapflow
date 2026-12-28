/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { TaxFormNoticeReason } from '../../../tax/enums/tax-form-notice-reason.enum';
import {
	markPostingHeld,
	taxStandings,
} from '../../../tax/queries/tax-year.query';
import {
	applyTaxAllowances,
	postingAllowance,
	type TaxGateResult,
	taxFormRequired,
	utcYear,
} from '../../../tax/utils/tax-gate.util';
import { enqueueTaxFormNotice } from '../../../tax/utils/tax-notice.util';
import { HostTaxStatus } from '../../enums/payouts/host-tax-status.enum';
import type { PostableCharge } from '../../utils/earnings/earnings-allocation.util';

@Injectable()
export class HostTaxStatusService {
	async status(
		manager: EntityManager,
		organizationId: string
	): Promise<HostTaxStatus> {
		const now = await databaseNow(manager);
		const year = utcYear(now);
		const [standing] = await taxStandings(manager, [organizationId], year);
		return standing && taxFormRequired(standing, now)
			? HostTaxStatus.FORM_REQUIRED
			: HostTaxStatus.NOT_REQUIRED;
	}

	async withoutAllowance(
		manager: EntityManager,
		organizationIds: readonly string[]
	): Promise<Set<string>> {
		const now = await databaseNow(manager);
		const year = utcYear(now);
		const standings = await taxStandings(manager, organizationIds, year);
		const held = new Set(
			standings
				.filter((standing) => postingAllowance(standing, now) === 0n)
				.map(({ organizationId }) => organizationId)
		);
		await this.noticeHeld(manager, held, year, now);
		return held;
	}

	async gate<Charge extends PostableCharge>(
		manager: EntityManager,
		charges: readonly Charge[]
	): Promise<TaxGateResult<Charge>> {
		if (charges.length === 0) return { eligible: [], held: new Set() };
		const now = await databaseNow(manager);
		const year = utcYear(now);
		const standings = await taxStandings(
			manager,
			charges.map(({ hostOrganizationId }) => hostOrganizationId),
			year
		);
		const result = applyTaxAllowances(
			charges,
			new Map(
				standings.map((standing) => [
					standing.organizationId,
					postingAllowance(standing, now),
				])
			)
		);
		const heldOrganizations = new Set(
			charges
				.filter(({ id }) => result.held.has(id))
				.map(({ hostOrganizationId }) => hostOrganizationId)
		);
		await this.noticeHeld(manager, heldOrganizations, year, now);
		return result;
	}

	private async noticeHeld(
		manager: EntityManager,
		organizationIds: ReadonlySet<string>,
		year: number,
		now: Date
	): Promise<void> {
		for (const organizationId of [...organizationIds].sort()) {
			if (await markPostingHeld(manager, organizationId, year, now)) {
				await enqueueTaxFormNotice(
					manager,
					organizationId,
					TaxFormNoticeReason.HELD,
					year,
					now
				);
			}
		}
	}
}
