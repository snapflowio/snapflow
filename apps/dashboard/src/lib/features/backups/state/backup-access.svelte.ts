/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { getOrganizationPermission } from '#lib/features/organizations/state/organization-permission.svelte.ts';

export class BackupAccess {
	readonly #permission = getOrganizationPermission();
	readonly canWrite = $derived(this.#permission.can({ backups: ['write'] }));
	readonly canDelete = $derived(this.#permission.can({ backups: ['delete'] }));
	readonly canRestore = $derived(
		this.#permission.can({ backups: ['restore'] })
	);
	readonly canRestoreFromDestination = $derived(
		this.#permission.can({ backups: ['restore'], destinations: ['read'] })
	);
}
