/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { isLoopbackHostname } from '../../common/utils/ip-address.util';

export function assertLoopbackVaultProxy(value: string): void {
	if (isLoopbackHostname(new URL(value).hostname)) return;
	throw new Error(
		'SNAPFLOW_VAULT_PROXY_URL must be a loopback Vault Proxy in hosted deployments'
	);
}
