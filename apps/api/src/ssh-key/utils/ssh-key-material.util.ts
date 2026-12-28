/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createPublicKey } from 'node:crypto';
import { SSH_KEY_LIMITS } from '@snapflow/schemas/ssh-key/constants/ssh-key.constants';
import {
	type GeneratedSshKeyType,
	SshKeyType,
} from '@snapflow/schemas/ssh-key/enums/ssh-key-type.enum';
import ssh2, { type ParsedKey } from 'ssh2';
import { SSH_KEY_ERRORS } from '../exceptions/ssh-key.exception';
import { keyFingerprint, publicKeyText } from './ssh-public-key.util';

export interface SshKeyMaterial {
	type: SshKeyType;
	privateKey: string;
	publicKey: string;
	fingerprint: string;
}

const WINDOWS_LINE_END = '\r\n';
const LINE_END = '\n';
const KEY_COMMENT = 'snapflow';

const KEY_TYPE_PREFIXES: readonly (readonly [string, SshKeyType])[] = [
	['ssh-ed25519', SshKeyType.ED25519],
	['ecdsa-sha2-', SshKeyType.ECDSA],
	['ssh-rsa', SshKeyType.RSA],
];

const REASON = {
	UNREADABLE:
		'it is not an OpenSSH or PEM private key without a passphrase. Run "ssh-keygen -p -f <file>" to remove the passphrase and convert the key',
	UNSUPPORTED: 'use an Ed25519, ECDSA or RSA key',
	WEAK: `RSA keys need at least ${SSH_KEY_LIMITS.MINIMUM_RSA_BITS} bits`,
} as const;

export function generateSshKey(
	type: GeneratedSshKeyType
): Promise<SshKeyMaterial> {
	return new Promise((resolve, reject) => {
		ssh2.utils.generateKeyPair(
			type,
			{ comment: KEY_COMMENT, bits: SSH_KEY_LIMITS.GENERATED_RSA_BITS },
			(error, pair) => {
				if (error) reject(error);
				else resolve(sshKeyMaterial(pair.private));
			}
		);
	});
}

export function sshKeyMaterial(text: string): SshKeyMaterial {
	const privateKey = `${text.replaceAll(WINDOWS_LINE_END, LINE_END).trim()}${LINE_END}`;
	const parsed = ssh2.utils.parseKey(privateKey);
	if (parsed instanceof Error || !parsed.isPrivateKey()) {
		throw SSH_KEY_ERRORS.invalid(REASON.UNREADABLE);
	}
	const type = KEY_TYPE_PREFIXES.find(([prefix]) =>
		parsed.type.startsWith(prefix)
	)?.[1];
	if (!type) throw SSH_KEY_ERRORS.invalid(REASON.UNSUPPORTED);
	if (type === SshKeyType.RSA && isWeakRsa(parsed)) {
		throw SSH_KEY_ERRORS.invalid(REASON.WEAK);
	}
	const publicKey = publicKeyText(parsed.type, parsed.getPublicSSH());
	return {
		type,
		privateKey,
		publicKey: `${publicKey} ${KEY_COMMENT}`,
		fingerprint: keyFingerprint(publicKey),
	};
}

function isWeakRsa(key: ParsedKey): boolean {
	const bits = createPublicKey(key.getPublicPEM()).asymmetricKeyDetails
		?.modulusLength;
	return bits === undefined || bits < SSH_KEY_LIMITS.MINIMUM_RSA_BITS;
}
