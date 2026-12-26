// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package edge

import (
	"context"
	"errors"
	"fmt"
	"time"
)

type drainPlan struct {
	begin        func(context.Context)
	complete     func() bool
	timeout      time.Duration
	pollInterval time.Duration
}

type componentResult struct {
	name string
	err  error
}

type stopGroup struct {
	cancel  context.CancelFunc
	results chan componentResult
	pending int
}

func startGroup(parent context.Context, components []registration) *stopGroup {
	ctx, cancel := context.WithCancel(parent)
	group := &stopGroup{cancel: cancel, results: make(chan componentResult, len(components)), pending: len(components)}
	for _, registered := range components {
		go func() {
			group.results <- componentResult{name: registered.name, err: registered.component.Run(ctx)}
		}()
	}
	return group
}

func (group *stopGroup) stop(resultErr, parentErr error) error {
	group.cancel()
	for ; group.pending > 0; group.pending-- {
		resultErr = errors.Join(resultErr, componentError(<-group.results, parentErr))
	}
	return resultErr
}

func supervise(parent context.Context, components registry, drain drainPlan) error {
	base := context.WithoutCancel(parent)
	serving := startGroup(base, components.serving())
	defer serving.cancel()
	finishing := startGroup(base, components.finishing())
	defer finishing.cancel()

	var resultErr error
	select {
	case first := <-serving.results:
		serving.pending--
		resultErr = componentError(first, nil)
	case first := <-finishing.results:
		finishing.pending--
		resultErr = componentError(first, nil)
	case <-parent.Done():
		drain.begin(base)
		drain.wait()
	}
	resultErr = serving.stop(resultErr, parent.Err())
	resultErr = finishing.stop(resultErr, parent.Err())
	if parent.Err() != nil {
		return nil
	}
	return resultErr
}

func (drain drainPlan) wait() {
	deadline := time.NewTimer(drain.timeout)
	defer deadline.Stop()
	ticker := time.NewTicker(drain.pollInterval)
	defer ticker.Stop()
	for {
		if drain.complete() {
			return
		}
		select {
		case <-deadline.C:
			return
		case <-ticker.C:
		}
	}
}

func componentError(result componentResult, parentErr error) error {
	if result.err != nil {
		if parentErr != nil && errors.Is(result.err, context.Canceled) {
			return nil
		}
		return fmt.Errorf("%s: %w", result.name, result.err)
	}
	if parentErr == nil {
		return fmt.Errorf("%s stopped unexpectedly", result.name)
	}
	return nil
}
