/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ENCRYPTED_OBJECT_SUFFIX } from '../constants/destination.constants';

export function isEncryptedObject(objectKey: string): boolean {
	return objectKey.endsWith(ENCRYPTED_OBJECT_SUFFIX);
}

export function encryptedObjectKey(objectKey: string): string {
	return `${objectKey}${ENCRYPTED_OBJECT_SUFFIX}`;
}

export function plainObjectKey(objectKey: string): string {
	return isEncryptedObject(objectKey)
		? objectKey.slice(0, -ENCRYPTED_OBJECT_SUFFIX.length)
		: objectKey;
}
