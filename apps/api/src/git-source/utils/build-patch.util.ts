/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { BuildSourcePatch } from '../../machine/dto/contract/image-build.dto';
import type { OpenedServicePatch } from '../../service/types/service-patch.types';

export function buildPatches(
	patches: readonly OpenedServicePatch[]
): BuildSourcePatch[] {
	return patches.map(({ type, filePath, content }) => ({
		type,
		filePath,
		content,
	}));
}
