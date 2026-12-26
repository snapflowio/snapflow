/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import {
	type CustomerType,
	hasConsumerProtection,
} from '@snapflow/schemas/billing/constants/customer-type.constants';
import { LegalAcceptanceKind } from '../enums/legal-acceptance-kind.enum';

export interface ConsumerDeclaration {
	readonly declared: boolean;
	readonly consumerProtected: boolean;
	readonly immediatePerformanceRequested: boolean;
}

interface DeclarationRow {
	customerType: CustomerType | null;
	country: string | null;
	requested: boolean;
}

const CONSUMER_DECLARATION_SQL = `SELECT profile."customerType", profile.country,
		EXISTS (
			SELECT 1 FROM legal_acceptance acceptance
			WHERE acceptance."organizationId" = ? AND acceptance.kind = ?
		) AS requested
	FROM (SELECT 1) AS anchor
	LEFT JOIN billing_profile profile ON profile."organizationId" = ?`;

export async function consumerDeclaration(
	manager: EntityManager,
	organizationId: string
): Promise<ConsumerDeclaration> {
	const [row] = await manager.execute<DeclarationRow[]>(
		CONSUMER_DECLARATION_SQL,
		[
			organizationId,
			LegalAcceptanceKind.IMMEDIATE_PERFORMANCE_REQUEST,
			organizationId,
		]
	);
	const requested = row?.requested ?? false;
	if (!row?.customerType || !row.country) {
		return {
			declared: false,
			consumerProtected: false,
			immediatePerformanceRequested: requested,
		};
	}
	return {
		declared: true,
		consumerProtected: hasConsumerProtection(row.customerType, row.country),
		immediatePerformanceRequested: requested,
	};
}
