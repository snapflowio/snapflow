/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { PrometheusExporter } from '@opentelemetry/exporter-prometheus';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { ExpressInstrumentation } from '@opentelemetry/instrumentation-express';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { IORedisInstrumentation } from '@opentelemetry/instrumentation-ioredis';
import { NestInstrumentation } from '@opentelemetry/instrumentation-nestjs-core';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';
import { PinoInstrumentation } from '@opentelemetry/instrumentation-pino';
import { RuntimeNodeInstrumentation } from '@opentelemetry/instrumentation-runtime-node';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { NodeSDK } from '@opentelemetry/sdk-node';
import {
	BatchSpanProcessor,
	NoopSpanProcessor,
	type Span,
} from '@opentelemetry/sdk-trace';
import {
	ATTR_DEPLOYMENT_ENVIRONMENT_NAME,
	ATTR_SERVICE_INSTANCE_ID,
	ATTR_SERVICE_NAME,
	ATTR_URL_FULL,
	ATTR_URL_PATH,
	ATTR_URL_QUERY,
} from '@opentelemetry/semantic-conventions';
import { register as registerImportHooks } from 'import-in-the-middle/register-hooks.mjs';
import { currentProcess } from './config/utils/current-process.util';
import {
	redactQuery,
	redactUrl,
} from './infra/logging/utils/secret-redaction.util';
import { METRICS_ENDPOINT_PATH } from './infra/metrics/constants/metrics.constants';

const SERVICE_NAME_PREFIX = 'snapflow';
const INSTRUMENTED_MODULES = [
	'pg',
	'pg-pool',
	'ioredis',
	'express',
	'pino',
	'@nestjs/core',
];
const TELEMETRY_SDK: unique symbol = Symbol.for('snapflow.api.telemetry-sdk');

const URL_ATTRIBUTE_REDACTIONS: ReadonlyMap<string, (value: string) => string> =
	new Map([
		[ATTR_URL_FULL, redactUrl],
		[ATTR_URL_PATH, redactUrl],
		[ATTR_URL_QUERY, redactQuery],
	]);

const telemetryState: typeof globalThis & { [TELEMETRY_SDK]?: NodeSDK } =
	globalThis;

class UrlRedactingSpanProcessor extends NoopSpanProcessor {
	onEnding(span: Span): void {
		for (const [attribute, redact] of URL_ATTRIBUTE_REDACTIONS) {
			const value = span.attributes[attribute];
			if (typeof value === 'string')
				span.setAttribute(attribute, redact(value));
		}
	}
}

export function startTelemetry(): void {
	const { role, profile, values } = currentProcess();
	const tracesEndpoint = values.OTEL_EXPORTER_OTLP_ENDPOINT;
	const metricsPort = values.METRICS_PORT;
	if (
		(!tracesEndpoint && metricsPort === undefined) ||
		telemetryState[TELEMETRY_SDK]
	) {
		return;
	}
	registerImportHooks({ include: INSTRUMENTED_MODULES });
	const telemetrySdk = new NodeSDK({
		resource: resourceFromAttributes({
			[ATTR_SERVICE_NAME]: `${SERVICE_NAME_PREFIX}-${role}`,
			[ATTR_DEPLOYMENT_ENVIRONMENT_NAME]: profile.name,
			[ATTR_SERVICE_INSTANCE_ID]: randomUUID(),
		}),
		instrumentations: [
			new RuntimeNodeInstrumentation(),
			new PinoInstrumentation({ disableLogSending: true }),
			new HttpInstrumentation({ requireParentforOutgoingSpans: true }),
			new ExpressInstrumentation(),
			new NestInstrumentation(),
			new IORedisInstrumentation({ requireParentSpan: true }),
			new PgInstrumentation({ requireParentSpan: true }),
		],
		spanProcessors: tracesEndpoint
			? [
					new UrlRedactingSpanProcessor(),
					new BatchSpanProcessor({ exporter: new OTLPTraceExporter() }),
				]
			: [],
		logRecordProcessors: [],
		metricReaders:
			metricsPort === undefined
				? []
				: [
						new PrometheusExporter({
							host: values.METRICS_HOST,
							port: metricsPort,
							endpoint: METRICS_ENDPOINT_PATH,
							withoutScopeInfo: true,
						}),
					],
	});
	telemetrySdk.start();
	telemetryState[TELEMETRY_SDK] = telemetrySdk;
}

export async function stopTelemetry(): Promise<void> {
	const sdk = telemetryState[TELEMETRY_SDK];
	telemetryState[TELEMETRY_SDK] = undefined;
	if (sdk) {
		await sdk.shutdown();
	}
}
