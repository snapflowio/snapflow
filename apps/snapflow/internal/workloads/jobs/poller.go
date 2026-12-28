// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/snapflow/libs/api-client-go/apivalidation"
	"github.com/snapflowio/tunnel-go/reconnect"
	"golang.org/x/sync/semaphore"
)

const (
	minimumIdlePollDelay = time.Second
	pollOperation        = "poll jobs"
	pollLimit            = 10
	pollJobsSchema       = "PollJobs"
	heldJobIDsProperty   = "heldJobIds"
)

type Poller struct {
	log       *slog.Logger
	executor  *Executor
	client    *control.Client
	activity  pollActivity
	heldLimit int
}

func NewPoller(client *control.Client, executor *Executor) (*Poller, error) {
	heldLimit, err := apivalidation.MaximumItems(pollJobsSchema, heldJobIDsProperty)
	if err != nil {
		return nil, err
	}
	return &Poller{
		log:       slog.Default().With(slog.String("component", "poller")),
		executor:  executor,
		client:    client,
		activity:  pollActivity{changed: make(chan struct{})},
		heldLimit: heldLimit,
	}, nil
}

func (s *Poller) Drain(ctx context.Context, drained func() error) error {
	return s.activity.drain(ctx, drained)
}

func (s *Poller) Run(ctx context.Context) error {
	var workers sync.WaitGroup
	defer workers.Wait()
	slots := semaphore.NewWeighted(pollLimit)
	failures := reconnect.DefaultBackoff()
	dispatch := func(job polledJob) {
		release := sync.OnceFunc(func() { slots.Release(1) })
		s.executor.outbox.Hold(&job.Job)
		s.activity.begin()
		workers.Go(func() {
			defer s.activity.end()
			defer release()
			if yieldsPollSlot(job.Job) {
				release()
			}
			s.executor.Execute(ctx, &job.Job, job.payload)
		})
	}

	s.log.InfoContext(ctx, "Starting job poller")
	defer s.log.InfoContext(ctx, "Job poller stopped")
	for {
		if slots.Acquire(ctx, 1) != nil || !s.activity.beginPoll(ctx) {
			return nil
		}
		free := 1
		for free < pollLimit && slots.TryAcquire(1) {
			free++
		}
		jobs, revoked, next, err := s.pollOnce(ctx, free, &failures)
		s.executor.revoke(revoked)
		jobs = jobs[:min(len(jobs), free)]
		for _, job := range jobs {
			dispatch(job)
		}
		s.activity.end()
		slots.Release(int64(free - len(jobs)))
		if err != nil || !next {
			return err
		}
	}
}

func (s *Poller) pollOnce(ctx context.Context, limit int, failures *reconnect.Backoff) ([]polledJob, []uuid.UUID, bool, error) {
	pollStartedAt := time.Now()
	jobs, revoked, err := s.pollJobs(ctx, limit)
	switch {
	case err == nil:
		failures.Reset()
	case ctx.Err() != nil:
		return nil, nil, false, nil
	case errors.Is(err, control.ErrMachineRemoved):
		return nil, nil, false, err
	default:
		s.log.ErrorContext(ctx, "Failed to poll jobs", "error", err)
		return nil, nil, reconnect.Wait(ctx, failures.Next()), nil
	}
	if len(revoked) > 0 {
		s.log.InfoContext(ctx, "Control plane cancelled held jobs", "count", len(revoked))
	}
	if len(jobs) > 0 {
		s.log.DebugContext(ctx, "Received jobs", "count", len(jobs))
		return jobs, revoked, true, nil
	}
	return nil, revoked, waitForMinimumPollCycle(ctx, pollStartedAt, minimumIdlePollDelay), nil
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

func (s *Poller) pollJobs(ctx context.Context, limit int) ([]polledJob, []uuid.UUID, error) {
	held, err := s.heldJobIDs(ctx)
	if err != nil {
		return nil, nil, err
	}
	timeout, claims := int32(control.LongPollWait.Seconds()), int32(limit)
	response, err := s.client.PollJobsWithResponse(ctx, apiclient.PollJobs{Timeout: &timeout, Limit: &claims, HeldJobIds: held})
	if err := apierror.CheckResponse(pollOperation, response, err); err != nil {
		if apierror.HasStatus(err, http.StatusRequestTimeout) {
			return nil, nil, nil
		}
		return nil, nil, control.CheckRemoved(err)
	}
	if response.JSON200 == nil {
		return nil, nil, nil
	}
	var raw struct {
		Jobs []struct {
			Payload json.RawMessage `json:"payload"`
		} `json:"jobs"`
	}
	if err := json.Unmarshal(response.Body, &raw); err != nil {
		return nil, nil, fmt.Errorf("%s: decode the job payloads: %w", pollOperation, err)
	}
	if len(raw.Jobs) != len(response.JSON200.Jobs) {
		return nil, nil, fmt.Errorf("%s: the job payloads do not match the jobs", pollOperation)
	}
	jobs := make([]polledJob, len(response.JSON200.Jobs))
	for index, job := range response.JSON200.Jobs {
		jobs[index] = polledJob{Job: job, payload: raw.Jobs[index].Payload}
	}
	return jobs, response.JSON200.RevokedJobIds, nil
}

func (s *Poller) heldJobIDs(ctx context.Context) ([]uuid.UUID, error) {
	held, err := s.executor.outbox.HeldJobIDs(ctx)
	if err != nil {
		return nil, err
	}
	ids := make([]uuid.UUID, min(len(held), s.heldLimit))
	for index := range ids {
		if ids[index], err = uuid.Parse(held[index]); err != nil {
			return nil, fmt.Errorf("%s: parse held job %q: %w", pollOperation, held[index], err)
		}
	}
	return ids, nil
}

type polledJob struct {
	apiclient.Job
	payload json.RawMessage
}
