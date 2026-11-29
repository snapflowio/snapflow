// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/snapflowio/snapflow/internal/foundation/state"
)

const exitCheckInterval = time.Minute

type ExitConfig struct {
	StateDirectory string
	ChainRPCURL    string
}

type ExitSettler struct {
	service *Service
}

func NewExitSettler(cfg ExitConfig, store Store, hostKey *state.HostKey, opts ...Option) (*ExitSettler, error) {
	if store == nil || hostKey == nil {
		return nil, errors.New("settlement store and host key are required")
	}
	if cfg.StateDirectory == "" {
		return nil, errors.New("the settlement state directory is required")
	}
	configured := newOptions(opts)
	return &ExitSettler{service: &Service{
		log:            configured.logger.With(slog.String("component", componentName)),
		store:          store,
		host:           hostKey,
		stateDirectory: cfg.StateDirectory,
		chainEndpoint:  cfg.ChainRPCURL,
	}}, nil
}

func (settler *ExitSettler) Run(ctx context.Context) {
	service := settler.service
	if service.chainEndpoint == "" {
		return
	}
	defer service.closeChain()
	ticker := time.NewTicker(exitCheckInterval)
	defer ticker.Stop()
	for {
		service.selfSettleWhenDue(ctx)
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}
