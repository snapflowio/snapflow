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
	EVACUATION_STATES,
	MachineRevocationState,
} from '../../../machine/enums/machine-revocation-state.enum';
import { RETIRED_MACHINE_STATES } from '../../../machine/utils/machine-lock.util';
import { Organization } from '../../../organization/entities/organization.entity';
import { SANCTIONS_CASE_QUERY } from '../../constants/sanctions.constants';
import { SanctionedParty } from '../../entities/sanctions/sanctioned-party.entity';
import type { SanctionsCase } from '../../entities/sanctions/sanctions-case.entity';
import { SanctionsSubject } from '../../entities/sanctions/sanctions-subject.entity';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';
import type { SanctionsListEntry } from '../../types/sanctions.types';

const SUBJECT_KINDS: ReadonlySet<string> = new Set(
	Object.values(SanctionsSubjectKind)
);

export interface OrganizationMachineStanding {
	organizationId: string;
	active: number;
	held: number;
	eraseOrdered: number;
	erased: number;
}

export function listedEntryKey({
	source,
	entryId,
}: SanctionsListEntry): string {
	return `${source}:${entryId}`;
}

export async function organizationNames(
	manager: EntityManager,
	organizationIds: readonly string[]
): Promise<Map<string, string>> {
	if (organizationIds.length === 0) return new Map();
	const organizations = await manager.find(
		Organization,
		{ id: { $in: [...new Set(organizationIds)] } },
		{ fields: ['name'] }
	);
	return new Map(organizations.map(({ id, name }) => [id, name]));
}

export async function caseSubjects(
	manager: EntityManager,
	cases: readonly Pick<SanctionsCase, 'subjectType' | 'subjectId'>[]
): Promise<Map<string, SanctionsSubject>> {
	const subjectIds = cases
		.filter(({ subjectType }) => SUBJECT_KINDS.has(subjectType))
		.map(({ subjectId }) => subjectId);
	if (subjectIds.length === 0) return new Map();
	const subjects = await manager.find(SanctionsSubject, {
		id: { $in: [...new Set(subjectIds)] },
	});
	return new Map(subjects.map((subject) => [subject.id, subject]));
}

export async function listedParties(
	manager: EntityManager,
	entries: readonly SanctionsListEntry[]
): Promise<Map<string, SanctionedParty>> {
	const wanted = new Map(
		entries.map((entry) => [listedEntryKey(entry), entry])
	);
	if (wanted.size === 0) return new Map();
	const parties = await manager.find(SanctionedParty, {
		$or: [...wanted.values()].map(({ source, entryId }) => ({
			source,
			entryId,
		})),
	});
	return new Map(parties.map((party) => [listedEntryKey(party), party]));
}

export async function organizationMachineStandings(
	manager: EntityManager,
	organizationIds: readonly string[]
): Promise<Map<string, OrganizationMachineStanding>> {
	if (organizationIds.length === 0) return new Map();
	const rows = await manager.execute<OrganizationMachineStanding[]>(
		`SELECT machine."organizationId",
		        (count(DISTINCT machine.id) FILTER (WHERE machine.state NOT IN (?)))::int AS active,
		        (count(DISTINCT machine.id) FILTER (WHERE revocation.state IN (?)))::int AS held,
		        (count(DISTINCT machine.id) FILTER (WHERE revocation.state = ?))::int AS "eraseOrdered",
		        (count(DISTINCT machine.id) FILTER (WHERE revocation.state = ?))::int AS erased
		 FROM machine
		 LEFT JOIN machine_revocation revocation
		   ON revocation."machineId" = machine.id AND revocation.state <> ?
		 WHERE machine."organizationId" IN (?)
		 GROUP BY machine."organizationId"`,
		[
			[...RETIRED_MACHINE_STATES],
			[...EVACUATION_STATES],
			MachineRevocationState.ERASE_ORDERED,
			MachineRevocationState.ERASED,
			MachineRevocationState.CANCELLED,
			[...new Set(organizationIds)],
		]
	);
	return new Map(rows.map((row) => [row.organizationId, row]));
}

export async function sanctionsCaseIdsMatching(
	manager: EntityManager,
	pattern: string,
	exact: string
): Promise<string[]> {
	const reference = exact.toLowerCase();
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT sanctions_case.id
		 FROM sanctions_case
		 LEFT JOIN organization
		   ON organization.id = sanctions_case."organizationId"
		 LEFT JOIN sanctions_subject subject
		   ON subject.kind = sanctions_case."subjectType"
		  AND subject.id::text = sanctions_case."subjectId"
		 WHERE organization.name ILIKE ?
		    OR sanctions_case.id::text = ?
		    OR sanctions_case."organizationId"::text = ?
		    OR subject.reference = ?
		    OR subject.address = ?
		    OR EXISTS (
		      SELECT 1 FROM unnest(subject.names) AS screened(name)
		      WHERE screened.name ILIKE ?
		    )
		 ORDER BY sanctions_case."openedAt" DESC, sanctions_case.id DESC
		 LIMIT ?`,
		[
			pattern,
			reference,
			reference,
			reference,
			reference,
			pattern,
			SANCTIONS_CASE_QUERY.searchMatchLimit,
		]
	);
	return rows.map(({ id }) => id);
}
