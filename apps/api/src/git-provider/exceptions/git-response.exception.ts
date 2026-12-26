/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export class GitResponseError extends Error {
	override readonly name = 'GitResponseError';

	readonly status: number;
	readonly response: { headers: Readonly<Record<string, string>> };

	constructor({ status, headers }: Response) {
		super(`The git server answered with status ${status}`);
		this.status = status;
		this.response = { headers: Object.fromEntries(headers) };
	}
}
