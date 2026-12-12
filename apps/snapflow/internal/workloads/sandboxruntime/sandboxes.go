// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandboxruntime

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type Assignment struct {
	SandboxID  string
	Generation int
}

type MaterializeRequest struct {
	Assignment    Assignment
	Spec          *apiclient.SandboxSpec
	Secrets       *apiclient.SandboxSecrets
	Start         bool
	MachineCanary bool
}

type StartResult struct {
	DaemonVersion  string
	WorkloadExited bool
}

func (runtime *Runtime) Materialize(ctx context.Context, request MaterializeRequest) (StartResult, error) {
	if request.Spec.Fork != nil {
		return runtime.fork(ctx, request, request.Spec.Fork)
	}
	return runtime.create(ctx, request)
}

func (runtime *Runtime) create(ctx context.Context, request MaterializeRequest) (StartResult, error) {
	createRequest, err := toMicroVMCreateRequest(request)
	if err != nil {
		return StartResult{}, err
	}
	defer workload.ClearSecrets(createRequest.SecretEnv)
	if !capabilitiesAreSupported(createRequest.Capabilities, runtime.supportedCapabilities) {
		return StartResult{}, fmt.Errorf("sandbox capabilities %v are unavailable on this machine", createRequest.Capabilities)
	}
	instanceID, err := runtime.engine.Instances().Create(ctx, createRequest)
	if err != nil {
		return StartResult{}, err
	}
	if !request.Start {
		return StartResult{}, nil
	}
	return runtime.Ready(ctx, instanceID)
}

func (runtime *Runtime) fork(
	ctx context.Context,
	request MaterializeRequest,
	source *apiclient.SandboxForkSource,
) (StartResult, error) {
	targetID := request.Assignment.SandboxID
	secretEnv := secretEnvironment(request.Secrets)
	defer workload.ClearSecrets(secretEnv)
	instanceID, err := runtime.engine.Instances().Fork(ctx, source.SourceSandboxId.String(), microvm.ForkRequest{
		ID:                   targetID,
		Start:                request.Start,
		SecretEnv:            secretEnv,
		AssignmentGeneration: int(request.Assignment.Generation),
		SnapshotDiskGiB:      int64(source.SnapshotDiskGib),
	})
	if err != nil {
		return StartResult{}, err
	}
	if instanceID != targetID {
		return StartResult{}, fmt.Errorf("fork returned runtime identity %q, expected %q", instanceID, targetID)
	}
	if !request.Start {
		return StartResult{}, nil
	}
	return runtime.Ready(ctx, instanceID)
}

func (runtime *Runtime) Adopt(ctx context.Context, assignment Assignment) error {
	return runtime.engine.Instances().Admit(ctx, assignment.SandboxID, int(assignment.Generation))
}

func (runtime *Runtime) Start(
	ctx context.Context,
	assignment Assignment,
	secretEnv map[string]string,
) (StartResult, error) {
	if err := runtime.engine.Instances().Start(ctx, assignment.SandboxID, microvm.StartRequest{
		SecretEnv:            secretEnv,
		AssignmentGeneration: int(assignment.Generation),
	}); err != nil {
		return StartResult{}, err
	}
	return runtime.Ready(ctx, assignment.SandboxID)
}

func (runtime *Runtime) Resume(ctx context.Context, assignment Assignment) (StartResult, error) {
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return StartResult{}, err
	}
	if err := runtime.engine.Instances().Resume(ctx, assignment.SandboxID); err != nil {
		return StartResult{}, err
	}
	return runtime.Ready(ctx, assignment.SandboxID)
}

type StopRequest struct {
	Force       bool
	GracePeriod *time.Duration
}

func ForcedStop() StopRequest {
	return StopRequest{Force: true}
}

func (runtime *Runtime) Stop(ctx context.Context, assignment Assignment, request StopRequest) error {
	return runtime.engine.Instances().Stop(ctx, assignment.SandboxID, microvm.StopRequest{
		Force:                request.Force,
		GracePeriod:          request.GracePeriod,
		AssignmentGeneration: int(assignment.Generation),
	})
}

func (runtime *Runtime) Pause(ctx context.Context, assignment Assignment) error {
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return err
	}
	return runtime.engine.Instances().Pause(ctx, assignment.SandboxID)
}

func (runtime *Runtime) Standby(ctx context.Context, assignment Assignment) error {
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return err
	}
	return runtime.engine.Instances().Standby(ctx, assignment.SandboxID)
}

func (runtime *Runtime) Resize(
	ctx context.Context,
	assignment Assignment,
	resources *apiclient.SandboxResources,
) error {
	info, err := runtime.engine.Instances().Info(ctx, assignment.SandboxID)
	if err != nil {
		return fmt.Errorf("inspect sandbox before resize: %w", err)
	}
	cpu := int64(resources.CpuQuota)
	memory := int64(resources.MemoryQuota)
	request := microvm.ResizeRequest{CPU: &cpu, Memory: &memory, AssignmentGeneration: int(assignment.Generation)}
	if storage := int64(resources.StorageQuota); storage > info.StorageGiB {
		request.Storage = &storage
	}
	return runtime.engine.Instances().Resize(ctx, assignment.SandboxID, request)
}

func (runtime *Runtime) UpdateNetwork(
	ctx context.Context,
	assignment Assignment,
	policy *apiclient.NetworkPolicy,
) error {
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return err
	}
	return runtime.engine.Instances().UpdateNetwork(ctx, assignment.SandboxID, toMicroVMNetworkSettings(*policy))
}

func (runtime *Runtime) Ready(ctx context.Context, id string) (StartResult, error) {
	version, err := runtime.toolboxVersion(ctx, id)
	if err == nil {
		return StartResult{DaemonVersion: version}, nil
	}
	readinessErr := fmt.Errorf("verify toolbox readiness for sandbox %s: %w", id, err)
	termination, exitErr := runtime.engine.Instances().WorkloadExit(ctx, id)
	if exitErr != nil {
		return StartResult{}, errors.Join(readinessErr, fmt.Errorf("inspect the workload exit of sandbox %s: %w", id, exitErr))
	}
	if termination == nil {
		return StartResult{}, readinessErr
	}
	return StartResult{WorkloadExited: true}, nil
}

func (runtime *Runtime) Destroy(ctx context.Context, id string) error {
	return runtime.engine.Instances().Destroy(ctx, id)
}

func (runtime *Runtime) MarkReleasing(id string) func() {
	return runtime.engine.Instances().MarkReleasing(id)
}
