// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"
	"sync"

	"github.com/snapflowio/snapflow/internal/billing/settlement"
)

func (daemon *Daemon) settleExitsUntilSession(ctx context.Context, ready *foundation) (func(), error) {
	settler, err := settlement.NewExitSettler(
		settlement.ExitConfig{
			StateDirectory: daemon.cfg.Machine.StateDirectory,
			ChainRPCURL:    daemon.cfg.Settlement.ChainRPCURL,
		},
		ready.database,
		ready.identity.HostKey,
		settlement.WithLogger(daemon.logger),
	)
	if err != nil {
		return nil, err
	}
	exitContext, cancel := context.WithCancel(ctx)
	var running sync.WaitGroup
	running.Go(func() { settler.Run(exitContext) })
	return func() {
		cancel()
		running.Wait()
	}, nil
}
