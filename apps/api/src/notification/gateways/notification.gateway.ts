/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	ForbiddenException,
	HttpException,
	Logger,
	OnModuleInit,
	UnauthorizedException,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import {
	OnGatewayInit,
	WebSocketGateway,
	WebSocketServer,
} from '@nestjs/websockets';
import { ORGANIZATION_CONTEXT_HEADER } from '@snapflow/organization-access';
import proxyAddr from 'proxy-addr';
import { type ExtendedError, Server, Socket } from 'socket.io';
import { AuthAddonService } from '../../auth/services/auth-addon.service';
import { OrganizationAccessService } from '../../auth/services/organization-access.service';
import { assertOrganizationContext } from '../../auth/utils/organization-context.util';
import { COMMON_ERROR_MESSAGES } from '../../common/constants/api-error-code.constants';
import { CommonErrorCode } from '../../common/enums/common-error-code.enum';
import {
	AUTH_CREDENTIAL_TYPES,
	impersonatorOf,
	isOrganizationAuthContext,
	type OrganizationAuthContext,
} from '../../common/types/organization-auth-context.types';
import { TypedConfigService } from '../../config/services/typed-config.service';
import {
	type TrustedProxy,
	trustedProxyChain,
} from '../../http/config/trusted-proxy.config';
import {
	FailedAuthenticationLimiter,
	presentedCredential,
} from '../../infra/rate-limit/services/failed-authentication-limiter.service';
import { permissionPairs } from '../../organization/utils/organization-permissions.util';
import {
	SANCTIONS_MEMBER_ACCESS_SUSPENDED_MESSAGE,
	SanctionsCaseErrorCode,
} from '../../settlement/constants/sanctions.constants';
import { holdsOwnerRole } from '../../settlement/queries/sanctions/member-organizations.query';
import { personAccessSuspended } from '../../settlement/queries/sanctions/person-access.query';
import {
	NOTIFICATION_LIMITS,
	ONLINE_USERS_ROOM,
	REALTIME_RESOURCE_READ_PERMISSIONS,
} from '../constants/notification.constants';
import {
	NotificationConnectionLimitError,
	NotificationConnectionsService,
} from '../services/notification-connections.service';
import { NotificationRedisService } from '../services/notification-redis.service';
import {
	credentialRoom,
	isOrganizationScopedRoom,
	memberRoom,
	type NotificationBroadcast,
	type NotificationCredential,
	NotificationEmitter,
	organizationRoom,
	resourceRoom,
	userRoom,
} from './notification-emitter.abstract';

interface NotificationSocketData {
	userId: string;
	credential: NotificationCredential;
	releaseConnection: () => void;
	stopRevalidation: () => void;
}

interface NotificationAuthorization {
	context: OrganizationAuthContext;
	organizationRooms: string[];
}

const ENGINE_OPEN_STATE = 'open';
const REALTIME_READ_PERMISSIONS = permissionPairs(
	REALTIME_RESOURCE_READ_PERMISSIONS
);

type NotificationSocket = Socket<never, never, never, NotificationSocketData>;
type NotificationHandshake = NotificationSocket['handshake'];

@WebSocketGateway({
	path: '/api/realtime/',
	transports: ['websocket'],
	maxHttpBufferSize: NOTIFICATION_LIMITS.maximumInboundMessageBytes,
	perMessageDeflate: false,
})
export class NotificationGateway
	extends NotificationEmitter
	implements OnGatewayInit, OnModuleInit
{
	private readonly logger = new Logger(NotificationGateway.name);
	private readonly trustedProxy: TrustedProxy;

	@WebSocketServer()
	server: Server;

	constructor(
		private readonly entityManager: EntityManager,
		private readonly authAddonService: AuthAddonService,
		private readonly organizationAccess: OrganizationAccessService,
		private readonly configService: TypedConfigService,
		private readonly connections: NotificationConnectionsService,
		private readonly notificationRedis: NotificationRedisService,
		private readonly failedAuthentication: FailedAuthenticationLimiter
	) {
		super();
		this.trustedProxy = trustedProxyChain(
			configService.get('trustedProxyHops')
		);
	}

	async onModuleInit(): Promise<void> {
		this.server.adapter(await this.notificationRedis.createSocketAdapter());
		this.logger.debug('Socket.io initialized with Redis adapter');
	}

	afterInit(server: Server) {
		this.logger.debug('WebSocket Gateway initialized');

		server.use((socket: NotificationSocket, next) => {
			void this.admit(socket).then(
				() => next(),
				(error: unknown) => {
					this.logger.warn('WebSocket authentication failed', error);
					next(handshakeError(error));
				}
			);
		});
	}

	private async admit(socket: NotificationSocket): Promise<void> {
		let releaseConnection: (() => void) | undefined;
		let stopRevalidation: (() => void) | undefined;
		try {
			const { context, organizationRooms } = await this.withRequestContext(() =>
				this.authorizeRooms(() =>
					this.failedAuthentication.guardAddress(
						proxyAddr(socket.request, this.trustedProxy),
						() => this.authorize(socket.handshake),
						presentedCredential(
							socket.request.headers,
							handshakeToken(socket.handshake)
						)
					)
				)
			);
			if (socket.conn.readyState !== ENGINE_OPEN_STATE) return;
			if (context.credential.type === AUTH_CREDENTIAL_TYPES.SESSION) {
				assertOrganizationContext(
					socket.handshake.auth[ORGANIZATION_CONTEXT_HEADER],
					context.organizationId
				);
			}
			releaseConnection = this.connections.acquire(context.userId);
			stopRevalidation = this.startRevalidation(socket);
			const credential = notificationCredential(context);
			socket.data = {
				userId: context.userId,
				credential,
				releaseConnection,
				stopRevalidation,
			};
			socket.conn.once('close', releaseConnection);
			socket.conn.once('close', stopRevalidation);
			await socket.join([
				userRoom(context.userId),
				credentialRoom(credential),
				...organizationRooms,
				...(isOwnDashboardSession(context) ? [ONLINE_USERS_ROOM] : []),
			]);
		} catch (error) {
			stopRevalidation?.();
			releaseConnection?.();
			throw error;
		}
	}

	async onlineUserIds(): Promise<string[]> {
		const sockets = await this.server.in(ONLINE_USERS_ROOM).fetchSockets();
		return [...new Set<string>(sockets.map(({ data }) => data.userId))];
	}

	protected broadcast(room: string): NotificationBroadcast {
		return this.server.to(room);
	}

	private async authorizeRooms(
		authorize: () => Promise<OrganizationAuthContext>
	): Promise<NotificationAuthorization> {
		const context = await authorize();
		if (
			!holdsOwnerRole(context.memberRoles) &&
			(await personAccessSuspended(this.entityManager.fork(), context.userId))
		) {
			throw new ForbiddenException({
				code: SanctionsCaseErrorCode.MEMBER_ACCESS_SUSPENDED,
				message: SANCTIONS_MEMBER_ACCESS_SUSPENDED_MESSAGE,
			});
		}
		const granted = await this.organizationAccess.grantedToContext(
			context,
			REALTIME_READ_PERMISSIONS
		);
		const resources = new Set(granted.map(({ resource }) => resource));
		return {
			context,
			organizationRooms: [
				organizationRoom(context.organizationId),
				memberRoom(context.organizationId, context.userId),
				...[...resources].map((resource) =>
					resourceRoom(context.organizationId, resource)
				),
			],
		};
	}

	private async authorize(
		handshake: NotificationHandshake
	): Promise<OrganizationAuthContext> {
		const token = handshakeToken(handshake);

		if (token) {
			const user = await this.authAddonService.authenticateApiKeyToken(token);
			if (!isOrganizationAuthContext(user)) throw new UnauthorizedException();
			return user;
		}

		this.assertTrustedOrigin(handshake);
		const session = await this.authAddonService.getSessionAuthContext(
			handshake.headers
		);
		if (!session) throw new UnauthorizedException();
		return session.user;
	}

	private assertTrustedOrigin(handshake: NotificationHandshake): void {
		const origin = handshake.headers.origin;
		const trustedOrigins = new Set(
			this.configService.get('trustedBrowserOrigins')
		);
		if (!origin || !trustedOrigins.has(origin))
			throw new UnauthorizedException();
	}

	private startRevalidation(socket: NotificationSocket): () => void {
		let revalidating = false;
		const timer = setInterval(() => {
			if (!socket.connected) {
				clearInterval(timer);
				return;
			}
			if (revalidating) return;
			revalidating = true;
			void this.reauthorize(socket).finally(() => {
				revalidating = false;
			});
		}, NOTIFICATION_LIMITS.authorizationRevalidationMilliseconds);
		timer.unref();
		return () => clearInterval(timer);
	}

	private async reauthorize(socket: NotificationSocket): Promise<void> {
		try {
			const { context, organizationRooms } = await this.withRequestContext(() =>
				this.authorizeRooms(() => this.authorize(socket.handshake))
			);
			if (!sameIdentity(context, socket.data)) {
				socket.disconnect(true);
				return;
			}
			for (const room of [...socket.rooms]) {
				if (
					isOrganizationScopedRoom(room) &&
					!organizationRooms.includes(room)
				) {
					await socket.leave(room);
				}
			}
			await socket.join(organizationRooms);
		} catch (error) {
			this.logger.warn(
				`WebSocket authorization revalidation failed for ${socket.data.userId}`,
				error
			);
			socket.disconnect(true);
		}
	}

	private withRequestContext<T>(work: () => Promise<T>): Promise<T> {
		return RequestContext.create(this.entityManager, work);
	}
}

function notificationCredential({
	credential,
}: OrganizationAuthContext): NotificationCredential {
	return { type: credential.type, id: credential.id };
}

function isOwnDashboardSession({
	credential,
}: OrganizationAuthContext): boolean {
	return (
		credential.type === AUTH_CREDENTIAL_TYPES.SESSION &&
		impersonatorOf(credential) === null
	);
}

function sameIdentity(
	context: OrganizationAuthContext,
	data: Pick<NotificationSocketData, 'userId' | 'credential'>
): boolean {
	return (
		context.userId === data.userId &&
		context.credential.type === data.credential.type &&
		context.credential.id === data.credential.id
	);
}

function handshakeToken(handshake: NotificationHandshake): string {
	return typeof handshake.auth.token === 'string'
		? handshake.auth.token.trim()
		: '';
}

function handshakeError(error: unknown): ExtendedError {
	if (
		error instanceof ConflictException ||
		error instanceof ForbiddenException
	) {
		return Object.assign(new Error(error.message), {
			data: error.getResponse(),
		});
	}
	const code = handshakeErrorCode(error);
	return Object.assign(new Error(COMMON_ERROR_MESSAGES[code]), {
		data: { code },
	});
}

function handshakeErrorCode(error: unknown): CommonErrorCode {
	if (
		error instanceof ThrottlerException ||
		error instanceof NotificationConnectionLimitError
	) {
		return CommonErrorCode.RATE_LIMITED;
	}
	if (error instanceof HttpException) return CommonErrorCode.UNAUTHORIZED;
	return CommonErrorCode.SERVICE_UNAVAILABLE;
}
