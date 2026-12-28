/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { authClient } from './client.ts';
import { unwrapAuthResult } from './result.ts';

export const TOTP_METHOD = 'totp';

export async function enableTwoFactor() {
	return unwrapAuthResult(
		await authClient.twoFactor.enable({ method: TOTP_METHOD })
	);
}

export async function disableTwoFactor(): Promise<void> {
	unwrapAuthResult(await authClient.twoFactor.disable({}));
}

export async function generateBackupCodes() {
	return unwrapAuthResult(await authClient.twoFactor.generateBackupCodes({}));
}

export async function verifyTotp(code: string): Promise<void> {
	unwrapAuthResult(await authClient.twoFactor.verifyTotp({ code }));
}

export async function verifyBackupCode(code: string): Promise<void> {
	unwrapAuthResult(await authClient.twoFactor.verifyBackupCode({ code }));
}
