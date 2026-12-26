/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	AuthorityKeyIdentifierExtension,
	BasicConstraintsExtension,
	ExtendedKeyUsage,
	ExtendedKeyUsageExtension,
	type JsonGeneralName,
	KeyUsageFlags,
	KeyUsagesExtension,
	PemConverter,
	SubjectAlternativeNameExtension,
	SubjectKeyIdentifierExtension,
	X509Certificate,
	X509CertificateGenerator,
} from '@peculiar/x509';
import {
	MILLISECONDS_PER_DAY,
	MILLISECONDS_PER_HOUR,
} from '@snapflow/schemas/common/constants/time.constants';
import {
	DATABASE_TLS_LOCAL_NAMES,
	DATABASE_TLS_SUBJECT,
	DATABASE_TLS_VALIDITY,
} from '../constants/database-tls.constants';

const { crypto } = globalThis;

const KEY_ALGORITHM: EcKeyGenParams = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGNING_ALGORITHM: EcdsaParams = { name: 'ECDSA', hash: 'SHA-256' };
const PRIVATE_KEY_FORMAT = 'pkcs8';
const PRIVATE_KEY_LABEL = 'PRIVATE KEY';
const CERTIFICATE_FORMAT = 'pem';
const AUTHORITY_PATH_LENGTH = 0;
const PEM_FILE_END = '\n';

export interface IssuedCertificate {
	certificate: string;
	privateKey: string;
	expiresAt: Date;
}

export interface CertificateAuthorityKeys {
	certificate: string;
	privateKey: string;
}

function newKeys(): Promise<CryptoKeyPair> {
	return crypto.subtle.generateKey(KEY_ALGORITHM, true, ['sign', 'verify']);
}

async function issued(
	certificate: X509Certificate,
	privateKey: CryptoKey
): Promise<IssuedCertificate> {
	return {
		certificate: `${certificate.toString(CERTIFICATE_FORMAT)}${PEM_FILE_END}`,
		privateKey: `${PemConverter.encode(
			await crypto.subtle.exportKey(PRIVATE_KEY_FORMAT, privateKey),
			PRIVATE_KEY_LABEL
		)}${PEM_FILE_END}`,
		expiresAt: certificate.notAfter,
	};
}

function validFrom(now: Date): Date {
	return new Date(
		now.getTime() -
			DATABASE_TLS_VALIDITY.CLOCK_SKEW_HOURS * MILLISECONDS_PER_HOUR
	);
}

function authorityExpiry(now: Date): Date {
	const expiry = new Date(now);
	expiry.setUTCFullYear(
		expiry.getUTCFullYear() + DATABASE_TLS_VALIDITY.AUTHORITY_YEARS
	);
	return expiry;
}

export function expiresWithin(expiresAt: Date, days: number, now: Date) {
	return expiresAt.getTime() - now.getTime() < days * MILLISECONDS_PER_DAY;
}

export async function issueCertificateAuthority(
	organizationId: string,
	now: Date
): Promise<IssuedCertificate> {
	const keys = await newKeys();
	const certificate = await X509CertificateGenerator.createSelfSigned(
		{
			name: DATABASE_TLS_SUBJECT.AUTHORITY(organizationId),
			keys,
			notBefore: validFrom(now),
			notAfter: authorityExpiry(now),
			signingAlgorithm: SIGNING_ALGORITHM,
			extensions: [
				new BasicConstraintsExtension(true, AUTHORITY_PATH_LENGTH, true),
				new KeyUsagesExtension(
					KeyUsageFlags.keyCertSign | KeyUsageFlags.cRLSign,
					true
				),
				await SubjectKeyIdentifierExtension.create(
					keys.publicKey,
					false,
					crypto
				),
			],
		},
		crypto
	);
	return issued(certificate, keys.privateKey);
}

export async function issueServerCertificate(
	authority: CertificateAuthorityKeys,
	hostNames: readonly [string, ...string[]],
	now: Date
): Promise<IssuedCertificate> {
	const issuer = new X509Certificate(authority.certificate);
	const signingKey = await crypto.subtle.importKey(
		PRIVATE_KEY_FORMAT,
		PemConverter.decodeFirst(authority.privateKey),
		KEY_ALGORITHM,
		false,
		['sign']
	);
	const keys = await newKeys();
	const names: JsonGeneralName[] = [
		...[...hostNames, DATABASE_TLS_LOCAL_NAMES.HOST].map((value) => ({
			type: 'dns' as const,
			value,
		})),
		{ type: 'ip', value: DATABASE_TLS_LOCAL_NAMES.ADDRESS },
	];
	const certificate = await X509CertificateGenerator.create(
		{
			subject: DATABASE_TLS_SUBJECT.SERVER(hostNames[0]),
			issuer: issuer.subject,
			publicKey: keys.publicKey,
			signingKey,
			notBefore: validFrom(now),
			notAfter: issuer.notAfter,
			signingAlgorithm: SIGNING_ALGORITHM,
			extensions: [
				new BasicConstraintsExtension(false, undefined, true),
				new KeyUsagesExtension(
					KeyUsageFlags.digitalSignature | KeyUsageFlags.keyAgreement,
					true
				),
				new ExtendedKeyUsageExtension([
					ExtendedKeyUsage.serverAuth,
					ExtendedKeyUsage.clientAuth,
				]),
				new SubjectAlternativeNameExtension(names),
				await SubjectKeyIdentifierExtension.create(
					keys.publicKey,
					false,
					crypto
				),
				await AuthorityKeyIdentifierExtension.create(
					issuer.publicKey,
					false,
					crypto
				),
			],
		},
		crypto
	);
	return issued(certificate, keys.privateKey);
}

export function certificateExpiry(certificate: string): Date {
	return new X509Certificate(certificate).notAfter;
}

export function signedBy(
	certificate: string,
	authority: string
): Promise<boolean> {
	return new X509Certificate(certificate).verify(
		{
			publicKey: new X509Certificate(authority).publicKey,
			signatureOnly: true,
		},
		crypto
	);
}
