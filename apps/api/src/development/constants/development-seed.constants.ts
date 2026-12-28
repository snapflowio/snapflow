/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SettingsChanges } from '../../settings/types/settings.types';

export const DEVELOPMENT_REGISTRY = {
	registryName: 'Development registry',
	registryUrl: 'http://registry:5000',
	username: '',
	password: '',
} as const;

export const DEVELOPMENT_SEED_SETTINGS = {
	listingMinimumDiskRandomReadIops: 2_000,
	listingMinimumDiskSequentialMibps: 100,
} as const satisfies SettingsChanges;

export const DEVELOPMENT_EDGE = {
	id: 'ab457b3e-8a13-4b2c-b837-f9ccc29c1a95',
	name: 'local-edge',
	publicHost: 'snapflow.localhost',
	tunnelAddress: { host: '127.0.0.1', port: 4_443 },
	loopbackAddress: '127.0.0.1',
	portRange: { from: 20_000, to: 29_999 },
} as const;

export const DEVELOPMENT_ADMINISTRATOR = {
	name: 'Snapflow Admin',
	email: 'test@mail.com',
} as const;
