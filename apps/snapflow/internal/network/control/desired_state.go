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
	Workloads    *Section[json.RawMessage]
	Settlement   *Section[apiclient.MachineSettlementDocument]
	TunnelPlan   *Section[apiclient.MachineTunnelPlan]
	HostSettings *Section[apiclient.MachineHostSettingsDocument]
	Revocation   *Section[apiclient.MachineRevocation]
}

func NewDesiredState(client *Client) *DesiredState {
	return &DesiredState{
		client:       client,
		log:          slog.Default().With(slog.String("component", desiredStateComponent)),
		removed:      make(chan struct{}),
		Workloads:    newSection[json.RawMessage](),
		Settlement:   newSection[apiclient.MachineSettlementDocument](),
		TunnelPlan:   newSection[apiclient.MachineTunnelPlan](),
		HostSettings: newSection[apiclient.MachineHostSettingsDocument](),
		Revocation:   newSection[apiclient.MachineRevocation](),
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
	document, workloads, changed, err := desired.fetch(ctx, params)
	if err != nil || !changed {
		return err
	}
	desired.revision = document.Revision
	if len(workloads) > 0 {
		desired.Workloads.publish(&workloads)
	}
	desired.Settlement.publish(document.Settlement)
	desired.TunnelPlan.publish(document.TunnelPlan)
	desired.HostSettings.publish(document.HostSettings)
	desired.Revocation.set(document.Revocation)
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
		Workloads json.RawMessage `json:"workloads"`
	}
	if err := json.Unmarshal(response.Body, &sections); err != nil {
		return nil, nil, false, fmt.Errorf("%s: decode the workload section: %w", fetchDesiredStateOperation, err)
	}
	return document, sections.Workloads, true, nil
}

func (desired *DesiredState) checkRemoved(err error) error {
	err = CheckRemoved(err)
	if errors.Is(err, ErrMachineRemoved) {
		desired.removal.Do(func() { close(desired.removed) })
	}
	return err
}
