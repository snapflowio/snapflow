/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { customAlphabet, urlAlphabet } from 'nanoid';
import { sha256Hex } from '../../common/utils/sha256.util';

const SSH_TOKEN_LENGTH = 32;
const SSH_TOKEN_ALPHABET = urlAlphabet.replace('_', '').replace('-', '');

export const newSshAccessToken = customAlphabet(
	SSH_TOKEN_ALPHABET,
	SSH_TOKEN_LENGTH
);

export function hashSshAccessToken(token: string): string {
	return sha256Hex(token);
}
