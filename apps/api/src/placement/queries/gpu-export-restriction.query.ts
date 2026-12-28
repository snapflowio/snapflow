/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { SqlFragment } from '../../marketplace/queries/machine-eligibility.query';

const RESTRICTED_CUSTOMER_SQL = `EXISTS (
	SELECT 1 FROM billing_profile profile
	WHERE profile."organizationId" = ?
		AND (profile.country::text = ANY(ARRAY[?]::text[])
			OR profile."declaredCountry"::text = ANY(ARRAY[?]::text[])
			OR profile."ipCountryAtDeclaration"::text = ANY(ARRAY[?]::text[]))
)`;

function restrictedCustomer(
	organizationId: string,
	countries: readonly string[]
): SqlFragment {
	return {
		sql: RESTRICTED_CUSTOMER_SQL,
		bindings: [organizationId, countries, countries, countries],
	};
}

export function gpuExportGate(
	organizationId: string | null,
	countries: readonly string[]
): SqlFragment {
	if (organizationId === null || countries.length === 0) {
		return { sql: '', bindings: [] };
	}
	const restricted = restrictedCustomer(organizationId, countries);
	return {
		sql: `machine."gpuCount" = 0 OR NOT ${restricted.sql}`,
		bindings: restricted.bindings,
	};
}

export async function isGpuRestrictedCustomer(
	manager: EntityManager,
	organizationId: string | null,
	countries: readonly string[]
): Promise<boolean> {
	if (organizationId === null || countries.length === 0) return false;
	const restricted = restrictedCustomer(organizationId, countries);
	const [row] = await manager.execute<{ restricted: boolean }[]>(
		`SELECT ${restricted.sql} AS restricted`,
		restricted.bindings
	);
	return row?.restricted === true;
}
