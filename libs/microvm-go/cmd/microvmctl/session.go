// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/engine"
	"github.com/snapflowio/microvm-go/guest"
)

const (
	initialGeneration  = 1
	cleanupTimeout     = 2 * time.Minute
	phaseColumnWidth   = 10
	outcomeColumnWidth = len(outcomeUnsupported)
)

type session struct {
	engine  *engine.Engine
	created []string
	stop    context.CancelFunc
	running sync.WaitGroup
	runErr  error
}

func openSession(ctx context.Context, flags sessionFlags) (*session, error) {
	dataDir, err := flags.absoluteDataDir()
	if err != nil {
		return nil, err
	}
	if err := refuseActiveSnapflowd(ctx); err != nil {
		return nil, err
	}
	flags.assets.Isolation, err = flags.selectIsolation(dataDir)
	if err != nil {
		return nil, err
	}
	cfg, err := engineConfig(dataDir, flags)
	if err != nil {
		return nil, err
	}
	logger := slog.New(slog.NewTextHandler(os.Stderr, nil))
	opened, err := timed("open", func() (*engine.Engine, error) {
		return engine.Open(ctx, cfg, engine.WithLogger(logger))
	})
	if err != nil {
		return nil, err
	}
	runCtx, stop := context.WithCancel(context.WithoutCancel(ctx))
	current := &session{engine: opened, stop: stop}
	current.running.Go(func() { current.runErr = opened.Run(runCtx) })
	return current, nil
}

func (s *session) create(ctx context.Context, flags instanceFlags) (string, error) {
	if err := s.engine.Images().Pull(ctx, flags.image, nil, ""); err != nil {
		return "", fmt.Errorf("pull %s: %w", flags.image, err)
	}
	id := uuid.NewString()
	request := microvm.CreateRequest{
		ID: id,
		Pod: microvm.PodSpec{Containers: []microvm.ContainerSpec{{
			Name: workloadContainerName, Image: flags.image, Entrypoint: strings.Fields(flags.entrypoint), User: flags.osUser,
			Privileged: flags.privileged,
		}}},
		ImagePullPolicy: microvm.PullNever, InitialState: microvm.InitialStateStopped,
		CPUQuota: flags.cpus, MemoryQuota: flags.memoryGiB, StorageQuota: flags.storageGiB,
		Capabilities: []guest.Feature{},
	}
	digest, err := request.IntentDigest()
	if err != nil {
		return "", err
	}
	request.Identity = microvm.ArtifactIdentity{
		InstanceID: id, AssignmentGeneration: initialGeneration, LifecycleGeneration: initialGeneration, IntentDigest: digest,
	}
	s.created = append(s.created, id)
	if _, err := s.engine.Instances().Create(ctx, request); err != nil {
		return "", err
	}
	return id, nil
}

func (s *session) fork(ctx context.Context, sourceID string) (string, error) {
	forkID := uuid.NewString()
	s.created = append(s.created, forkID)
	if _, err := s.engine.Instances().Fork(ctx, sourceID, microvm.ForkRequest{
		ID: forkID, Start: true, AssignmentGeneration: initialGeneration,
	}); err != nil {
		return "", err
	}
	return forkID, nil
}

func (s *session) close(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), cleanupTimeout)
	defer cancel()
	var failures []error
	for index := len(s.created) - 1; index >= 0; index-- {
		id := s.created[index]
		if err := s.engine.Instances().Destroy(ctx, id); err != nil && !errors.Is(err, microvm.ErrNotFound) {
			failures = append(failures, fmt.Errorf("destroy %s: %w", id, err))
		}
	}
	s.stop()
	s.running.Wait()
	failures = append(failures, s.runErr, s.engine.Shutdown(ctx))
	return errors.Join(failures...)
}

func timed[T any](phase string, operation func() (T, error)) (T, error) {
	started := time.Now()
	result, err := operation()
	outcome := outcomeOK
	if err != nil {
		outcome = outcomeFailed
	}
	if _, writeErr := fmt.Fprintf(
		os.Stdout, "%-*s %-*s %s\n",
		phaseColumnWidth, phase, outcomeColumnWidth, outcome, time.Since(started).Round(time.Millisecond),
	); writeErr != nil {
		return result, errors.Join(err, writeErr)
	}
	return result, err
}

func timedStep(phase string, operation func() error) error {
	_, err := timed(phase, func() (struct{}, error) { return struct{}{}, operation() })
	return err
}
