/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ApiErrorCode,
	errorClassFor,
	HttpStatus,
	nextStepFor,
	SdkErrorCode,
} from '@snapflow/sdk';

export const ErrorTableKind = {
	STATUS: 'status',
	SDK: 'sdk',
	API: 'api',
} as const;

export type ErrorTableKind =
	(typeof ErrorTableKind)[keyof typeof ErrorTableKind];

export interface ErrorCodeRow {
	readonly code: string;
	readonly nextStep: string | undefined;
}

export interface ErrorStatusRow {
	readonly status: number;
	readonly errorClass: string;
	readonly nextStep: string | undefined;
}

function codeRows(codes: Readonly<Record<string, string>>): ErrorCodeRow[] {
	return Object.values(codes).map((code) => ({
		code,
		nextStep: nextStepFor(code, undefined),
	}));
}

export function errorCodeRows(
	kind: Exclude<ErrorTableKind, typeof ErrorTableKind.STATUS>
): ErrorCodeRow[] {
	return codeRows(kind === ErrorTableKind.SDK ? SdkErrorCode : ApiErrorCode);
}

export function errorStatusRows(): ErrorStatusRow[] {
	return Object.values(HttpStatus).map((status) => ({
		status,
		errorClass: errorClassFor(status).name,
		nextStep: nextStepFor(undefined, status),
	}));
}
