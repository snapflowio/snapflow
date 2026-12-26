/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Decrypter,
	generateHybridIdentity,
	identityToRecipient,
} from 'age-encryption';

const HEADER_MAC_LINE = /\n--- [A-Za-z0-9+/]+\n/;
const HEADER_ENCODING = 'latin1';

export interface AgeKey {
	identity: string;
	recipient: string;
}

export async function ageKey(identity?: string): Promise<AgeKey> {
	const key = identity ?? (await generateHybridIdentity());
	return { identity: key, recipient: await identityToRecipient(key) };
}

export async function unwrapFileKey(
	identity: string,
	objectStart: Uint8Array
): Promise<Uint8Array> {
	const text = Buffer.from(objectStart).toString(HEADER_ENCODING);
	const mac = HEADER_MAC_LINE.exec(text);
	if (!mac) throw new Error('The object has no age header');
	const decrypter = new Decrypter();
	decrypter.addIdentity(identity);
	return decrypter.decryptHeader(
		objectStart.subarray(0, mac.index + mac[0].length)
	);
}
