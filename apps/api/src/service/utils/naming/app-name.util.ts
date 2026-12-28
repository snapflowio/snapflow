/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomInt } from 'node:crypto';
import {
	APP_NAME_SEPARATOR,
	APP_NAME_SUFFIX_ALPHABET,
	APP_NAME_SUFFIX_LENGTH,
} from '@snapflow/schemas/service/constants/app-name.constants';
import { appNameBase } from '@snapflow/schemas/service/utils/app-name.util';

function appNameSuffix(): string {
	return Array.from(
		{ length: APP_NAME_SUFFIX_LENGTH },
		() => APP_NAME_SUFFIX_ALPHABET[randomInt(APP_NAME_SUFFIX_ALPHABET.length)]
	).join('');
}

export function buildAppName(base: string): string {
	return [appNameBase(base), appNameSuffix()].join(APP_NAME_SEPARATOR);
}

export function stripAppNameSuffix(appName: string): string {
	return appName.substring(0, appName.lastIndexOf(APP_NAME_SEPARATOR));
}
