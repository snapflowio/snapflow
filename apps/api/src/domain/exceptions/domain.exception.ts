/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BadRequestException,
	ConflictException,
	GatewayTimeoutException,
	NotFoundException,
	ServiceUnavailableException,
} from '@nestjs/common';
import {
	DOMAIN_LIMITS,
	DOMAIN_MESSAGES,
} from '@snapflow/schemas/domain/constants/domain.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import {
	DOMAIN_MESSAGES_API,
	DOMAIN_ORGANIZATION_LIMITS,
} from '../constants/domain.constants';
import { DomainErrorCode } from '../enums/domain-error-code.enum';

export const DOMAIN_ERRORS = {
	notFound: () =>
		new NotFoundException(
			apiError(DomainErrorCode.NOT_FOUND, 'Domain not found')
		),
	hostInvalid: () =>
		new BadRequestException(
			apiError(
				DomainErrorCode.HOST_INVALID,
				'The host must be a valid public DNS hostname such as app.example.com, without wildcards, a scheme or an IP address. Correct it and try again.'
			)
		),
	hostReserved: () =>
		new BadRequestException(
			apiError(
				DomainErrorCode.HOST_RESERVED,
				'This hostname belongs to Snapflow. Generate a host for this service, or use a hostname on a domain you own.'
			)
		),
	apexNotSupported: () =>
		new BadRequestException(
			apiError(
				DomainErrorCode.APEX_NOT_SUPPORTED,
				'Root domains such as example.com are not supported. Use a subdomain such as app.example.com.'
			)
		),
	generatedHostMismatch: () =>
		new BadRequestException(
			apiError(
				DomainErrorCode.GENERATED_HOST_MISMATCH,
				'Hosts on the Snapflow platform domain must be generated for this service. Use the generate button, then save the domain.'
			)
		),
	sandboxHostNotCustom: () =>
		new BadRequestException(
			apiError(
				DomainErrorCode.HOST_RESERVED,
				'A sandbox already has an address on the Snapflow platform domain. Use a hostname on a domain you own.'
			)
		),
	routeTaken: () =>
		new ConflictException(
			apiError(
				DomainErrorCode.ROUTE_TAKEN,
				'Another enabled domain already routes this host and path. Change the host or path, or disable the other domain first.'
			)
		),
	tooManyDomains: () =>
		new BadRequestException(
			apiError(
				DomainErrorCode.TOO_MANY_DOMAINS,
				`A service or sandbox can have at most ${DOMAIN_LIMITS.MAXIMUM_DOMAINS_PER_SERVICE} domains. Remove a domain you no longer use, then try again.`
			)
		),
	customHostLimit: () =>
		new ConflictException(
			apiError(
				DomainErrorCode.LIMIT_REACHED,
				`An organization can have at most ${DOMAIN_ORGANIZATION_LIMITS.customHosts} custom domains. Remove unused domains first.`
			)
		),
	unverifiedCustomHostLimit: () =>
		new ConflictException(
			apiError(
				DomainErrorCode.LIMIT_REACHED,
				`An organization can have at most ${DOMAIN_ORGANIZATION_LIMITS.unverifiedCustomHosts} custom domains awaiting ownership verification. Publish their TXT records or remove them first.`
			)
		),
	customHostsUnavailable: () =>
		new ServiceUnavailableException(
			apiError(
				DomainErrorCode.CUSTOM_HOSTS_UNAVAILABLE,
				DOMAIN_MESSAGES_API.customHostsUnavailable
			)
		),
	stripPathInvalid: () =>
		new BadRequestException(
			apiError(DomainErrorCode.PATH_INVALID, DOMAIN_MESSAGES.STRIP_PATH)
		),
	routingTimeout: (seconds: number) =>
		new GatewayTimeoutException(
			apiError(
				DomainErrorCode.ROUTING_TIMEOUT,
				`The domains of the new version did not become reachable through the edge within ${seconds} seconds. The previous version keeps serving.`
			)
		),
} as const;
