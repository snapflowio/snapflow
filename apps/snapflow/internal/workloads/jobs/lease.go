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
	"net/http"
	"time"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	jobLeaseRenewalInterval = time.Minute
	jobLeaseRetryInterval   = 10 * time.Second
)

var (
	errLeaseLost    = errors.New("job lease was lost")
	errLeaseExpired = errors.New("the last confirmed job lease expired")
	errJobRevoked   = errors.New("the control plane cancelled the job")
)

func (e *Executor) executeWithLeaseRenewal(ctx context.Context, running *execution, job assignedJob) (*apiclient.JobResult, error) {
	ctx, credentials := e.trackRegistryCredentials(ctx, job.Job)
	ctx, transfers := workload.TrackTransferAccess(ctx, job.Payload)
	renewalDone := make(chan struct{})
	go func() {
		defer close(renewalDone)
		e.maintainLease(ctx, job.Job, credentials, transfers, running.cancel)
	}()

	result, executionErr := e.executeJob(ctx, job)
	running.cancel(nil)
	<-renewalDone
	if cause := context.Cause(ctx); errors.Is(cause, errLeaseLost) {
		return result, errors.Join(executionErr, cause)
	}
	return result, executionErr
}

func (e *Executor) maintainLease(
	ctx context.Context,
	job *apiclient.Job,
	credentials *workload.RegistryCredentials,
	transfers *workload.TransferAccess,
	cancel context.CancelCauseFunc,
) {
	timer := time.NewTimer(jobLeaseRenewalInterval)
	defer timer.Stop()
	expiry := time.NewTimer(time.Until(*job.LeaseExpiresAt))
	defer expiry.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-expiry.C:
			e.log.WarnContext(ctx, "Job lease expired before it could be renewed; canceling the job", "job_id", job.Id)
			cancel(fmt.Errorf("%w: %w", errLeaseLost, errLeaseExpired))
			return
		case <-timer.C:
		}
		renewed, err := e.renewJobLease(ctx, job, transfers.RenewalDue(time.Now()))
		switch {
		case err == nil:
			rotateRegistryCredentials(credentials, renewed)
			transfers.Renew(renewed.Transfers, time.Now())
			if renewed.LeaseExpiresAt != nil {
				expiry.Reset(time.Until(*renewed.LeaseExpiresAt))
			}
			timer.Reset(jobLeaseRenewalInterval)
		case ctx.Err() != nil:
			return
		case leaseLost(err):
			e.log.WarnContext(ctx, "Job lease was rejected; canceling the job", "job_id", job.Id, "error", err)
			cancel(fmt.Errorf("%w: %w", errLeaseLost, err))
			return
		default:
			e.log.WarnContext(ctx, "Job lease renewal failed; retrying", "job_id", job.Id, "error", err)
			timer.Reset(jobLeaseRetryInterval)
		}
	}
}

func leaseLost(err error) bool {
	return apierror.HasStatus(err, http.StatusConflict) || apierror.HasStatus(err, http.StatusNotFound)
}

func (e *Executor) renewJobLease(ctx context.Context, job *apiclient.Job, refreshTransfers bool) (*apiclient.Job, error) {
	request := apiclient.RenewJobLease{LeaseToken: *job.LeaseToken, Attempt: job.Attempt}
	if refreshTransfers {
		request.RefreshTransfers = &refreshTransfers
	}
	result, err := e.client.RenewJobLeaseWithResponse(ctx, job.Id, request)
	if err := apierror.CheckResponse(fmt.Sprintf("renew lease for job %s", job.Id), result, err); err != nil {
		return nil, err
	}
	if result.JSON200 == nil {
		return nil, fmt.Errorf("renew lease for job %s: the API answered HTTP %d without the renewed job", job.Id, result.StatusCode())
	}
	return result.JSON200, nil
}
