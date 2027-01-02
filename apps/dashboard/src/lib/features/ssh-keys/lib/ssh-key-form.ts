/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateSshKey,
	type SshKey,
	SshKeyType,
} from '@snapflow/api-client';
import {
	sshKeyDescriptionField,
	sshKeyNameField,
	sshPrivateKeyField,
} from '@snapflow/schemas/ssh-key/fields/ssh-key.field';
import * as z from 'zod';
import { addFieldIssue } from '#lib/components/form/field-issues.ts';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';

export const SshKeyOrigin = {
	Generate: 'generate',
	Import: 'import',
} as const;

export type SshKeyOrigin = (typeof SshKeyOrigin)[keyof typeof SshKeyOrigin];

const GENERATED_TYPES = [SshKeyType.Ed25519, SshKeyType.Rsa] as const;

export const SSH_KEY_TYPE_LABEL: Readonly<Record<SshKeyType, string>> = {
	[SshKeyType.Ed25519]: 'Ed25519',
	[SshKeyType.Ecdsa]: 'ECDSA',
	[SshKeyType.Rsa]: 'RSA',
};

export const GENERATED_TYPE_OPTIONS = GENERATED_TYPES.map((type) => ({
	value: type,
	label: SSH_KEY_TYPE_LABEL[type],
}));

export const sshKeyFormSchema = z
	.object({
		name: sshKeyNameField,
		description: sshKeyDescriptionField,
		origin: z.enum(SshKeyOrigin),
		type: z.enum(GENERATED_TYPES),
		privateKey: z.string(),
	})
	.superRefine(({ origin, privateKey }, context) => {
		if (origin === SshKeyOrigin.Import) {
			addFieldIssue(context, 'privateKey', sshPrivateKeyField, privateKey);
		}
	});

type SshKeyFormValues = z.input<typeof sshKeyFormSchema>;

export function sshKeyFormValues(sshKey: SshKey | null): SshKeyFormValues {
	return {
		name: sshKey?.name ?? '',
		description: sshKey?.description ?? '',
		origin: SshKeyOrigin.Generate,
		type: SshKeyType.Ed25519,
		privateKey: '',
	};
}

export function createSshKeyBody({
	name,
	description,
	origin,
	type,
	privateKey,
}: SshKeyFormValues): CreateSshKey {
	return {
		name: name.trim(),
		description: description.trim() || undefined,
		...(origin === SshKeyOrigin.Import
			? { privateKey: privateKey.trim() }
			: { type }),
	};
}

export function deleteSshKeyCopy(sshKey: SshKey): ConfirmCopy {
	return {
		title: 'Delete SSH key',
		text: [
			'Are you sure you want to delete ',
			{ text: sshKey.name, bold: true },
			'? Snapflow deletes the private key and cannot restore it. Remove the public key from your git server yourself.',
		],
		confirmLabel: 'Delete SSH key',
	};
}
