/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TIN_PATTERN } from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import { parsePortRanges } from '@snapflow/schemas/networking/utils/port-range.util';
import type { BetterAuthOptions } from 'better-auth';
import {
	type Address,
	getAddress,
	type Hex,
	isAddress,
	isHex,
	size,
} from 'viem';
import { z } from 'zod';
import { BASIS_POINTS_SCALE } from '../../../common/constants/money.constants';

const HTTP_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:']);
const HTTPS_PROTOCOLS: ReadonlySet<string> = new Set(['https:']);
const POSTGRES_PROTOCOLS: ReadonlySet<string> = new Set([
	'postgres:',
	'postgresql:',
]);
const REDIS_PROTOCOLS: ReadonlySet<string> = new Set(['redis:', 'rediss:']);
const REDIS_DATABASE_PARAMETER = 'db';
const ROOT_PATHS: ReadonlySet<string> = new Set(['', '/']);
const RESEND_API_KEY_PREFIX = 're_';
const MAILBOX_PATTERN = /^(?:[^<>]+<(?<address>[^<>\s]+)>|(?<bare>[^<>\s]+))$/;
const LIST_SEPARATOR = ',';
const PROXY_HOP_SEPARATOR = ';';
const MAXIMUM_PORT = 65_535;
const PRIVATE_KEY_BYTES = 32;
const MINIMUM_SECRET_LENGTH = 32;
const BETTER_AUTH_VERSION_SEPARATOR = ':';
const INTEGER_PATTERN = /^-?\d+$/;
const COUNTRY_CODE_PATTERN = /^[A-Z]{2}$/;
const SUBDIVISION_CODE_PATTERN = /^[A-Z]{2}-[A-Z0-9]{1,3}$/;
const MAXIMUM_PERCENT = 100;
const IAM_ROLE_ARN_PATTERN =
	/^arn:aws(?:-[a-z]+)*:iam::\d{12}:role\/(?:[\w+=,.@-]+\/)*[\w+=,.@-]{1,64}$/;

type BetterAuthSecrets = NonNullable<BetterAuthOptions['secrets']>;

function parsed<Output>(parse: (value: string) => Output) {
	return z.string().transform((value, context): Output => {
		try {
			return parse(value);
		} catch (error) {
			if (!(error instanceof Error)) throw error;
			context.addIssue({ code: 'custom', message: error.message });
			return z.NEVER;
		}
	});
}

function parseProtocolUrl(value: string, protocols: ReadonlySet<string>): URL {
	let url: URL;
	try {
		url = new URL(value);
	} catch {
		throw new Error('must be a valid URL');
	}
	if (!protocols.has(url.protocol)) {
		throw new Error(`must use ${[...protocols].join(' or ')}`);
	}
	return url;
}

function parseUrl(value: string, protocols: ReadonlySet<string>): URL {
	const url = parseProtocolUrl(value, protocols);
	if (url.username || url.password || url.search || url.hash) {
		throw new Error('must not carry credentials, a query or a fragment');
	}
	return url;
}

export const text = () => z.string().min(1);

export const optionalText = () =>
	z.preprocess(
		(value) => (value === '' ? undefined : value),
		text().optional()
	);

function integerText(
	bounds: Readonly<{ minimum?: number; maximum?: number }> = {}
) {
	return z
		.string()
		.regex(INTEGER_PATTERN, 'must be an integer')
		.transform(Number)
		.pipe(
			z
				.number()
				.int()
				.min(bounds.minimum ?? Number.MIN_SAFE_INTEGER)
				.max(bounds.maximum ?? Number.MAX_SAFE_INTEGER)
		);
}

export const employerIdText = () =>
	z
		.string()
		.regex(
			TIN_PATTERN.EIN,
			'must be a nine-digit employer identification number (NN-NNNNNNN)'
		)
		.transform((value) => value.replace(TIN_PATTERN.SEPARATORS, ''));

export const iamRoleArnText = () =>
	z
		.string()
		.regex(
			IAM_ROLE_ARN_PATTERN,
			'must be an IAM role ARN (arn:aws:iam::<account>:role/<name>)'
		);

export const integerChoiceText = <const Choices extends readonly number[]>(
	choices: Choices
) => integerText().pipe(z.literal(choices));

export const evmAddressText = () =>
	parsed((value): Address => {
		if (!isAddress(value)) {
			throw new Error('must be an EVM address (0x followed by 40 hex digits)');
		}
		return getAddress(value);
	});

export const privateKeyText = () =>
	parsed((value): Hex => {
		if (!isHex(value, { strict: true }) || size(value) !== PRIVATE_KEY_BYTES) {
			throw new Error(
				`must be a ${PRIVATE_KEY_BYTES}-byte private key (0x followed by ${PRIVATE_KEY_BYTES * 2} hex digits)`
			);
		}
		return value;
	});

export const portText = () =>
	integerText({ minimum: 1, maximum: MAXIMUM_PORT });

export const portRangeListText = () => parsed(parsePortRanges);

export const ipAddressText = () => z.union([z.ipv4(), z.ipv6()]);

export const positiveIntegerText = () => integerText({ minimum: 1 });

export const nonNegativeIntegerText = () => integerText({ minimum: 0 });

export const integerAtLeastText = (minimum: number) => integerText({ minimum });

export const percentText = () =>
	integerText({ minimum: 1, maximum: MAXIMUM_PERCENT });

export const basisPointsText = () =>
	integerText({ minimum: 1, maximum: BASIS_POINTS_SCALE });

export const booleanText = () => z.stringbool();

export const originText = () =>
	parsed((value) => {
		const url = parseUrl(value, HTTP_PROTOCOLS);
		if (url.pathname !== '/')
			throw new Error('must be an origin without a path');
		return url.origin;
	});

export const httpUrlText = () =>
	parsed((value) =>
		parseUrl(value, HTTP_PROTOCOLS).toString().replace(/\/+$/, '')
	);

export const httpsUrlText = () =>
	parsed((value) =>
		parseUrl(value, HTTPS_PROTOCOLS).toString().replace(/\/+$/, '')
	);

function connectionUrlText(
	protocols: ReadonlySet<string>,
	assertUrl: (url: URL) => void = () => undefined
) {
	return parsed((value) => {
		assertUrl(parseProtocolUrl(value, protocols));
		return value;
	});
}

function assertNoRedisDatabase(url: URL): void {
	if (
		!ROOT_PATHS.has(url.pathname) ||
		url.searchParams.has(REDIS_DATABASE_PARAMETER)
	) {
		throw new Error('must not select a database; the API picks its own');
	}
}

export const secretUrlText = () => connectionUrlText(HTTP_PROTOCOLS);

export const postgresUrlText = () => connectionUrlText(POSTGRES_PROTOCOLS);

export const redisUrlText = () =>
	connectionUrlText(REDIS_PROTOCOLS, assertNoRedisDatabase);

export const resendApiKeyText = () =>
	z
		.string()
		.startsWith(
			RESEND_API_KEY_PREFIX,
			`must be a Resend API key (${RESEND_API_KEY_PREFIX}...)`
		);

export const emailAddressText = () => z.email();

export const mailboxText = () =>
	z.string().refine(
		(value) => {
			const match = MAILBOX_PATTERN.exec(value.trim());
			const address = match?.groups?.address ?? match?.groups?.bare;
			return address !== undefined && z.email().safeParse(address).success;
		},
		{ error: 'must be an address or "Display Name <address>"' }
	);

function listEntries(value: string): string[] {
	return [
		...new Set(
			value
				.split(LIST_SEPARATOR)
				.map((entry) => entry.trim())
				.filter(Boolean)
		),
	];
}

function codeListText(pattern: RegExp, description: string) {
	return parsed((value) => {
		const entries = listEntries(value.toUpperCase());
		if (!entries.every((entry) => pattern.test(entry))) {
			throw new Error(`must be a comma-separated list of ${description}`);
		}
		return entries;
	});
}

export const countryCodeListText = () =>
	codeListText(COUNTRY_CODE_PATTERN, 'ISO 3166-1 alpha-2 country codes');

export const subdivisionCodeListText = () =>
	codeListText(SUBDIVISION_CODE_PATTERN, 'ISO 3166-2 subdivision codes');

export const cidrListText = () =>
	parsed((value) => {
		const entries = listEntries(value);
		if (!entries.every(isCidrEntry)) {
			throw new Error('must contain IP addresses or CIDR ranges');
		}
		return entries;
	});

export const proxyHopsText = () =>
	parsed((value) =>
		value
			.split(PROXY_HOP_SEPARATOR)
			.map((hop) => hop.trim())
			.filter(Boolean)
			.map((hop) => {
				const entries = listEntries(hop);
				if (entries.length === 0 || !entries.every(isCidrEntry)) {
					throw new Error(
						'must list proxy hops nearest first, separated by ";", each a comma-separated list of IP addresses or CIDR ranges'
					);
				}
				return entries;
			})
	);

const IP_OR_CIDR = z.union([z.ipv4(), z.ipv6(), z.cidrv4(), z.cidrv6()]);

function isCidrEntry(entry: string): boolean {
	return IP_OR_CIDR.safeParse(entry).success;
}

export const betterAuthSecretsText = () =>
	parsed((value): BetterAuthSecrets => {
		const secrets = listEntries(value).map((entry) => {
			const separator = entry.indexOf(BETTER_AUTH_VERSION_SEPARATOR);
			const versionText = entry.slice(0, separator);
			const secret = entry.slice(separator + 1);
			const version = Number(versionText);
			if (
				separator < 1 ||
				!Number.isInteger(version) ||
				String(version) !== versionText ||
				version < 0 ||
				secret.length < MINIMUM_SECRET_LENGTH
			) {
				throw new Error(
					`entries must use <version>:<${MINIMUM_SECRET_LENGTH}+ character high-entropy secret>`
				);
			}
			return { version, value: secret };
		});
		for (let index = 1; index < secrets.length; index += 1) {
			if (secrets[index - 1].version <= secrets[index].version) {
				throw new Error(
					'must list the current secret first and older versions in strictly descending order'
				);
			}
		}
		return secrets;
	});
