/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { AbuseCaseStatus } from '../../abuse/enums/abuse-case-status.enum';
import { MicroUsd } from '../../common/values/micro-usd.value';
import type { EgressTier } from '../enums/egress-tier.enum';
import type { EgressStanding } from '../types/egress-tier.types';

const EGRESS_STANDINGS_SQL = `SELECT organization.id AS "organizationId",
		organization."createdAt" AS "createdAt",
		organization."egressTierOverride" AS override,
		organization."egressTierOverrideSetAt" AS "overrideSetAt",
		COALESCE((
			SELECT SUM(channel."chargedMicroUsd" - channel."unsignedWrittenOffMicroUsd")
			FROM payment_channel channel
			WHERE channel."customerOrganizationId" = organization.id
		), 0)::text AS "chargedMicroUsd",
		EXISTS (
			SELECT 1 FROM abuse_case
			WHERE abuse_case."organizationId" = organization.id
				AND abuse_case.status NOT IN (?, ?)
		) AS "openAbuseCase",
		COALESCE((
			SELECT egress_month."egressBytes"
			FROM organization_egress_month egress_month
			WHERE egress_month."organizationId" = organization.id
				AND egress_month."monthStartedAt" = ?
		), 0)::text AS "monthEgressBytes"
	FROM organization
	WHERE organization.id IN (?)
		AND organization."deletedAt" IS NULL`;

interface EgressStandingRow {
	organizationId: string;
	createdAt: Date;
	override: EgressTier | null;
	overrideSetAt: Date | null;
	chargedMicroUsd: string;
	openAbuseCase: boolean;
	monthEgressBytes: string;
}

export async function egressStandings(
	manager: EntityManager,
	organizationIds: readonly string[],
	monthStartedAt: Date
): Promise<EgressStanding[]> {
	if (organizationIds.length === 0) return [];
	const rows = await manager.execute<EgressStandingRow[]>(
		EGRESS_STANDINGS_SQL,
		[
			AbuseCaseStatus.OBSERVED,
			AbuseCaseStatus.RESOLVED,
			monthStartedAt,
			[...organizationIds],
		]
	);
	return rows.map((row) => ({
		organizationId: row.organizationId,
		createdAt: new Date(row.createdAt),
		override: row.override,
		overrideSetAt: row.overrideSetAt && new Date(row.overrideSetAt),
		chargedMicroUsd: MicroUsd.parse(row.chargedMicroUsd),
		openAbuseCase: row.openAbuseCase,
		monthEgressBytes: BigInt(row.monthEgressBytes),
	}));
}
