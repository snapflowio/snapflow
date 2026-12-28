// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"
	"time"

	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
)

const (
	watchdogPingsPerInterval = 2
	watchdogProbeFraction    = 4
)

type healthProbe interface {
	Health(ctx context.Context) []vmruntime.ServiceHealth
}

type watchdog struct {
	ticker  *time.Ticker
	timeout time.Duration
}

func (daemon *Daemon) startWatchdog() *watchdog {
	if err := daemon.notifications.Ready(); err != nil {
		daemon.logger.Warn("Failed to report readiness to the service manager", "error", err)
	}
	interval, err := daemon.notifications.WatchdogInterval()
	if err != nil {
		daemon.logger.Warn("Failed to read the watchdog interval", "error", err)
		return &watchdog{}
	}
	if interval <= 0 {
		return &watchdog{}
	}
	return &watchdog{
		ticker:  time.NewTicker(interval / watchdogPingsPerInterval),
		timeout: interval / watchdogProbeFraction,
	}
}

func (dog *watchdog) ticks() <-chan time.Time {
	if dog.ticker == nil {
		return nil
	}
	return dog.ticker.C
}

func (dog *watchdog) stop() {
	if dog.ticker != nil {
		dog.ticker.Stop()
	}
}

func (daemon *Daemon) ping(ctx context.Context, dog *watchdog, probe healthProbe) {
	probeContext, cancel := context.WithTimeout(ctx, dog.timeout)
	defer cancel()
	for _, service := range probe.Health(probeContext) {
		if !service.Healthy {
			daemon.logger.Warn("Withholding the watchdog ping; the runtime is unhealthy",
				"service", service.Name, "error", service.Error)
			return
		}
	}
	if err := daemon.notifications.Alive(); err != nil {
		daemon.logger.Warn("Failed to ping the watchdog", "error", err)
	}
}

func (daemon *Daemon) notifyStopping() {
	if err := daemon.notifications.Stopping(); err != nil {
		daemon.logger.Warn("Failed to report shutdown to the service manager", "error", err)
	}
}

func (daemon *Daemon) reportStatus(status string) {
	daemon.logNotification(daemon.notifications.Status(status))
}

func (daemon *Daemon) extendStartup(limit time.Duration) {
	daemon.logNotification(daemon.notifications.ExtendTimeout(limit))
}

func (daemon *Daemon) logNotification(err error) {
	if err != nil {
		daemon.logger.Warn("Failed to notify the service manager", "error", err)
	}
}
