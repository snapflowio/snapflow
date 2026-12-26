/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ServiceConfigurationField } from '@snapflow/schemas/service/enums/service-configuration-field.enum';
import { ServicePatchType } from '@snapflow/schemas/service/enums/service-patch-type.enum';
import { GitSourceKind } from '../../git-provider/types/git-checkout.types';
import type { ServiceConfiguration } from '../../service/schemas/service-configuration.schema';
import type { OpenedServicePatch } from '../../service/types/service-patch.types';
import {
	keyedEntries,
	settingEntries,
} from '../../service/utils/service-configuration.util';
import type { GitSourcedService } from '../entities/git-sourced-service.entity';
import { activeGitSource } from './git-source.util';

export function gitSourceEntries(
	sourced: GitSourcedService
): ServiceConfiguration {
	const source = activeGitSource(sourced);
	if (!source) return [];
	return settingEntries({
		...(source.kind === GitSourceKind.PROVIDER
			? {
					[ServiceConfigurationField.GIT_PROVIDER]: source.providerId,
					[ServiceConfigurationField.GIT_REPOSITORY]: source.repository,
				}
			: {
					[ServiceConfigurationField.GIT_URL]: source.url,
					[ServiceConfigurationField.GIT_SSH_KEY]: source.sshKeyId,
				}),
		[ServiceConfigurationField.GIT_BRANCH]: source.branch,
		[ServiceConfigurationField.GIT_SUBMODULES]:
			sourced.enableSubmodules || null,
		[ServiceConfigurationField.GIT_LFS]: sourced.enableLfs || null,
	});
}

export function patchEntries(
	patches: readonly OpenedServicePatch[]
): ServiceConfiguration {
	return keyedEntries(
		ServiceConfigurationField.PATCHES,
		new Map(
			patches.map(({ filePath, type, content }) => [
				filePath,
				{ deleted: type === ServicePatchType.DELETE, content },
			])
		)
	);
}
