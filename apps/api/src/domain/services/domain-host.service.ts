/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { DomainCertificateType } from '@snapflow/schemas/domain/enums/domain-certificate-type.enum';
import { DomainVerificationState } from '@snapflow/schemas/domain/enums/domain-verification-state.enum';
import { CloudflareZoneService } from '../../cloudflare/services/cloudflare-zone.service';
import { errorMessage } from '../../common/utils/error/error.util';
import { registrableDomain } from '../../common/utils/registrable-domain.util';
import { sha256Hex } from '../../common/utils/sha256.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { ORIGIN_HOSTNAME_PREFIX } from '../../networking/constants/networking.constants';
import type { Service } from '../../service/entities/service.entity';
import { DOMAIN_ORIGIN_HOSTNAME } from '../constants/domain.constants';
import type { Domain } from '../entities/domain.entity';
import { DOMAIN_ERRORS } from '../exceptions/domain.exception';
import { findHostClaim } from '../queries/domain-host-claim.query';
import {
	assertCustomHost,
	generateHost,
	isGeneratedHostOf,
	isUnderDomain,
	normalizeHost,
} from '../utils/domain-host.util';

export type DomainHostFields = Pick<
	Domain,
	| 'host'
	| 'certificateType'
	| 'https'
	| 'verificationState'
	| 'verificationStartedAt'
	| 'ownershipToken'
	| 'ownershipVerifiedAt'
	| 'originHostname'
	| 'providerId'
	| 'providerHostnameStatus'
	| 'certificateStatus'
	| 'verificationRecords'
	| 'activatedAt'
	| 'lastSynchronizedAt'
	| 'lastError'
>;

export interface DomainHostOwner {
	organizationId: string;
	appName: string | null;
}

@Injectable()
export class DomainHostService {
	private readonly logger = new Logger(DomainHostService.name);
	private readonly platformDomain: string;
	private readonly reservedDomains: string[];

	constructor(
		private readonly zone: CloudflareZoneService,
		config: TypedConfigService
	) {
		this.platformDomain = config
			.getOrThrow('networking.platformDomain')
			.toLowerCase();
		const snapflowSites = [
			config.get('apiUrl'),
			config.get('websiteUrl'),
			config.get('adminUrl'),
		].flatMap((url) => {
			const site = url ? registrableDomain(new URL(url).hostname) : null;
			return site ? [site] : [];
		});
		this.reservedDomains = [
			...new Set([...snapflowSites, this.platformDomain]),
		];
	}

	generate(service: Pick<Service, 'appName'>): string {
		return generateHost(service.appName, this.platformDomain);
	}

	async fields(
		manager: EntityManager,
		{ organizationId, appName }: DomainHostOwner,
		input: string,
		https: boolean,
		now: Date
	): Promise<DomainHostFields> {
		const host = normalizeHost(input);
		if (isUnderDomain(host, this.platformDomain)) {
			if (appName === null) throw DOMAIN_ERRORS.sandboxHostNotCustom();
			if (!isGeneratedHostOf(host, appName, this.platformDomain)) {
				throw DOMAIN_ERRORS.generatedHostMismatch();
			}
			return {
				...this.unverified(host, now),
				certificateType: DomainCertificateType.PLATFORM,
				https,
				verificationState: DomainVerificationState.ACTIVE,
				ownershipToken: null,
				originHostname: null,
				activatedAt: now,
			};
		}
		if (!this.zone.isConfigured()) throw DOMAIN_ERRORS.customHostsUnavailable();
		assertCustomHost(host, this.reservedDomains);
		const claim = await findHostClaim(manager, { organizationId, host });
		const ownershipVerifiedAt = claim?.ownershipVerifiedAt ?? null;
		return {
			...this.unverified(host, now),
			certificateType: DomainCertificateType.CUSTOM_HOSTNAME,
			https: true,
			verificationState: ownershipVerifiedAt
				? DomainVerificationState.VALIDATING
				: DomainVerificationState.PENDING,
			ownershipToken: claim?.ownershipToken ?? randomUUID(),
			ownershipVerifiedAt,
			originHostname: this.originHostname(organizationId, host),
			activatedAt: null,
		};
	}

	private originHostname(organizationId: string, host: string): string {
		const label = sha256Hex(
			`${organizationId}${DOMAIN_ORIGIN_HOSTNAME.separator}${host}`
		).slice(0, DOMAIN_ORIGIN_HOSTNAME.hexLength);
		return `${ORIGIN_HOSTNAME_PREFIX}${label}.${this.platformDomain}`;
	}

	async cnameTarget(): Promise<string | null> {
		if (!this.zone.isConfigured()) return null;
		try {
			return await this.zone.customHostnameTarget();
		} catch (error) {
			this.logger.warn(
				`Listing domains without their CNAME target: ${errorMessage(error)}`
			);
			return null;
		}
	}

	private unverified(
		host: string,
		verificationStartedAt: Date
	): Pick<
		DomainHostFields,
		| 'host'
		| 'verificationStartedAt'
		| 'ownershipVerifiedAt'
		| 'providerId'
		| 'providerHostnameStatus'
		| 'certificateStatus'
		| 'verificationRecords'
		| 'lastSynchronizedAt'
		| 'lastError'
	> {
		return {
			host,
			verificationStartedAt,
			ownershipVerifiedAt: null,
			providerId: null,
			providerHostnameStatus: null,
			certificateStatus: null,
			verificationRecords: [],
			lastSynchronizedAt: null,
			lastError: null,
		};
	}
}
