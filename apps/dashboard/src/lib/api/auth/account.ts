/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiErrorCode } from '@snapflow/api-client';
import { hasErrorCode } from '#lib/api/errors/api-error-details.ts';
import { authClient } from './client.ts';
import { unwrapAuthResult } from './result.ts';

export async function updateProfileName(name: string): Promise<void> {
	unwrapAuthResult(await authClient.updateUser({ name }));
}

export async function deleteUserAccount(): Promise<void> {
	unwrapAuthResult(await authClient.deleteUser());
}

export async function requestEmailChange(
	newEmail: string,
	currentEmailCode?: string
): Promise<void> {
	unwrapAuthResult(
		await authClient.emailOtp.requestEmailChange({
			newEmail,
			otp: currentEmailCode,
		})
	);
}

export async function confirmEmailChange(
	newEmail: string,
	code: string
): Promise<void> {
	unwrapAuthResult(
		await authClient.emailOtp.changeEmail({ newEmail, otp: code })
	);
}

export function isEmailChangeConfirmationRequired(error: unknown): boolean {
	return hasErrorCode(error, ApiErrorCode.EmailChangeConfirmationRequired);
}
