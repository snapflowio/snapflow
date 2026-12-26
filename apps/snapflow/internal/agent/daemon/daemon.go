// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"
	"log/slog"
	"sync"
	"time"

	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
)

type Daemon struct {
	cfg            *config.Config
	version        string
	logger         *slog.Logger
	closers        closers
	client         *control.Client
	settingsMu     sync.Mutex
	hostSettings   state.HostSettings
	trafficTarget  machineNetworkApplier
	reportedUpdate string
	stopTimeout    time.Duration
	notifications  hostservice.Notifications
}

func New(cfg *config.Config, version string, notifications hostservice.Notifications) *Daemon {
	return &Daemon{cfg: cfg, version: version, logger: slog.Default(), notifications: notifications}
}

func (daemon *Daemon) Run(ctx context.Context) error {
	defer daemon.closers.closeAll(daemon.logger)
	return daemon.run(ctx)
}
