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

	"golang.org/x/sys/windows/svc"
)

type consoleNotifications struct{}

func (consoleNotifications) Ready() error                             { return nil }
func (consoleNotifications) Stopping() error                          { return nil }
func (consoleNotifications) Status(string) error                      { return nil }
func (consoleNotifications) ExtendTimeout(time.Duration) error        { return nil }
func (consoleNotifications) Alive() error                             { return nil }
func (consoleNotifications) WatchdogInterval() (time.Duration, error) { return 0, nil }

type serviceNotifications struct {
	consoleNotifications
	context context.Context
	reports chan<- svc.Status
}

func (notifications serviceNotifications) Ready() error {
	return notifications.report(svc.Status{State: svc.Running, Accepts: acceptedControls})
}

func (notifications serviceNotifications) Stopping() error {
	if notifications.context.Err() != nil {
		return nil
	}
	return notifications.report(svc.Status{State: svc.StopPending, WaitHint: milliseconds(stopTimeout)})
}

func (notifications serviceNotifications) ExtendTimeout(timeout time.Duration) error {
	return notifications.report(startPending(timeout))
}

func (notifications serviceNotifications) report(status svc.Status) error {
	select {
	case notifications.reports <- status:
		return nil
	case <-notifications.context.Done():
		return fmt.Errorf("report the service state: %w", notifications.context.Err())
	}
}
