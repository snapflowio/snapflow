/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	MILLISECONDS_PER_MINUTE,
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';

export const DESTINATION_REQUEST = {
	CONNECTION_TIMEOUT_MILLISECONDS: 5 * MILLISECONDS_PER_SECOND,
	TIMEOUT_MILLISECONDS: 30 * MILLISECONDS_PER_SECOND,
	BODY_TIMEOUT_MILLISECONDS: 5 * MILLISECONDS_PER_MINUTE,
	TEST_TIMEOUT_MILLISECONDS: 15 * MILLISECONDS_PER_SECOND,
	MAXIMUM_ATTEMPTS: 3,
	MAXIMUM_RESPONSE_BYTES: 8 * 1_024 * 1_024,
} as const;

export const DESTINATION_TEST_OBJECT_PREFIX = '.snapflow-connection-test-';

export const DESTINATION_DOWNLOAD_URL_SECONDS = 15 * SECONDS_PER_MINUTE;

export const DESTINATION_LIST_MAXIMUM_PAGES = 50;

export const DESTINATION_FAILURE_MAXIMUM_LENGTH = 300;

export const VIRTUAL_HOSTED_ENDPOINT_SUFFIXES: readonly string[] = [
	'.aliyuncs.com',
	'.myqcloud.com',
	'.volces.com',
	'.bytepluses.com',
];

export const ENCRYPTED_OBJECT_SUFFIX = '.age';

export const FILE_KEY_ENCODING = 'base64';
