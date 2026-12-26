/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	DOMAIN_DEFAULTS,
	DOMAIN_LIMITS,
	DOMAIN_MESSAGES,
} from '@snapflow/schemas/domain/constants/domain.constants';
import {
	DomainCertificateType,
	domainCertificateTypeSchema,
} from '@snapflow/schemas/domain/enums/domain-certificate-type.enum';
import { domainOwnerKindSchema } from '@snapflow/schemas/domain/enums/domain-owner-kind.enum';
import { domainVerificationStateSchema } from '@snapflow/schemas/domain/enums/domain-verification-state.enum';
import {
	domainHostField,
	domainRoutePathField,
} from '@snapflow/schemas/domain/fields/domain-route.field';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import {
	nullableTimestamp,
	TIMESTAMP_EXAMPLE,
} from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import type { DomainVerificationRecord } from '../../networking/types/networking.types';
import { serviceSummarySchema } from '../../service/dto/service-summary.dto';
import type { Domain } from '../entities/domain.entity';
import { ownershipRecord } from '../utils/domain-host.util';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

const ROOT_PATH = '/';

const host = domainHostField.meta({
	description:
		'Hostname the service answers on; generate one on the platform domain or use a subdomain of a domain you own',
	example: 'app.example.com',
});

export function routePath(description: string) {
	return domainRoutePathField.meta({ description });
}

const path = routePath(
	'Path prefix the domain routes; requests outside it do not reach the service'
);

const internalPath = routePath(
	'Path prefix added in front of the request path before it reaches the service'
);

const port = z
	.int()
	.min(DOMAIN_LIMITS.MINIMUM_PORT, DOMAIN_MESSAGES.PORT_MINIMUM)
	.max(DOMAIN_LIMITS.MAXIMUM_PORT, DOMAIN_MESSAGES.PORT_MAXIMUM)
	.meta({ description: 'Container port the domain routes to', example: 3000 });

const stripPath = z.boolean().meta({
	description: 'Remove the path prefix before the request reaches the service',
});

const https = z.boolean().meta({
	description:
		'Redirect plain HTTP to HTTPS; always on for hosts outside the platform domain',
});

const noIndex = z.boolean().meta({
	description:
		'Ask search engines not to list the domain, with an X-Robots-Tag: noindex header on every response',
});

const serviceName = z.string().meta({
	description: 'Compose service the domain routes to; null for applications',
});

interface PathRules {
	path?: string;
	stripPath?: boolean;
}

export function stripPathInvalid(rules: PathRules): boolean {
	return Boolean(rules.stripPath) && (!rules.path || rules.path === ROOT_PATH);
}

function refinePathRules(rules: PathRules, context: z.RefinementCtx): void {
	if (stripPathInvalid(rules)) {
		context.addIssue({
			code: 'custom',
			path: ['stripPath'],
			message: DOMAIN_MESSAGES.STRIP_PATH,
		});
	}
}

const verificationRecordSchema = contract(
	'DomainVerificationRecord',
	z.object({
		type: z.enum(['CNAME', 'TXT']),
		name: z.string(),
		value: z.string(),
	})
);

export const domainSchema = contract(
	'Domain',
	z.object({
		id: z.string(),
		ownerKind: domainOwnerKindSchema,
		serviceId: z.string().nullable(),
		previewDeploymentId: z.string().nullable(),
		sandboxId: z.string().nullable(),
		host: z.string(),
		path: z.string(),
		internalPath: z.string(),
		stripPath: z.boolean(),
		port: z.int(),
		https: z.boolean(),
		noIndex: z.boolean(),
		enabled: z.boolean(),
		certificateType: domainCertificateTypeSchema,
		serviceName: z.string().nullable(),
		verificationState: domainVerificationStateSchema,
		verificationRecords: z.array(verificationRecordSchema).meta({
			description:
				'DNS records to publish: the ownership TXT record, the CNAME to Snapflow and the certificate validation records',
		}),
		providerHostnameStatus: z.string().nullable(),
		certificateStatus: z.string().nullable(),
		lastError: z.string().nullable(),
		activatedAt: nullableTimestamp,
		createdAt: timestamp,
		updatedAt: timestamp,
	})
);

export type DomainDto = z.input<typeof domainSchema>;

export const domainListItemSchema = contract(
	'DomainListItem',
	domainSchema.extend({ service: serviceSummarySchema })
);

export const domainPageSchema = cursorPage('DomainPage', domainListItemSchema);

export type DomainPageDto = z.input<typeof domainPageSchema>;

export const createDomainSchema = contract(
	'CreateDomain',
	z
		.strictObject({
			host,
			path: path
				.default(DOMAIN_DEFAULTS.PATH)
				.meta({ default: DOMAIN_DEFAULTS.PATH }),
			internalPath: internalPath
				.default(DOMAIN_DEFAULTS.INTERNAL_PATH)
				.meta({ default: DOMAIN_DEFAULTS.INTERNAL_PATH }),
			stripPath: stripPath
				.default(DOMAIN_DEFAULTS.STRIP_PATH)
				.meta({ default: DOMAIN_DEFAULTS.STRIP_PATH }),
			port: port
				.default(DOMAIN_DEFAULTS.PORT)
				.meta({ default: DOMAIN_DEFAULTS.PORT }),
			https: https
				.default(DOMAIN_DEFAULTS.HTTPS)
				.meta({ default: DOMAIN_DEFAULTS.HTTPS }),
			noIndex: noIndex
				.default(DOMAIN_DEFAULTS.NO_INDEX)
				.meta({ default: DOMAIN_DEFAULTS.NO_INDEX }),
			serviceName: serviceName.optional(),
		})
		.superRefine(refinePathRules)
);

export type CreateDomainDto = z.output<typeof createDomainSchema>;

export const updateDomainSchema = contract(
	'UpdateDomain',
	z.strictObject({
		host: host.optional(),
		path: path.optional(),
		internalPath: internalPath.optional(),
		stripPath: stripPath.optional(),
		port: port.optional(),
		https: https.optional(),
		noIndex: noIndex.optional(),
		enabled: z.boolean().optional().meta({
			description: 'Route the domain; a disabled domain keeps its settings',
		}),
		serviceName: serviceName.nullable().optional(),
	})
);

export type UpdateDomainDto = z.output<typeof updateDomainSchema>;

export const generatedDomainSchema = contract(
	'GeneratedDomain',
	z.object({
		host: z.string().meta({
			description:
				'A free host on the platform domain for this service; save it as a domain to use it',
			example: 'my-app-1a2b3c.snapflow.run',
		}),
	})
);

export type GeneratedDomainDto = z.input<typeof generatedDomainSchema>;

export const domainValidationSchema = contract(
	'DomainValidation',
	z.object({
		isValid: z.boolean(),
		error: z.string().nullable(),
		domain: domainSchema,
	})
);

export type DomainValidationDto = z.input<typeof domainValidationSchema>;

function verificationRecords(
	domain: Domain,
	cnameTarget: string | null
): DomainVerificationRecord[] {
	if (domain.certificateType === DomainCertificateType.PLATFORM) return [];
	return [
		...(domain.ownershipVerifiedAt === null ? [ownershipRecord(domain)] : []),
		...(cnameTarget
			? [{ type: 'CNAME' as const, name: domain.host, value: cnameTarget }]
			: []),
		...domain.verificationRecords,
	];
}

export function toDomainDto(
	domain: Domain,
	cnameTarget: string | null
): DomainDto {
	return {
		id: domain.id,
		ownerKind: domain.ownerKind,
		serviceId: domain.serviceId,
		previewDeploymentId: domain.previewDeploymentId,
		sandboxId: domain.sandboxId,
		host: domain.host,
		path: domain.path,
		internalPath: domain.internalPath,
		stripPath: domain.stripPath,
		port: domain.port,
		https: domain.https,
		noIndex: domain.noIndex,
		enabled: domain.enabled,
		certificateType: domain.certificateType,
		serviceName: domain.serviceName,
		verificationState: domain.verificationState,
		verificationRecords: verificationRecords(domain, cnameTarget),
		providerHostnameStatus: domain.providerHostnameStatus,
		certificateStatus: domain.certificateStatus,
		lastError: domain.lastError,
		activatedAt: toIsoStringOrNull(domain.activatedAt),
		createdAt: domain.createdAt.toISOString(),
		updatedAt: domain.updatedAt.toISOString(),
	};
}
