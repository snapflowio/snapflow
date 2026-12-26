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
	"net/url"
	"strings"
	"time"

	"github.com/ethereum/go-ethereum/accounts/abi/bind/v2"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/ethclient"
	"github.com/snapflowio/contracts-go/payouts"
	"github.com/snapflowio/contracts-go/payoutshash"
	"github.com/snapflowio/snapflow/internal/foundation/config"
)

const (
	chainCheckInterval   = 10 * time.Minute
	chainRecheckInterval = time.Minute
	unparsedChainRPC     = "the settlement chain RPC"
)

var (
	errOtherChain = errors.New("the settlement chain RPC serves another chain than the payouts contract")
	errNoChainRPC = errors.New("no settlement chain RPC is known for the chain of the payouts contract")
)

type chainRPC struct {
	client   *ethclient.Client
	chainID  *big.Int
	endpoint string
}

type payoutsContract struct {
	contract *payouts.SnapflowSupplierPayouts
	instance *bind.BoundContract
}

type chainRPCError struct {
	cause    error
	endpoint string
}

func (failure *chainRPCError) Error() string {
	shown := unparsedChainRPC
	if parsed, err := url.Parse(failure.endpoint); err == nil && parsed.Host != "" {
		shown = parsed.Scheme + "://" + parsed.Host
	}
	message := failure.cause.Error()
	cause := failure.cause
	for request := (*url.Error)(nil); errors.As(cause, &request); cause = request.Err {
		message = strings.ReplaceAll(message, request.Error(), fmt.Sprintf("%s %s: %s", request.Op, shown, request.Err))
	}
	return strings.ReplaceAll(message, failure.endpoint, shown)
}

func (failure *chainRPCError) Unwrap() error {
	return failure.cause
}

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
	return &chainRPC{client: client, chainID: chainID, endpoint: endpoint}, nil
}

func (service *Service) payoutsContract(ctx context.Context, domain payoutshash.Domain) (*payoutsContract, error) {
	endpoint := service.chainEndpoint(domain.ChainID)
	if endpoint == "" {
		return nil, fmt.Errorf("%w: chain %s; set %s", errNoChainRPC, domain.ChainID, config.ChainRPCURLEnvironment)
	}
	if service.rpc != nil && service.rpc.endpoint != endpoint {
		service.closeChain()
	}
	if service.rpc == nil {
		rpc, err := dialChainRPC(ctx, endpoint)
		if err != nil {
			return nil, err
		}
		service.rpc = rpc
	}
	if service.rpc.chainID.Cmp(domain.ChainID) != 0 {
		return nil, fmt.Errorf("%w: the RPC serves chain %s, payouts contract %s is on chain %s",
			errOtherChain, service.rpc.chainID, domain.VerifyingContract.Hex(), domain.ChainID)
	}
	contract := payouts.NewSnapflowSupplierPayouts()
	return &payoutsContract{contract: contract, instance: contract.Instance(service.rpc.client, domain.VerifyingContract)}, nil
}

func (service *Service) closeChain() {
	if service.rpc != nil {
		service.rpc.client.Close()
		service.rpc = nil
	}
}

func (reader *payoutsContract) hostEarningsOf(ctx context.Context, host common.Address) (payouts.HostEarningsSummary, error) {
	summary, err := bind.Call(reader.instance, &bind.CallOpts{Context: ctx}, reader.contract.PackHostEarningsOf(host),
		reader.contract.UnpackHostEarningsOf)
	if err != nil {
		return payouts.HostEarningsSummary{}, fmt.Errorf("read hostEarningsOf(%s): %w", host.Hex(), err)
	}
	return summary, nil
}

func (service *Service) checkChainUntilDone(ctx context.Context) {
	timer := time.NewTimer(0)
	defer timer.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
		}
		timer.Reset(service.checkChain(ctx))
	}
}

func (service *Service) checkChain(ctx context.Context) time.Duration {
	current := service.currentDocument()
	if current == nil {
		return chainRecheckInterval
	}
	summary, err := service.chainEarnings(ctx, current.domain)
	if err != nil {
		service.reportChainUnread(ctx, err)
		return chainCheckInterval
	}
	service.chainUnread = false
	drift := postedDrift(current.earnings.postedTotal, summary.PostedTotal)
	if drift != nil && !service.chainSuspect {
		service.chainSuspect = true
		service.log.WarnContext(ctx, "The payouts contract shows less than Snapflow reports as posted; "+
			"reading it again before pausing work, in case the chain RPC is behind", "error", drift, "again_in", chainRecheckInterval)
		return chainRecheckInterval
	}
	service.chainSuspect = drift != nil
	service.setChainDrift(drift)
	if drift != nil {
		service.log.ErrorContext(ctx, "ALARM: Snapflow reports earnings postings the payouts contract does not show; pausing work",
			"error", drift)
		service.signalAccepted()
	}
	return chainCheckInterval
}

func (service *Service) reportChainUnread(ctx context.Context, err error) {
	if ctx.Err() != nil {
		return
	}
	if errors.Is(err, errNoChainRPC) {
		if !service.chainUnread {
			service.log.WarnContext(ctx, "This machine cannot check its posted earnings on-chain", "error", err)
		}
		service.chainUnread = true
		return
	}
	service.log.WarnContext(ctx, "Cannot read this host key's earnings on-chain; keeping the last check", "error", err)
}

func (service *Service) chainEarnings(ctx context.Context, domain payoutshash.Domain) (payouts.HostEarningsSummary, error) {
	ctx, cancel := context.WithTimeout(ctx, chainRecheckInterval)
	defer cancel()
	summary, err := service.readChainEarnings(ctx, domain)
	endpoint := service.chainEndpoint(domain.ChainID)
	if err != nil && endpoint != "" {
		return payouts.HostEarningsSummary{}, &chainRPCError{cause: err, endpoint: endpoint}
	}
	return summary, err
}

func (service *Service) readChainEarnings(ctx context.Context, domain payoutshash.Domain) (payouts.HostEarningsSummary, error) {
	contract, err := service.payoutsContract(ctx, domain)
	if err != nil {
		return payouts.HostEarningsSummary{}, err
	}
	return contract.hostEarningsOf(ctx, service.host.Address())
}
