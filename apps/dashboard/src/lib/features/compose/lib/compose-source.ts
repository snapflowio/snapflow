/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type Compose, ComposeSourceType } from '@snapflow/api-client';
import * as z from 'zod';
import {
	GIT_SOURCE_ICON,
	GIT_SOURCE_LABEL,
	GIT_SOURCE_ORDER,
	SOURCE_PARAM,
} from '#lib/features/git-sources/lib/git-source.ts';
import type { SourceCardState } from '#lib/features/services/lib/service-source.ts';
import FileCode from '~icons/keyline-icons/file-code-two-tone';

export interface ComposeSourceCardProps extends SourceCardState {
	compose: Compose;
}

export const COMPOSE_SOURCE_LABEL: Readonly<Record<ComposeSourceType, string>> =
	{
		...GIT_SOURCE_LABEL,
		[ComposeSourceType.Raw]: 'Compose file',
	};

export const COMPOSE_SOURCE_OPTIONS = [
	...GIT_SOURCE_ORDER.map((value) => ({
		value,
		title: GIT_SOURCE_LABEL[value],
		icon: GIT_SOURCE_ICON[value],
	})),
	{
		value: ComposeSourceType.Raw,
		title: COMPOSE_SOURCE_LABEL[ComposeSourceType.Raw],
		icon: FileCode,
	},
];

export const composeSourceSearchSchema = z.object({
	[SOURCE_PARAM]: z.enum(ComposeSourceType).optional().catch(undefined),
});

export function savedComposeSourceLabel(compose: Compose): string | null {
	const { sourceType } = compose;
	const saved =
		sourceType === ComposeSourceType.Raw
			? compose.composeFile !== ''
			: compose[sourceType] !== null;
	return saved ? COMPOSE_SOURCE_LABEL[sourceType] : null;
}
