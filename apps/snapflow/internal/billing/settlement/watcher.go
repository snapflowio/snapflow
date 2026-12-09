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
	"math/big"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/snapflowio/contracts-go/escrowhash"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	settleCheckInterval   = 5 * time.Second
	escrowRecheckInterval = time.Minute
)

type acceptedDocument struct {
	escrow    state.SettlementEscrow
	domain    escrowhash.Domain
	markupBps uint16
	credited  *big.Int
}

type pendingDocument struct {
	document *apiclient.MachineSettlementDocument
	retryAt  time.Time
}

type rejectedDocumentError struct {
	cause error
}

func (failure *rejectedDocumentError) Error() string {
	return fmt.Sprintf("reject machine settlement document: %v", failure.cause)
}

func (failure *rejectedDocumentError) Unwrap() error { return failure.cause }

func (service *Service) watch(ctx context.Context) error {
	ticker := time.NewTicker(settleCheckInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return service.stopWatching(ctx)
		case <-service.desired.Removed():
			return service.stopWatching(ctx)
		case <-service.desired.Settlement.Changed():
			service.pending = pendingDocument{document: service.desired.Settlement.Latest()}
		case <-ticker.C:
		}
		service.mergePending(ctx)
		service.settleWhenDue(ctx)
	}
}

func (service *Service) stopWatching(ctx context.Context) error {
	select {
	case <-service.desired.Removed():
		service.reportUnsettledOnRemoval(context.WithoutCancel(ctx))
		return control.ErrMachineRemoved
	default:
		return nil
	}
}

func (service *Service) mergePending(ctx context.Context) {
	if service.pending.document == nil || time.Now().Before(service.pending.retryAt) {
		return
	}
	err := service.merge(ctx, service.pending.document)
	var rejected *rejectedDocumentError
	switch {
	case err == nil:
		service.pending = pendingDocument{}
	case errors.As(err, &rejected) && errors.Is(err, errEscrowUnapproved):
		service.log.WarnContext(ctx, "Rejected machine settlement document; keeping the accepted vouchers", "error", err)
		service.pending.retryAt = time.Now().Add(escrowRecheckInterval)
	case errors.As(err, &rejected):
		service.log.WarnContext(ctx, "Rejected machine settlement document; keeping the accepted vouchers", "error", err)
		service.pending = pendingDocument{}
	default:
		service.log.WarnContext(ctx, "Failed to store the machine settlement document; retrying", "error", err)
	}
}

func (service *Service) merge(ctx context.Context, document *apiclient.MachineSettlementDocument) error {
	accepted, err := service.validateDocument(ctx, document)
	if err != nil {
		return &rejectedDocumentError{cause: err}
	}
	service.observeChainTime(document)
	_, stored, err := service.store.LoadSettlement(ctx)
	if err != nil {
		return err
	}
	channels, count := service.accept(ctx, document, accepted.domain, stored)
	if err := service.store.ReplaceSettlement(ctx, accepted.escrow, channels); err != nil {
		return err
	}
	service.settling.document, service.settling.credited, service.settling.markupBps =
		document, accepted.credited, accepted.markupBps
	service.observeClaimLimit(document.LatestSettlement)
	if count > 0 {
		service.log.DebugContext(ctx, "Accepted machine vouchers", "accepted", count, "channels", len(channels))
		service.signalAccepted()
	}
	return nil
}

func (service *Service) accept(
	ctx context.Context,
	document *apiclient.MachineSettlementDocument,
	domain escrowhash.Domain,
	stored []state.SettlementChannel,
) ([]state.SettlementChannel, int) {
	previous := make(map[string]state.SettlementChannel, len(stored))
	for _, channel := range stored {
		previous[channel.ID()] = channel
	}
	now := service.chainNow()
	claimWindow := time.Duration(document.Windows.ClaimWindowSeconds) * time.Second
	escrow := escrowPin(domain)
	channels := make([]state.SettlementChannel, 0, len(document.Channels))
	accepted := 0
	for _, listed := range document.Channels {
		record, known := previous[listed.PaymentChannelId.String()]
		delete(previous, listed.PaymentChannelId.String())
		if known && !sameChannel(record.Channel, listed) {
			service.log.WarnContext(ctx, "Rejected a payment channel that changed its escrow channel or host",
				"payment_channel_id", listed.PaymentChannelId, "channel_id", listed.ChannelId)
			channels = append(channels, record)
			continue
		}
		next := state.SettlementChannel{Channel: listed, Escrow: escrow, AcceptedAt: record.AcceptedAt}
		next.Channel.Voucher, next.Channel.Signer = record.Channel.Voucher, record.Channel.Signer
		if listed.Voucher != nil {
			switch _, err := verify(verification{
				domain: domain, host: service.host.Address(), channel: listed, accepted: record.Channel.Voucher,
				claimWindow: claimWindow, now: now,
			}); {
			case err == nil:
				next.Channel.Voucher, next.Channel.Signer, next.AcceptedAt = listed.Voucher, listed.Signer, time.Now()
				accepted++
			case errors.Is(err, errUnchanged):
				refreshSigner(&next.Channel, listed)
			default:
				refreshSigner(&next.Channel, listed)
				service.log.WarnContext(ctx, "Rejected a payment voucher; keeping the accepted one",
					"payment_channel_id", listed.PaymentChannelId, "error", err)
			}
		}
		channels = append(channels, next)
	}
	for _, record := range stored {
		if unlisted, kept := previous[record.ID()]; kept && service.retain(ctx, &unlisted) {
			channels = append(channels, unlisted)
		}
	}
	return channels, accepted
}

func (service *Service) retain(ctx context.Context, record *state.SettlementChannel) bool {
	_, unclaimed, err := acceptedClaimOf(*record)
	if err == nil && !unclaimed {
		return false
	}
	if record.Listed() {
		record.UnlistedAt = time.Now()
		service.log.WarnContext(ctx, "The settlement document no longer lists a payment channel holding an unclaimed voucher; "+
			"keeping it until the escrow shows it claimed or past its claim deadline",
			"payment_channel_id", record.ID(), "chain_id", record.Escrow.ChainID,
			"escrow", record.Escrow.VerifyingContract.Hex())
	}
	return true
}

func (service *Service) validateDocument(
	ctx context.Context,
	document *apiclient.MachineSettlementDocument,
) (acceptedDocument, error) {
	window := time.Duration(document.VoucherIntervalSeconds) * time.Second * time.Duration(document.VoucherGraceIntervals)
	if document.VoucherIntervalSeconds <= 0 || window <= 0 {
		return acceptedDocument{}, fmt.Errorf("voucher interval %ds and grace %d leave no payment window",
			document.VoucherIntervalSeconds, document.VoucherGraceIntervals)
	}
	if document.HostAddress != nil && common.HexToAddress(*document.HostAddress) != service.host.Address() {
		return acceptedDocument{}, fmt.Errorf("the document lists host key %s, not this machine's %s",
			*document.HostAddress, service.host)
	}
	accepted := acceptedDocument{escrow: state.SettlementEscrow{
		Domain: document.Domain, Windows: document.Windows, HoldWindow: window,
		PayoutMinimum: document.PayoutMinimumMicroUsd,
	}}
	var err error
	if accepted.domain, err = decodeDomain(document.Domain); err != nil {
		return acceptedDocument{}, err
	}
	if err := service.approveDomain(ctx, accepted.domain); err != nil {
		return acceptedDocument{}, err
	}
	if accepted.markupBps, err = decodeMarkup(document.PlatformMarkupBps); err != nil {
		return acceptedDocument{}, err
	}
	if accepted.credited, err = availableEarnings(document.Earnings); err != nil {
		return acceptedDocument{}, err
	}
	if _, err := decodeAmount("payout minimum", document.PayoutMinimumMicroUsd); err != nil {
		return acceptedDocument{}, err
	}
	return accepted, nil
}

func availableEarnings(earnings *apiclient.MachineHostEarnings) (*big.Int, error) {
	if earnings == nil {
		return new(big.Int), nil
	}
	return decodeAmount("available earnings", earnings.AvailableAmount)
}

func sameChannel(stored, listed apiclient.MachineSettlementChannel) bool {
	return common.HexToHash(stored.ChannelId) == common.HexToHash(listed.ChannelId) &&
		common.HexToAddress(stored.HostAddress) == common.HexToAddress(listed.HostAddress)
}

func refreshSigner(channel *apiclient.MachineSettlementChannel, listed apiclient.MachineSettlementChannel) {
	if channel.Signer == nil || listed.Signer == nil {
		return
	}
	if common.HexToAddress(channel.Signer.SignerAddress) == common.HexToAddress(listed.Signer.SignerAddress) {
		channel.Signer = listed.Signer
	}
}
