/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
	MILLISECONDS_PER_HOUR,
	MILLISECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import Cloudflare, { NotFoundError } from 'cloudflare';
import type { FallbackOriginGetResponse } from 'cloudflare/resources/custom-hostnames/fallback-origin';
import { RefreshingValue } from '../../common/utils/concurrency/refreshing-value.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import {
	CLOUDFLARE_PERMISSION,
	CLOUDFLARE_TOKEN_VARIABLE,
	cloudflareRequest,
} from '../utils/cloudflare-request.util';
import { ingressUnavailable } from '../utils/ingress-unavailable.util';

const CLOUDFLARE_REQUEST_TIMEOUT_MILLISECONDS = 15_000;
const CLOUDFLARE_MAXIMUM_RETRIES = 3;
const ZONE_CACHE_MILLISECONDS = MILLISECONDS_PER_HOUR;
const FALLBACK_ORIGIN_CACHE_MINUTES = 5;
const FALLBACK_ORIGIN_CACHE_MILLISECONDS =
	FALLBACK_ORIGIN_CACHE_MINUTES * MILLISECONDS_PER_MINUTE;
const ACTIVE_FALLBACK_ORIGIN_STATUS = 'active';
const DOMAIN_LABEL_SEPARATOR = '.';
const MINIMUM_ZONE_LABELS = 2;

export interface CloudflareZoneConnection {
	readonly client: Cloudflare;
	readonly zoneId: string;
	readonly zoneName: string;
}

@Injectable()
export class CloudflareZoneService {
	readonly client: Cloudflare | null;
	readonly originPullDomains: readonly string[];
	private readonly platformDomain: string | null;
	private readonly zones = new Map<
		string,
		RefreshingValue<CloudflareZoneConnection>
	>();
	private readonly fallbackOrigin: RefreshingValue<string>;

	constructor(config: TypedConfigService) {
		const apiToken = config.get('cloudflareIngress.apiToken');
		this.platformDomain =
			config.get('networking.platformDomain')?.toLowerCase() ?? null;
		const apiUrl = config.get('apiUrl');
		this.originPullDomains = [
			...new Set(
				[this.platformDomain, apiUrl && new URL(apiUrl).hostname]
					.filter((domain): domain is string => Boolean(domain))
					.map((domain) => domain.toLowerCase())
			),
		];
		this.client =
			apiToken && this.platformDomain
				? new Cloudflare({
						apiToken,
						maxRetries: CLOUDFLARE_MAXIMUM_RETRIES,
						timeout: CLOUDFLARE_REQUEST_TIMEOUT_MILLISECONDS,
					})
				: null;
		this.fallbackOrigin = new RefreshingValue(
			'the Cloudflare custom hostname fallback origin',
			() => this.lookUpFallbackOrigin(),
			FALLBACK_ORIGIN_CACHE_MILLISECONDS
		);
	}

	isConfigured(): boolean {
		return this.client !== null;
	}

	connection(): Promise<CloudflareZoneConnection> {
		return this.connectionFor(this.requireConfiguration().platformDomain);
	}

	connectionFor(domain: string): Promise<CloudflareZoneConnection> {
		let zone = this.zones.get(domain);
		if (!zone) {
			zone = new RefreshingValue(
				`the Cloudflare zone of ${domain}`,
				() => this.lookUpZone(domain),
				ZONE_CACHE_MILLISECONDS
			);
			this.zones.set(domain, zone);
		}
		return zone.get();
	}

	customHostnameTarget(): Promise<string> {
		return this.fallbackOrigin.get();
	}

	private async lookUpZone(domain: string): Promise<CloudflareZoneConnection> {
		const { client } = this.requireConfiguration();
		for (const name of zoneCandidates(domain)) {
			const zones = await cloudflareRequest(
				CLOUDFLARE_PERMISSION.ZONE_READ,
				`list the zones named ${name}`,
				() => client.zones.list({ name })
			);
			const zone = zones.result.find(
				(candidate) => candidate.name.toLowerCase() === name
			);
			if (zone) return { client, zoneId: zone.id, zoneName: zone.name };
		}
		throw ingressUnavailable(
			`No Cloudflare zone of ${domain} is visible to ${CLOUDFLARE_TOKEN_VARIABLE}: add the zone to the account and grant the token Zone:Read on it`
		);
	}

	private async lookUpFallbackOrigin(): Promise<string> {
		const { client, zoneId } = await this.connection();
		let fallback: FallbackOriginGetResponse;
		try {
			fallback = await cloudflareRequest(
				CLOUDFLARE_PERMISSION.SSL_READ,
				'read the custom hostname fallback origin',
				() => client.customHostnames.fallbackOrigin.get({ zone_id: zoneId })
			);
		} catch (error) {
			if (!(error instanceof NotFoundError)) throw error;
			throw missingFallbackOrigin(this.platformDomain);
		}
		if (!fallback.origin) throw missingFallbackOrigin(this.platformDomain);
		if (fallback.status !== ACTIVE_FALLBACK_ORIGIN_STATUS) {
			throw ingressUnavailable(
				`The Cloudflare for SaaS fallback origin ${fallback.origin} is ${fallback.status ?? 'unknown'}, not ${ACTIVE_FALLBACK_ORIGIN_STATUS}${fallback.errors?.length ? `: ${fallback.errors.join('; ')}` : ''}`
			);
		}
		return fallback.origin.toLowerCase();
	}

	private requireConfiguration(): {
		client: Cloudflare;
		platformDomain: string;
	} {
		if (!this.client || !this.platformDomain) {
			throw ingressUnavailable(
				`Cloudflare ingress is not configured: set ${CLOUDFLARE_TOKEN_VARIABLE} and SNAPFLOW_PLATFORM_DOMAIN`
			);
		}
		return { client: this.client, platformDomain: this.platformDomain };
	}
}

function zoneCandidates(domain: string): string[] {
	const labels = domain.replace(/\.$/, '').split(DOMAIN_LABEL_SEPARATOR);
	const candidates: string[] = [];
	for (
		let start = 0;
		labels.length - start >= MINIMUM_ZONE_LABELS;
		start += 1
	) {
		candidates.push(labels.slice(start).join(DOMAIN_LABEL_SEPARATOR));
	}
	return candidates;
}

function missingFallbackOrigin(
	platformDomain: string | null
): ServiceUnavailableException {
	return ingressUnavailable(
		`The Cloudflare zone of ${platformDomain} has no custom hostname fallback origin: set one under SSL/TLS > Custom Hostnames (Cloudflare for SaaS)`
	);
}
