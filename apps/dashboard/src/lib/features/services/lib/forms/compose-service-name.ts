/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import type { ServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';

const REQUIRED_MESSAGE = 'Choose a Compose service';
const NOT_CHOSEN = '';

export const composeServiceNameField = z
	.string()
	.min(1, REQUIRED_MESSAGE)
	.nullable();

export function composeServiceNameValue(
	{ isCompose }: Pick<ServiceDetail, 'isCompose'>,
	saved: string | null | undefined
): string | null {
	return saved ?? (isCompose ? NOT_CHOSEN : null);
}
