/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Secret, SecretVersion } from '@snapflow/api-client';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';

export function deleteSecretCopy(secret: Secret): ConfirmCopy {
	return {
		title: 'Delete secret',
		text: [
			'Are you sure you want to delete ',
			{ text: secret.name, bold: true },
			'? ',
			{ text: 'Its values cannot be recovered.', error: true },
			' Secrets used by a service or bound to an active sandbox cannot be deleted.',
		],
		confirmLabel: 'Delete secret',
	};
}

export function revokeVersionCopy(version: SecretVersion): ConfirmCopy {
	return {
		title: 'Revoke version',
		text: [
			'Are you sure you want to revoke ',
			{ text: `version ${version.version}`, bold: true },
			'? ',
			{ text: 'You cannot undo this.', error: true },
			' A sandbox that still uses it cannot start until you save its secret variables again. Running sandboxes keep the value until they stop.',
		],
		confirmLabel: 'Revoke version',
	};
}
