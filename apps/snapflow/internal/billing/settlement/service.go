// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"context"
	"log/slog"
	"math/big"
	"sync/atomic"
	"time"

	"github.com/ethereum/go-ethereum/core/types"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"golang.org/x/sync/errgroup"
)

const componentName = "settlement"

type Store interface {
	LoadSettlement(context.Context) (*state.SettlementEscrow, []state.SettlementChannel, error)
	ReplaceSettlement(context.Context, state.SettlementEscrow, []state.SettlementChannel) error
	ForgetUnlistedChannels(ctx context.Context, paymentChannelIDs []string) error
	LoadPaymentHolds(context.Context) ([]state.SandboxPaymentHold, error)
	SetPaymentHold(ctx context.Context, sandboxID string, hold state.PaymentHold) error
	LoadPayoutAddress(context.Context) (*state.PayoutAddress, error)
	UpdatePayoutAddress(ctx context.Context, update func(*state.PayoutAddress) (*state.PayoutAddress, error)) error
	UpdateEscrowDomain(ctx context.Context, update func(*state.EscrowDomainPin) (*state.EscrowDomainPin, error)) error
	LoadSelfSettlement(context.Context) (*types.Transaction, error)
	SaveSelfSettlement(context.Context, *types.Transaction) error
}

type Holds interface {
	Set(sandboxID string, held bool)
}

type Dependencies struct {
	Client       *control.Client
	DesiredState *control.DesiredState
	Store        Store
	Runtime      Runtime
	Holds        Holds
	HostKey      *state.HostKey
}

type Runtime interface {
	Inventory(context.Context) ([]microvm.Observation, error)
}

type Config struct {
	MaxUnclaimedFloat *big.Int
	ChainRPCURL       string
}

type Service struct {
	log           *slog.Logger
	chainOffset   atomic.Int64
	client        *control.Client
	store         Store
	runtime       Runtime
	holds         Holds
	host          *state.HostKey
	maxFloat      *big.Int
	chainEndpoint string
	rpc           *chainRPC
	accepted      chan struct{}
	watchdog      *watchdog
	desired       *control.DesiredState
	pending       pendingDocument
	settling      settleState
}

func New(cfg Config, deps Dependencies) *Service {
	return &Service{
		log:           slog.Default().With(slog.String("component", componentName)),
		client:        deps.Client,
		desired:       deps.DesiredState,
		store:         deps.Store,
		runtime:       deps.Runtime,
		holds:         deps.Holds,
		host:          deps.HostKey,
		maxFloat:      new(big.Int).Set(cfg.MaxUnclaimedFloat),
		chainEndpoint: cfg.ChainRPCURL,
		accepted:      make(chan struct{}, 1),
		watchdog:      newWatchdog(),
	}
}

func (service *Service) Restore(ctx context.Context) error {
	holds, err := service.store.LoadPaymentHolds(ctx)
	if err != nil {
		return err
	}
	for _, hold := range holds {
		service.watchdog.held[hold.SandboxID] = true
		service.holds.Set(hold.SandboxID, true)
		service.log.WarnContext(ctx, "Sandbox stays held for payment after restart", "sandbox_id", hold.SandboxID)
	}
	pending, err := service.store.LoadSelfSettlement(ctx)
	if err != nil {
		return err
	}
	service.settling.selfSettlement = pending
	return nil
}

func (service *Service) Run(ctx context.Context) error {
	if service.chainEndpoint == "" {
		service.log.WarnContext(ctx, "No settlement chain RPC is configured, so this machine cannot settle on its own while Snapflow is down; "+
			"`sudo snapflow payout export` still writes the calls any wallet can submit")
	}
	defer service.closeChain()
	group, groupContext := errgroup.WithContext(ctx)
	group.Go(func() error { return service.watch(groupContext) })
	group.Go(func() error {
		service.enforceUntilDone(groupContext)
		return nil
	})
	return group.Wait()
}

func (service *Service) enforceUntilDone(ctx context.Context) {
	ticker := time.NewTicker(holdCheckInterval)
	defer ticker.Stop()
	for {
		service.enforce(ctx)
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		case <-service.accepted:
		}
	}
}

func (service *Service) chainNow() time.Time {
	return time.Now().Add(time.Duration(service.chainOffset.Load()))
}

func (service *Service) observeChainTime(document *apiclient.MachineSettlementDocument) {
	if quote := document.Relayer.Quote; quote != nil {
		service.chainOffset.Store(int64(time.Until(quote.QuotedAt)))
	}
}

func (service *Service) signalAccepted() {
	select {
	case service.accepted <- struct{}{}:
	default:
	}
}
