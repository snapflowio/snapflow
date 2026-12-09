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

	"github.com/ethereum/go-ethereum/accounts/abi/bind/v2"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/ethereum/go-ethereum/ethclient"
	"github.com/snapflowio/contracts-go/escrow"
	"github.com/snapflowio/contracts-go/escrowhash"
)

type escrowChain struct {
	client   *ethclient.Client
	contract *escrow.SnapflowEscrow
	instance *bind.BoundContract
	domain   escrowhash.Domain
}

type chainRPC struct {
	client  *ethclient.Client
	chainID *big.Int
}

var errOtherChain = errors.New("the settlement chain RPC serves another chain than the escrow")

func dialChainRPC(ctx context.Context, endpoint string) (*chainRPC, error) {
	client, err := ethclient.DialContext(ctx, endpoint)
	if err != nil {
		return nil, fmt.Errorf("dial the settlement chain RPC: %w", err)
	}
	chainID, err := client.ChainID(ctx)
	if err != nil {
		client.Close()
		return nil, fmt.Errorf("read the settlement chain id: %w", err)
	}
	return &chainRPC{client: client, chainID: chainID}, nil
}

func (service *Service) escrowChain(ctx context.Context, domain escrowhash.Domain) (*escrowChain, error) {
	if service.rpc == nil {
		rpc, err := dialChainRPC(ctx, service.chainEndpoint)
		if err != nil {
			return nil, err
		}
		service.rpc = rpc
	}
	if service.rpc.chainID.Cmp(domain.ChainID) != 0 {
		return nil, fmt.Errorf("%w: the RPC serves chain %s, escrow %s is on chain %s",
			errOtherChain, service.rpc.chainID, domain.VerifyingContract.Hex(), domain.ChainID)
	}
	contract := escrow.NewSnapflowEscrow()
	return &escrowChain{
		client: service.rpc.client, contract: contract, domain: domain,
		instance: contract.Instance(service.rpc.client, domain.VerifyingContract),
	}, nil
}

func (service *Service) closeChain() {
	if service.rpc != nil {
		service.rpc.client.Close()
		service.rpc = nil
	}
}

func (chain *escrowChain) callOpts(ctx context.Context) *bind.CallOpts {
	return &bind.CallOpts{Context: ctx}
}

func (chain *escrowChain) headTime(ctx context.Context) (uint64, error) {
	header, err := chain.client.HeaderByNumber(ctx, nil)
	if err != nil {
		return 0, fmt.Errorf("read the settlement chain head: %w", err)
	}
	return header.Time, nil
}

func (chain *escrowChain) balanceOf(ctx context.Context, account common.Address) (*big.Int, error) {
	balance, err := chain.client.BalanceAt(ctx, account, nil)
	if err != nil {
		return nil, fmt.Errorf("read the gas balance of %s: %w", account.Hex(), err)
	}
	return balance, nil
}

func (chain *escrowChain) claimedOf(ctx context.Context, channelID common.Hash) (*big.Int, error) {
	claimed, err := bind.Call(chain.instance, chain.callOpts(ctx), chain.contract.PackClaimedOf(channelID),
		chain.contract.UnpackClaimedOf)
	if err != nil {
		return nil, fmt.Errorf("read claimedOf(%s): %w", channelID.Hex(), err)
	}
	return claimed, nil
}

func (chain *escrowChain) claimDeadlineOf(ctx context.Context, customer, signer common.Address) (uint64, error) {
	deadline, err := bind.Call(chain.instance, chain.callOpts(ctx), chain.contract.PackClaimDeadlineOf(customer, signer),
		chain.contract.UnpackClaimDeadlineOf)
	if err != nil {
		return 0, fmt.Errorf("read claimDeadlineOf(%s, %s): %w", customer.Hex(), signer.Hex(), err)
	}
	return deadline, nil
}

func (chain *escrowChain) signerOf(ctx context.Context, signer common.Address) (escrow.SignerGrant, error) {
	grant, err := bind.Call(chain.instance, chain.callOpts(ctx), chain.contract.PackSignerOf(signer),
		chain.contract.UnpackSignerOf)
	if err != nil {
		return escrow.SignerGrant{}, fmt.Errorf("read signerOf(%s): %w", signer.Hex(), err)
	}
	return grant, nil
}

func (chain *escrowChain) unfrozenTime(ctx context.Context) (uint64, error) {
	now, err := bind.Call(chain.instance, chain.callOpts(ctx), chain.contract.PackUnfrozenTime(),
		chain.contract.UnpackUnfrozenTime)
	if err != nil {
		return 0, fmt.Errorf("read unfrozenTime(): %w", err)
	}
	return now, nil
}

func (chain *escrowChain) claimWindow(ctx context.Context) (uint64, error) {
	window, err := bind.Call(chain.instance, chain.callOpts(ctx), chain.contract.PackClaimWindow(),
		chain.contract.UnpackClaimWindow)
	if err != nil {
		return 0, fmt.Errorf("read claimWindow(): %w", err)
	}
	return window, nil
}

func (chain *escrowChain) payoutChangeDelay(ctx context.Context) (time.Duration, error) {
	delay, err := bind.Call(chain.instance, chain.callOpts(ctx), chain.contract.PackPayoutChangeDelay(),
		chain.contract.UnpackPayoutChangeDelay)
	if err != nil {
		return 0, fmt.Errorf("read payoutChangeDelay(): %w", err)
	}
	return time.Duration(delay) * time.Second, nil
}

func (chain *escrowChain) payoutOf(ctx context.Context, host common.Address) (escrow.PayoutPin, error) {
	pin, err := bind.Call(chain.instance, chain.callOpts(ctx), chain.contract.PackPayoutOf(host), chain.contract.UnpackPayoutOf)
	if err != nil {
		return escrow.PayoutPin{}, fmt.Errorf("read payoutOf(%s): %w", host.Hex(), err)
	}
	return pin, nil
}

func (chain *escrowChain) hostWithdrawalNonceOf(ctx context.Context, host common.Address) (*big.Int, error) {
	nonce, err := bind.Call(chain.instance, chain.callOpts(ctx), chain.contract.PackHostWithdrawalNonceOf(host),
		chain.contract.UnpackHostWithdrawalNonceOf)
	if err != nil {
		return nil, fmt.Errorf("read hostWithdrawalNonceOf(%s): %w", host.Hex(), err)
	}
	return nonce, nil
}

func (chain *escrowChain) claimRoomOf(ctx context.Context, customer, host common.Address) (*big.Int, error) {
	room, err := bind.Call(chain.instance, chain.callOpts(ctx), chain.contract.PackClaimRoomOf(customer, host),
		chain.contract.UnpackClaimRoomOf)
	if err != nil {
		return nil, fmt.Errorf("read claimRoomOf(%s, %s): %w", customer.Hex(), host.Hex(), err)
	}
	return minBig(room.GlobalRoom, minBig(room.HostRoom, room.CustomerRoom)), nil
}

func (chain *escrowChain) availableEarningsOf(ctx context.Context, host common.Address) (*big.Int, error) {
	earnings, err := bind.Call(chain.instance, chain.callOpts(ctx), chain.contract.PackHostEarningsOf(host),
		chain.contract.UnpackHostEarningsOf)
	if err != nil {
		return nil, fmt.Errorf("read hostEarningsOf(%s): %w", host.Hex(), err)
	}
	return earnings.Available, nil
}

func (chain *escrowChain) submit(opts *bind.TransactOpts, calldata []byte) (*types.Transaction, error) {
	transaction, err := bind.Transact(chain.instance, opts, calldata)
	if err != nil {
		return nil, fmt.Errorf("submit the escrow transaction: %w", err)
	}
	return transaction, nil
}

func (chain *escrowChain) replacePending(
	ctx context.Context,
	opts *bind.TransactOpts,
	account common.Address,
	previous *types.Transaction,
) error {
	pending, err := chain.client.PendingNonceAt(ctx, account)
	if err != nil {
		return fmt.Errorf("read the pending nonce of %s: %w", account.Hex(), err)
	}
	confirmed, err := chain.client.NonceAt(ctx, account, nil)
	if err != nil {
		return fmt.Errorf("read the confirmed nonce of %s: %w", account.Hex(), err)
	}
	if pending <= confirmed {
		return nil
	}
	suggested, err := chain.client.SuggestGasTipCap(ctx)
	if err != nil {
		return fmt.Errorf("suggest a replacement gas tip: %w", err)
	}
	head, err := chain.client.HeaderByNumber(ctx, nil)
	if err != nil {
		return fmt.Errorf("read the settlement chain head: %w", err)
	}
	tip := new(big.Int).Mul(suggested, big.NewInt(replacementTipMultiplier))
	feeCap := new(big.Int).Add(tip, baseFeeAllowance(head.BaseFee))
	if previous != nil && previous.Nonce() == confirmed {
		tip = maxBig(tip, bumpedFee(previous.GasTipCap()))
		feeCap = maxBig(new(big.Int).Add(tip, baseFeeAllowance(head.BaseFee)), bumpedFee(previous.GasFeeCap()))
	}
	opts.Nonce = new(big.Int).SetUint64(confirmed)
	opts.GasTipCap = tip
	opts.GasFeeCap = feeCap
	return nil
}

func baseFeeAllowance(baseFee *big.Int) *big.Int {
	if baseFee == nil {
		return new(big.Int)
	}
	return new(big.Int).Mul(baseFee, big.NewInt(baseFeeHeadroomMultiplier))
}

func bumpedFee(fee *big.Int) *big.Int {
	bumped := new(big.Int).Mul(fee, big.NewInt(percentScale+replacementBumpPercent))
	bumped.Quo(bumped, big.NewInt(percentScale))
	return bumped.Add(bumped, big.NewInt(1))
}

func maxBig(left, right *big.Int) *big.Int {
	if left.Cmp(right) >= 0 {
		return left
	}
	return right
}

func minBig(left, right *big.Int) *big.Int {
	if left.Cmp(right) <= 0 {
		return left
	}
	return right
}

func (chain *escrowChain) awaitReceipt(ctx context.Context, transaction *types.Transaction) (*types.Receipt, error) {
	receipt, err := bind.WaitMined(ctx, chain.client, transaction.Hash())
	if err != nil {
		return nil, fmt.Errorf("await the escrow transaction %s: %w", transaction.Hash().Hex(), err)
	}
	return receipt, nil
}
