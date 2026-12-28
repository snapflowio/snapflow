/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SettlementParty } from '../enums/settlement-party.enum';

interface PartyOrganizations {
	customerOrganizationId: string | null;
	hostOrganizationId: string | null;
}

type PartyOrganizationFilter =
	| Pick<PartyOrganizations, 'customerOrganizationId'>
	| Pick<PartyOrganizations, 'hostOrganizationId'>;

function organizationFilter(
	party: SettlementParty,
	organizationId: string
): PartyOrganizationFilter {
	switch (party) {
		case SettlementParty.CUSTOMER:
			return { customerOrganizationId: organizationId };
		case SettlementParty.HOST:
			return { hostOrganizationId: organizationId };
		default:
			throw new TypeError(`Unknown settlement party ${String(party)}`);
	}
}

export function partyFilter(
	organizationId: string,
	parties: readonly SettlementParty[]
): { $or: PartyOrganizationFilter[] } {
	return {
		$or: parties.map((party) => organizationFilter(party, organizationId)),
	};
}

export function partiesOf(
	record: PartyOrganizations,
	organizationId: string
): SettlementParty[] {
	return [
		...(record.customerOrganizationId === organizationId
			? [SettlementParty.CUSTOMER]
			: []),
		...(record.hostOrganizationId === organizationId
			? [SettlementParty.HOST]
			: []),
	];
}
