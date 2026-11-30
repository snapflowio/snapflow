// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package control

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/snapflowio/common-go/pkg/apierror"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	fetchDesiredStateOperation      = "fetch machine desired state"
	desiredStateReadMargin          = 10 * time.Second
	desiredStateReadTimeout         = LongPollWait + desiredStateReadMargin
	minimumDesiredStateReadInterval = 250 * time.Millisecond
	entityTagQuote                  = `"`
	desiredStateComponent           = "desired_state"
)

type DesiredState struct {
	client       *Client
	log          *slog.Logger
	revision     string
	removed      chan struct{}
	removal      sync.Once
	Sandboxes    *Section[apiclient.MachineSandboxDesiredStateDto]
	Settlement   *Section[apiclient.MachineSettlementDocument]
	TunnelPlan   *Section[apiclient.MachineTunnelPlanDto]
	HostSettings *Section[apiclient.MachineHostSettingsDocument]
}

func NewDesiredState(client *Client, opts ...Option) (*DesiredState, error) {
	if client == nil {
		return nil, errors.New("desired-state control-plane client is required")
	}
	return &DesiredState{
		client:       client,
		log:          newOptions(opts).logger.With(slog.String("component", desiredStateComponent)),
		removed:      make(chan struct{}),
		Sandboxes:    newSection[apiclient.MachineSandboxDesiredStateDto](),
		Settlement:   newSection[apiclient.MachineSettlementDocument](),
		TunnelPlan:   newSection[apiclient.MachineTunnelPlanDto](),
		HostSettings: newSection[apiclient.MachineHostSettingsDocument](),
	}, nil
}

func (desired *DesiredState) Removed() <-chan struct{} {
	return desired.removed
}

func (desired *DesiredState) Run(ctx context.Context) error {
	failures := reconnect.DefaultBackoff()
	for {
		startedAt := time.Now()
		err := desired.Refresh(ctx)
		if ctx.Err() != nil {
			return nil
		}
		delay := minimumDesiredStateReadInterval - time.Since(startedAt)
		switch {
		case err == nil:
			failures.Reset()
		case apierror.IsPermanent(err):
			return err
		default:
			desired.log.WarnContext(ctx, "Machine desired state refresh failed", "error", err)
			delay = failures.Next()
		}
		if !reconnect.Wait(ctx, delay) {
			return nil
		}
	}
}

func (desired *DesiredState) Read(ctx context.Context) (*apiclient.MachineDesiredState, error) {
	document, changed, err := desired.fetch(ctx, &apiclient.GetMachineDesiredStateParams{})
	if err == nil && !changed {
		return nil, errors.New(fetchDesiredStateOperation + ": the API answered an unconditional read with not modified")
	}
	return document, err
}

func (desired *DesiredState) Refresh(ctx context.Context) error {
	readContext, cancel := context.WithTimeout(ctx, desiredStateReadTimeout)
	defer cancel()
	params := &apiclient.GetMachineDesiredStateParams{}
	if desired.revision != "" {
		waitSeconds := int(LongPollWait / time.Second)
		entityTag := entityTagQuote + desired.revision + entityTagQuote
		params.WaitSeconds, params.IfNoneMatch = &waitSeconds, &entityTag
	}
	document, changed, err := desired.fetch(readContext, params)
	if err != nil || !changed {
		return err
	}
	desired.revision = document.Revision
	desired.Sandboxes.publish(document.Sandboxes)
	desired.Settlement.publish(document.Settlement)
	desired.TunnelPlan.publish(document.TunnelPlan)
	desired.HostSettings.publish(document.HostSettings)
	return nil
}

func (desired *DesiredState) fetch(
	ctx context.Context,
	params *apiclient.GetMachineDesiredStateParams,
) (*apiclient.MachineDesiredState, bool, error) {
	response, err := desired.client.GetMachineDesiredStateWithResponse(ctx, params)
	if err == nil && response.StatusCode() == http.StatusNotModified {
		return nil, false, nil
	}
	document, err := apierror.Decode(
		fetchDesiredStateOperation, response, err, (*apiclient.GetMachineDesiredStateResult).GetJSON200,
	)
	if err != nil {
		return nil, false, desired.checkRemoved(err)
	}
	return document, true, nil
}

func (desired *DesiredState) checkRemoved(err error) error {
	err = CheckRemoved(err)
	if errors.Is(err, ErrMachineRemoved) {
		desired.removal.Do(func() { close(desired.removed) })
	}
	return err
}
