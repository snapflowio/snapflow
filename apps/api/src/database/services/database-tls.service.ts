/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ENCRYPTED_RECORD_KIND } from '../../infra/encryption/constants/encryption.constants';
import { EnvelopeEncryptionService } from '../../infra/encryption/services/envelope-encryption.service';
import {
	openText,
	sealRequiredText,
} from '../../infra/encryption/utils/sealed-text.util';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import { ENVIRONMENT_NETWORK_DOMAIN } from '../../service/utils/service-pod.util';
import { DATABASE_TLS_VALIDITY } from '../constants/database-tls.constants';
import { DatabaseCertificateAuthority } from '../entities/database-certificate-authority.entity';
import { DATABASE_ERRORS } from '../exceptions/database-rule.exception';
import type { DatabaseTlsFiles } from '../types/database-engine.types';
import {
	type CertificateAuthorityKeys,
	certificateExpiry,
	expiresWithin,
	issueCertificateAuthority,
	issueServerCertificate,
	signedBy,
} from '../utils/database-certificate.util';
import {
	tlsActive,
	tlsServed,
	tlsSupported,
} from '../utils/database-tls-state.util';
import type { DatabaseRecord } from './database.service';

@Injectable()
export class DatabaseTlsService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly encryption: EnvelopeEncryptionService,
		private readonly cipher: ServiceSecretCipher
	) {}

	async enable(
		manager: EntityManager,
		record: DatabaseRecord,
		enabled: boolean
	): Promise<void> {
		const { database } = record;
		if (enabled && !tlsSupported(database)) {
			throw DATABASE_ERRORS.tlsUnsupported(database.engine);
		}
		database.tlsEnabled = enabled;
		if (enabled) {
			await this.ensure(manager, record);
			return;
		}
		database.tlsCertificate = null;
		database.encryptedTlsKey = null;
	}

	async ensure(
		manager: EntityManager,
		{ service, database }: DatabaseRecord,
		now = new Date()
	): Promise<void> {
		if (!tlsActive(database)) return;
		const authority = await this.authority(
			manager,
			service.organizationId,
			now
		);
		const { tlsCertificate } = database;
		if (
			tlsCertificate &&
			!expiresWithin(
				certificateExpiry(tlsCertificate),
				DATABASE_TLS_VALIDITY.CERTIFICATE_RENEWAL_DAYS,
				now
			) &&
			(await signedBy(tlsCertificate, authority.certificate))
		) {
			return;
		}
		const issued = await issueServerCertificate(
			authority,
			[service.appName, `${service.appName}.${ENVIRONMENT_NETWORK_DOMAIN}`],
			now
		);
		database.tlsCertificate = issued.certificate;
		database.encryptedTlsKey = this.cipher.seal(
			service,
			ServiceSecretField.DATABASE_TLS_KEY,
			issued.privateKey
		);
	}

	async files(
		manager: EntityManager,
		record: DatabaseRecord
	): Promise<DatabaseTlsFiles | null> {
		const { service, database } = record;
		if (!tlsServed(record) || !database.tlsCertificate) return null;
		return {
			certificate: database.tlsCertificate,
			key: this.cipher.open(
				service,
				ServiceSecretField.DATABASE_TLS_KEY,
				database.encryptedTlsKey
			),
			certificateAuthority: await this.authorityCertificate(
				manager,
				service.organizationId
			),
		};
	}

	async certificateAuthority(record: DatabaseRecord): Promise<string | null> {
		return tlsServed(record)
			? this.authorityCertificate(
					this.entityManager.fork(),
					record.service.organizationId
				)
			: null;
	}

	private async authorityCertificate(
		manager: EntityManager,
		organizationId: string
	): Promise<string> {
		const { certificate } = await manager.findOneOrFail(
			DatabaseCertificateAuthority,
			{ organizationId },
			{ fields: ['certificate'], disableIdentityMap: true }
		);
		return certificate;
	}

	private async authority(
		manager: EntityManager,
		organizationId: string,
		now: Date
	): Promise<CertificateAuthorityKeys> {
		const existing = await this.lockAuthority(manager, organizationId);
		if (
			existing &&
			!expiresWithin(
				existing.expiresAt,
				DATABASE_TLS_VALIDITY.AUTHORITY_RENEWAL_DAYS,
				now
			)
		) {
			return this.open(existing);
		}
		const issued = await issueCertificateAuthority(organizationId, now);
		const encryptedPrivateKey = sealRequiredText(
			this.encryption,
			issued.privateKey,
			this.context(organizationId)
		);
		if (existing) {
			existing.certificate = issued.certificate;
			existing.encryptedPrivateKey = encryptedPrivateKey;
			existing.expiresAt = issued.expiresAt;
			return issued;
		}
		await manager
			.createQueryBuilder(DatabaseCertificateAuthority)
			.insert({
				organizationId,
				certificate: issued.certificate,
				encryptedPrivateKey,
				expiresAt: issued.expiresAt,
			})
			.onConflict(['organizationId'])
			.ignore()
			.execute();
		const stored = await this.lockAuthority(manager, organizationId);
		if (!stored) {
			throw new Error(
				`The database certificate authority of organization ${organizationId} was not stored`
			);
		}
		return this.open(stored);
	}

	private lockAuthority(
		manager: EntityManager,
		organizationId: string
	): Promise<DatabaseCertificateAuthority | null> {
		return manager.findOne(
			DatabaseCertificateAuthority,
			{ organizationId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true }
		);
	}

	private open(
		authority: DatabaseCertificateAuthority
	): CertificateAuthorityKeys {
		return {
			certificate: authority.certificate,
			privateKey: openText(
				this.encryption,
				authority.encryptedPrivateKey,
				this.context(authority.organizationId)
			),
		};
	}

	private context(organizationId: string) {
		return {
			recordKind: ENCRYPTED_RECORD_KIND.DATABASE_CERTIFICATE_AUTHORITY_KEY,
			organizationId,
			recordId: organizationId,
		};
	}
}
