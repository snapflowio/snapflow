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
	"sync"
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
	inspectIdentityStatusOperation = "inspect machine identity status"
	drainTimeoutMessage            = "Snapflow update drain did not reach zero allocated work"
	readinessTimeoutMessage        = "updated machine did not publish full readiness"
	daemonUnreachableMessage       = "the running Snapflow service did not answer; the update stops it and uses its own machine session:"
)

var (
	errNoMachineSession    = errors.New("no machine session is available to report the update")
	errUnreachableWithWork = errors.New(
		"the Snapflow service did not answer and the machine still runs work; " +
			"the update needs the service to drain that work, so restart the service and run the update again",
	)
)

type machineChannel interface {
	requestDrain(ctx context.Context) (*apiclient.Machine, error)
	machine(ctx context.Context) (*apiclient.MachineFull, error)
	publish(ctx context.Context, status apiclient.MachineUpdateStatusDto) error
}

type clientChannel struct {
	client *control.Client
}

func (channel clientChannel) requestDrain(ctx context.Context) (*apiclient.Machine, error) {
	return channel.client.RequestUpdateDrain(ctx)
}

func (channel clientChannel) machine(ctx context.Context) (*apiclient.MachineFull, error) {
	return channel.client.AuthenticatedMachine(ctx)
}

func (channel clientChannel) publish(ctx context.Context, status apiclient.MachineUpdateStatusDto) error {
	return channel.client.PublishUpdateStatus(ctx, status)
}

type ownedSession struct {
	session  *control.Session
	cancel   context.CancelFunc
	renewals sync.WaitGroup
	err      error
}

func (owned *ownedSession) stop() error {
	owned.cancel()
	owned.renewals.Wait()
	return owned.err
}

type controlPlaneConnection struct {
	client        *control.Client
	identity      *state.Identity
	daemon        *daemonChannel
	daemonRunning bool
	owned         *ownedSession
	restart       Service
}

func connectControlPlane(ctx context.Context, cfg Config) (*controlPlaneConnection, error) {
	identity, err := state.LoadIdentity(ctx, cfg.StateDirectory)
	if err != nil {
		return nil, err
	}
	client, err := control.NewForIdentity(identity, nil, cfg.Version)
	if err != nil {
		return nil, fmt.Errorf("configure machine control-plane client: %w", err)
	}
	connection := &controlPlaneConnection{client: client, identity: identity, daemon: newDaemonChannel(cfg.Profile.RuntimeRoot)}
	probeErr := cfg.Service.Start(ctx)
	if probeErr == nil {
		probeErr = connection.daemon.reachable(ctx)
	}
	if probeErr == nil {
		connection.daemonRunning = true
		return connection, nil
	}
	if err := requireNoWork(ctx, client, identity.MachineID); err != nil {
		return nil, errors.Join(fmt.Errorf("probe the Snapflow service: %w", probeErr), err)
	}
	fmt.Fprintln(cfg.Stderr, daemonUnreachableMessage, probeErr)
	if err := cfg.Service.Stop(ctx); err != nil {
		return nil, fmt.Errorf("stop the unreachable Snapflow service: %w", err)
	}
	connection.restart = cfg.Service
	if err := connection.openSession(ctx); err != nil {
		return nil, errors.Join(err, connection.restartService(ctx))
	}
	return connection, nil
}

func (connection *controlPlaneConnection) channel() machineChannel {
	switch {
	case connection.owned != nil:
		return clientChannel{client: connection.client}
	case connection.daemonRunning:
		return connection.daemon
	default:
		return nil
	}
}

func (connection *controlPlaneConnection) serviceStopped() {
	connection.daemonRunning = false
	connection.restart = nil
}

func (connection *controlPlaneConnection) openSession(ctx context.Context) error {
	if connection.owned != nil {
		return nil
	}
	session, err := control.CreateSession(ctx, connection.client, connection.identity.MachineID)
	if err != nil {
		return fmt.Errorf("establish Snapflow update session: %w", err)
	}
	renewalContext, cancel := context.WithCancel(context.WithoutCancel(ctx))
	owned := &ownedSession{session: session, cancel: cancel}
	owned.renewals.Go(func() { owned.err = session.Run(renewalContext) })
	connection.owned = owned
	return nil
}

func (connection *controlPlaneConnection) handoff() error {
	if connection.owned == nil {
		return nil
	}
	err := connection.owned.stop()
	connection.client.ClearSession()
	connection.owned = nil
	return err
}

func (connection *controlPlaneConnection) close(ctx context.Context) error {
	if connection.owned == nil {
		return connection.restartService(ctx)
	}
	renewalErr := connection.owned.stop()
	closeErr := connection.owned.session.Close(ctx)
	connection.owned = nil
	return errors.Join(renewalErr, closeErr, connection.restartService(ctx))
}

func (connection *controlPlaneConnection) restartService(ctx context.Context) error {
	if connection.restart == nil {
		return nil
	}
	service := connection.restart
	connection.restart = nil
	if err := service.Start(ctx); err != nil {
		return fmt.Errorf("restart the Snapflow service: %w", err)
	}
	return nil
}

func (connection *controlPlaneConnection) finish(ctx context.Context, profile config.Profile, resultErr error) error {
	if resultErr != nil && connection.channel() != nil {
		reportContext, cancelReport := context.WithTimeout(context.WithoutCancel(ctx), pollInterval)
		defer cancelReport()
		resultErr = errors.Join(resultErr, connection.publishStatus(reportContext, profile, install.UpdatePhaseFailed, nil, resultErr.Error()))
	}
	return errors.Join(resultErr, connection.close(context.WithoutCancel(ctx)))
}

func (connection *controlPlaneConnection) drain(ctx context.Context, profile config.Profile, candidate *install.ReleaseRecord) error {
	channel := connection.channel()
	if channel == nil {
		return errNoMachineSession
	}
	requested, err := channel.requestDrain(ctx)
	if err != nil {
		return err
	}
	if err := connection.publishStatus(ctx, profile, install.UpdatePhaseDraining, candidate, ""); err != nil {
		return err
	}
	drainContext, cancelDrain := context.WithTimeout(ctx, drainTimeout)
	defer cancelDrain()
	return waitForNoWork(drainContext, channel, requested)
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
	report, err := control.UpdateStatusReport(status)
	if err != nil {
		return err
	}
	channel := connection.channel()
	if channel == nil {
		return errNoMachineSession
	}
	return channel.publish(ctx, report)
}

func requireNoWork(ctx context.Context, client *control.Client, machineID string) error {
	machine, err := identityStatus(ctx, client, machineID)
	if err != nil {
		return err
	}
	if machine == nil || !noAllocatedWork(machine.CurrentStartedSandboxes, machine.CurrentAllocatedCpu,
		machine.CurrentAllocatedMemoryMiB, machine.CurrentAllocatedDiskGiB) {
		return errUnreachableWithWork
	}
	return nil
}

func identityStatus(ctx context.Context, client *control.Client, machineID string) (*apiclient.MachineIdentityStatus, error) {
	machineUUID, err := uuid.Parse(machineID)
	if err != nil {
		return nil, fmt.Errorf("parse machine ID: %w", err)
	}
	response, err := client.GetMachineIdentityStatusWithResponse(ctx, apiclient.CreateMachineSessionDto{MachineId: machineUUID})
	if err := apierror.CheckResponse(inspectIdentityStatusOperation, response, err); err != nil {
		return nil, err
	}
	return response.JSON200, nil
}

func waitForNoWork(ctx context.Context, channel machineChannel, initial *apiclient.Machine) error {
	if noAllocatedWork(initial.CurrentStartedSandboxes, initial.CurrentAllocatedCpu,
		initial.CurrentAllocatedMemoryMiB, initial.CurrentAllocatedDiskGiB) {
		return nil
	}
	return poll(ctx, func() (bool, error) {
		machine, err := channel.machine(ctx)
		if err != nil {
			if apierror.IsRetryable(err) {
				return false, nil
			}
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
	return poll(ctx, func() (bool, error) {
		machine, err := identityStatus(ctx, client, machineID)
		if err != nil {
			if apierror.IsRetryable(err) {
				return false, nil
			}
			return false, err
		}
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
