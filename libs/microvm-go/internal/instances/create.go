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
	"os"
	"reflect"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/templates"
	"github.com/snapflowio/microvm-go/internal/vm"
)

func (m *Manager) Create(ctx context.Context, request microvm.CreateRequest) (string, error) {
	if err := validateCreateRequest(&request); err != nil {
		return "", err
	}
	if existingID, exists, err := m.existingCreate(ctx, request); exists || err != nil {
		return existingID, err
	}
	diskGiB := m.createResources(request).DiskGiB
	if !m.templates.Eligible(request) {
		m.templates.ReclaimDisk(ctx, diskGiB)
		return m.createCold(ctx, request)
	}
	instanceID, templateErr := m.createFromTemplate(ctx, request, diskGiB)
	if templateErr == nil {
		return instanceID, nil
	}
	if err := templateFallbackAllowed(ctx, templateErr); err != nil {
		return "", err
	}
	m.logTemplateFallback(ctx, request.ID, templateErr)
	m.templates.ReclaimDisk(ctx, diskGiB)
	instanceID, err := m.createCold(ctx, request)
	if err != nil {
		return "", err
	}
	m.templates.PrepareAfter(ctx, templateErr)
	return instanceID, nil
}

func validateCreateRequest(request *microvm.CreateRequest) error {
	if err := uuid.Validate(request.ID); err != nil {
		return microvm.Errorf(microvm.CodeInvalidRequest, operationCreate, "instance id must be a UUID")
	}
	if err := guest.ValidateSandboxCapabilities(request.Capabilities); err != nil {
		return microvm.Errorf(microvm.CodeInvalidRequest, operationCreate, "%w", err)
	}
	if request.InitialState == "" {
		request.InitialState = microvm.InitialStateRunning
	}
	if request.InitialState != microvm.InitialStateRunning && request.InitialState != microvm.InitialStateStopped {
		return microvm.Errorf(microvm.CodeInvalidRequest, operationCreate, "unsupported initial state %q", request.InitialState)
	}
	if request.LinkedPeerID == "" {
		return nil
	}
	if request.LinkedPeerID == request.ID {
		return microvm.Errorf(microvm.CodeInvalidRequest, operationCreate, "instance cannot be linked to itself")
	}
	if request.InitialState == microvm.InitialStateStopped {
		return microvm.Errorf(
			microvm.CodeInvalidRequest,
			operationCreate,
			"linked instances must be created in the running state",
		)
	}
	return nil
}

func templateFallbackAllowed(ctx context.Context, err error) error {
	if ctx.Err() != nil {
		return errors.Join(err, ctx.Err())
	}
	var unavailable *templates.UnavailableError
	if !errors.As(err, &unavailable) {
		return err
	}
	return nil
}

func (m *Manager) logTemplateFallback(ctx context.Context, instanceID string, err error) {
	var notPrepared *templates.NotPreparedError
	if errors.As(err, &notPrepared) {
		m.logger.InfoContext(ctx, "microVM template is not prepared yet; using cold boot", "instance_id", instanceID, "template_key", notPrepared.KeyID)
		return
	}
	if errors.Is(err, templates.ErrNotPrepared) {
		m.logger.InfoContext(ctx, "microVM template is not prepared yet; using cold boot", "instance_id", instanceID)
		return
	}
	m.logger.WarnContext(ctx, "microVM template restore unavailable; using cold boot", "instance_id", instanceID, "error", err)
}

type createOptions struct {
	templateSeed bool
}

func (m *Manager) createCold(ctx context.Context, request microvm.CreateRequest) (string, error) {
	return m.createColdWithOptions(ctx, request, createOptions{})
}

func (m *Manager) createColdWithOptions(ctx context.Context, request microvm.CreateRequest, options createOptions) (string, error) {
	guard, err := m.lockCreate(ctx, request)
	if err != nil {
		return "", fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	return m.createLocked(ctx, request, options)
}

func (m *Manager) lockCreate(ctx context.Context, request microvm.CreateRequest) (*lockGuard, error) {
	if request.LinkedPeerID == "" {
		return m.lifecycle.Lock(ctx, request.ID)
	}
	return m.lifecycle.LockMany(ctx, request.ID, request.LinkedPeerID)
}

func (m *Manager) createLocked(ctx context.Context, request microvm.CreateRequest, options createOptions) (createdID string, returnErr error) {
	startupStartedAt := time.Now()
	secretEnv := request.SecretEnv
	request.SecretEnv = nil
	if existingID, exists, err := m.existingCreateTarget(ctx, request); exists || err != nil {
		return existingID, err
	}
	if err := request.RestartPolicy.Validate(); err != nil {
		return "", microvm.Errorf(microvm.CodeInvalidRestartPolicy, operationCreate, "%w", err)
	}
	if err := request.Workload.Validate(); err != nil {
		return "", microvm.Errorf(microvm.CodeInvalidRequest, operationCreate, "%w", err)
	}
	reservation, err := m.reserveCreate(ctx, request, options)
	if err != nil {
		return "", err
	}
	defer reservation.Finish()
	transaction := newRollbackTransaction()
	defer func() {
		if rollbackErr := transaction.Rollback(ctx); rollbackErr != nil {
			returnErr = errors.Join(returnErr, rollbackErr)
		}
	}()
	if err := transaction.Defer("instance state directory", func(context.Context) error {
		return m.removeInstanceStateDirectories(request.ID)
	}); err != nil {
		return "", err
	}

	if err := m.launcher.CheckBootAssets(); err != nil {
		return "", err
	}

	imageStartedAt := time.Now()
	record, platform, err := m.resolveCreateImage(ctx, request)
	if err != nil {
		return "", err
	}
	imageDuration := time.Since(imageStartedAt)

	preparationStartedAt := time.Now()
	preparation := &vm.PhaseTimer{}
	metadata, assets, err := m.prepareCreateInstance(ctx, transaction, createSpec{
		request: request, record: record, platform: platform,
		requiresSecretEnv: len(secretEnv) > 0, options: options,
	}, preparation)
	if err != nil {
		return "", err
	}
	preparationDuration := time.Since(preparationStartedAt)
	if request.InitialState == microvm.InitialStateStopped {
		if err := m.commitPreparedStopped(ctx, &metadata); err != nil {
			return "", err
		}
		transaction.Commit()
		return metadata.ID, nil
	}
	boot := &vm.PhaseTimer{}
	if err := m.bootInstance(ctx, transaction, &metadata, assets, secretEnv, boot); err != nil {
		return "", err
	}
	transaction.Commit()
	m.logInstanceReady(ctx, metadata, slices.Concat([]any{
		"total_ms", time.Since(startupStartedAt).Milliseconds(),
		"image_ms", imageDuration.Milliseconds(),
		"prepare_ms", preparationDuration.Milliseconds(),
	}, preparation.Attributes(), boot.Attributes()))
	return metadata.ID, nil
}

func (m *Manager) prepareCreateInstance(
	ctx context.Context,
	transaction *rollbackTransaction,
	spec createSpec,
	preparation *vm.PhaseTimer,
) (instancestore.Record, vm.Assets, error) {
	metadata, assets, err := m.prepareCreate(ctx, spec, preparation)
	if err != nil {
		return instancestore.Record{}, vm.Assets{}, err
	}
	if err := m.deferPreparedResources(transaction, &metadata); err != nil {
		return instancestore.Record{}, vm.Assets{}, err
	}
	if err := preparation.Time(prepareLinkedPeerPhase, func() error {
		linkRollback, err := m.establishLinkedPeer(ctx, &metadata, spec.record)
		if err != nil || linkRollback == nil {
			return err
		}
		return transaction.Defer("linked peer", linkRollback)
	}); err != nil {
		return instancestore.Record{}, vm.Assets{}, err
	}
	return metadata, assets, nil
}

func (m *Manager) deferPreparedResources(transaction *rollbackTransaction, metadata *instancestore.Record) error {
	if len(metadata.GPUAssignments) > 0 {
		if err := transaction.Defer("instance GPU lease", func(rollbackCtx context.Context) error {
			return m.releaseGPUDevices(rollbackCtx, metadata)
		}); err != nil {
			return err
		}
	}
	if instanceHasNetwork(*metadata) {
		if err := transaction.Defer("instance network", func(rollbackCtx context.Context) error {
			return m.releaseNetwork(rollbackCtx, *metadata)
		}); err != nil {
			return err
		}
	}
	if len(mountedVolumes(metadata.VolumeAttachments)) > 0 {
		if err := transaction.Defer("instance volumes", func(rollbackCtx context.Context) error {
			return m.volumes.DetachAll(rollbackCtx, metadata.ID, mountedVolumes(metadata.VolumeAttachments))
		}); err != nil {
			return err
		}
	}
	return nil
}

func (m *Manager) commitPreparedStopped(ctx context.Context, metadata *instancestore.Record) error {
	if err := m.releaseGPUDevices(ctx, metadata); err != nil {
		return fmt.Errorf("release prepared instance GPU assignment: %w", err)
	}
	if instanceHasNetwork(*metadata) {
		if err := m.releaseNetwork(ctx, *metadata); err != nil {
			return fmt.Errorf("release prepared instance network: %w", err)
		}
		clearNetworkIdentity(metadata)
	}
	metadata.State = microvm.StateStopped
	metadata.PID = 0
	now := time.Now().UTC()
	metadata.StoppedAt = &now
	if err := m.writeInstance(*metadata); err != nil {
		return fmt.Errorf("persist prepared stopped instance: %w", err)
	}
	return nil
}

func (m *Manager) existingCreate(ctx context.Context, request microvm.CreateRequest) (string, bool, error) {
	metadata, err := instancestore.Read(m.paths, request.ID)
	if errors.Is(err, os.ErrNotExist) {
		return "", false, nil
	}
	if err != nil {
		return "", false, fmt.Errorf("inspect existing instance before create: %w", err)
	}
	if !reflect.DeepEqual(metadata.RawRequest, request.Persistent()) ||
		metadata.RequiresSecretEnv != (len(request.SecretEnv) > 0) {
		return "", true, microvm.Errorf(
			microvm.CodeSpecificationConflict,
			operationCreate,
			"instance exists with an incompatible specification",
		)
	}
	if request.InitialState == microvm.InitialStateStopped && metadata.State == microvm.StateStopped {
		return metadata.ID, true, nil
	}
	if metadata.State != microvm.StateStarted || !m.launcher.VM(vmSpec(metadata)).Running(ctx) {
		return "", true, microvm.Errorf(
			microvm.CodeCreateIncomplete,
			operationCreate,
			"instance creation is not locally satisfied",
		)
	}
	return metadata.ID, true, nil
}

func (m *Manager) existingCreateTarget(ctx context.Context, request microvm.CreateRequest) (string, bool, error) {
	_, err := os.Stat(m.paths.InstanceDir(request.ID))
	if errors.Is(err, os.ErrNotExist) {
		return "", false, nil
	}
	if err != nil {
		return "", true, fmt.Errorf("check instance state directory: %w", err)
	}
	if existingID, exists, existingErr := m.existingCreate(ctx, request); exists || existingErr != nil {
		return existingID, true, existingErr
	}
	return "", true, microvm.Errorf(
		microvm.CodeCreateIncomplete,
		operationCreate,
		"instance creation is incomplete and requires reconciliation",
	)
}

func (m *Manager) createResources(request microvm.CreateRequest) admission.Resources {
	return admission.RequestFootprint(request).WithNetwork(m.networks.Capacity() > 0)
}

func (m *Manager) reserveCreate(ctx context.Context, request microvm.CreateRequest, options createOptions) (*admission.Reservation, error) {
	resources := m.createResources(request)
	if err := m.admission.ValidateShape(resources); err != nil {
		return nil, err
	}
	if options.templateSeed {
		return m.admission.ReserveAvailable(ctx, request.ID, resources)
	}
	return m.admission.Reserve(ctx, request.ID, resources)
}

func (m *Manager) resolveCreateImage(
	ctx context.Context,
	request microvm.CreateRequest,
) (images.Record, images.Platform, error) {
	record, err := m.images.Ensure(ctx, request.Image, request.Registry, request.Platform, request.ImagePullPolicy)
	if err != nil {
		if errors.Is(err, images.ErrInvalidReference) || errors.Is(err, images.ErrInvalidPlatform) {
			return images.Record{}, images.Platform{}, microvm.WithCause(
				microvm.CodeImageIncompatible,
				operationCreate,
				"the workload image is incompatible with its requested platform",
				err,
			)
		}
		return images.Record{}, images.Platform{}, err
	}
	platform, err := images.ParsePlatform(record.Platform)
	if err != nil {
		return images.Record{}, images.Platform{}, err
	}
	if err := platform.RequireNative(); err != nil {
		return images.Record{}, images.Platform{}, err
	}
	return record, platform, nil
}
