// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/network/control"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
	"github.com/snapflowio/tunnel-go/reconnect"
	"golang.org/x/sync/semaphore"
)

const (
	pollRetryDelay       = 5 * time.Second
	minimumIdlePollDelay = time.Second
	pollOperation        = "poll jobs"
	pollLimit            = 10
)

type Poller struct {
	log      *slog.Logger
	executor *Executor
	client   *control.Client
}

func NewPoller(client *control.Client, executor *Executor) *Poller {
	return &Poller{
		log:      slog.Default().With(slog.String("component", "poller")),
		executor: executor,
		client:   client,
	}
}

func (s *Poller) Run(ctx context.Context) error {
	var workers sync.WaitGroup
	defer workers.Wait()
	slots := semaphore.NewWeighted(pollLimit)
	dispatch := func(job apiclient.Job) {
		workers.Go(func() {
			defer slots.Release(1)
			s.executor.Execute(ctx, &job)
		})
	}

	s.log.InfoContext(ctx, "Starting job poller")
	defer s.log.InfoContext(ctx, "Job poller stopped")
	for {
		if slots.Acquire(ctx, 1) != nil {
			return nil
		}
		free := 1
		for free < pollLimit && slots.TryAcquire(1) {
			free++
		}
		jobs, next, err := s.pollOnce(ctx, free)
		jobs = jobs[:min(len(jobs), free)]
		for _, job := range jobs {
			dispatch(job)
		}
		slots.Release(int64(free - len(jobs)))
		if err != nil || !next {
			return err
		}
	}
}

func (s *Poller) pollOnce(ctx context.Context, limit int) ([]apiclient.Job, bool, error) {
	pollStartedAt := time.Now()
	jobs, err := s.pollJobs(ctx, limit)
	switch {
	case err == nil:
	case ctx.Err() != nil:
		return nil, false, nil
	case errors.Is(err, control.ErrMachineRemoved):
		return nil, false, err
	default:
		s.log.ErrorContext(ctx, "Failed to poll jobs", "error", err)
		return nil, reconnect.Wait(ctx, pollRetryDelay), nil
	}
	if len(jobs) > 0 {
		s.log.DebugContext(ctx, "Received jobs", "count", len(jobs))
		return jobs, true, nil
	}
	return nil, waitForMinimumPollCycle(ctx, pollStartedAt, minimumIdlePollDelay), nil
}

func waitForMinimumPollCycle(
	ctx context.Context,
	startedAt time.Time,
	minimumDuration time.Duration,
) bool {
	remaining := minimumDuration - time.Since(startedAt)
	if remaining <= 0 {
		return true
	}
	return reconnect.Wait(ctx, remaining)
}

func (s *Poller) pollJobs(ctx context.Context, limit int) ([]apiclient.Job, error) {
	timeout := float32(control.LongPollWait.Seconds())
	requested := float32(limit)
	response, err := s.client.PollJobsWithResponse(ctx, &apiclient.PollJobsParams{Timeout: &timeout, Limit: &requested})
	if err := apierror.CheckResponse(pollOperation, response, err); err != nil {
		if apierror.HasStatus(err, http.StatusRequestTimeout) {
			return nil, nil
		}
		return nil, control.CheckRemoved(err)
	}
	if response.JSON200 == nil {
		return nil, nil
	}
	return response.JSON200.Jobs, nil
}
