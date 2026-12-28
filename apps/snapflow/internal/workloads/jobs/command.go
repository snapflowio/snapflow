// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"context"
	"fmt"
	"io"
	"math"
	"net/http"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/tunnel-go/reconnect"
)

func yieldsPollSlot(job apiclient.Job) bool {
	return isCommandJob(job.Type) || holdsBuildReservation(job.Payload)
}

func holdsBuildReservation(payload *apiclient.JobPayload) bool {
	if payload == nil {
		return false
	}
	return payload.PrepareCompose != nil || (payload.BuildImage != nil && payload.BuildImage.Reservation != nil)
}

func isCommandJob(jobType apiclient.JobType) bool {
	switch jobType {
	case apiclient.JobTypeRunCommand, apiclient.JobTypeExecToObject, apiclient.JobTypeExecFromObject,
		apiclient.JobTypeArchiveToObject, apiclient.JobTypeExtractFromObject:
		return true
	default:
		return false
	}
}

func (e *Executor) runCommand(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	payload, err := workload.RequirePayload(job.payload().RunCommand, "run command")
	if err != nil {
		return nil, err
	}
	if err := refuseRedelivered(job); err != nil {
		return nil, err
	}
	var result *apiclient.RunCommandResult
	err = e.recordCommand(ctx, job, func(logs io.Writer) error {
		result, err = e.runtime.RunCommand(ctx, assignmentOf(job, payload.AssignmentGeneration), payload.Command, logs)
		return err
	})
	if result == nil {
		return nil, err
	}
	return &apiclient.JobResult{RunCommand: result}, err
}

func (e *Executor) execToObject(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	payload, err := workload.RequirePayload(job.payload().ExecToObject, "exec to object")
	if err != nil {
		return nil, err
	}
	var result *apiclient.JobObjectResult
	if err := e.recordCommand(ctx, job, func(logs io.Writer) error {
		result, err = e.runtime.ExecToObject(ctx, assignmentOf(job, payload.AssignmentGeneration), payload, e.uploadPartURL(job), logs)
		return err
	}); err != nil {
		return nil, err
	}
	return &apiclient.JobResult{ExecToObject: result}, nil
}

func (e *Executor) execFromObject(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	payload, err := workload.RequirePayload(job.payload().ExecFromObject, "exec from object")
	if err != nil {
		return nil, err
	}
	if err := refuseRedelivered(job); err != nil {
		return nil, err
	}
	return nil, e.recordCommand(ctx, job, func(logs io.Writer) error {
		return e.runtime.ExecFromObject(ctx, assignmentOf(job, payload.AssignmentGeneration), payload, logs)
	})
}

func (e *Executor) archiveToObject(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	payload, err := workload.RequirePayload(job.payload().ArchiveToObject, "archive to object")
	if err != nil {
		return nil, err
	}
	release, err := e.commandSlots.acquire(ctx, job.ResourceId)
	if err != nil {
		return nil, err
	}
	defer release()
	result, err := e.runtime.ArchiveToObject(ctx, assignmentOf(job, payload.AssignmentGeneration), payload, e.uploadPartURL(job))
	if err != nil {
		return nil, err
	}
	return &apiclient.JobResult{ArchiveToObject: result}, nil
}

func (e *Executor) extractFromObject(ctx context.Context, job assignedJob) (*apiclient.JobResult, error) {
	payload, err := workload.RequirePayload(job.payload().ExtractFromObject, "extract from object")
	if err != nil {
		return nil, err
	}
	release, err := e.commandSlots.acquire(ctx, job.ResourceId)
	if err != nil {
		return nil, err
	}
	defer release()
	return nil, e.runtime.ExtractFromObject(ctx, assignmentOf(job, payload.AssignmentGeneration), payload)
}

func (e *Executor) recordCommand(ctx context.Context, job assignedJob, work func(io.Writer) error) error {
	release, err := e.commandSlots.acquire(ctx, job.ResourceId)
	if err != nil {
		return err
	}
	return e.buildLogs.Record(ctx, job.Id, release, work)
}

func assignmentOf(job assignedJob, generation int) vmruntime.Assignment {
	return vmruntime.Assignment{WorkloadID: job.ResourceId, Generation: generation}
}

func refuseRedelivered(job assignedJob) error {
	if job.Redelivered == nil || !*job.Redelivered {
		return nil
	}
	return microvm.Errorf(microvm.CodeCommandFailed, "run command", "a Snapflow restart interrupted the command; it is not run twice")
}

func (e *Executor) uploadPartURL(job assignedJob) microvm.ObjectPartURL {
	return func(ctx context.Context, partNumber int) (string, error) {
		if partNumber < 1 || partNumber > math.MaxInt32 {
			return "", reconnect.Permanent(fmt.Errorf("object part number %d is out of range", partNumber))
		}
		schedule := reconnect.DefaultBackoff()
		partURL, err := reconnect.Retry(ctx, reconnect.UnlimitedAttempts, schedule.Next, func() (string, error) {
			return e.requestUploadPartURL(ctx, job, int32(partNumber))
		})
		if err != nil {
			return "", reconnect.Permanent(err)
		}
		return partURL, nil
	}
}

func (e *Executor) requestUploadPartURL(ctx context.Context, job assignedJob, partNumber int32) (string, error) {
	operation := fmt.Sprintf("request part %d of job %s", partNumber, job.Id)
	response, err := e.client.CreateJobUploadPartWithResponse(ctx, job.Id, apiclient.CreateJobUploadPart{
		LeaseToken: *job.LeaseToken, Attempt: job.Attempt, PartNumber: partNumber,
	})
	if err := apierror.CheckResponse(operation, response, err); err != nil {
		if leaseLost(err) || apierror.HasStatus(err, http.StatusBadRequest) {
			return "", reconnect.Permanent(err)
		}
		return "", err
	}
	return response.JSON201.Url, nil
}
