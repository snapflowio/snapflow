// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package update

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/install"
	"github.com/snapflowio/snapflow/internal/network/control"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
)

const (
	requestDrainOperation     = "request Snapflow update drain"
	inspectDrainOperation     = "inspect Snapflow update drain"
	inspectReadinessOperation = "inspect updated machine readiness"
	drainTimeoutMessage       = "Snapflow update drain did not reach zero allocated work"
	readinessTimeoutMessage   = "updated machine did not publish full readiness"
)

type controlPlaneConnection struct {
	client   *control.Client
	identity *state.Identity
	session  *control.Session
}

func connectControlPlane(ctx context.Context, stateDirectory, version string) (*controlPlaneConnection, error) {
	identity, err := state.LoadIdentity(ctx, stateDirectory)
	if err != nil {
		return nil, err
	}
	client, err := control.NewForIdentity(identity, http.DefaultTransport, version)
	if err != nil {
		return nil, fmt.Errorf("configure machine control-plane client: %w", err)
	}
	connection := &controlPlaneConnection{client: client, identity: identity}
	if err := connection.openSession(ctx); err != nil {
		return nil, err
	}
	return connection, nil
}

func (connection *controlPlaneConnection) openSession(ctx context.Context) error {
	if connection.session != nil {
		return nil
	}
	sessionService, err := control.CreateSession(ctx, connection.client, connection.identity.MachineID)
	if err != nil {
		return fmt.Errorf("establish Snapflow update session: %w", err)
	}
	connection.session = sessionService
	return nil
}

func (connection *controlPlaneConnection) handoff() {
	connection.client.ClearSession()
	connection.session = nil
}

func (connection *controlPlaneConnection) close(ctx context.Context) error {
	if connection.session == nil {
		return nil
	}
	err := connection.session.Close(ctx)
	connection.session = nil
	return err
}

func (connection *controlPlaneConnection) finish(ctx context.Context, profile config.Profile, resultErr error) error {
	if resultErr != nil && connection.session != nil {
		reportContext, cancelReport := context.WithTimeout(context.WithoutCancel(ctx), pollInterval)
		defer cancelReport()
		resultErr = errors.Join(resultErr, connection.publishStatus(reportContext, profile, install.UpdatePhaseFailed, nil, resultErr.Error()))
	}
	return errors.Join(resultErr, connection.close(context.WithoutCancel(ctx)))
}

func (connection *controlPlaneConnection) drain(ctx context.Context, profile config.Profile, candidate *install.ReleaseRecord) error {
	response, err := connection.client.RequestAuthenticatedMachineUpdateDrainWithResponse(ctx)
	requested, err := apierror.Decode(
		requestDrainOperation, response, err,
		(*apiclient.RequestAuthenticatedMachineUpdateDrainResult).GetJSON200,
	)
	if err != nil {
		return err
	}
	if err := connection.publishStatus(ctx, profile, install.UpdatePhaseDraining, candidate, ""); err != nil {
		return err
	}
	drainContext, cancelDrain := context.WithTimeout(ctx, drainTimeout)
	defer cancelDrain()
	return waitForNoWork(drainContext, connection.client, requested)
}

func (connection *controlPlaneConnection) publishStatus(
	ctx context.Context,
	selectedProfile config.Profile,
	phase install.UpdatePhase,
	candidate *install.ReleaseRecord,
	failure string,
) error {
	if err := install.RecordUpdate(selectedProfile, phase, candidate, failure); err != nil {
		return err
	}
	status, err := install.InspectUpdateStatus(selectedProfile)
	if err != nil {
		return err
	}
	return connection.client.ReportUpdateStatus(ctx, status)
}

func waitForNoWork(ctx context.Context, client *control.Client, initial *apiclient.Machine) error {
	if noAllocatedWork(initial.CurrentStartedSandboxes, initial.CurrentAllocatedCpu,
		initial.CurrentAllocatedMemoryMiB, initial.CurrentAllocatedDiskGiB) {
		return nil
	}
	return poll(ctx, func() (bool, error) {
		response, err := client.GetInfoForAuthenticatedMachineWithResponse(ctx)
		machine, err := apierror.Decode(
			inspectDrainOperation, response, err, (*apiclient.GetInfoForAuthenticatedMachineResult).GetJSON200,
		)
		if err != nil {
			return false, err
		}
		return noAllocatedWork(machine.CurrentStartedSandboxes, machine.CurrentAllocatedCpu,
			machine.CurrentAllocatedMemoryMiB, machine.CurrentAllocatedDiskGiB), nil
	}, drainTimeoutMessage)
}

func noAllocatedWork(sandboxes, cpu *float32, memoryMiB *int, diskGiB *float32) bool {
	return unallocated(sandboxes) && unallocated(cpu) && unallocated(memoryMiB) && unallocated(diskGiB)
}

func unallocated[T float32 | int](allocation *T) bool {
	return allocation == nil || *allocation == 0
}

func waitForReadiness(ctx context.Context, client *control.Client, machineID string) error {
	machineUUID, err := uuid.Parse(machineID)
	if err != nil {
		return fmt.Errorf("parse machine ID: %w", err)
	}
	requestBody := apiclient.CreateMachineSessionDto{MachineId: machineUUID}
	return poll(ctx, func() (bool, error) {
		response, err := client.GetMachineIdentityStatusWithResponse(ctx, requestBody)
		if err := apierror.CheckResponse(inspectReadinessOperation, response, err); err != nil {
			if apierror.IsRetryable(err) {
				return false, nil
			}
			return false, err
		}
		machine := response.JSON200
		if machine == nil {
			return false, nil
		}
		if machine.State == apiclient.MachineStateFailed {
			return false, fmt.Errorf("machine readiness failed: %s", readinessReason(machine))
		}
		return machine.State == apiclient.MachineStateReady && !machine.Unschedulable && !machine.Draining, nil
	}, readinessTimeoutMessage)
}

func readinessReason(machine *apiclient.MachineIdentityStatus) string {
	if machine.ReadinessReason == nil {
		return ""
	}
	return *machine.ReadinessReason
}

func poll(ctx context.Context, check func() (bool, error), timeoutMessage string) error {
	for {
		complete, err := check()
		if err != nil || complete {
			return err
		}
		timer := time.NewTimer(pollInterval)
		select {
		case <-ctx.Done():
			timer.Stop()
			return fmt.Errorf("%s: %w", timeoutMessage, ctx.Err())
		case <-timer.C:
		}
	}
}
