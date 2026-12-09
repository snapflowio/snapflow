// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandboxruntime

import (
	"context"
	"fmt"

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
	DaemonVersion string
}

func (runtime *Runtime) Materialize(ctx context.Context, request MaterializeRequest) (StartResult, error) {
	if request.Spec.Fork != nil {
		return runtime.fork(ctx, request, request.Spec.Fork)
	}
	return runtime.create(ctx, request)
}

func (runtime *Runtime) create(ctx context.Context, request MaterializeRequest) (StartResult, error) {
	entrypoint, err := runtime.workloadEntrypoint(ctx, request.Spec)
	if err != nil {
		return StartResult{}, err
	}
	createRequest, err := toMicroVMCreateRequest(request, entrypoint)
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
	return runtime.readyResult(ctx, instanceID)
}

func (runtime *Runtime) workloadEntrypoint(ctx context.Context, spec *apiclient.SandboxSpec) ([]string, error) {
	if spec.Image == nil {
		return nil, nil
	}
	if len(spec.Image.Entrypoint) > 0 {
		return spec.Image.Entrypoint, nil
	}
	info, err := runtime.engine.Images().Get(ctx, spec.Image.Ref)
	if err != nil {
		return nil, fmt.Errorf("read the entrypoint of image %s: %w", spec.Image.Ref, err)
	}
	return info.Entrypoint, nil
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
	return runtime.readyResult(ctx, instanceID)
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
	return runtime.readyResult(ctx, assignment.SandboxID)
}

func (runtime *Runtime) Resume(ctx context.Context, assignment Assignment) (StartResult, error) {
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return StartResult{}, err
	}
	if err := runtime.engine.Instances().Resume(ctx, assignment.SandboxID); err != nil {
		return StartResult{}, err
	}
	return runtime.readyResult(ctx, assignment.SandboxID)
}

func (runtime *Runtime) Stop(ctx context.Context, assignment Assignment, force bool) error {
	return runtime.engine.Instances().Stop(ctx, assignment.SandboxID, microvm.StopRequest{
		Force:                force,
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

func (runtime *Runtime) DaemonVersion(ctx context.Context, id string) (string, error) {
	version, err := runtime.toolboxVersion(ctx, id)
	if err != nil {
		return "", fmt.Errorf("verify toolbox readiness for sandbox %s: %w", id, err)
	}
	return version, nil
}

func (runtime *Runtime) Destroy(ctx context.Context, id string) error {
	return runtime.engine.Instances().Destroy(ctx, id)
}

func (runtime *Runtime) MarkReleasing(id string) func() {
	return runtime.engine.Instances().MarkReleasing(id)
}

func (runtime *Runtime) readyResult(ctx context.Context, id string) (StartResult, error) {
	version, err := runtime.DaemonVersion(ctx, id)
	if err != nil {
		return StartResult{}, err
	}
	return StartResult{DaemonVersion: version}, nil
}
