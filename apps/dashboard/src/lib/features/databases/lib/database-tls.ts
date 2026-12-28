/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Database } from '@snapflow/api-client';
import type { BadgeVariant } from '#lib/components/ui/badge.svelte';

export const CERTIFICATE_AUTHORITY_FILENAME = 'ca.crt';

const PASSWORD_ADVICE =
	'Only the password protects your data, so keep a long one.';

export const CERTIFICATE_VERIFICATION_ADVICE = `Clients check with the ${CERTIFICATE_AUTHORITY_FILENAME} file from the credentials that the certificate comes from your certificate authority. The certificate is issued for the internal name of the database, so turn off the host name check in the client.`;

export const DatabaseTlsState = {
	Served: 'served',
	NotServed: 'not-served',
	Off: 'off',
	Unsupported: 'unsupported',
} as const;

export type DatabaseTlsState =
	(typeof DatabaseTlsState)[keyof typeof DatabaseTlsState];

interface DatabaseTlsCopy {
	badge: string;
	badgeVariant: BadgeVariant;
	advice: string;
}

export const TLS_NOT_SERVED_NOTICE = {
	title: 'TLS is on, but this database does not serve it.',
	description:
		'The custom start command does not start the database server through a program that takes the TLS settings. Remove the command, or start the server program itself, then deploy.',
} as const;

export const DATABASE_TLS_COPY = {
	[DatabaseTlsState.Served]: {
		badge: 'TLS',
		badgeVariant: 'success',
		advice: `${PASSWORD_ADVICE} The external URL requires TLS. ${CERTIFICATE_VERIFICATION_ADVICE}`,
	},
	[DatabaseTlsState.NotServed]: {
		badge: 'No TLS',
		badgeVariant: 'warning',
		advice: `${PASSWORD_ADVICE} TLS is not served, so traffic is not encrypted.`,
	},
	[DatabaseTlsState.Off]: {
		badge: 'No TLS',
		badgeVariant: 'neutral',
		advice: `${PASSWORD_ADVICE} TLS is off, so traffic is not encrypted.`,
	},
	[DatabaseTlsState.Unsupported]: {
		badge: 'No TLS',
		badgeVariant: 'neutral',
		advice: `${PASSWORD_ADVICE} This engine does not serve TLS, so traffic is not encrypted.`,
	},
} as const satisfies Record<DatabaseTlsState, DatabaseTlsCopy>;

export function databaseTlsState({
	tlsSupported,
	tlsEnabled,
	tlsServed,
}: Pick<
	Database,
	'tlsSupported' | 'tlsEnabled' | 'tlsServed'
>): DatabaseTlsState {
	if (!tlsSupported) return DatabaseTlsState.Unsupported;
	if (tlsServed) return DatabaseTlsState.Served;
	return tlsEnabled ? DatabaseTlsState.NotServed : DatabaseTlsState.Off;
}
