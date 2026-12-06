// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package control

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"sync"
	"time"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	fetchDesiredStateOperation = "fetch machine desired state"
	entityTagQuote             = `"`
	desiredStateComponent      = "desired_state"
)

type DesiredState struct {
	client       *Client
	log          *slog.Logger
	revision     string
	removed      chan struct{}
	removal      sync.Once
	Sandboxes    *Section[json.RawMessage]
	Settlement   *Section[apiclient.MachineSettlementDocument]
	TunnelPlan   *Section[apiclient.MachineTunnelPlanDto]
	HostSettings *Section[apiclient.MachineHostSettingsDocument]
}

func NewDesiredState(client *Client) *DesiredState {
	return &DesiredState{
		client:       client,
		log:          slog.Default().With(slog.String("component", desiredStateComponent)),
		removed:      make(chan struct{}),
		Sandboxes:    newSection[json.RawMessage](),
		Settlement:   newSection[apiclient.MachineSettlementDocument](),
		TunnelPlan:   newSection[apiclient.MachineTunnelPlanDto](),
		HostSettings: newSection[apiclient.MachineHostSettingsDocument](),
	}
}

func (desired *DesiredState) Removed() <-chan struct{} {
	return desired.removed
}

func (desired *DesiredState) Run(ctx context.Context) error {
	failures := reconnect.DefaultBackoff()
	for {
		err := desired.Refresh(ctx)
		if ctx.Err() != nil {
			return nil
		}
		switch {
		case err == nil:
			failures.Reset()
			continue
		case IsRefusal(err):
			return err
		}
		desired.log.WarnContext(ctx, "Machine desired state refresh failed", "error", err)
		if !reconnect.Wait(ctx, failures.Next()) {
			return nil
		}
	}
}

func (desired *DesiredState) Read(ctx context.Context) (*apiclient.MachineDesiredState, error) {
	document, _, changed, err := desired.fetch(ctx, &apiclient.GetMachineDesiredStateParams{})
	if err == nil && !changed {
		return nil, errors.New(fetchDesiredStateOperation + ": the API answered an unconditional read with not modified")
	}
	return document, err
}

func (desired *DesiredState) Refresh(ctx context.Context) error {
	params := &apiclient.GetMachineDesiredStateParams{}
	if desired.revision != "" {
		waitSeconds := int(LongPollWait / time.Second)
		entityTag := entityTagQuote + desired.revision + entityTagQuote
		params.WaitSeconds, params.IfNoneMatch = &waitSeconds, &entityTag
	}
	document, sandboxes, changed, err := desired.fetch(ctx, params)
	if err != nil || !changed {
		return err
	}
	desired.revision = document.Revision
	if len(sandboxes) > 0 {
		desired.Sandboxes.publish(&sandboxes)
	}
	desired.Settlement.publish(document.Settlement)
	desired.TunnelPlan.publish(document.TunnelPlan)
	desired.HostSettings.publish(document.HostSettings)
	return nil
}

func (desired *DesiredState) fetch(
	ctx context.Context,
	params *apiclient.GetMachineDesiredStateParams,
) (*apiclient.MachineDesiredState, json.RawMessage, bool, error) {
	response, err := desired.client.GetMachineDesiredStateWithResponse(ctx, params)
	if err == nil && response.StatusCode() == http.StatusNotModified {
		return nil, nil, false, nil
	}
	document, err := apierror.Decode(
		fetchDesiredStateOperation, response, err, (*apiclient.GetMachineDesiredStateResult).GetJSON200,
	)
	if err != nil {
		return nil, nil, false, desired.checkRemoved(err)
	}
	var sections struct {
		Sandboxes json.RawMessage `json:"sandboxes"`
	}
	if err := json.Unmarshal(response.Body, &sections); err != nil {
		return nil, nil, false, fmt.Errorf("%s: decode the sandbox section: %w", fetchDesiredStateOperation, err)
	}
	return document, sections.Sandboxes, true, nil
}

func (desired *DesiredState) checkRemoved(err error) error {
	err = CheckRemoved(err)
	if errors.Is(err, ErrMachineRemoved) {
		desired.removal.Do(func() { close(desired.removed) })
	}
	return err
}
