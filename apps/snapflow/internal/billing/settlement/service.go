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
	"sync"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"golang.org/x/sync/errgroup"
)

const componentName = "settlement"

type Store interface {
	LoadSettlementSnapshot(context.Context) (*state.SettlementSnapshot, error)
	SaveSettlementSnapshot(context.Context, state.SettlementSnapshot) error
	LoadPaymentHolds(context.Context) ([]state.WorkloadPaymentHold, error)
	SetPaymentHold(ctx context.Context, workloadID string, hold state.PaymentHold) error
	LoadPayoutAddress(context.Context) (*state.PayoutAddress, error)
	UpdatePayoutAddress(ctx context.Context, update func(*state.PayoutAddress) (*state.PayoutAddress, error)) error
	UpdatePayoutsDomain(ctx context.Context, update func(*state.PayoutsDomainPin) (*state.PayoutsDomainPin, error)) error
}

type Holds interface {
	Set(workloadID string, held bool)
}

type Runtime interface {
	Inventory(context.Context) ([]microvm.Observation, error)
}

type Dependencies struct {
	Client       *control.Client
	DesiredState *control.DesiredState
	Store        Store
	Runtime      Runtime
	Holds        Holds
	HostKey      *state.HostKey
}

type Config struct {
	MaxUnpostedFloat *big.Int
	ChainRPCEndpoint func(chainID *big.Int) string
}

type Service struct {
	log           *slog.Logger
	client        *control.Client
	desired       *control.DesiredState
	store         Store
	runtime       Runtime
	holds         Holds
	host          *state.HostKey
	maxUnposted   *big.Int
	chainEndpoint func(chainID *big.Int) string
	rpc           *chainRPC
	chainSuspect  bool
	chainUnread   bool
	watchdog      *watchdog
	accepted      chan struct{}
	pending       *apiclient.MachineSettlementDocument
	registerAt    time.Time
	alarmed       common.Address
	mu            sync.Mutex
	current       *acceptedDocument
	chainDrift    error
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
		maxUnposted:   new(big.Int).Set(cfg.MaxUnpostedFloat),
		chainEndpoint: cfg.ChainRPCEndpoint,
		watchdog:      newWatchdog(),
		accepted:      make(chan struct{}, 1),
	}
}

func (service *Service) Restore(ctx context.Context) error {
	holds, err := service.store.LoadPaymentHolds(ctx)
	if err != nil {
		return err
	}
	for _, hold := range holds {
		service.watchdog.held[hold.WorkloadID] = true
		service.holds.Set(hold.WorkloadID, true)
		service.log.WarnContext(ctx, "Workload stays held for payment after restart", "workload_id", hold.WorkloadID)
	}
	snapshot, err := service.store.LoadSettlementSnapshot(ctx)
	if err != nil || snapshot == nil {
		return err
	}
	accepted, err := service.validate(ctx, &snapshot.Document, time.Now())
	if err != nil {
		service.log.WarnContext(ctx, "Ignoring the stored settlement document until Snapflow sends a new one", "error", err)
		return nil
	}
	service.setCurrent(accepted)
	return nil
}

func (service *Service) Run(ctx context.Context) error {
	defer service.closeChain()
	group, groupContext := errgroup.WithContext(ctx)
	group.Go(func() error { return service.watch(groupContext) })
	group.Go(func() error {
		service.enforceUntilDone(groupContext)
		return nil
	})
	group.Go(func() error {
		service.checkChainUntilDone(groupContext)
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

func (service *Service) setCurrent(accepted *acceptedDocument) {
	service.mu.Lock()
	defer service.mu.Unlock()
	service.current = accepted
}

func (service *Service) currentDocument() *acceptedDocument {
	service.mu.Lock()
	defer service.mu.Unlock()
	return service.current
}

func (service *Service) setChainDrift(drift error) {
	service.mu.Lock()
	defer service.mu.Unlock()
	service.chainDrift = drift
}

func (service *Service) currentChainDrift() error {
	service.mu.Lock()
	defer service.mu.Unlock()
	return service.chainDrift
}

func (service *Service) signalAccepted() {
	select {
	case service.accepted <- struct{}{}:
	default:
	}
}
