/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import { ApiErrorCode } from '@snapflow/api-client';
import { hasErrorCode } from './api-error-details.ts';

const TEXT_CONFLICT_CODES = [
	ApiErrorCode.ServiceEnvChanged,
	ApiErrorCode.ApplicationDockerfileChanged,
	ApiErrorCode.ComposeFileChanged,
] as const;

export function isTextConflict(error: unknown): boolean {
	return TEXT_CONFLICT_CODES.some((code) => hasErrorCode(error, code));
}

export function unlessTextConflict(failure: string) {
	return (error: unknown): string | undefined =>
		isTextConflict(error) ? undefined : failure;
}
