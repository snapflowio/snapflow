/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const NUL = 0;
const TEXT_ENCODING = 'latin1';

const FOREIGN_HEADERS = {
	POSTGRES: /^-- PostgreSQL database/m,
	MYSQL: /^-- MySQL dump/m,
	MARIADB: /^-- MariaDB dump/m,
} as const;

export type SqlDumpSource = keyof typeof FOREIGN_HEADERS;

export function sqlText(content: Buffer): string | null {
	return content.length > 0 && !content.includes(NUL)
		? content.toString(TEXT_ENCODING)
		: null;
}

export function sqlDumpSource(text: string): SqlDumpSource | null {
	const sources: readonly SqlDumpSource[] = ['POSTGRES', 'MYSQL', 'MARIADB'];
	return sources.find((source) => FOREIGN_HEADERS[source].test(text)) ?? null;
}
