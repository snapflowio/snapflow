/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type INestApplication,
	Logger,
	StandardSchemaValidationPipe,
	type Type,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
	ExpressAdapter,
	type NestExpressApplication,
} from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import express from 'express';
import { LoggerErrorInterceptor } from 'nestjs-pino';
import { AuditInterceptor } from './audit/interceptors/audit.interceptor';
import { authRequestHandler } from './auth/better-auth/auth-request-handler';
import type { Auth } from './auth/better-auth/better-auth.config';
import { BETTER_AUTH } from './auth/better-auth/better-auth.provider';
import { AUTH_BASE_PATH } from './auth/constants/auth-paths.constants';
import { API_GLOBAL_PREFIX } from './common/constants/api-path.constants';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { handleShutdownSignals } from './common/utils/concurrency/graceful-close.util';
import { errorMessage } from './common/utils/error/error.util';
import { ProcessRole } from './config/enums/process-role.enum';
import { TypedConfigService } from './config/services/typed-config.service';
import { currentProcess } from './config/utils/current-process.util';
import { configureBodyParsers } from './http/config/body-parsers.config';
import { resolveClientIpHeader } from './http/config/client-ip.config';
import { corsOptions } from './http/config/cors-options.config';
import { noStoreResponses } from './http/config/no-store.config';
import { createOpenApiDocument } from './http/config/openapi.config';
import { noIndexResponses } from './http/config/robots-header.config';
import { trustedProxyChain } from './http/config/trusted-proxy.config';
import { startTelemetry } from './telemetry';

const PROCESS_FAILURE_EXIT_CODE = 1;
const LISTEN_HOST = '0.0.0.0';
const AUTH_HANDLER_ROUTE = `${AUTH_BASE_PATH}/*splat`;
const processLogger = new Logger('Process');

const ROOT_MODULES = {
	[ProcessRole.API]: async () => (await import('./app.module')).ApiAppModule,
	[ProcessRole.WORKER]: async () =>
		(await import('./app.module')).WorkerAppModule,
	[ProcessRole.ALL]: async () => (await import('./app.module')).AllAppModule,
} satisfies Record<ProcessRole, () => Promise<Type>>;

export async function bootstrap() {
	startTelemetry();
	const running = handleShutdownSignals(processLogger);
	const { role, traits } = currentProcess();
	const rootModule = await ROOT_MODULES[role]();
	if (!traits.servesHttp) {
		await bootstrapWorker(rootModule, running);
		return;
	}
	const server = express();
	server.use(noIndexResponses);
	server.use(noStoreResponses);
	const app = await NestFactory.create<NestExpressApplication>(
		rootModule,
		new ExpressAdapter(server),
		{
			bufferLogs: true,
			bodyParser: false,
			rawBody: true,
			return503OnClosing: true,
			routeConflictPolicy: { duplicate: 'error' },
			routeResolutionStrategy: 'specificity',
		}
	);

	const configService = app.get(TypedConfigService);
	app.enableCors(corsOptions(configService.get('trustedWebOrigins')));
	app.set(
		'trust proxy',
		trustedProxyChain(configService.get('trustedProxyHops'))
	);
	server.use(resolveClientIpHeader);
	server.all(
		AUTH_HANDLER_ROUTE,
		authRequestHandler(app.get<Auth>(BETTER_AUTH))
	);
	configureBodyParsers(app);

	app.set('query parser', 'extended');

	app.useGlobalFilters(new AllExceptionsFilter());
	app.useGlobalInterceptors(new LoggerErrorInterceptor());
	app.useGlobalInterceptors(app.get(AuditInterceptor));
	app.useGlobalPipes(new StandardSchemaValidationPipe());

	app.setGlobalPrefix(API_GLOBAL_PREFIX);

	if (!configService.get('deployment').hosted) {
		SwaggerModule.setup(API_GLOBAL_PREFIX, app, () =>
			createOpenApiDocument(app, { serverUrl: `/${API_GLOBAL_PREFIX}` })
		);
	}

	running({
		apps: [app],
		graceSeconds: configService.get('shutdownGraceSeconds'),
	});

	const httpServer = app.getHttpServer();
	const httpTimeouts = configService.get('httpTimeouts');
	httpServer.keepAliveTimeout = httpTimeouts.keepAliveTimeoutMilliseconds;
	httpServer.headersTimeout = httpTimeouts.headersTimeoutMilliseconds;
	const port = configService.get('port');
	await app.listen(port, LISTEN_HOST);
	Logger.log(
		`Snapflow API is running on: http://${LISTEN_HOST}:${port}/${API_GLOBAL_PREFIX}`
	);
}

async function bootstrapWorker(
	module: Type,
	running: ReturnType<typeof handleShutdownSignals>
): Promise<void> {
	const app = await NestFactory.createApplicationContext(module, {
		bufferLogs: true,
	});
	const config = app.get(TypedConfigService);
	const health = await serveHealth(config.get('port'));
	running({
		apps: [app, health],
		graceSeconds: config.get('shutdownGraceSeconds'),
	});
	Logger.log(`Snapflow ${config.get('processRole')} process is running`);
}

async function serveHealth(port: number): Promise<INestApplication> {
	const { WorkerHealthModule } = await import('./health/worker-health.module');
	const app = await NestFactory.create(WorkerHealthModule);
	app.setGlobalPrefix(API_GLOBAL_PREFIX);
	await app.listen(port, LISTEN_HOST);
	return app;
}

function describeError(error: unknown): string {
	return error instanceof Error && error.stack
		? error.stack
		: errorMessage(error);
}

function failFast(kind: string, error: unknown): never {
	Logger.flush();
	processLogger.fatal(`${kind}: ${describeError(error)}`);
	process.exit(PROCESS_FAILURE_EXIT_CODE);
}

process.on('unhandledRejection', (reason: unknown) =>
	failFast('Unhandled promise rejection', reason)
);
process.on('uncaughtException', (error: Error) =>
	failFast('Uncaught exception', error)
);

bootstrap().catch((error: unknown) => failFast('API bootstrap failed', error));
