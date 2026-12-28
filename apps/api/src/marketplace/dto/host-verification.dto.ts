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
import { searchQuery } from '@snapflow/schemas/common/fields/query.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { HOST_PROFILE_LIMITS } from '@snapflow/schemas/marketplace/constants/host-profile.constants';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { requiredText } from '../../common/dto/fields/text.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { HostProfile } from '../entities/host-profile.entity';
import { hostVerificationKindSchema } from '../enums/host-verification-kind.enum';
import {
	HostVerificationSortField,
	hostVerificationSortFieldSchema,
} from '../enums/host-verification-sort-field.enum';
import {
	HostVerificationStatus,
	hostVerificationStatusSchema,
} from '../enums/host-verification-status.enum';

type HostVerificationRecord = Pick<
	HostProfile,
	| 'verificationStatus'
	| 'verificationKind'
	| 'verificationRequestedAt'
	| 'verifiedAt'
	| 'verificationExpiresAt'
	| 'verificationNote'
>;

const hostVerificationShape = {
	status: hostVerificationStatusSchema,
	kind: hostVerificationKindSchema.nullable(),
	requestedAt: nullableTimestamp,
	verifiedAt: nullableTimestamp,
	expiresAt: nullableTimestamp.meta({
		description:
			'When the verification lapses unless staff check the host again; checked yearly',
	}),
	note: z.string().nullable().meta({
		description: "Staff's note on the last decision",
	}),
};

export const hostVerificationSchema = contract(
	'HostVerification',
	z.object(hostVerificationShape)
);

export type HostVerificationDto = z.input<typeof hostVerificationSchema>;

export const NO_HOST_VERIFICATION: HostVerificationDto = {
	status: HostVerificationStatus.NONE,
	kind: null,
	requestedAt: null,
	verifiedAt: null,
	expiresAt: null,
	note: null,
};

export function toHostVerificationDto(
	profile: HostVerificationRecord
): HostVerificationDto {
	return {
		status: profile.verificationStatus,
		kind: profile.verificationKind,
		requestedAt: toIsoStringOrNull(profile.verificationRequestedAt),
		verifiedAt: toIsoStringOrNull(profile.verifiedAt),
		expiresAt: toIsoStringOrNull(profile.verificationExpiresAt),
		note: profile.verificationNote,
	};
}

export const requestHostVerificationSchema = contract(
	'RequestHostVerification',
	z.strictObject({ kind: hostVerificationKindSchema })
);

export type RequestHostVerificationDto = z.output<
	typeof requestHostVerificationSchema
>;

export const adminHostVerificationSchema = contract(
	'AdminHostVerification',
	z.object({
		organizationId: z.uuid(),
		hostName: z.string().meta({
			description:
				"The name listings show for the host; the organization's name until the host sets one",
		}),
		verifiedBy: z.uuid().nullable(),
		...hostVerificationShape,
	})
);

export type AdminHostVerificationDto = z.input<
	typeof adminHostVerificationSchema
>;

export function toAdminHostVerificationDto(
	profile: HostProfile,
	organizationName: string
): AdminHostVerificationDto {
	return {
		organizationId: profile.organizationId,
		hostName: profile.displayName ?? organizationName,
		verifiedBy: profile.verifiedBy,
		...toHostVerificationDto(profile),
	};
}

export const adminHostVerificationPageSchema = cursorPage(
	'AdminHostVerificationPage',
	adminHostVerificationSchema
);

export type AdminHostVerificationPageDto = z.input<
	typeof adminHostVerificationPageSchema
>;

export const listAdminHostVerificationsQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	status: hostVerificationStatusSchema
		.exclude(['NONE'])
		.optional()
		.meta({ description: 'Only hosts in this verification state' }),
	query: searchQuery(
		'Host name, organization name or organization ID fragment'
	),
	sort: hostVerificationSortFieldSchema
		.default(HostVerificationSortField.UPDATED_AT)
		.meta({ description: 'Field to sort by' }),
	order: sortDirectionSchema
		.default(SortDirection.ASC)
		.meta({ description: 'Direction to sort by' }),
});

export type ListAdminHostVerificationsQueryDto = z.output<
	typeof listAdminHostVerificationsQuerySchema
>;

export const decideHostVerificationSchema = contract(
	'DecideHostVerification',
	z.strictObject({
		status: hostVerificationStatusSchema.extract(['VERIFIED', 'REVOKED']),
		hostName: z.string().nonempty().meta({
			description:
				'The host name staff checked, as the list shows it; a verification is refused when the host has changed it since',
		}),
		kind: hostVerificationKindSchema.optional().meta({
			description:
				'What staff verified; defaults to what the host asked for. Ignored when revoking',
		}),
		note: requiredText(
			HOST_PROFILE_LIMITS.VERIFICATION_NOTE_MAX_LENGTH,
			'Short result of the review; never identity documents'
		),
	})
);

export type DecideHostVerificationDto = z.output<
	typeof decideHostVerificationSchema
>;
