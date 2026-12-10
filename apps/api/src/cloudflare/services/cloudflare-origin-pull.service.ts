/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { X509Certificate } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { requiredVaultRequest } from '../../common/utils/vault-client.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import {
	ORIGIN_PULL_CERTIFICATE_AUTHORITY,
	ORIGIN_PULL_CERTIFICATE_STATUS,
	ORIGIN_PULL_RECONCILER,
} from '../constants/origin-pull.constants';
import {
	CLOUDFLARE_PERMISSION,
	cloudflareRequest,
} from '../utils/cloudflare-request.util';
import {
	isUsableOriginPullCertificate,
	type OriginPullCertificate,
	originPullCertificateExpiresAt,
} from '../utils/origin-pull-certificate.util';
import {
	type CloudflareZoneConnection,
	CloudflareZoneService,
} from './cloudflare-zone.service';

const issuedCertificateSchema = z.object({
	data: z.object({
		certificate: z.string().min(1),
		private_key: z.string().min(1),
	}),
});

type IssuedCertificate = Readonly<{ certificate: string; privateKey: string }>;

@Injectable()
export class CloudflareOriginPullService {
	private readonly logger = new Logger(CloudflareOriginPullService.name);

	constructor(
		private readonly zone: CloudflareZoneService,
		private readonly locks: RedisLockProvider,
		private readonly config: TypedConfigService
	) {}

	async reconcile(): Promise<void> {
		if (!this.zone.isConfigured()) return;
		await this.locks.runExclusive(
			ORIGIN_PULL_RECONCILER.lockKey,
			ORIGIN_PULL_RECONCILER.lockTtlSeconds,
			() => this.reconcileZones()
		);
	}

	private async reconcileZones(): Promise<void> {
		const failures: Error[] = [];
		const reconciled = new Set<string>();
		for (const domain of this.zone.originPullDomains) {
			scopedAbortSignal()?.throwIfAborted();
			try {
				const zone = await this.zone.connectionFor(domain);
				if (reconciled.has(zone.zoneId)) continue;
				reconciled.add(zone.zoneId);
				await this.reconcileZone(zone);
			} catch (error) {
				scopedAbortSignal()?.throwIfAborted();
				const message = `Could not reconcile authenticated origin pulls for ${domain}: ${errorMessage(error)}`;
				this.logger.error(message);
				failures.push(new Error(message, { cause: error }));
			}
		}
		if (failures.length > 0) {
			throw new AggregateError(
				failures,
				`Authenticated origin pull reconciliation failed for ${failures.length} of ${this.zone.originPullDomains.length} domains`
			);
		}
	}

	private async reconcileZone(zone: CloudflareZoneConnection): Promise<void> {
		const certificates = await this.list(zone);
		const renewBy = new Date(
			Date.now() + ORIGIN_PULL_RECONCILER.renewBeforeMilliseconds
		);
		const current =
			newest(
				certificates.filter((certificate) =>
					isUsableOriginPullCertificate(certificate, renewBy)
				)
			) ?? (await this.upload(zone));
		await this.enable(zone);
		if (current.status !== ORIGIN_PULL_CERTIFICATE_STATUS.ACTIVE) return;
		await this.removeSuperseded(zone, certificates, current);
	}

	private async list({
		client,
		zoneId,
		zoneName,
	}: CloudflareZoneConnection): Promise<OriginPullCertificate[]> {
		return cloudflareRequest(
			CLOUDFLARE_PERMISSION.SSL_EDIT,
			`list the authenticated origin pull certificates of ${zoneName}`,
			async (signal) => {
				const certificates: OriginPullCertificate[] = [];
				for await (const certificate of client.originTLSClientAuth.zoneCertificates.list(
					{ zone_id: zoneId },
					{ signal }
				)) {
					certificates.push(certificate);
				}
				return certificates;
			},
			zoneName
		);
	}

	private async upload({
		client,
		zoneId,
		zoneName,
	}: CloudflareZoneConnection): Promise<OriginPullCertificate> {
		const issued = await this.issue();
		const uploaded = await cloudflareRequest(
			CLOUDFLARE_PERMISSION.SSL_EDIT,
			`upload an authenticated origin pull certificate to ${zoneName}`,
			(signal) =>
				client.originTLSClientAuth.zoneCertificates.create(
					{
						zone_id: zoneId,
						certificate: issued.certificate,
						private_key: issued.privateKey,
					},
					{ signal }
				),
			zoneName
		);
		this.logger.log(
			`Uploaded Cloudflare origin pull certificate ${uploaded.id ?? 'unknown'} to ${zoneName}, expiring ${uploaded.expires_on ?? 'unknown'}`
		);
		return uploaded;
	}

	private async issue(): Promise<IssuedCertificate> {
		const path = [
			encodeURIComponent(ORIGIN_PULL_CERTIFICATE_AUTHORITY.MOUNT),
			'issue',
			encodeURIComponent(ORIGIN_PULL_CERTIFICATE_AUTHORITY.ROLE),
		].join('/');
		const response = await requiredVaultRequest(
			{ address: this.config.get('vault').proxyUrl },
			path,
			issuedCertificateSchema,
			{
				body: {
					common_name: ORIGIN_PULL_CERTIFICATE_AUTHORITY.COMMON_NAME,
					ttl: ORIGIN_PULL_CERTIFICATE_AUTHORITY.TTL,
					format: ORIGIN_PULL_CERTIFICATE_AUTHORITY.FORMAT,
					private_key_format:
						ORIGIN_PULL_CERTIFICATE_AUTHORITY.PRIVATE_KEY_FORMAT,
				},
			}
		);
		const certificate = response.data.certificate.trim();
		const parsed = new X509Certificate(certificate);
		if (
			Date.parse(parsed.validTo) <=
			Date.now() + ORIGIN_PULL_RECONCILER.renewBeforeMilliseconds
		) {
			throw new Error(
				`OpenBao issued an origin pull certificate that expires ${parsed.validTo}, inside the renewal window`
			);
		}
		return { certificate, privateKey: response.data.private_key.trim() };
	}

	private async enable({
		client,
		zoneId,
		zoneName,
	}: CloudflareZoneConnection): Promise<void> {
		const settings = await cloudflareRequest(
			CLOUDFLARE_PERMISSION.SSL_EDIT,
			`read the authenticated origin pull setting of ${zoneName}`,
			(signal) =>
				client.originTLSClientAuth.settings.get(
					{ zone_id: zoneId },
					{ signal }
				),
			zoneName
		);
		if (settings.enabled) return;
		await cloudflareRequest(
			CLOUDFLARE_PERMISSION.SSL_EDIT,
			`enable authenticated origin pulls on ${zoneName}`,
			(signal) =>
				client.originTLSClientAuth.settings.update(
					{
						zone_id: zoneId,
						enabled: true,
					},
					{ signal }
				),
			zoneName
		);
		this.logger.log(`Enabled authenticated origin pulls on ${zoneName}`);
	}

	private async removeSuperseded(
		{ client, zoneId, zoneName }: CloudflareZoneConnection,
		certificates: readonly OriginPullCertificate[],
		current: OriginPullCertificate
	): Promise<void> {
		for (const certificate of certificates) {
			if (
				!certificate.id ||
				certificate.id === current.id ||
				certificate.status ===
					ORIGIN_PULL_CERTIFICATE_STATUS.PENDING_DELETION ||
				certificate.status === ORIGIN_PULL_CERTIFICATE_STATUS.DELETED
			) {
				continue;
			}
			const certificateId = certificate.id;
			await cloudflareRequest(
				CLOUDFLARE_PERMISSION.SSL_EDIT,
				`delete a superseded authenticated origin pull certificate of ${zoneName}`,
				(signal) =>
					client.originTLSClientAuth.zoneCertificates.delete(
						certificateId,
						{ zone_id: zoneId },
						{ signal }
					),
				zoneName
			);
			this.logger.log(
				`Deleted superseded Cloudflare origin pull certificate ${certificateId} of ${zoneName}`
			);
		}
	}
}

function newest(
	certificates: readonly OriginPullCertificate[]
): OriginPullCertificate | undefined {
	return [...certificates].sort(
		(left, right) =>
			originPullCertificateExpiresAt(right) -
			originPullCertificateExpiresAt(left)
	)[0];
}
