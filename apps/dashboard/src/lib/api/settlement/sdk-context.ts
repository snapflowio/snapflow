/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import { client } from '@snapflow/api-client/client.gen';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import type { ApiContext } from '@snapflow/sdk';
import { REQUEST_TIMEOUT_MILLISECONDS } from '#lib/api/client/api-client.ts';

const browserFetch: typeof fetch = (input, init) => fetch(input, init);

export const sdkContext: ApiContext = {
	client,
	timeout: REQUEST_TIMEOUT_MILLISECONDS / MILLISECONDS_PER_SECOND,
	fetch: browserFetch,
	baseFetch: browserFetch,
};
