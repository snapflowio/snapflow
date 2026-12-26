/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SortDirection,
	sortDirectionSchema,
} from '@snapflow/schemas/common/enums/sort-direction.enum';
import {
	queryArray,
	searchQuery,
} from '@snapflow/schemas/common/fields/query.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	CountryEvidence,
	countryEvidenceSchema,
} from '../../billing/enums/country-evidence.enum';
import type { BillingCountryDeclaration } from '../../billing/queries/billing-profile.query';
import { countryEvidenceOf } from '../../billing/utils/billing-profile/country-evidence.util';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { MicroUsd } from '../../common/values/micro-usd.value';
import type { Organization } from '../../organization/entities/organization.entity';
import {
	type OrganizationSuspensionKind,
	organizationSuspensionKindSchema,
} from '../../organization/enums/organization-suspension-kind.enum';
import {
	AdminOrganizationSortField,
	adminOrganizationSortFieldSchema,
} from '../enums/admin-organization-sort-field.enum';
import { adminOrganizationStatusSchema } from '../enums/admin-organization-status.enum';
import { adminOrganizationTypeSchema } from '../enums/admin-organization-type.enum';

export const adminOrganizationListQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	query: searchQuery('Name or slug fragment'),
	types: queryArray(adminOrganizationTypeSchema).meta({
		description: 'Organization types to include',
	}),
	statuses: queryArray(adminOrganizationStatusSchema).meta({
		description: 'Organization statuses to include',
	}),
	sort: adminOrganizationSortFieldSchema
		.default(AdminOrganizationSortField.CREATED_AT)
		.meta({ description: 'Field to sort by' }),
	order: sortDirectionSchema
		.default(SortDirection.DESC)
		.meta({ description: 'Direction to sort by' }),
});

export type AdminOrganizationListQueryDto = z.output<
	typeof adminOrganizationListQuerySchema
>;

export const adminOrganizationSchema = contract(
	'AdminOrganization',
	z.object({
		id: z.uuid(),
		name: z.string(),
		slug: z.string(),
		personal: z.boolean(),
		createdBy: z.uuid().nullable(),
		memberCount: z.int(),
		suspended: z.boolean(),
		suspendedAt: nullableTimestamp,
		suspensionReason: z.string().nullable(),
		suspensionKinds: z.array(organizationSuspensionKindSchema).meta({
			description: 'Every suspension in force; empty when none is',
		}),
		suspendedUntil: nullableTimestamp,
		suspensionCleanupGracePeriodHours: z.int(),
		deletedAt: nullableTimestamp,
		createdAt: z.iso.datetime(),
		creditBalanceMicroUsd: z.string(),
		billingCountry: z
			.object({
				declaredCountry: z.string().meta({
					description: 'Billing country the customer declared',
				}),
				ipCountry: z.string().nullable().meta({
					description:
						'Country of the IP address the declaration came from; null when it could not be located',
				}),
				ipRegion: z.string().nullable().meta({
					description: 'Region of that IP address, when known',
				}),
				evidence: countryEvidenceSchema,
				mismatch: z.boolean().meta({
					description:
						'True when the declared country and the IP country differ. A VPN is a common cause, so this is not treated as fraud: VAT is charged when either country charges it and both are screened',
				}),
				declaredAt: z.iso.datetime(),
			})
			.nullable()
			.meta({
				description:
					'Location evidence stored with the billing declaration; null until billing details are saved',
			}),
	})
);

export type AdminOrganizationDto = z.input<typeof adminOrganizationSchema>;

export function toAdminOrganizationDto(
	organization: Organization,
	memberCount: number,
	creditBalanceMicroUsd: MicroUsd,
	declaration: BillingCountryDeclaration | null,
	suspensionKinds: OrganizationSuspensionKind[]
): AdminOrganizationDto {
	const evidence = declaration && countryEvidenceOf(declaration);
	return {
		id: organization.id,
		name: organization.name,
		slug: organization.slug,
		personal: organization.personal,
		createdBy: organization.createdBy,
		memberCount,
		suspended: organization.suspended,
		suspendedAt: toIsoStringOrNull(organization.suspendedAt),
		suspensionReason: organization.suspensionReason,
		suspensionKinds,
		suspendedUntil: toIsoStringOrNull(organization.suspendedUntil),
		suspensionCleanupGracePeriodHours:
			organization.suspensionCleanupGracePeriodHours,
		deletedAt: toIsoStringOrNull(organization.deletedAt),
		createdAt: organization.createdAt.toISOString(),
		creditBalanceMicroUsd: creditBalanceMicroUsd.toString(),
		billingCountry: declaration &&
			evidence && {
				declaredCountry: declaration.country,
				ipCountry: declaration.ipCountryAtDeclaration,
				ipRegion: declaration.ipRegionAtDeclaration,
				evidence,
				mismatch: evidence === CountryEvidence.CONFLICTING,
				declaredAt: declaration.declaredAt.toISOString(),
			},
	};
}

export const adminOrganizationPageSchema = cursorPage(
	'AdminOrganizationPage',
	adminOrganizationSchema
);

export type AdminOrganizationPageDto = z.input<
	typeof adminOrganizationPageSchema
>;
