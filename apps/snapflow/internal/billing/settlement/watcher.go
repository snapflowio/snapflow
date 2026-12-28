// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/snapflowio/contracts-go/payoutshash"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	payoutsRecheckInterval = time.Minute
	earningsStaleIntervals = 5
)

type acceptedDocument struct {
	document      *apiclient.MachineSettlementDocument
	domain        payoutshash.Domain
	earnings      earnings
	fundingWindow time.Duration
	staleAfter    time.Duration
	receivedAt    time.Time
}

type rejectedDocumentError struct {
	cause error
}

func (failure *rejectedDocumentError) Error() string {
	return fmt.Sprintf("reject machine settlement document: %v", failure.cause)
}

func (failure *rejectedDocumentError) Unwrap() error { return failure.cause }

func (service *Service) watch(ctx context.Context) error {
	ticker := time.NewTicker(payoutsRecheckInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-service.desired.Removed():
			return control.ErrMachineRemoved
		case <-service.desired.Settlement.Changed():
			service.pending = service.desired.Settlement.Latest()
		case <-ticker.C:
		}
		service.receivePending(ctx)
		service.maintainPayout(ctx)
	}
}

func (service *Service) receivePending(ctx context.Context) {
	if service.pending == nil {
		return
	}
	err := service.receive(ctx, service.pending, time.Now())
	var rejected *rejectedDocumentError
	switch {
	case err == nil:
		service.pending = nil
	case errors.Is(err, errPayoutsUnapproved):
		service.log.WarnContext(ctx, "Rejected the machine settlement document; rechecking it once the payouts contract is accepted", "error", err)
	case errors.As(err, &rejected):
		service.log.WarnContext(ctx, "Rejected the machine settlement document; keeping the last accepted one", "error", err)
		service.pending = nil
	default:
		service.log.WarnContext(ctx, "Failed to store the machine settlement document; retrying", "error", err)
	}
}

func (service *Service) receive(
	ctx context.Context,
	document *apiclient.MachineSettlementDocument,
	receivedAt time.Time,
) error {
	accepted, err := service.validate(ctx, document, receivedAt)
	if err != nil {
		return &rejectedDocumentError{cause: err}
	}
	snapshot := state.SettlementSnapshot{Document: *document, ReceivedAt: receivedAt}
	if err := service.store.SaveSettlementSnapshot(ctx, snapshot); err != nil {
		return err
	}
	service.setCurrent(accepted)
	service.signalAccepted()
	return nil
}

func (service *Service) validate(
	ctx context.Context,
	document *apiclient.MachineSettlementDocument,
	receivedAt time.Time,
) (*acceptedDocument, error) {
	interval := seconds(document.FundingIntervalSeconds)
	window := interval * time.Duration(document.FundingGraceIntervals)
	if interval <= 0 || window <= 0 {
		return nil, fmt.Errorf("funding interval %ds and grace %d leave no funding window",
			document.FundingIntervalSeconds, document.FundingGraceIntervals)
	}
	if document.HostAddress != nil && common.HexToAddress(*document.HostAddress) != service.host.Address() {
		return nil, fmt.Errorf("the document lists host key %s, not this machine's %s", *document.HostAddress, service.host)
	}
	domain, err := decodeDomain(document.PayoutsDomain)
	if err != nil {
		return nil, err
	}
	if err := service.approveDomain(ctx, domain); err != nil {
		return nil, err
	}
	amounts, err := decodeEarnings(document.Earnings)
	if err != nil {
		return nil, err
	}
	if _, err := decodeAmount("payout minimum", document.PayoutMinimumMicroUsd); err != nil {
		return nil, err
	}
	return &acceptedDocument{
		document: document, domain: domain, earnings: amounts, fundingWindow: window,
		staleAfter: interval * earningsStaleIntervals, receivedAt: receivedAt,
	}, nil
}

func seconds(value int) time.Duration {
	return time.Duration(value) * time.Second
}
