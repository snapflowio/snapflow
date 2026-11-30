// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"
	"errors"
	"log/slog"
	"sync"

	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/foundation/systemd"
	"github.com/snapflowio/snapflow/internal/network/control"
)

type Daemon struct {
	cfg           *config.Config
	options       options
	logger        *slog.Logger
	notifier      systemd.SocketNotifier
	closers       closers
	client        *control.Client
	settingsMu    sync.Mutex
	hostSettings  state.HostSettings
	trafficTarget hostNetworkApplier
}

func New(cfg *config.Config, opts ...Option) (*Daemon, error) {
	if cfg == nil {
		return nil, errors.New("the Snapflow configuration is required")
	}
	if err := cfg.Validate(); err != nil {
		return nil, err
	}
	configured := newOptions(opts)
	return &Daemon{cfg: cfg, options: configured, logger: configured.logger}, nil
}

func (daemon *Daemon) Run(ctx context.Context) error {
	defer daemon.closers.closeAll(daemon.logger)
	return daemon.run(ctx)
}
