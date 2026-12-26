/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateDomain,
	type Domain,
	DomainCertificateType,
	DomainVerificationState,
} from '@snapflow/api-client';
import {
	DOMAIN_DEFAULTS,
	DOMAIN_LIMITS,
	DOMAIN_MESSAGES,
} from '@snapflow/schemas/domain/constants/domain.constants';
import {
	domainHostField,
	domainRoutePathField,
} from '@snapflow/schemas/domain/fields/domain-route.field';
import * as z from 'zod';
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';
import {
	composeServiceNameField,
	composeServiceNameValue,
} from '#lib/features/services/lib/forms/compose-service-name.ts';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { wholeNumberText } from '#lib/utils/format.ts';

export const FREE_DOMAIN_FIELD = {
	label: 'Add a free domain',
	description:
		'A public address on the Snapflow domain. You can change or remove it under Domains.',
} as const;

const SECURE_SCHEME = 'https://';
const PLAIN_SCHEME = 'http://';

export const routePathField = z
	.string()
	.trim()
	.transform((path) => path || DOMAIN_DEFAULTS.PATH)
	.pipe(domainRoutePathField);

export const containerPortField = wholeNumberText({
	minimum: DOMAIN_LIMITS.MINIMUM_PORT,
	maximum: DOMAIN_LIMITS.MAXIMUM_PORT,
	message: `Enter a port between ${DOMAIN_LIMITS.MINIMUM_PORT} and ${DOMAIN_LIMITS.MAXIMUM_PORT}`,
});

export const domainFormSchema = z
	.object({
		serviceName: composeServiceNameField,
		host: domainHostField,
		path: routePathField,
		internalPath: routePathField,
		stripPath: z.boolean(),
		port: containerPortField,
		https: z.boolean(),
		noIndex: z.boolean(),
	})
	.refine(
		({ stripPath, path }) => !stripPath || path !== DOMAIN_DEFAULTS.PATH,
		{ path: ['stripPath'], message: DOMAIN_MESSAGES.STRIP_PATH }
	);

export type DomainFormValues = z.output<typeof domainFormSchema>;

export function domainFormValues(
	owner: Pick<ServiceDetail, 'isCompose'>,
	domain: Domain | null,
	host: string
): DomainFormValues {
	return {
		serviceName: composeServiceNameValue(owner, domain?.serviceName),
		host: domain?.host ?? host,
		path: domain?.path ?? DOMAIN_DEFAULTS.PATH,
		internalPath: domain?.internalPath ?? DOMAIN_DEFAULTS.INTERNAL_PATH,
		stripPath: domain?.stripPath ?? DOMAIN_DEFAULTS.STRIP_PATH,
		port: String(domain?.port ?? DOMAIN_DEFAULTS.PORT),
		https: domain?.https ?? DOMAIN_DEFAULTS.HTTPS,
		noIndex: domain?.noIndex ?? DOMAIN_DEFAULTS.NO_INDEX,
	};
}

export function domainBody(value: DomainFormValues): CreateDomain {
	return {
		serviceName: value.serviceName ?? undefined,
		host: value.host,
		path: value.path.trim() || DOMAIN_DEFAULTS.PATH,
		internalPath: value.internalPath.trim() || DOMAIN_DEFAULTS.INTERNAL_PATH,
		stripPath: value.stripPath,
		port: Number(value.port),
		https: value.https,
		noIndex: value.noIndex,
	};
}

export function domainUrl({
	https,
	host,
	path,
}: Pick<Domain, 'https' | 'host' | 'path'>): string {
	return `${https ? SECURE_SCHEME : PLAIN_SCHEME}${host}${path === DOMAIN_DEFAULTS.PATH ? '' : path}`;
}

export function needsDns({
	certificateType,
}: Pick<Domain, 'certificateType'>): boolean {
	return certificateType === DomainCertificateType.CustomHostname;
}

export const DOMAIN_STATE: Readonly<
	Record<DomainVerificationState, { label: string; variant: BadgeVariant }>
> = {
	[DomainVerificationState.Pending]: {
		label: 'Waiting for DNS',
		variant: 'warning',
	},
	[DomainVerificationState.Validating]: {
		label: 'Validating',
		variant: 'warning',
	},
	[DomainVerificationState.Active]: { label: 'Active', variant: 'success' },
	[DomainVerificationState.Failed]: { label: 'Failed', variant: 'error' },
};
