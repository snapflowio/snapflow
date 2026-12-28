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

package instances

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/forks"
	"github.com/snapflowio/microvm-go/internal/fs/filecopy"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/templates"
)

type TemplateVMs struct {
	manager *Manager
}

func (vms TemplateVMs) BootSeed(ctx context.Context, request microvm.CreateRequest) error {
	if _, err := vms.manager.createColdWithOptions(ctx, request, createOptions{templateSeed: true}); err != nil {
		return fmt.Errorf("boot runtime template seed: %w", err)
	}
	if err := vms.manager.Standby(ctx, request.ID); err != nil {
		return fmt.Errorf("snapshot runtime template seed: %w", err)
	}
	return nil
}

type templateTimings struct {
	startedAt          time.Time
	keyResolvedAt      time.Time
	seedReadyAt        time.Time
	forkReadyAt        time.Time
	targetConfiguredAt time.Time
}

func (m *Manager) createFromTemplate(ctx context.Context, request microvm.CreateRequest, diskGiB int64) (string, error) {
	timings := templateTimings{startedAt: time.Now()}
	key, imageRecord, err := m.templates.ResolveKey(ctx, request)
	if err != nil {
		return "", templates.Unavailable(err)
	}
	timings.keyResolvedAt = time.Now()
	keyID, err := templates.KeyID(key)
	if err != nil {
		return "", err
	}
	seedID, err := m.templates.PreparedSeed(ctx, keyID, key)
	if errors.Is(err, templates.ErrNotPrepared) {
		m.templates.ReclaimDisk(ctx, diskGiB, keyID)
		return "", templates.Unavailable(&templates.NotPreparedError{
			KeyID: keyID, Key: key, SeedRequest: templates.SeedRequest(keyID, imageRecord, request),
		})
	}
	if err != nil {
		return "", templates.Unavailable(err)
	}
	timings.seedReadyAt = time.Now()
	m.templates.ReclaimDisk(ctx, diskGiB, keyID)
	target := microvm.ForkRequest{ID: request.ID, AssignmentGeneration: request.Identity.AssignmentGeneration}
	if err := m.forkTemplate(ctx, keyID, key, seedID, target); err != nil {
		return "", err
	}
	timings.forkReadyAt = time.Now()
	if err := m.startTemplateTarget(ctx, keyID, request, &timings); err != nil {
		return "", err
	}
	m.logger.InfoContext(
		ctx,
		"microVM instance restored from template",
		"instance_id", request.ID,
		"template_key", keyID,
		"total_ms", time.Since(timings.startedAt).Milliseconds(),
		"key_ms", timings.keyResolvedAt.Sub(timings.startedAt).Milliseconds(),
		"seed_ms", timings.seedReadyAt.Sub(timings.keyResolvedAt).Milliseconds(),
		"fork_ms", timings.forkReadyAt.Sub(timings.seedReadyAt).Milliseconds(),
		"configure_ms", timings.targetConfiguredAt.Sub(timings.forkReadyAt).Milliseconds(),
		"restore_init_ms", time.Since(timings.targetConfiguredAt).Milliseconds(),
	)
	return request.ID, nil
}

func (m *Manager) forkTemplate(
	ctx context.Context,
	keyID string,
	key templates.Key,
	seedID string,
	target microvm.ForkRequest,
) error {
	release, err := m.templates.Pin(keyID, key)
	if err != nil {
		return templates.Unavailable(fmt.Errorf("validate pinned runtime template: %w", err))
	}
	defer release()
	_, err = m.forkWithOptions(ctx, seedID, target, forks.Options{ShareSnapshotMemory: true})
	if err == nil {
		return nil
	}
	if errors.Is(err, filecopy.ErrHardlinkUnsupported) {
		m.templates.MarkCloneUnavailable()
	}
	return templates.Unavailable(fmt.Errorf("fork runtime template: %w", err))
}

func (m *Manager) startTemplateTarget(ctx context.Context, keyID string, request microvm.CreateRequest, timings *templateTimings) error {
	metadata, err := m.configureTemplateTarget(ctx, keyID, request)
	var initialization *microvm.WorkloadInitialization
	if err == nil {
		initialization, err = m.templateWorkloadInitialization(metadata, request)
	}
	if err != nil {
		cleanupErr := m.cleanupTemplateTarget(ctx, request.ID)
		failure := errors.Join(err, cleanupErr)
		if cleanupErr != nil {
			return failure
		}
		return templates.Unavailable(failure)
	}
	timings.targetConfiguredAt = time.Now()
	startErr := m.Start(ctx, request.ID, microvm.StartRequest{Initialization: initialization})
	if startErr == nil {
		return nil
	}
	cleanupErr := m.cleanupTemplateTarget(ctx, request.ID)
	failure := errors.Join(fmt.Errorf("start runtime from template: %w", startErr), cleanupErr)
	var unavailable *templates.UnavailableError
	if errors.As(startErr, &unavailable) {
		m.templates.Invalidate(keyID)
	}
	if cleanupErr != nil {
		m.logger.ErrorContext(ctx, "could not fully clean up failed template target", "instance_id", request.ID, "error", failure)
	}
	return failure
}

func (m *Manager) cleanupTemplateTarget(ctx context.Context, instanceID string) error {
	return annotate("clean up failed template target", m.Destroy(context.WithoutCancel(ctx), instanceID))
}

func (m *Manager) configureTemplateTarget(ctx context.Context, keyID string, request microvm.CreateRequest) (instancestore.Record, error) {
	guard, err := m.lifecycle.Lock(ctx, request.ID)
	if err != nil {
		return instancestore.Record{}, fmt.Errorf("lock template target: %w", err)
	}
	defer guard.Release()
	metadata, err := m.readInstance(request.ID)
	if err != nil {
		return instancestore.Record{}, err
	}
	if err := applyTemplateTargetRequest(&metadata, keyID, request); err != nil {
		return instancestore.Record{}, err
	}
	if err := m.writeInstance(metadata); err != nil {
		return instancestore.Record{}, fmt.Errorf("persist template target configuration: %w", err)
	}
	if instanceHasNetwork(metadata) {
		if err := m.applyInstanceEgressPolicy(ctx, metadata); err != nil {
			return instancestore.Record{}, err
		}
	}
	return metadata, nil
}

func applyTemplateTargetRequest(metadata *instancestore.Record, keyID string, request microvm.CreateRequest) error {
	if err := request.RestartPolicy.Validate(); err != nil {
		return microvm.Errorf(microvm.CodeInvalidRestartPolicy, operationApplyTemplate, "%w", err)
	}
	if references := request.Pod.Images(); len(references) != len(metadata.ContainerImages) {
		return microvm.Errorf(microvm.CodeInvalidRequest, operationApplyTemplate, "the template has %d images, the pod has %d", len(metadata.ContainerImages), len(references))
	}
	metadata.Identity = request.Identity
	nameContainerImages(metadata.ContainerImages, request.Pod)
	metadata.RequiresSecretEnv = len(request.SecretEnv) > 0
	metadata.Labels = maps.Clone(request.Labels)
	metadata.RestartPolicy = request.RestartPolicy
	metadata.RawRequest = request.Persistent()
	metadata.TemplateSeed = false
	metadata.TemplateKey = keyID
	metadata.WorkloadInitialized = false
	if _, err := instanceEgressPolicy(*metadata); err != nil {
		return microvm.Errorf(microvm.CodeInvalidRequest, operationApplyTemplate, "%w", err)
	}
	return nil
}

func (m *Manager) templateWorkloadInitialization(metadata instancestore.Record, request microvm.CreateRequest) (*microvm.WorkloadInitialization, error) {
	records, err := m.instanceImageRecords(metadata)
	if err != nil {
		return nil, fmt.Errorf("resolve the template workload from its images: %w", err)
	}
	pod, err := guestconfig.ResolvePod(request.Pod, configDriveImages(records))
	if err != nil {
		return nil, fmt.Errorf("resolve the template pod from its images: %w", err)
	}
	return &microvm.WorkloadInitialization{
		InstanceID:   metadata.ID,
		GenerationID: metadata.GenerationID,
		SecretEnv:    maps.Clone(request.SecretEnv),
		Pod:          pod,
	}, nil
}
