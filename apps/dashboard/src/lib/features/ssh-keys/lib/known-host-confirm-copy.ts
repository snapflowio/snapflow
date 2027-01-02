/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SshKnownHost } from '@snapflow/api-client';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';

export function deleteKnownHostCopy(knownHost: SshKnownHost): ConfirmCopy {
	return {
		title: 'Delete known host',
		text: [
			'Are you sure you want to delete the saved host key of ',
			{ text: knownHost.host, bold: true },
			'? Snapflow trusts the key the server presents on the next connection. ',
			{ text: 'Only do this if your server got a new key.', error: true },
		],
		confirmLabel: 'Delete known host',
	};
}
