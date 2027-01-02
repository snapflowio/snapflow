/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ServiceMountType, ServicePortProtocol } from '@snapflow/api-client';
import {
	BASIC_AUTH_USERNAME_PATTERN,
	SERVICE_BASIC_AUTH_LIMITS,
	SERVICE_BASIC_AUTH_MESSAGES,
} from '@snapflow/schemas/service/constants/service-basic-auth.constants';
import {
	SERVICE_MOUNT_LIMITS,
	SERVICE_MOUNT_MESSAGES,
	VOLUME_NAME_PATTERN,
} from '@snapflow/schemas/service/constants/service-mount.constants';
import { SERVICE_REDIRECT_LIMITS } from '@snapflow/schemas/service/constants/service-redirect.constants';
import * as z from 'zod';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import { composeServiceNameField } from './compose-service-name.ts';
import { portText } from './port-field.ts';

const ABSOLUTE_PATH_PREFIX = '/';

export const PORT_PROTOCOL_OPTIONS = Object.values(ServicePortProtocol).map(
	(protocol) => ({ value: protocol, label: protocol.toUpperCase() })
);

export const MOUNT_TYPE_LABEL: Readonly<Record<ServiceMountType, string>> = {
	[ServiceMountType.Volume]: 'Volume',
	[ServiceMountType.File]: 'File',
};

export const servicePortFormSchema = z.object({
	serviceName: composeServiceNameField,
	publishedPort: portText({ optional: true }),
	targetPort: portText(),
	protocol: z.enum(ServicePortProtocol),
});

export const serviceRedirectFormSchema = z.object({
	regex: z
		.string()
		.trim()
		.min(1, 'Regex is required')
		.max(SERVICE_REDIRECT_LIMITS.MAXIMUM_REGEX_LENGTH),
	replacement: z
		.string()
		.trim()
		.min(1, 'Replacement is required')
		.max(SERVICE_REDIRECT_LIMITS.MAXIMUM_REPLACEMENT_LENGTH),
	permanent: z.boolean(),
});

const textEncoder = new TextEncoder();

function passwordFits(password: string): boolean {
	return (
		textEncoder.encode(password).length <=
		SERVICE_BASIC_AUTH_LIMITS.MAXIMUM_PASSWORD_BYTES
	);
}

export function basicAuthFormSchema(passwordOptional: boolean) {
	return z.object({
		username: z
			.string()
			.trim()
			.min(1, 'Username is required')
			.max(SERVICE_BASIC_AUTH_LIMITS.MAXIMUM_USERNAME_LENGTH)
			.regex(
				BASIC_AUTH_USERNAME_PATTERN,
				SERVICE_BASIC_AUTH_MESSAGES.USERNAME_COLON
			),
		password: z
			.string()
			.refine(
				(password) => passwordOptional || password !== '',
				'Password is required'
			)
			.refine(passwordFits, SERVICE_BASIC_AUTH_MESSAGES.PASSWORD_TOO_LONG),
	});
}

export const serviceMountFormSchema = z
	.object({
		type: z.enum(ServiceMountType),
		serviceName: composeServiceNameField,
		volumeName: z.string().trim(),
		filePath: z.string().trim().max(SERVICE_MOUNT_LIMITS.MAXIMUM_PATH_LENGTH),
		content: z.string().max(SERVICE_MOUNT_LIMITS.MAXIMUM_FILE_MOUNTS_BYTES),
		mountPath: z
			.string()
			.trim()
			.max(SERVICE_MOUNT_LIMITS.MAXIMUM_PATH_LENGTH)
			.refine(
				(path) =>
					path.startsWith(ABSOLUTE_PATH_PREFIX) &&
					!path.endsWith(ABSOLUTE_PATH_PREFIX),
				SERVICE_MOUNT_MESSAGES.MOUNT_PATH_ABSOLUTE
			),
	})
	.superRefine(({ type, volumeName, filePath }, context) => {
		if (type === ServiceMountType.File) {
			if (filePath) return;
			context.addIssue({
				code: 'custom',
				path: ['filePath'],
				message: SERVICE_MOUNT_MESSAGES.FILE_PATH_REQUIRED,
			});
			return;
		}
		if (VOLUME_NAME_PATTERN.test(volumeName)) return;
		context.addIssue({
			code: 'custom',
			path: ['volumeName'],
			message: volumeName
				? SERVICE_MOUNT_MESSAGES.VOLUME_NAME
				: SERVICE_MOUNT_MESSAGES.VOLUME_NAME_REQUIRED,
		});
	});

export function deleteRecordCopy(
	noun: string,
	name: string | undefined,
	consequence: string
): ConfirmCopy {
	return {
		title: `Delete ${noun}`,
		text: [
			'Are you sure you want to delete ',
			{ text: name ?? `this ${noun}`, bold: true },
			'? ',
			{ text: consequence, error: true },
		],
		confirmLabel: `Delete ${noun}`,
	};
}
