// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package hostservice

import (
	"context"
	"fmt"
	"time"

	sddaemon "github.com/coreos/go-systemd/v22/daemon"
)

const (
	statusPrefix        = "STATUS="
	extendTimeoutFormat = "EXTEND_TIMEOUT_USEC=%d"
	keepEnvironment     = false
)

type systemdNotifications struct{}

func Run(ctx context.Context, serve func(context.Context, Notifications) int) (int, error) {
	return serve(ctx, systemdNotifications{}), nil
}

func (notifications systemdNotifications) Ready() error {
	return notifications.send(sddaemon.SdNotifyReady)
}

func (notifications systemdNotifications) Stopping() error {
	return notifications.send(sddaemon.SdNotifyStopping)
}

func (notifications systemdNotifications) Status(text string) error {
	return notifications.send(statusPrefix + text)
}

func (notifications systemdNotifications) ExtendTimeout(timeout time.Duration) error {
	return notifications.send(fmt.Sprintf(extendTimeoutFormat, timeout.Microseconds()))
}

func (notifications systemdNotifications) Alive() error {
	return notifications.send(sddaemon.SdNotifyWatchdog)
}

func (systemdNotifications) WatchdogInterval() (time.Duration, error) {
	interval, err := sddaemon.SdWatchdogEnabled(keepEnvironment)
	if err != nil {
		return 0, fmt.Errorf("read the systemd watchdog interval: %w", err)
	}
	return interval, nil
}

func (systemdNotifications) send(state string) error {
	if _, err := sddaemon.SdNotify(keepEnvironment, state); err != nil {
		return fmt.Errorf("notify systemd %q: %w", state, err)
	}
	return nil
}
