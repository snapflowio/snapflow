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
	"fmt"
	"os"
	"strings"

	"github.com/snapflowio/snapflow/internal/workloads/sandbox"
	"github.com/snapflowio/snapflow/internal/workloads/sandboxruntime"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const bytesPerGiB = 1 << 30

type Snapshots interface {
	sandbox.SnapshotSource
	Hold(context.Context, string) (func(), error)
	Adopt(context.Context, string) error
}

func (e *Executor) buildSnapshot(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	payload, err := workload.RequirePayload(job.payload().BuildSnapshot, "build snapshot")
	if err != nil {
		return nil, err
	}
	release, err := e.snapshots.Ensure(ctx, e.runtime.BuilderImage())
	if err != nil {
		return nil, fmt.Errorf("hold builder image %s: %w", e.runtime.BuilderImage(), err)
	}
	defer release()
	image, err := e.runtime.BuildImage(ctx, payload)
	if err != nil {
		return nil, err
	}
	info, err := e.heldSnapshotInfo(ctx, image)
	if err != nil {
		return nil, err
	}
	return &apiclient.JobResult{BuildSnapshot: info}, nil
}

func (e *Executor) publishSnapshot(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	payload, err := workload.RequirePayload(job.payload().PublishSnapshot, "publish snapshot")
	if err != nil {
		return nil, err
	}
	destination := payload.DestinationRef
	release, err := e.snapshots.Hold(ctx, destination)
	if err != nil {
		return nil, fmt.Errorf("hold snapshot %s: %w", destination, err)
	}
	defer release()
	if err := e.runtime.PublishImage(ctx, payload); err != nil {
		return nil, err
	}
	info, err := e.heldSnapshotInfo(ctx, destination)
	if err != nil {
		return nil, err
	}
	return &apiclient.JobResult{PublishSnapshot: info}, nil
}

func (e *Executor) heldSnapshotInfo(ctx context.Context, snapshot string) (*apiclient.SnapshotInfoResult, error) {
	if err := e.snapshots.Adopt(ctx, snapshot); err != nil {
		return nil, fmt.Errorf("record snapshot %s: %w", snapshot, err)
	}
	info, err := e.runtime.ImageInfo(ctx, snapshot)
	if err != nil {
		return nil, err
	}
	return &apiclient.SnapshotInfoResult{
		Name:       snapshot,
		SizeGB:     bytesToGiB(info.SizeBytes),
		Entrypoint: info.Entrypoint,
		Cmd:        info.Command,
		Hash:       hashWithoutPrefix(info.Digest),
	}, nil
}

func (e *Executor) inspectSnapshotInRegistry(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	payload, err := workload.RequirePayload(job.payload().InspectSnapshot, "inspect snapshot")
	if err != nil {
		return nil, err
	}
	digest, err := e.runtime.InspectImageInRegistry(ctx, payload.Snapshot, payload.Registry)
	if err != nil {
		return nil, err
	}
	return &apiclient.JobResult{InspectSnapshot: &apiclient.SnapshotDigestResult{
		Hash:   hashWithoutPrefix(digest.Digest),
		SizeGB: bytesToGiB(digest.SizeBytes),
	}}, nil
}

func (e *Executor) snapshotSandbox(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	payload, err := workload.RequirePayload(job.payload().SnapshotSandbox, "snapshot sandbox")
	if err != nil {
		return nil, err
	}
	assignment := sandboxruntime.Assignment{SandboxID: job.ResourceId, Generation: payload.AssignmentGeneration}
	info, err := e.runtime.CreateSnapshot(ctx, assignment, payload.Reference, &payload.Registry)
	if err != nil {
		return nil, workload.FormatRecoverableError(err)
	}
	e.adoptExported(ctx, info.Reference)
	return &apiclient.JobResult{SnapshotSandbox: snapshotSandboxResult(info)}, nil
}

func (e *Executor) adoptExported(ctx context.Context, reference string) {
	if err := e.snapshots.Adopt(ctx, reference); err != nil && !errors.Is(err, os.ErrNotExist) {
		e.log.WarnContext(ctx, "Exported image is not tracked for reclamation", "ref", reference, "error", err)
	}
}

func snapshotSandboxResult(info sandboxruntime.ImageInfo) *apiclient.SnapshotSandboxResult {
	result := &apiclient.SnapshotSandboxResult{
		Ref:        info.Reference,
		SizeGB:     bytesToGiB(info.SizeBytes),
		Entrypoint: info.Entrypoint,
		Cmd:        info.Command,
	}
	if hash := hashWithoutPrefix(info.Digest); hash != "" {
		result.Hash = &hash
	}
	return result
}

func hashWithoutPrefix(hash string) string {
	return strings.TrimPrefix(hash, workload.OCIDigestPrefix)
}

func bytesToGiB(size int64) float64 {
	return float64(size) / bytesPerGiB
}
