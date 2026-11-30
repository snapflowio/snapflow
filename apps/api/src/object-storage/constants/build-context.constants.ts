/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const MAXIMUM_BUILD_CONTEXTS = 16;
export const MAXIMUM_DOCKERFILE_LENGTH = 65_536;
export const BUILD_CONTEXT_HASH_PATTERN = /^[a-f0-9]{64}$/;
export const BUILD_CONTEXT_ARCHIVE_NAME = 'context.tar';

export const buildContextObjectKey = (
	organizationId: string,
	hash: string
): string => `${organizationId}/${hash}/${BUILD_CONTEXT_ARCHIVE_NAME}`;

export const BUILD_LOG_DIRECTORY = 'build-logs';
export const BUILD_LOG_EXTENSION = '.log';

export const buildLogObjectKey = (
	organizationId: string,
	digest: string
): string =>
	`${organizationId}/${BUILD_LOG_DIRECTORY}/${digest}${BUILD_LOG_EXTENSION}`;

export const BUILD_CONTEXT_OBJECT_KEY_PATTERN =
	/^([0-9a-f-]{36})\/([a-f0-9]{64})\/context\.tar$/;
export const BUILD_LOG_OBJECT_KEY_PATTERN =
	/^([0-9a-f-]{36})\/build-logs\/([a-f0-9]{64})\.log$/;

export const UNREFERENCED_BUILD_OBJECT_RETENTION_DAYS = 7;
export const BUILD_CONTEXT_REUPLOAD_AGE_DAYS =
	UNREFERENCED_BUILD_OBJECT_RETENTION_DAYS / 2;
