/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DATABASE_PRIVATE_DIRECTORY } from './database-launch.constants';

const MOUNTED_DIRECTORY = '/etc/database-tls';

export const DATABASE_TLS_PATHS = {
	CERTIFICATE: `${MOUNTED_DIRECTORY}/server.crt`,
	MOUNTED_KEY: `${MOUNTED_DIRECTORY}/server.key`,
	CERTIFICATE_AUTHORITY: `${MOUNTED_DIRECTORY}/ca.crt`,
	KEY: `${DATABASE_PRIVATE_DIRECTORY}/server.key`,
	CERTIFICATE_AND_KEY: `${DATABASE_PRIVATE_DIRECTORY}/server.pem`,
} as const;

export const DATABASE_TLS_VALIDITY = {
	AUTHORITY_YEARS: 10,
	AUTHORITY_RENEWAL_DAYS: 365,
	CERTIFICATE_RENEWAL_DAYS: 30,
	CLOCK_SKEW_HOURS: 1,
} as const;

export const DATABASE_TLS_LOCAL_NAMES = {
	HOST: 'localhost',
	ADDRESS: '127.0.0.1',
} as const;

export const DATABASE_TLS_SUBJECT = {
	AUTHORITY: (organizationId: string) =>
		`CN=Snapflow database CA ${organizationId}`,
	SERVER: (appName: string) => `CN=${appName}`,
} as const;
