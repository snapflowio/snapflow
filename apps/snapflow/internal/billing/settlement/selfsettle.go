// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"cmp"
	"context"
	"errors"
	"fmt"
	"math/big"
	"slices"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/snapflowio/contracts-go/escrow"
	"github.com/snapflowio/contracts-go/escrowhash"
)

const (
	selfSettleInterval          = 10 * time.Minute
	selfSettleTimeout           = 2 * time.Minute
	selfSettleSignatureLifetime = time.Hour
	hostExitSeconds             = uint64(escrowhash.HostExitWindow / time.Second)
	replacementTipMultiplier    = 2
	replacementBumpPercent      = 25
	baseFeeHeadroomMultiplier   = 2
	percentScale                = 100
)

var (
	errHostKeyUnfunded = errors.New("the host key holds no ETH to pay gas")
	errClaimRoomEmpty  = errors.New("the escrow's hourly claim limits leave no room for this host's claims")
)

type exitClaim struct {
	acceptedClaim
	deadline uint64
}

type claimSigners struct {
	customer common.Address
	signer   common.Address
}

type claimParties struct {
	customer common.Address
	host     common.Address
}

func (service *Service) selfSettleWhenDue(ctx context.Context) {
	if service.chainEndpoint == "" {
		return
	}
	now := time.Now()
	if now.Before(service.settling.selfSettleAt) {
		return
	}
	service.settling.selfSettleAt = now.Add(selfSettleInterval)
	exitContext, cancel := context.WithTimeout(ctx, selfSettleTimeout)
	defer cancel()
	err := service.selfSettle(exitContext)
	switch {
	case err == nil, ctx.Err() != nil:
	case errors.Is(err, errClaimRoomEmpty):
		service.log.WarnContext(ctx, "Holding the self-settlement until the escrow's claim limit refills", "error", err)
	default:
		service.log.ErrorContext(ctx, "Failed to settle vouchers near their claim deadline on-chain; "+
			"`sudo snapflow payout export` writes the calls any wallet can submit", "error", err)
	}
}

func (service *Service) selfSettle(ctx context.Context) error {
	stored, channels, err := service.store.LoadSettlement(ctx)
	if err != nil || stored == nil {
		return err
	}
	claims, err := acceptedClaims(channels)
	if err != nil {
		service.log.WarnContext(ctx, "Some payment channels cannot be settled on-chain", "error", err)
	}
	pinned, err := decodeDomain(stored.Domain)
	if err != nil {
		return err
	}
	var failures []error
	for _, group := range exitGroups(escrowPin(pinned), service.pendingExitEscrow(), claims) {
		submitted, err := service.selfSettleEscrow(ctx, group)
		failures = append(failures, err)
		if submitted {
			break
		}
	}
	return errors.Join(failures...)
}

func (service *Service) selfSettleEscrow(ctx context.Context, group exitGroup) (bool, error) {
	chain, err := service.escrowChain(ctx, escrowDomainOf(group.escrow))
	if errors.Is(err, errOtherChain) && !group.pinned {
		service.log.DebugContext(ctx, "Leaving the kept vouchers of an escrow on another chain to `sudo snapflow payout export`",
			"chain_id", group.escrow.ChainID, "escrow", group.escrow.VerifyingContract.Hex(), "claims", len(group.claims))
		return false, nil
	}
	if err != nil {
		return false, err
	}
	head, err := chain.headTime(ctx)
	if err != nil {
		return false, err
	}
	claims, err := service.forgetSettled(ctx, chain, group.claims)
	if err != nil {
		return false, err
	}
	due, err := dueExits(ctx, chain, claims, head)
	if err != nil || len(due) == 0 {
		return false, err
	}
	return true, service.submitExit(ctx, chain, due, head)
}

func dueExits(ctx context.Context, chain *escrowChain, claims []acceptedClaim, head uint64) ([]exitClaim, error) {
	deadlines := make(map[claimSigners]uint64)
	due := []exitClaim{}
	for _, claim := range claims {
		deadline, err := cachedDeadline(ctx, chain, deadlines, claim)
		if err != nil {
			return nil, err
		}
		if head+hostExitSeconds < deadline {
			continue
		}
		claimed, err := chain.claimedOf(ctx, claim.channelID)
		if err != nil {
			return nil, err
		}
		if claimed.Cmp(claim.voucher.voucher.CumulativeAmount) < 0 {
			due = append(due, exitClaim{acceptedClaim: claim, deadline: deadline})
		}
	}
	slices.SortFunc(due, func(left, right exitClaim) int { return cmp.Compare(left.deadline, right.deadline) })
	return due[:min(len(due), escrowhash.MaxBatchSize)], nil
}

func cachedDeadline(
	ctx context.Context,
	chain *escrowChain,
	deadlines map[claimSigners]uint64,
	claim acceptedClaim,
) (uint64, error) {
	key := claimSigners{customer: claim.voucher.voucher.Customer, signer: claim.voucher.signer}
	if deadline, found := deadlines[key]; found {
		return deadline, nil
	}
	deadline, err := chain.claimDeadlineOf(ctx, key.customer, key.signer)
	if err != nil {
		return 0, err
	}
	deadlines[key] = deadline
	return deadline, nil
}

func (service *Service) submitExit(
	ctx context.Context,
	chain *escrowChain,
	due []exitClaim,
	head uint64,
) error {
	host := service.host.Address()
	if err := checkClaimRoom(ctx, chain, due); err != nil {
		return err
	}
	balance, err := chain.balanceOf(ctx, host)
	if err != nil {
		return err
	}
	if balance.Sign() == 0 {
		return fmt.Errorf("%w: fund %s on chain %s, or submit the calls `sudo snapflow payout export` writes from any wallet",
			errHostKeyUnfunded, host.Hex(), chain.domain.ChainID)
	}
	calldata, withdraws, err := service.exitCalldata(ctx, chain, due, head)
	if err != nil {
		return err
	}
	opts := service.host.Transactor(chain.domain.ChainID)
	opts.Context = ctx
	if err := chain.replacePending(ctx, opts, host, service.settling.selfSettlement); err != nil {
		return err
	}
	transaction, err := chain.submit(opts, calldata)
	if err != nil {
		return err
	}
	recordErr := service.recordSelfSettlement(ctx, transaction)
	service.log.InfoContext(ctx, "Submitted the vouchers near their claim deadline on-chain from the host key",
		"transaction", transaction.Hash().Hex(), "claims", len(due), "withdraws", withdraws, "replaces_pending", opts.Nonce != nil)
	return errors.Join(recordErr, service.confirmExit(ctx, chain, transaction))
}

func (service *Service) recordSelfSettlement(ctx context.Context, transaction *types.Transaction) error {
	service.settling.selfSettlement = transaction
	return service.store.SaveSelfSettlement(context.WithoutCancel(ctx), transaction)
}

func (service *Service) confirmExit(ctx context.Context, chain *escrowChain, transaction *types.Transaction) error {
	receipt, err := chain.awaitReceipt(ctx, transaction)
	if err != nil && ctx.Err() != nil {
		service.log.WarnContext(ctx, "The self-settlement transaction is still pending; the next pass replaces it with a higher fee",
			"transaction", transaction.Hash().Hex(), "error", err)
		return nil
	}
	if err != nil {
		return err
	}
	clearErr := service.recordSelfSettlement(ctx, nil)
	if receipt.Status != types.ReceiptStatusSuccessful {
		return errors.Join(clearErr, fmt.Errorf("the self-settlement transaction %s reverted", transaction.Hash().Hex()))
	}
	service.log.InfoContext(ctx, "The self-settlement transaction was mined", "transaction", transaction.Hash().Hex(), "block", receipt.BlockNumber)
	return clearErr
}

func checkClaimRoom(ctx context.Context, chain *escrowChain, due []exitClaim) error {
	checked := make(map[claimParties]bool, len(due))
	for _, claim := range due {
		parties := claimParties{customer: claim.voucher.voucher.Customer, host: claim.voucher.voucher.Host}
		if checked[parties] {
			continue
		}
		checked[parties] = true
		room, err := chain.claimRoomOf(ctx, parties.customer, parties.host)
		if err != nil {
			return err
		}
		if room.Sign() > 0 {
			return nil
		}
	}
	return errClaimRoomEmpty
}

func (service *Service) exitCalldata(
	ctx context.Context,
	chain *escrowChain,
	due []exitClaim,
	head uint64,
) ([]byte, bool, error) {
	items := claimItems(due)
	withdraws, err := service.exitWithdraws(ctx, chain, head)
	if err != nil {
		return nil, false, err
	}
	if !withdraws {
		calldata, err := chain.contract.TryPackClaimBatch(items)
		return calldata, false, err
	}
	withdrawal := escrow.HostWithdrawal{Host: service.host.Address(), Relayer: common.Address{}, RelayFee: new(big.Int)}
	if withdrawal.Nonce, err = chain.hostWithdrawalNonceOf(ctx, withdrawal.Host); err != nil {
		return nil, false, err
	}
	payoutChangeDelay, err := chain.payoutChangeDelay(ctx)
	if err != nil {
		return nil, false, err
	}
	withdrawal.Deadline, err = signatureDeadline(time.Unix(int64(head), 0), selfSettleSignatureLifetime, payoutChangeDelay)
	if err != nil {
		return nil, false, err
	}
	signature, err := signHostWithdrawal(chain.domain, service.host, withdrawal)
	if err != nil {
		return nil, false, err
	}
	calldata, err := chain.contract.TryPackClaimBatchAndWithdraw(items, withdrawal, signature)
	return calldata, true, err
}

func (service *Service) exitWithdraws(ctx context.Context, chain *escrowChain, head uint64) (bool, error) {
	approved, err := service.exitPayoutApproved(ctx, chain, head)
	if err != nil || !approved {
		return false, err
	}
	available, err := chain.availableEarningsOf(ctx, service.host.Address())
	if err != nil {
		return false, err
	}
	return available.Sign() > 0, nil
}

func (service *Service) exitPayoutApproved(ctx context.Context, chain *escrowChain, head uint64) (bool, error) {
	local, err := service.store.LoadPayoutAddress(ctx)
	if err != nil || local == nil {
		return false, err
	}
	pin, err := chain.payoutOf(ctx, service.host.Address())
	if err != nil {
		return false, err
	}
	view := viewPayout(local.Pinned, pin, head)
	service.alarmUnapproved(ctx, view)
	if !view.withdrawable() {
		service.log.WarnContext(ctx, "Claiming into the host key's escrow balance without a withdrawal: the escrow does not pay the pinned wallet",
			"pinned", local.Pinned.Hex(), "effective", view.effective.Hex())
	}
	return view.withdrawable(), nil
}
