/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import { payloadText } from './webhook-payload.schema';

const githubPackageSchema = z.object({
	package_version: z.object({
		package_url: payloadText,
		container_metadata: z
			.object({ tag: z.object({ name: payloadText.nullish() }).nullish() })
			.nullish(),
	}),
});

const githubSenderSchema = z.object({ login: payloadText }).nullish();

export const githubPackagePushSchema = z.union([
	z
		.object({
			registry_package: githubPackageSchema,
			sender: githubSenderSchema,
		})
		.transform(({ registry_package: published, sender }) => ({
			version: published.package_version,
			sender,
		})),
	z
		.object({ package: githubPackageSchema, sender: githubSenderSchema })
		.transform(({ package: published, sender }) => ({
			version: published.package_version,
			sender,
		})),
]);

export const dockerHubPushSchema = z.object({
	push_data: z.object({ tag: payloadText, pusher: payloadText.nullish() }),
	repository: z.object({ repo_name: payloadText }),
});

export const registryNotificationSchema = z.object({
	events: z.array(
		z.object({
			action: z.string(),
			target: z.object({
				repository: payloadText.nullish(),
				tag: payloadText.nullish(),
			}),
			request: z.object({ host: payloadText.nullish() }).nullish(),
			actor: z.object({ name: payloadText.nullish() }).nullish(),
		})
	),
});

export const imageReferenceSchema = z.object({ image: payloadText });
