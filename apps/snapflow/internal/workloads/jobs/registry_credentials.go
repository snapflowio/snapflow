// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"context"

	"github.com/snapflowio/snapflow/internal/workloads/workload"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
	machinev1alpha1 "github.com/snapflowio/snapflow/libs/machine-proto/gen/go/machine/v1alpha1"
	"google.golang.org/protobuf/proto"
)

func registryPayloads() map[apiclient.JobType]func() proto.Message {
	return map[apiclient.JobType]func() proto.Message{
		apiclient.JobTypeCreateBackup:    func() proto.Message { return &machinev1alpha1.CreateBackupPayload{} },
		apiclient.JobTypeBuildSnapshot:   func() proto.Message { return &machinev1alpha1.BuildSnapshotPayload{} },
		apiclient.JobTypePublishSnapshot: func() proto.Message { return &machinev1alpha1.PublishSnapshotPayload{} },
		apiclient.JobTypeSnapshotSandbox: func() proto.Message { return &machinev1alpha1.SnapshotSandboxPayload{} },
	}
}

func decodeRegistryPayload(job *apiclient.Job) (proto.Message, error) {
	newPayload, refreshable := registryPayloads()[job.Type]
	if !refreshable {
		return nil, nil
	}
	payload := newPayload()
	if err := workload.Decode(jobPayload(job), payload); err != nil {
		return nil, err
	}
	return payload, nil
}

func (e *Executor) trackRegistryCredentials(ctx context.Context, job *apiclient.Job) (context.Context, *workload.RegistryCredentials) {
	payload, err := decodeRegistryPayload(job)
	if err != nil || payload == nil {
		return ctx, nil
	}
	return workload.TrackRegistryCredentials(ctx, payload)
}

func (e *Executor) rotateRegistryCredentials(ctx context.Context, credentials *workload.RegistryCredentials, renewed *apiclient.Job) {
	if credentials == nil || renewed == nil {
		return
	}
	newPayload, refreshable := registryPayloads()[renewed.Type]
	if !refreshable {
		return
	}
	if err := credentials.Rotate(jobPayload(renewed), newPayload()); err != nil {
		e.log.WarnContext(ctx, "Kept the current registry credentials because the renewed job payload is invalid", "job_id", renewed.Id, "error", err)
	}
}
