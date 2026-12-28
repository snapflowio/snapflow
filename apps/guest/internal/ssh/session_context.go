// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package ssh

import (
	"context"
	"time"

	"github.com/gliderlabs/ssh"
	gossh "golang.org/x/crypto/ssh"
)

type sessionContext struct {
	ssh.Context
	channel context.Context
}

func (ctx sessionContext) Deadline() (time.Time, bool) { return ctx.channel.Deadline() }

func (ctx sessionContext) Done() <-chan struct{} { return ctx.channel.Done() }

func (ctx sessionContext) Err() error { return ctx.channel.Err() }

func (ctx sessionContext) Value(key any) any { return ctx.channel.Value(key) }

func handleSessionChannel(
	server *ssh.Server,
	connection *gossh.ServerConn,
	newChannel gossh.NewChannel,
	ctx ssh.Context,
) {
	channelContext, cancel := context.WithCancel(ctx)
	defer cancel()
	ssh.DefaultSessionHandler(server, connection, newChannel, sessionContext{Context: ctx, channel: channelContext})
}
