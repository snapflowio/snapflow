// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package control

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	routeReadTimeout      = 30 * time.Second
	routeReadFailureDelay = time.Second
)

var errEmptyRouteRead = errors.New(
	"edge route table read returned neither a snapshot nor not-modified",
)

func (coordinator *Coordinator) runRouteRefresh(ctx context.Context) {
	failureBackoff := reconnect.DefaultBackoff()
	for ctx.Err() == nil {
		err := coordinator.refreshRoutes(ctx)
		if err == nil {
			failureBackoff.Reset()
			continue
		}
		coordinator.reportControlFailure(ctx, routeControlOperation, err)
		if !reconnect.Wait(ctx, max(routeReadFailureDelay, failureBackoff.Next())) {
			return
		}
	}
}

func (coordinator *Coordinator) refreshRoutes(ctx context.Context) error {
	knownDigest := coordinator.routes.Load().Digest()
	requestContext, cancel := context.WithTimeout(ctx, routeReadTimeout)
	defer cancel()
	read, err := coordinator.control.Routes(requestContext, knownDigest)
	if err != nil {
		coordinator.routes.RecordRefreshFailure()
		return err
	}
	if read.NotModified {
		coordinator.routeAvailability.Success(routeApplicationOperation)
		return nil
	}
	applyErr := errEmptyRouteRead
	if read.Snapshot != nil {
		applyErr = coordinator.routes.Apply(read.Snapshot)
	}
	if applyErr != nil {
		coordinator.routes.RecordRefreshFailure()
		coordinator.routeAvailability.Failure(routeApplicationOperation, applyErr)
		return fmt.Errorf("apply route table: %w", applyErr)
	}
	coordinator.routeAvailability.Success(routeApplicationOperation)
	coordinator.requestHeartbeat()
	return nil
}

func (coordinator *Coordinator) requestHeartbeat() {
	select {
	case coordinator.heartbeatRequests <- struct{}{}:
	default:
	}
}
