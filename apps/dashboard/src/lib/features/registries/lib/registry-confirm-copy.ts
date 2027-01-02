/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ContainerRegistry } from '@snapflow/api-client';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';

export function deleteRegistryCopy(registry: ContainerRegistry): ConfirmCopy {
	return {
		title: 'Delete registry',
		text: [
			'Are you sure you want to delete ',
			{ text: registry.registryName, bold: true },
			'? ',
			{ text: 'Images from it can no longer be pulled.', error: true },
		],
		confirmLabel: 'Delete registry',
	};
}
