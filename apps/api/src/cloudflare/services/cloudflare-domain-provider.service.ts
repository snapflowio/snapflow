/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ConflictException, Injectable } from '@nestjs/common';
import {
	MILLISECONDS_PER_HOUR,
	MILLISECONDS_PER_MINUTE,
	MILLISECONDS_PER_SECOND,
} from '@snapflow/schemas/common/constants/time.constants';
import { NotFoundError } from 'cloudflare';
import type {
	CustomHostnameCreateResponse,
	CustomHostnameEditResponse,
	CustomHostnameGetResponse,
	CustomHostnameListResponse,
} from 'cloudflare/resources/custom-hostnames/custom-hostnames';
import type { RecordResponse } from 'cloudflare/resources/dns/records';
import type { ZoneCertificateListResponse } from 'cloudflare/resources/origin-tls-client-auth/zone-certificates';
import { apiError } from '../../common/utils/error/api-error.util';
import type {
	DomainVerificationRecord,
	ManagedCustomHostname,
} from '../../networking/types/networking.types';
import { CloudflareErrorCode } from '../enums/cloudflare-error-code.enum';
import {
	CLOUDFLARE_PERMISSION,
	cloudflareRequest,
} from '../utils/cloudflare-request.util';
import { ingressUnavailable } from '../utils/ingress-unavailable.util';
import { isServingOriginPullCertificate } from '../utils/origin-pull-certificate.util';
import { RefreshingValue } from '../utils/refreshing-value.util';
import {
	type CloudflareZoneConnection,
	CloudflareZoneService,
} from './cloudflare-zone.service';

const CLOUDFLARE_PAGE_SIZE = 50;
const MANAGED_DNS_COMMENT = 'snapflow-managed-edge-ingress';
const AUTOMATIC_DNS_TTL = 1;
const PROXY_CIDR_CACHE_MILLISECONDS = MILLISECONDS_PER_HOUR;
const INGRESS_SECURITY_CACHE_MINUTES = 5;
const INGRESS_SECURITY_CACHE_MILLISECONDS =
	INGRESS_SECURITY_CACHE_MINUTES * MILLISECONDS_PER_MINUTE;
const INGRESS_SECURITY_RETRY_SECONDS = 30;
const INGRESS_SECURITY_RETRY_MILLISECONDS =
	INGRESS_SECURITY_RETRY_SECONDS * MILLISECONDS_PER_SECOND;

type CloudflareCustomHostname =
	| CustomHostnameCreateResponse
	| CustomHostnameEditResponse
	| CustomHostnameGetResponse
	| CustomHostnameListResponse;

@Injectable()
export class CloudflareDomainProvider {
	private readonly proxyCidrs = new RefreshingValue(
		'the Cloudflare trusted proxy networks',
		() => this.loadTrustedProxyCidrs(),
		PROXY_CIDR_CACHE_MILLISECONDS
	);
	private ingressSecurityExpiresAt = 0;
	private ingressSecurityFailure: { error: unknown; retryAt: number } | null =
		null;
	private ingressSecurityRefresh: Promise<void> | null = null;

	constructor(private readonly zone: CloudflareZoneService) {}

	isConfigured(): boolean {
		return this.zone.isConfigured();
	}

	trustedProxyCidrs(fallback: readonly string[]): string[] {
		if (!this.zone.isConfigured()) return [...fallback];
		return [...(this.proxyCidrs.peek() ?? fallback)];
	}

	async ensureManagedCname(
		name: string,
		target: string,
		proxied: boolean
	): Promise<void> {
		await this.assertIngressSecurityReady();
		const connection = await this.zone.connection();
		const existing = await this.findRecord(connection, name);
		if (
			existing &&
			(existing.type !== 'CNAME' || existing.comment !== MANAGED_DNS_COMMENT)
		) {
			throw new ConflictException(
				apiError(
					CloudflareErrorCode.DNS_RECORD_CONFLICT,
					`Hostname ${name} already has a DNS record that Snapflow does not manage. Choose another hostname, or contact support@snapflow.io.`
				)
			);
		}
		const { client, zoneId, zoneName } = connection;
		const input = {
			zone_id: zoneId,
			type: 'CNAME' as const,
			name,
			content: target,
			ttl: AUTOMATIC_DNS_TTL,
			proxied,
			comment: MANAGED_DNS_COMMENT,
		};
		if (existing) {
			if (
				existing.content === target &&
				existing.proxied === proxied &&
				existing.ttl === AUTOMATIC_DNS_TTL
			)
				return;
			await cloudflareRequest(
				CLOUDFLARE_PERMISSION.DNS_EDIT,
				`update the DNS record for ${name}`,
				(signal) => client.dns.records.update(existing.id, input, { signal }),
				zoneName
			);
			return;
		}
		await cloudflareRequest(
			CLOUDFLARE_PERMISSION.DNS_EDIT,
			`create the DNS record for ${name}`,
			(signal) => client.dns.records.create(input, { signal }),
			zoneName
		);
	}

	async removeManagedCname(name: string): Promise<void> {
		const connection = await this.zone.connection();
		const existing = await this.findRecord(connection, name);
		if (existing?.type !== 'CNAME') return;
		if (existing.comment !== MANAGED_DNS_COMMENT) {
			throw new ConflictException(
				apiError(
					CloudflareErrorCode.DNS_RECORD_CONFLICT,
					`The DNS record for ${name} was changed outside Snapflow. Choose another hostname, or contact support@snapflow.io.`
				)
			);
		}
		const { client, zoneId, zoneName } = connection;
		try {
			await cloudflareRequest(
				CLOUDFLARE_PERMISSION.DNS_EDIT,
				`delete the DNS record for ${name}`,
				(signal) =>
					client.dns.records.delete(
						existing.id,
						{ zone_id: zoneId },
						{ signal }
					),
				zoneName
			);
		} catch (error) {
			if (!(error instanceof NotFoundError)) throw error;
		}
	}

	async ensure(
		hostname: string,
		originHostname: string,
		domainId: string,
		exposureId: string
	): Promise<ManagedCustomHostname> {
		await this.assertIngressSecurityReady();
		const connection = await this.zone.connection();
		const { client, zoneId, zoneName } = connection;
		const metadata = {
			snapflow_domain_id: domainId,
			snapflow_exposure_id: exposureId,
		};
		const existing = await this.find(connection, hostname);
		if (existing && !this.isOwned(existing, metadata)) {
			throw new ConflictException(
				apiError(
					CloudflareErrorCode.CUSTOM_HOSTNAME_CONFLICT,
					'This hostname is already registered elsewhere. Remove it from the other account or service, then try again.'
				)
			);
		}
		const created =
			existing ??
			(await cloudflareRequest(
				CLOUDFLARE_PERMISSION.SSL_EDIT,
				`create the custom hostname ${hostname}`,
				(signal) =>
					client.customHostnames.create(
						{
							zone_id: zoneId,
							hostname,
							custom_metadata: metadata,
							ssl: {
								type: 'dv',
								method: 'txt',
								bundle_method: 'ubiquitous',
								settings: {
									min_tls_version: '1.2',
									tls_1_3: 'on',
									http2: 'on',
								},
							},
						},
						{ signal }
					),
				zoneName
			));
		if (
			normalizeDnsName(created.custom_origin_server ?? '') !==
			normalizeDnsName(originHostname)
		) {
			const updated = await cloudflareRequest(
				CLOUDFLARE_PERMISSION.SSL_EDIT,
				`update the custom hostname ${hostname}`,
				(signal) =>
					client.customHostnames.edit(
						created.id,
						{
							zone_id: zoneId,
							custom_metadata: metadata,
							custom_origin_server: originHostname,
						},
						{ signal }
					),
				zoneName
			);
			return managedHostname(updated);
		}
		return managedHostname(created);
	}

	async remove(
		providerId: string | null,
		hostname: string,
		domainId: string,
		exposureId: string
	): Promise<void> {
		const connection = await this.zone.connection();
		const { client, zoneId, zoneName } = connection;
		let existing: CloudflareCustomHostname | null = null;
		if (providerId) {
			try {
				existing = await cloudflareRequest(
					CLOUDFLARE_PERMISSION.SSL_EDIT,
					`read the custom hostname ${hostname}`,
					(signal) =>
						client.customHostnames.get(
							providerId,
							{ zone_id: zoneId },
							{ signal }
						),
					zoneName
				);
			} catch (error) {
				if (!(error instanceof NotFoundError)) throw error;
			}
		}
		existing ??= await this.find(connection, hostname);
		if (!existing) return;
		if (
			!this.isOwned(existing, {
				snapflow_domain_id: domainId,
				snapflow_exposure_id: exposureId,
			})
		) {
			throw new ConflictException(
				apiError(
					CloudflareErrorCode.CUSTOM_HOSTNAME_CONFLICT,
					'This hostname was registered elsewhere in the meantime. Remove it from the other account or service, then try again.'
				)
			);
		}
		const { id } = existing;
		try {
			await cloudflareRequest(
				CLOUDFLARE_PERMISSION.SSL_EDIT,
				`delete the custom hostname ${hostname}`,
				(signal) =>
					client.customHostnames.delete(id, { zone_id: zoneId }, { signal }),
				zoneName
			);
		} catch (error) {
			if (!(error instanceof NotFoundError)) throw error;
		}
	}

	private find(
		{ client, zoneId, zoneName }: CloudflareZoneConnection,
		hostname: string
	): Promise<CustomHostnameListResponse | null> {
		return cloudflareRequest(
			CLOUDFLARE_PERMISSION.SSL_EDIT,
			`list the custom hostnames named ${hostname}`,
			async (signal) => {
				for await (const candidate of client.customHostnames.list(
					{
						zone_id: zoneId,
						hostname: { exact: hostname },
						per_page: CLOUDFLARE_PAGE_SIZE,
					},
					{ signal }
				)) {
					if (
						normalizeDnsName(candidate.hostname) === normalizeDnsName(hostname)
					) {
						return candidate;
					}
				}
				return null;
			},
			zoneName
		);
	}

	private findRecord(
		{ client, zoneId, zoneName }: CloudflareZoneConnection,
		name: string
	): Promise<RecordResponse | null> {
		return cloudflareRequest(
			CLOUDFLARE_PERMISSION.DNS_EDIT,
			`list the DNS records named ${name}`,
			async (signal) => {
				for await (const record of client.dns.records.list(
					{
						zone_id: zoneId,
						name: { exact: name },
						per_page: CLOUDFLARE_PAGE_SIZE,
					},
					{ signal }
				)) {
					if (normalizeDnsName(record.name) === normalizeDnsName(name))
						return record;
				}
				return null;
			},
			zoneName
		);
	}

	private async loadTrustedProxyCidrs(): Promise<string[]> {
		const { client } = this.zone;
		if (!client) {
			throw ingressUnavailable('Cloudflare ingress is not configured');
		}
		const response = await client.ips.list();
		const values = [
			...(response.ipv4_cidrs ?? []),
			...(response.ipv6_cidrs ?? []),
		]
			.map((value) => value.trim())
			.filter(Boolean);
		const uniqueValues = [...new Set(values)].sort();
		if (uniqueValues.length === 0) {
			throw new Error('Cloudflare returned no trusted proxy networks');
		}
		return uniqueValues;
	}

	private async assertIngressSecurityReady(): Promise<void> {
		if (Date.now() < this.ingressSecurityExpiresAt) return;
		const failure = this.ingressSecurityFailure;
		if (failure && Date.now() < failure.retryAt) throw failure.error;
		this.ingressSecurityRefresh ??= this.refreshIngressSecurity()
			.then(
				() => {
					this.ingressSecurityFailure = null;
				},
				(error: unknown) => {
					this.ingressSecurityFailure = {
						error,
						retryAt: Date.now() + INGRESS_SECURITY_RETRY_MILLISECONDS,
					};
					throw error;
				}
			)
			.finally(() => {
				this.ingressSecurityRefresh = null;
			});
		await this.ingressSecurityRefresh;
	}

	private async refreshIngressSecurity(): Promise<void> {
		const { client, zoneId, zoneName } = await this.zone.connection();
		const settings = await cloudflareRequest(
			CLOUDFLARE_PERMISSION.SSL_READ,
			'read the authenticated origin pull setting',
			() => client.originTLSClientAuth.settings.get({ zone_id: zoneId }),
			zoneName
		);
		const certificates = await cloudflareRequest(
			CLOUDFLARE_PERMISSION.SSL_READ,
			'list the authenticated origin pull certificates',
			async () => {
				const listed: ZoneCertificateListResponse[] = [];
				for await (const certificate of client.originTLSClientAuth.zoneCertificates.list(
					{ zone_id: zoneId }
				)) {
					listed.push(certificate);
				}
				return listed;
			},
			zoneName
		);
		const now = new Date();
		if (
			!settings.enabled ||
			!certificates.some((certificate) =>
				isServingOriginPullCertificate(certificate, now)
			)
		) {
			throw ingressUnavailable(
				'Cloudflare zone-level authenticated origin pulls are not serving an active Snapflow certificate yet; the worker uploads one from OpenBao and enables them'
			);
		}
		this.ingressSecurityExpiresAt =
			Date.now() + INGRESS_SECURITY_CACHE_MILLISECONDS;
	}

	private isOwned(
		hostname: CloudflareCustomHostname,
		metadata: Record<string, string>
	): boolean {
		return Object.entries(metadata).every(
			([key, value]) => hostname.custom_metadata?.[key] === value
		);
	}
}

function managedHostname(
	hostname: CloudflareCustomHostname
): ManagedCustomHostname {
	const verificationRecords: DomainVerificationRecord[] = [];
	if (
		hostname.ownership_verification?.name &&
		hostname.ownership_verification.value
	) {
		verificationRecords.push({
			type: 'TXT',
			name: hostname.ownership_verification.name,
			value: hostname.ownership_verification.value,
		});
	}
	for (const record of hostname.ssl?.validation_records ?? []) {
		if (record.cname && record.cname_target) {
			verificationRecords.push({
				type: 'CNAME',
				name: record.cname,
				value: record.cname_target,
			});
		}
		if (record.txt_name && record.txt_value) {
			verificationRecords.push({
				type: 'TXT',
				name: record.txt_name,
				value: record.txt_value,
			});
		}
	}
	return {
		id: hostname.id,
		hostnameStatus: hostname.status ?? null,
		certificateStatus: hostname.ssl?.status ?? null,
		verificationRecords,
		errors: [
			...(hostname.verification_errors ?? []),
			...(hostname.ssl?.validation_errors ?? []).flatMap(({ message }) =>
				message ? [message] : []
			),
		],
	};
}

function normalizeDnsName(value: string): string {
	return value.trim().toLowerCase().replace(/\.$/, '');
}
