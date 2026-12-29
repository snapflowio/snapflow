/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { PostHog } from 'posthog-js/dist/module.no-external.js';
import type { ConsentState } from './consent-store';
import { PRIVATE_SESSION_RECORDING } from './session-recording';

const POSTHOG_STORAGE_PREFIX = 'ph_';
const AUTOCAPTURE_IGNORED_ATTRIBUTES = [
	'aria-label',
	'title',
	'alt',
	'placeholder',
	'value',
] as const;
const SECRET_URL_PARAMETERS = ['token'] as const;

export interface AnalyticsConfig {
	readonly projectKey: string;
	readonly host: string;
	readonly sessionRecording?: boolean;
}

let client: PostHog | undefined;
let pendingSync: Promise<void> = Promise.resolve();

async function startAnalytics(config: AnalyticsConfig): Promise<PostHog> {
	const [{ posthog }] = await Promise.all([
		import('posthog-js/dist/module.no-external.js'),
		config.sessionRecording && import('posthog-js/dist/posthog-recorder.js'),
	]);
	posthog.init(config.projectKey, {
		...(config.sessionRecording && PRIVATE_SESSION_RECORDING),
		api_host: config.host,
		person_profiles: 'identified_only',
		persistence: 'localStorage+cookie',
		autocapture: {
			element_attribute_ignorelist: [...AUTOCAPTURE_IGNORED_ATTRIBUTES],
		},
		mask_all_text: true,
		mask_personal_data_properties: true,
		custom_personal_data_properties: [...SECRET_URL_PARAMETERS],
		capture_pageview: 'history_change',
		capture_pageleave: true,
		disable_session_recording: true,
		disable_surveys: true,
		disable_external_dependency_loading: true,
		advanced_disable_feature_flags: true,
		cross_subdomain_cookie: false,
		opt_out_capturing_by_default: true,
		opt_out_persistence_by_default: true,
	});
	return posthog;
}

async function clearAnalyticsStorage(): Promise<void> {
	const cookies = await window.cookieStore.getAll();
	await Promise.all(
		cookies.flatMap(({ name }) =>
			name?.startsWith(POSTHOG_STORAGE_PREFIX)
				? [window.cookieStore.delete(name)]
				: []
		)
	);
	for (const storage of [window.localStorage, window.sessionStorage]) {
		for (const key of Object.keys(storage)) {
			if (key.startsWith(POSTHOG_STORAGE_PREFIX)) storage.removeItem(key);
		}
	}
}

async function applyAnalytics(
	config: AnalyticsConfig,
	consent: ConsentState | undefined
): Promise<void> {
	if (consent?.analytics) {
		client ??= await startAnalytics(config);
		client.opt_in_capturing({ captureEventName: false });
		if (config.sessionRecording) client.startSessionRecording();
		return;
	}
	if (client) {
		client.stopSessionRecording();
		client.opt_out_capturing();
		client.reset();
	}
	await clearAnalyticsStorage();
}

export function syncAnalytics(
	config: AnalyticsConfig,
	consent: ConsentState | undefined
): Promise<void> {
	const apply = () => applyAnalytics(config, consent);
	pendingSync = pendingSync.then(apply, apply);
	return pendingSync;
}
