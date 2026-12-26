/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { HttpStatus } from '@nestjs/common';
import { type Request, type Response, raw } from 'express';
import {
	GITHUB_WEBHOOK,
	WEBHOOK_DELIVERY_HEADERS,
	WEBHOOK_EVENT_HEADERS,
} from '../constants/auto-deploy.constants';
import { AUTO_DEPLOY_ERRORS } from '../exceptions/auto-deploy.exception';
import { bitbucketPushSchema, gitPushSchema } from '../schemas/git-push.schema';
import { type DeployEvent, DeployEventKind } from '../types/deploy-event.types';
import { bitbucketPushes, gitPush } from './git-push.util';
import { imagePushes } from './image-push.util';
import { pullRequestHook } from './pull-request-hook.util';

const FORM_MEDIA_TYPE = 'application/x-www-form-urlencoded';
const FORM_PAYLOAD_FIELD = 'payload';

const readGithubBody = raw({
	limit: GITHUB_WEBHOOK.BODY_LIMIT,
	type: () => true,
});

export async function githubWebhookBody(
	request: Request,
	response: Response
): Promise<Buffer> {
	await new Promise<void>((resolve, reject) => {
		readGithubBody(request, response, (error?: unknown) =>
			error ? reject(bodyFailure(error)) : resolve()
		);
	});
	return webhookBody(request);
}

function bodyFailure(error: unknown): unknown {
	return error instanceof Error &&
		'status' in error &&
		error.status === HttpStatus.PAYLOAD_TOO_LARGE
		? AUTO_DEPLOY_ERRORS.payloadTooLarge()
		: AUTO_DEPLOY_ERRORS.payloadInvalid();
}

export function webhookBody({ body }: Request): Buffer {
	return Buffer.isBuffer(body) ? body : Buffer.alloc(0);
}

export function webhookDeliveryId(request: Request): string | null {
	for (const header of WEBHOOK_DELIVERY_HEADERS) {
		const id = request.get(header);
		if (id) return `${header}:${id}`;
	}
	return null;
}

export function webhookPayload(request: Request): unknown {
	const body = webhookBody(request).toString('utf8');
	const text = request.is(FORM_MEDIA_TYPE)
		? (new URLSearchParams(body).get(FORM_PAYLOAD_FIELD) ?? '')
		: body;
	if (text.trim() === '') return null;
	try {
		return JSON.parse(text);
	} catch {
		throw AUTO_DEPLOY_ERRORS.payloadInvalid();
	}
}

export function deployEvent(request: Request): DeployEvent {
	const payload = webhookPayload(request);
	const pullRequest = pullRequestHook(request, payload);
	if (pullRequest) return { kind: DeployEventKind.PULL_REQUEST, pullRequest };
	const push = gitPushSchema.safeParse(payload).data;
	if (push) {
		return { kind: DeployEventKind.GIT_PUSH, pushes: [gitPush(push)] };
	}
	const bitbucket = bitbucketPushSchema.safeParse(payload).data;
	if (bitbucket) {
		return {
			kind: DeployEventKind.GIT_PUSH,
			pushes: bitbucketPushes(bitbucket),
		};
	}
	const images = imagePushes(payload);
	if (images) return { kind: DeployEventKind.IMAGE_PUSH, images };
	return {
		kind: WEBHOOK_EVENT_HEADERS.some((header) => request.headers[header])
			? DeployEventKind.UNSUPPORTED
			: DeployEventKind.REQUEST,
	};
}
