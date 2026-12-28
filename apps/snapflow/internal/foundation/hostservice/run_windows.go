// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package hostservice

import (
	"context"
	"errors"
	"fmt"
	"time"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/svc"
)

const (
	stopTimeout       = 470 * time.Second
	initialStartLimit = 5 * time.Minute
	serviceSpecific   = true
	acceptedControls  = svc.AcceptStop | svc.AcceptPreShutdown
)

var errNotService = errors.New("this process does not run as a Windows service")

func Run(ctx context.Context, serve func(context.Context, Notifications) int) (int, error) {
	managed, err := svc.IsWindowsService()
	if err != nil {
		return 0, fmt.Errorf("detect the Windows service manager: %w", err)
	}
	if !managed {
		return serve(ctx, consoleNotifications{}), nil
	}
	service := &serviceHandler{context: ctx, serve: serve, reports: make(chan svc.Status)}
	if err := svc.Run(ServiceUnit, service); err != nil {
		return 0, fmt.Errorf("run the %s service: %w", ServiceUnit, err)
	}
	return service.exitCode, nil
}

func StopTimeout(context.Context) (time.Duration, error) {
	managed, err := svc.IsWindowsService()
	if err != nil {
		return 0, fmt.Errorf("detect the Windows service manager: %w", err)
	}
	if !managed {
		return 0, errNotService
	}
	return stopTimeout, nil
}

type serviceHandler struct {
	context  context.Context
	serve    func(context.Context, Notifications) int
	reports  chan svc.Status
	exitCode int
}

func (service *serviceHandler) Execute(
	_ []string,
	requests <-chan svc.ChangeRequest,
	changes chan<- svc.Status,
) (bool, uint32) {
	serveContext, cancel := context.WithCancel(service.context)
	defer cancel()
	finished := make(chan int, 1)
	go func() {
		finished <- service.serve(serveContext, serviceNotifications{context: serveContext, reports: service.reports})
	}()
	session := &serviceSession{changes: changes, cancel: cancel, current: startPending(initialStartLimit)}
	changes <- session.current
	for {
		select {
		case code := <-finished:
			service.exitCode = code
			if session.stopping || code == 0 {
				return !serviceSpecific, uint32(windows.NO_ERROR)
			}
			return serviceSpecific, uint32(code)
		case next := <-service.reports:
			session.report(next)
		case request := <-requests:
			session.control(request.Cmd)
		}
	}
}

type serviceSession struct {
	changes  chan<- svc.Status
	cancel   context.CancelFunc
	current  svc.Status
	stopping bool
}

func (session *serviceSession) report(next svc.Status) {
	if session.stopping {
		return
	}
	if next.State != svc.Running {
		next.CheckPoint = session.current.CheckPoint + 1
	}
	session.current = next
	session.changes <- next
}

func (session *serviceSession) control(command svc.Cmd) {
	if command == svc.Stop || command == svc.PreShutdown {
		session.stopping = true
		session.current = svc.Status{State: svc.StopPending, WaitHint: milliseconds(stopTimeout)}
		session.cancel()
	}
	session.changes <- session.current
}

func startPending(limit time.Duration) svc.Status {
	return svc.Status{State: svc.StartPending, Accepts: acceptedControls, WaitHint: milliseconds(limit)}
}

func milliseconds(duration time.Duration) uint32 {
	return uint32(duration.Milliseconds())
}
