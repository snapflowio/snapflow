// Code generated via abigen V2 - DO NOT EDIT.
// This file is a generated binding and any manual changes will be lost.

package escrow

import (
	"bytes"
	"errors"
	"math/big"

	"github.com/ethereum/go-ethereum/accounts/abi"
	"github.com/ethereum/go-ethereum/accounts/abi/bind/v2"
	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
)

// Reference imports to suppress errors if they are not otherwise used.
var (
	_ = bytes.Equal
	_ = errors.New
	_ = big.NewInt
	_ = common.Big1
	_ = types.BloomLookup
	_ = abi.ConvertType
)

// Account is an auto generated low-level Go binding around an user-defined struct.
type Account struct {
	Free     *big.Int
	Pending  *big.Int
	UnlockAt uint64
}

// AccountBlock is an auto generated low-level Go binding around an user-defined struct.
type AccountBlock struct {
	BlockedAt uint64
	Until     uint64
	Reason    uint8
}

// ClaimItem is an auto generated low-level Go binding around an user-defined struct.
type ClaimItem struct {
	Voucher   Voucher
	Signature []byte
	Signer    common.Address
	MaxAmount *big.Int
}

// ClaimLimits is an auto generated low-level Go binding around an user-defined struct.
type ClaimLimits struct {
	GlobalHourly   *big.Int
	HostHourly     *big.Int
	CustomerHourly *big.Int
}

// ClaimsFreeze is an auto generated low-level Go binding around an user-defined struct.
type ClaimsFreeze struct {
	Since       uint64
	Until       uint64
	Accumulated uint64
	Armed       bool
}

// DepositCaps is an auto generated low-level Go binding around an user-defined struct.
type DepositCaps struct {
	Total      *big.Int
	PerAccount *big.Int
}

// EscrowRoles is an auto generated low-level Go binding around an user-defined struct.
type EscrowRoles struct {
	Admin    common.Address
	Guardian common.Address
}

// EscrowWindows is an auto generated low-level Go binding around an user-defined struct.
type EscrowWindows struct {
	WithdrawalDelay   uint64
	ClaimWindow       uint64
	SignerThawPeriod  uint64
	PayoutChangeDelay uint64
}

// FeeTerms is an auto generated low-level Go binding around an user-defined struct.
type FeeTerms struct {
	Receiver  common.Address
	MarkupBps uint16
}

// HostWithdrawal is an auto generated low-level Go binding around an user-defined struct.
type HostWithdrawal struct {
	Host     common.Address
	Relayer  common.Address
	RelayFee *big.Int
	Nonce    *big.Int
	Deadline *big.Int
}

// PayoutPin is an auto generated low-level Go binding around an user-defined struct.
type PayoutPin struct {
	Current     common.Address
	EffectiveAt uint64
	Pending     common.Address
}

// SignerGrant is an auto generated low-level Go binding around an user-defined struct.
type SignerGrant struct {
	Customer           common.Address
	Expiry             uint64
	Revoked            bool
	HourlyCap          *big.Int
	PendingHourlyCap   *big.Int
	UpdatedAt          uint64
	Available          *big.Int
	PendingEffectiveAt uint64
	ThawEnd            uint64
	FreezeOffset       uint64
	Remainder          uint16
	Host               common.Address
	SpendCap           *big.Int
	Spent              *big.Int
}

// SignerScope is an auto generated low-level Go binding around an user-defined struct.
type SignerScope struct {
	HourlyCap *big.Int
	SpendCap  *big.Int
	Expiry    uint64
	Host      common.Address
}

// Voucher is an auto generated low-level Go binding around an user-defined struct.
type Voucher struct {
	Customer         common.Address
	Host             common.Address
	Salt             [32]byte
	CumulativeAmount *big.Int
	Timestamp        uint64
	Metadata         [32]byte
}

// SnapflowEscrowMetaData contains all meta data concerning the SnapflowEscrow contract.
var SnapflowEscrowMetaData = bind.MetaData{
	ABI: "[{\"type\":\"constructor\",\"inputs\":[{\"name\":\"token_\",\"type\":\"address\",\"internalType\":\"contractIERC20\"},{\"name\":\"roles\",\"type\":\"tuple\",\"internalType\":\"structEscrowRoles\",\"components\":[{\"name\":\"admin\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"guardian\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"name\":\"windows\",\"type\":\"tuple\",\"internalType\":\"structEscrowWindows\",\"components\":[{\"name\":\"withdrawalDelay\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"claimWindow\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"signerThawPeriod\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"payoutChangeDelay\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"name\":\"fees\",\"type\":\"tuple\",\"internalType\":\"structFeeTerms\",\"components\":[{\"name\":\"receiver\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"markupBps\",\"type\":\"uint16\",\"internalType\":\"uint16\"}]},{\"name\":\"caps\",\"type\":\"tuple\",\"internalType\":\"structDepositCaps\",\"components\":[{\"name\":\"total\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"perAccount\",\"type\":\"uint128\",\"internalType\":\"uint128\"}]},{\"name\":\"limits\",\"type\":\"tuple\",\"internalType\":\"structClaimLimits\",\"components\":[{\"name\":\"globalHourly\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"hostHourly\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"customerHourly\",\"type\":\"uint128\",\"internalType\":\"uint128\"}]}],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"CLAIMS_FREEZE_ROLE\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"COMPLIANCE_ROLE\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"DEFAULT_ADMIN_ROLE\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"PAUSER_ROLE\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"accountOf\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"tuple\",\"internalType\":\"structAccount\",\"components\":[{\"name\":\"free\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"pending\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"unlockAt\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"authorizeSigner\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"scope\",\"type\":\"tuple\",\"internalType\":\"structSignerScope\",\"components\":[{\"name\":\"hourlyCap\",\"type\":\"uint96\",\"internalType\":\"uint96\"},{\"name\":\"spendCap\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"expiry\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"name\":\"proofDeadline\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"proof\",\"type\":\"bytes\",\"internalType\":\"bytes\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"availableOf\",\"inputs\":[{\"name\":\"customer\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"blockAccount\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"reason\",\"type\":\"uint8\",\"internalType\":\"enumBlockReason\"},{\"name\":\"duration\",\"type\":\"uint64\",\"internalType\":\"uint64\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"blockOf\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"tuple\",\"internalType\":\"structAccountBlock\",\"components\":[{\"name\":\"blockedAt\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"until\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"reason\",\"type\":\"uint8\",\"internalType\":\"enumBlockReason\"}]}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"blockedAt\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"uint64\",\"internalType\":\"uint64\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"cancelPayoutChange\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"cancelWithdrawal\",\"inputs\":[],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"claim\",\"inputs\":[{\"name\":\"voucher\",\"type\":\"tuple\",\"internalType\":\"structVoucher\",\"components\":[{\"name\":\"customer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"salt\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"},{\"name\":\"cumulativeAmount\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"timestamp\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"metadata\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}]},{\"name\":\"signature\",\"type\":\"bytes\",\"internalType\":\"bytes\"},{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"maxAmount\",\"type\":\"uint128\",\"internalType\":\"uint128\"}],\"outputs\":[{\"name\":\"paid\",\"type\":\"uint128\",\"internalType\":\"uint128\"}],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"claimBatch\",\"inputs\":[{\"name\":\"items\",\"type\":\"tuple[]\",\"internalType\":\"structClaimItem[]\",\"components\":[{\"name\":\"voucher\",\"type\":\"tuple\",\"internalType\":\"structVoucher\",\"components\":[{\"name\":\"customer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"salt\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"},{\"name\":\"cumulativeAmount\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"timestamp\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"metadata\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}]},{\"name\":\"signature\",\"type\":\"bytes\",\"internalType\":\"bytes\"},{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"maxAmount\",\"type\":\"uint128\",\"internalType\":\"uint128\"}]}],\"outputs\":[{\"name\":\"totalPaid\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"claimBatchAndWithdraw\",\"inputs\":[{\"name\":\"items\",\"type\":\"tuple[]\",\"internalType\":\"structClaimItem[]\",\"components\":[{\"name\":\"voucher\",\"type\":\"tuple\",\"internalType\":\"structVoucher\",\"components\":[{\"name\":\"customer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"salt\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"},{\"name\":\"cumulativeAmount\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"timestamp\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"metadata\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}]},{\"name\":\"signature\",\"type\":\"bytes\",\"internalType\":\"bytes\"},{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"maxAmount\",\"type\":\"uint128\",\"internalType\":\"uint128\"}]},{\"name\":\"withdrawal\",\"type\":\"tuple\",\"internalType\":\"structHostWithdrawal\",\"components\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"relayer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"relayFee\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"nonce\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"deadline\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"name\":\"hostSignature\",\"type\":\"bytes\",\"internalType\":\"bytes\"}],\"outputs\":[{\"name\":\"totalPaid\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"claimDeadlineOf\",\"inputs\":[{\"name\":\"customer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"deadline\",\"type\":\"uint64\",\"internalType\":\"uint64\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"claimLimits\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"tuple\",\"internalType\":\"structClaimLimits\",\"components\":[{\"name\":\"globalHourly\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"hostHourly\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"customerHourly\",\"type\":\"uint128\",\"internalType\":\"uint128\"}]}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"claimRoomOf\",\"inputs\":[{\"name\":\"customer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"globalRoom\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"hostRoom\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"customerRoom\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"claimWindow\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"uint64\",\"internalType\":\"uint64\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"claimedOf\",\"inputs\":[{\"name\":\"channelId\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"outputs\":[{\"name\":\"\",\"type\":\"uint128\",\"internalType\":\"uint128\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"claimsFreeze\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"tuple\",\"internalType\":\"structClaimsFreeze\",\"components\":[{\"name\":\"since\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"until\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"accumulated\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"armed\",\"type\":\"bool\",\"internalType\":\"bool\"}]}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"completeWithdrawal\",\"inputs\":[],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"depositCaps\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"tuple\",\"internalType\":\"structDepositCaps\",\"components\":[{\"name\":\"total\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"perAccount\",\"type\":\"uint128\",\"internalType\":\"uint128\"}]}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"depositFor\",\"inputs\":[{\"name\":\"customer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"eip712Domain\",\"inputs\":[],\"outputs\":[{\"name\":\"fields\",\"type\":\"bytes1\",\"internalType\":\"bytes1\"},{\"name\":\"name\",\"type\":\"string\",\"internalType\":\"string\"},{\"name\":\"version\",\"type\":\"string\",\"internalType\":\"string\"},{\"name\":\"chainId\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"verifyingContract\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"salt\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"},{\"name\":\"extensions\",\"type\":\"uint256[]\",\"internalType\":\"uint256[]\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"feeReceiver\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"address\",\"internalType\":\"address\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"feesAccrued\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"freezeClaims\",\"inputs\":[{\"name\":\"duration\",\"type\":\"uint64\",\"internalType\":\"uint64\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"frozenBalanceOf\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"getRoleAdmin\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"outputs\":[{\"name\":\"\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"grantRole\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"},{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"hasRole\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"},{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"bool\",\"internalType\":\"bool\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"hostEarningsOf\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"available\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"locked\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"nextUnlockAt\",\"type\":\"uint64\",\"internalType\":\"uint64\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"hostWithdrawalNonceOf\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"lowerClaimLimits\",\"inputs\":[{\"name\":\"limits\",\"type\":\"tuple\",\"internalType\":\"structClaimLimits\",\"components\":[{\"name\":\"globalHourly\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"hostHourly\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"customerHourly\",\"type\":\"uint128\",\"internalType\":\"uint128\"}]}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"lowerSignerLimit\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"hourlyCap\",\"type\":\"uint96\",\"internalType\":\"uint96\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"maxDepositOf\",\"inputs\":[{\"name\":\"customer\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"pause\",\"inputs\":[],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"paused\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"bool\",\"internalType\":\"bool\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"payoutChangeDelay\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"uint64\",\"internalType\":\"uint64\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"payoutNonceOf\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"payoutOf\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"tuple\",\"internalType\":\"structPayoutPin\",\"components\":[{\"name\":\"current\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"effectiveAt\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"pending\",\"type\":\"address\",\"internalType\":\"address\"}]}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"platformMarkupBps\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"uint16\",\"internalType\":\"uint16\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"raiseSignerLimit\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"hourlyCap\",\"type\":\"uint96\",\"internalType\":\"uint96\"},{\"name\":\"spendCap\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"expiry\",\"type\":\"uint64\",\"internalType\":\"uint64\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"rearmClaimsFreeze\",\"inputs\":[],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"recoverSurplus\",\"inputs\":[],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"releaseFrozen\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"renounceRole\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"},{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"requestWithdrawal\",\"inputs\":[{\"name\":\"amount\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"revokeRole\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"},{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"revokeSigner\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"setClaimLimits\",\"inputs\":[{\"name\":\"limits\",\"type\":\"tuple\",\"internalType\":\"structClaimLimits\",\"components\":[{\"name\":\"globalHourly\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"hostHourly\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"customerHourly\",\"type\":\"uint128\",\"internalType\":\"uint128\"}]}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"setDepositCaps\",\"inputs\":[{\"name\":\"caps\",\"type\":\"tuple\",\"internalType\":\"structDepositCaps\",\"components\":[{\"name\":\"total\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"perAccount\",\"type\":\"uint128\",\"internalType\":\"uint128\"}]}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"setFeeReceiver\",\"inputs\":[{\"name\":\"receiver\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"setPayoutAddressWithSig\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"payout\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"deadline\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"signature\",\"type\":\"bytes\",\"internalType\":\"bytes\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"signerOf\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[{\"name\":\"\",\"type\":\"tuple\",\"internalType\":\"structSignerGrant\",\"components\":[{\"name\":\"customer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"expiry\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"revoked\",\"type\":\"bool\",\"internalType\":\"bool\"},{\"name\":\"hourlyCap\",\"type\":\"uint96\",\"internalType\":\"uint96\"},{\"name\":\"pendingHourlyCap\",\"type\":\"uint96\",\"internalType\":\"uint96\"},{\"name\":\"updatedAt\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"available\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"pendingEffectiveAt\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"thawEnd\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"freezeOffset\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"remainder\",\"type\":\"uint16\",\"internalType\":\"uint16\"},{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"spendCap\",\"type\":\"uint128\",\"internalType\":\"uint128\"},{\"name\":\"spent\",\"type\":\"uint128\",\"internalType\":\"uint128\"}]}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"signerThawPeriod\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"uint64\",\"internalType\":\"uint64\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"supportsInterface\",\"inputs\":[{\"name\":\"interfaceId\",\"type\":\"bytes4\",\"internalType\":\"bytes4\"}],\"outputs\":[{\"name\":\"\",\"type\":\"bool\",\"internalType\":\"bool\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"sweepFees\",\"inputs\":[],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"thawSigner\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"token\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"address\",\"internalType\":\"contractIERC20\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"totalHeld\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"uint256\",\"internalType\":\"uint256\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"unblockAccount\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"unfrozenTime\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"uint64\",\"internalType\":\"uint64\"}],\"stateMutability\":\"view\"},{\"type\":\"function\",\"name\":\"unpause\",\"inputs\":[],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"withdrawHost\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"withdrawHostWithSig\",\"inputs\":[{\"name\":\"withdrawal\",\"type\":\"tuple\",\"internalType\":\"structHostWithdrawal\",\"components\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"relayer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"relayFee\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"nonce\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"deadline\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"name\":\"signature\",\"type\":\"bytes\",\"internalType\":\"bytes\"}],\"outputs\":[],\"stateMutability\":\"nonpayable\"},{\"type\":\"function\",\"name\":\"withdrawalDelay\",\"inputs\":[],\"outputs\":[{\"name\":\"\",\"type\":\"uint64\",\"internalType\":\"uint64\"}],\"stateMutability\":\"view\"},{\"type\":\"event\",\"name\":\"AccountBlocked\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"reason\",\"type\":\"uint8\",\"indexed\":false,\"internalType\":\"enumBlockReason\"},{\"name\":\"blockedAt\",\"type\":\"uint64\",\"indexed\":false,\"internalType\":\"uint64\"},{\"name\":\"until\",\"type\":\"uint64\",\"indexed\":false,\"internalType\":\"uint64\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"AccountUnblocked\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"ClaimLimitsSet\",\"inputs\":[{\"name\":\"by\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"globalHourly\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"},{\"name\":\"hostHourly\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"},{\"name\":\"customerHourly\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"ClaimResult\",\"inputs\":[{\"name\":\"channelId\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"},{\"name\":\"paid\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"},{\"name\":\"reason\",\"type\":\"bytes\",\"indexed\":false,\"internalType\":\"bytes\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"Claimed\",\"inputs\":[{\"name\":\"channelId\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"},{\"name\":\"customer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"host\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"signer\",\"type\":\"address\",\"indexed\":false,\"internalType\":\"address\"},{\"name\":\"paid\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"},{\"name\":\"fee\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"},{\"name\":\"claimed\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"},{\"name\":\"cumulativeAmount\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"},{\"name\":\"metadata\",\"type\":\"bytes32\",\"indexed\":false,\"internalType\":\"bytes32\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"ClaimsFreezeRearmed\",\"inputs\":[],\"anonymous\":false},{\"type\":\"event\",\"name\":\"ClaimsFrozen\",\"inputs\":[{\"name\":\"by\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"until\",\"type\":\"uint64\",\"indexed\":false,\"internalType\":\"uint64\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"DepositCapsSet\",\"inputs\":[{\"name\":\"total\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"},{\"name\":\"perAccount\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"Deposited\",\"inputs\":[{\"name\":\"customer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"payer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"EIP712DomainChanged\",\"inputs\":[],\"anonymous\":false},{\"type\":\"event\",\"name\":\"FeeReceiverSet\",\"inputs\":[{\"name\":\"previous\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"receiver\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"FeesSwept\",\"inputs\":[{\"name\":\"feeReceiver\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"Frozen\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"FrozenReleased\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"HostWithdrawn\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"payout\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"},{\"name\":\"relayFee\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"Paused\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"indexed\":false,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"PayoutAddressSet\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"payout\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"PayoutChangeCancelled\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"pending\",\"type\":\"address\",\"indexed\":false,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"PayoutChangeScheduled\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"current\",\"type\":\"address\",\"indexed\":false,\"internalType\":\"address\"},{\"name\":\"pending\",\"type\":\"address\",\"indexed\":false,\"internalType\":\"address\"},{\"name\":\"effectiveAt\",\"type\":\"uint64\",\"indexed\":false,\"internalType\":\"uint64\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"RelayFeePaid\",\"inputs\":[{\"name\":\"relayer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"payer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"RoleAdminChanged\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"},{\"name\":\"previousAdminRole\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"},{\"name\":\"newAdminRole\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"RoleGranted\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"},{\"name\":\"account\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"sender\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"RoleRevoked\",\"inputs\":[{\"name\":\"role\",\"type\":\"bytes32\",\"indexed\":true,\"internalType\":\"bytes32\"},{\"name\":\"account\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"sender\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"SignerAuthorized\",\"inputs\":[{\"name\":\"customer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"signer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"hourlyCap\",\"type\":\"uint96\",\"indexed\":false,\"internalType\":\"uint96\"},{\"name\":\"spendCap\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"},{\"name\":\"expiry\",\"type\":\"uint64\",\"indexed\":false,\"internalType\":\"uint64\"},{\"name\":\"host\",\"type\":\"address\",\"indexed\":false,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"SignerLimitLowerScheduled\",\"inputs\":[{\"name\":\"customer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"signer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"hourlyCap\",\"type\":\"uint96\",\"indexed\":false,\"internalType\":\"uint96\"},{\"name\":\"effectiveAt\",\"type\":\"uint64\",\"indexed\":false,\"internalType\":\"uint64\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"SignerLimitRaised\",\"inputs\":[{\"name\":\"customer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"signer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"hourlyCap\",\"type\":\"uint96\",\"indexed\":false,\"internalType\":\"uint96\"},{\"name\":\"spendCap\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"},{\"name\":\"expiry\",\"type\":\"uint64\",\"indexed\":false,\"internalType\":\"uint64\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"SignerRevoked\",\"inputs\":[{\"name\":\"customer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"signer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"SignerThawed\",\"inputs\":[{\"name\":\"customer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"signer\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"thawEnd\",\"type\":\"uint64\",\"indexed\":false,\"internalType\":\"uint64\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"SurplusRecovered\",\"inputs\":[{\"name\":\"to\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"Unpaused\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"indexed\":false,\"internalType\":\"address\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"WithdrawalCancelled\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"WithdrawalRequested\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"},{\"name\":\"pending\",\"type\":\"uint128\",\"indexed\":false,\"internalType\":\"uint128\"},{\"name\":\"unlockAt\",\"type\":\"uint64\",\"indexed\":false,\"internalType\":\"uint64\"}],\"anonymous\":false},{\"type\":\"event\",\"name\":\"Withdrawn\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"indexed\":true,\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint256\",\"indexed\":false,\"internalType\":\"uint256\"}],\"anonymous\":false},{\"type\":\"error\",\"name\":\"AccessControlBadConfirmation\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"AccessControlUnauthorizedAccount\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"neededRole\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}]},{\"type\":\"error\",\"name\":\"AccountDepositCapExceeded\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"amount\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"room\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"AccountNotBlocked\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"AdminRoleLocked\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"BatchTooLarge\",\"inputs\":[{\"name\":\"size\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"maxSize\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"BlockDurationOutOfRange\",\"inputs\":[{\"name\":\"duration\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"maxDuration\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"type\":\"error\",\"name\":\"Blocked\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"ClaimItemOutOfGas\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"ClaimWindowOutOfRange\",\"inputs\":[{\"name\":\"window\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"type\":\"error\",\"name\":\"ClaimsAreFrozen\",\"inputs\":[{\"name\":\"until\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"type\":\"error\",\"name\":\"ClaimsFreezeArmed\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"ClaimsFreezeCoolingDown\",\"inputs\":[{\"name\":\"rearmAt\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"type\":\"error\",\"name\":\"ClaimsFreezeTooLong\",\"inputs\":[{\"name\":\"duration\",\"type\":\"uint64\",\"internalType\":\"uint64\"},{\"name\":\"maxDuration\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"type\":\"error\",\"name\":\"ClaimsFreezeUnavailable\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"CustomerBlockedForVoucher\",\"inputs\":[{\"name\":\"customer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"blockedAt\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"type\":\"error\",\"name\":\"CustomerClaimLimitReached\",\"inputs\":[{\"name\":\"customer\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"EmptyBatch\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"EnforcedPause\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"EscrowInsolvent\",\"inputs\":[{\"name\":\"balance\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"held\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"ExpectedPause\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"GlobalClaimLimitReached\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"HostClaimLimitReached\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"HostWithdrawalSignatureExpired\",\"inputs\":[{\"name\":\"deadline\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"InsufficientBalance\",\"inputs\":[{\"name\":\"customer\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"InsufficientBatchGas\",\"inputs\":[{\"name\":\"index\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"InsufficientFreeBalance\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"requested\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"available\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"InvalidClaimLimits\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"InvalidDepositCaps\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"InvalidFeeReceiver\",\"inputs\":[{\"name\":\"receiver\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"InvalidHostWithdrawalNonce\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"nonce\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"expectedNonce\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"InvalidHostWithdrawalSignature\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"InvalidPayout\",\"inputs\":[{\"name\":\"payout\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"InvalidPayoutSignature\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"InvalidPlatformMarkup\",\"inputs\":[{\"name\":\"markupBps\",\"type\":\"uint16\",\"internalType\":\"uint16\"}]},{\"type\":\"error\",\"name\":\"InvalidRoles\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"InvalidShortString\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"InvalidSignature\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"InvalidSigner\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"InvalidSignerProof\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"InvalidSignerScope\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"InvalidVoucherTerms\",\"inputs\":[{\"name\":\"channelId\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}]},{\"type\":\"error\",\"name\":\"NoPayoutChangePending\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"NoSurplus\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"NoWithdrawalPending\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"NotAuthorized\",\"inputs\":[{\"name\":\"caller\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"NothingToClaim\",\"inputs\":[{\"name\":\"channelId\",\"type\":\"bytes32\",\"internalType\":\"bytes32\"}]},{\"type\":\"error\",\"name\":\"NothingToWithdraw\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"PayoutChangeDelayOutOfRange\",\"inputs\":[{\"name\":\"delay\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"type\":\"error\",\"name\":\"PayoutNotSet\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"PayoutSignatureExpired\",\"inputs\":[{\"name\":\"deadline\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"PayoutUnchanged\",\"inputs\":[{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"ReentrancyGuardReentrantCall\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"RelayFeeTooHigh\",\"inputs\":[{\"name\":\"relayFee\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"maxRelayFee\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"RelayerMismatch\",\"inputs\":[{\"name\":\"relayer\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"SafeCastOverflowedUintDowncast\",\"inputs\":[{\"name\":\"bits\",\"type\":\"uint8\",\"internalType\":\"uint8\"},{\"name\":\"value\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"SafeERC20FailedOperation\",\"inputs\":[{\"name\":\"token\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"SignerAlreadyBound\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"customer\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"SignerAlreadyThawing\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"thawEnd\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"type\":\"error\",\"name\":\"SignerCapReached\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"SignerExpired\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"SignerHostMismatch\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"host\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"SignerNotAuthorized\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"SignerNotThawing\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"SignerProofExpired\",\"inputs\":[{\"name\":\"deadline\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"SignerSpendCapReached\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"}]},{\"type\":\"error\",\"name\":\"SignerStillThawing\",\"inputs\":[{\"name\":\"signer\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"thawEnd\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"type\":\"error\",\"name\":\"SignerThawPeriodOutOfRange\",\"inputs\":[{\"name\":\"period\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"type\":\"error\",\"name\":\"StringTooLong\",\"inputs\":[{\"name\":\"str\",\"type\":\"string\",\"internalType\":\"string\"}]},{\"type\":\"error\",\"name\":\"TotalDepositCapExceeded\",\"inputs\":[{\"name\":\"amount\",\"type\":\"uint256\",\"internalType\":\"uint256\"},{\"name\":\"room\",\"type\":\"uint256\",\"internalType\":\"uint256\"}]},{\"type\":\"error\",\"name\":\"VoucherFromFuture\",\"inputs\":[{\"name\":\"timestamp\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"type\":\"error\",\"name\":\"WithdrawalDelayOutOfRange\",\"inputs\":[{\"name\":\"delay\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"type\":\"error\",\"name\":\"WithdrawalLocked\",\"inputs\":[{\"name\":\"account\",\"type\":\"address\",\"internalType\":\"address\"},{\"name\":\"unlockAt\",\"type\":\"uint64\",\"internalType\":\"uint64\"}]},{\"type\":\"error\",\"name\":\"ZeroAddress\",\"inputs\":[]},{\"type\":\"error\",\"name\":\"ZeroAmount\",\"inputs\":[]}]",
	ID:  "SnapflowEscrow",
}

// SnapflowEscrow is an auto generated Go binding around an Ethereum contract.
type SnapflowEscrow struct {
	abi abi.ABI
}

// GetABI returns the ABI associated with this contract binding.
func (c *SnapflowEscrow) GetABI() abi.ABI {
	return c.abi
}

// NewSnapflowEscrow creates a new instance of SnapflowEscrow.
func NewSnapflowEscrow() *SnapflowEscrow {
	parsed, err := SnapflowEscrowMetaData.ParseABI()
	if err != nil {
		panic(errors.New("invalid ABI: " + err.Error()))
	}
	return &SnapflowEscrow{abi: *parsed}
}

// Instance creates a wrapper for a deployed contract instance at the given address.
// Use this to create the instance object passed to abigen v2 library functions Call, Transact, etc.
func (c *SnapflowEscrow) Instance(backend bind.ContractBackend, addr common.Address) *bind.BoundContract {
	return bind.NewBoundContract(addr, c.abi, backend, backend, backend)
}

// PackConstructor is the Go binding used to pack the parameters required for
// contract deployment.
//
// Solidity: constructor(address token_, (address,address) roles, (uint64,uint64,uint64,uint64) windows, (address,uint16) fees, (uint128,uint128) caps, (uint128,uint128,uint128) limits) returns()
func (snapflowEscrow *SnapflowEscrow) PackConstructor(token_ common.Address, roles EscrowRoles, windows EscrowWindows, fees FeeTerms, caps DepositCaps, limits ClaimLimits) []byte {
	enc, err := snapflowEscrow.abi.Pack("", token_, roles, windows, fees, caps, limits)
	if err != nil {
		panic(err)
	}
	return enc
}

// PackCLAIMSFREEZEROLE is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xb427b9d4.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function CLAIMS_FREEZE_ROLE() view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) PackCLAIMSFREEZEROLE() []byte {
	enc, err := snapflowEscrow.abi.Pack("CLAIMS_FREEZE_ROLE")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackCLAIMSFREEZEROLE is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xb427b9d4.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function CLAIMS_FREEZE_ROLE() view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) TryPackCLAIMSFREEZEROLE() ([]byte, error) {
	return snapflowEscrow.abi.Pack("CLAIMS_FREEZE_ROLE")
}

// UnpackCLAIMSFREEZEROLE is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xb427b9d4.
//
// Solidity: function CLAIMS_FREEZE_ROLE() view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) UnpackCLAIMSFREEZEROLE(data []byte) ([32]byte, error) {
	out, err := snapflowEscrow.abi.Unpack("CLAIMS_FREEZE_ROLE", data)
	if err != nil {
		return *new([32]byte), err
	}
	out0 := *abi.ConvertType(out[0], new([32]byte)).(*[32]byte)
	return out0, nil
}

// PackCOMPLIANCEROLE is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x062d3bd7.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function COMPLIANCE_ROLE() view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) PackCOMPLIANCEROLE() []byte {
	enc, err := snapflowEscrow.abi.Pack("COMPLIANCE_ROLE")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackCOMPLIANCEROLE is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x062d3bd7.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function COMPLIANCE_ROLE() view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) TryPackCOMPLIANCEROLE() ([]byte, error) {
	return snapflowEscrow.abi.Pack("COMPLIANCE_ROLE")
}

// UnpackCOMPLIANCEROLE is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x062d3bd7.
//
// Solidity: function COMPLIANCE_ROLE() view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) UnpackCOMPLIANCEROLE(data []byte) ([32]byte, error) {
	out, err := snapflowEscrow.abi.Unpack("COMPLIANCE_ROLE", data)
	if err != nil {
		return *new([32]byte), err
	}
	out0 := *abi.ConvertType(out[0], new([32]byte)).(*[32]byte)
	return out0, nil
}

// PackDEFAULTADMINROLE is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xa217fddf.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function DEFAULT_ADMIN_ROLE() view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) PackDEFAULTADMINROLE() []byte {
	enc, err := snapflowEscrow.abi.Pack("DEFAULT_ADMIN_ROLE")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackDEFAULTADMINROLE is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xa217fddf.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function DEFAULT_ADMIN_ROLE() view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) TryPackDEFAULTADMINROLE() ([]byte, error) {
	return snapflowEscrow.abi.Pack("DEFAULT_ADMIN_ROLE")
}

// UnpackDEFAULTADMINROLE is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xa217fddf.
//
// Solidity: function DEFAULT_ADMIN_ROLE() view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) UnpackDEFAULTADMINROLE(data []byte) ([32]byte, error) {
	out, err := snapflowEscrow.abi.Unpack("DEFAULT_ADMIN_ROLE", data)
	if err != nil {
		return *new([32]byte), err
	}
	out0 := *abi.ConvertType(out[0], new([32]byte)).(*[32]byte)
	return out0, nil
}

// PackPAUSERROLE is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xe63ab1e9.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function PAUSER_ROLE() view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) PackPAUSERROLE() []byte {
	enc, err := snapflowEscrow.abi.Pack("PAUSER_ROLE")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackPAUSERROLE is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xe63ab1e9.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function PAUSER_ROLE() view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) TryPackPAUSERROLE() ([]byte, error) {
	return snapflowEscrow.abi.Pack("PAUSER_ROLE")
}

// UnpackPAUSERROLE is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xe63ab1e9.
//
// Solidity: function PAUSER_ROLE() view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) UnpackPAUSERROLE(data []byte) ([32]byte, error) {
	out, err := snapflowEscrow.abi.Unpack("PAUSER_ROLE", data)
	if err != nil {
		return *new([32]byte), err
	}
	out0 := *abi.ConvertType(out[0], new([32]byte)).(*[32]byte)
	return out0, nil
}

// PackAccountOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x8086b8ba.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function accountOf(address account) view returns((uint128,uint128,uint64))
func (snapflowEscrow *SnapflowEscrow) PackAccountOf(account common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("accountOf", account)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackAccountOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x8086b8ba.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function accountOf(address account) view returns((uint128,uint128,uint64))
func (snapflowEscrow *SnapflowEscrow) TryPackAccountOf(account common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("accountOf", account)
}

// UnpackAccountOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x8086b8ba.
//
// Solidity: function accountOf(address account) view returns((uint128,uint128,uint64))
func (snapflowEscrow *SnapflowEscrow) UnpackAccountOf(data []byte) (Account, error) {
	out, err := snapflowEscrow.abi.Unpack("accountOf", data)
	if err != nil {
		return *new(Account), err
	}
	out0 := *abi.ConvertType(out[0], new(Account)).(*Account)
	return out0, nil
}

// PackAuthorizeSigner is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xf2ef1f94.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function authorizeSigner(address signer, (uint96,uint128,uint64,address) scope, uint256 proofDeadline, bytes proof) returns()
func (snapflowEscrow *SnapflowEscrow) PackAuthorizeSigner(signer common.Address, scope SignerScope, proofDeadline *big.Int, proof []byte) []byte {
	enc, err := snapflowEscrow.abi.Pack("authorizeSigner", signer, scope, proofDeadline, proof)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackAuthorizeSigner is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xf2ef1f94.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function authorizeSigner(address signer, (uint96,uint128,uint64,address) scope, uint256 proofDeadline, bytes proof) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackAuthorizeSigner(signer common.Address, scope SignerScope, proofDeadline *big.Int, proof []byte) ([]byte, error) {
	return snapflowEscrow.abi.Pack("authorizeSigner", signer, scope, proofDeadline, proof)
}

// PackAvailableOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xd546da90.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function availableOf(address customer) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) PackAvailableOf(customer common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("availableOf", customer)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackAvailableOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xd546da90.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function availableOf(address customer) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) TryPackAvailableOf(customer common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("availableOf", customer)
}

// UnpackAvailableOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xd546da90.
//
// Solidity: function availableOf(address customer) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) UnpackAvailableOf(data []byte) (*big.Int, error) {
	out, err := snapflowEscrow.abi.Unpack("availableOf", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackBlockAccount is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x10bb4d15.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function blockAccount(address account, uint8 reason, uint64 duration) returns()
func (snapflowEscrow *SnapflowEscrow) PackBlockAccount(account common.Address, reason uint8, duration uint64) []byte {
	enc, err := snapflowEscrow.abi.Pack("blockAccount", account, reason, duration)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackBlockAccount is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x10bb4d15.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function blockAccount(address account, uint8 reason, uint64 duration) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackBlockAccount(account common.Address, reason uint8, duration uint64) ([]byte, error) {
	return snapflowEscrow.abi.Pack("blockAccount", account, reason, duration)
}

// PackBlockOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xcf08c455.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function blockOf(address account) view returns((uint64,uint64,uint8))
func (snapflowEscrow *SnapflowEscrow) PackBlockOf(account common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("blockOf", account)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackBlockOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xcf08c455.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function blockOf(address account) view returns((uint64,uint64,uint8))
func (snapflowEscrow *SnapflowEscrow) TryPackBlockOf(account common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("blockOf", account)
}

// UnpackBlockOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xcf08c455.
//
// Solidity: function blockOf(address account) view returns((uint64,uint64,uint8))
func (snapflowEscrow *SnapflowEscrow) UnpackBlockOf(data []byte) (AccountBlock, error) {
	out, err := snapflowEscrow.abi.Unpack("blockOf", data)
	if err != nil {
		return *new(AccountBlock), err
	}
	out0 := *abi.ConvertType(out[0], new(AccountBlock)).(*AccountBlock)
	return out0, nil
}

// PackBlockedAt is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xcb0ea0e4.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function blockedAt(address account) view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) PackBlockedAt(account common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("blockedAt", account)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackBlockedAt is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xcb0ea0e4.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function blockedAt(address account) view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) TryPackBlockedAt(account common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("blockedAt", account)
}

// UnpackBlockedAt is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xcb0ea0e4.
//
// Solidity: function blockedAt(address account) view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) UnpackBlockedAt(data []byte) (uint64, error) {
	out, err := snapflowEscrow.abi.Unpack("blockedAt", data)
	if err != nil {
		return *new(uint64), err
	}
	out0 := *abi.ConvertType(out[0], new(uint64)).(*uint64)
	return out0, nil
}

// PackCancelPayoutChange is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x23da5ffa.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function cancelPayoutChange(address host) returns()
func (snapflowEscrow *SnapflowEscrow) PackCancelPayoutChange(host common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("cancelPayoutChange", host)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackCancelPayoutChange is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x23da5ffa.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function cancelPayoutChange(address host) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackCancelPayoutChange(host common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("cancelPayoutChange", host)
}

// PackCancelWithdrawal is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x22611280.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function cancelWithdrawal() returns()
func (snapflowEscrow *SnapflowEscrow) PackCancelWithdrawal() []byte {
	enc, err := snapflowEscrow.abi.Pack("cancelWithdrawal")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackCancelWithdrawal is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x22611280.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function cancelWithdrawal() returns()
func (snapflowEscrow *SnapflowEscrow) TryPackCancelWithdrawal() ([]byte, error) {
	return snapflowEscrow.abi.Pack("cancelWithdrawal")
}

// PackClaim is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xb0ec50ea.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function claim((address,address,bytes32,uint128,uint64,bytes32) voucher, bytes signature, address signer, uint128 maxAmount) returns(uint128 paid)
func (snapflowEscrow *SnapflowEscrow) PackClaim(voucher Voucher, signature []byte, signer common.Address, maxAmount *big.Int) []byte {
	enc, err := snapflowEscrow.abi.Pack("claim", voucher, signature, signer, maxAmount)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackClaim is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xb0ec50ea.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function claim((address,address,bytes32,uint128,uint64,bytes32) voucher, bytes signature, address signer, uint128 maxAmount) returns(uint128 paid)
func (snapflowEscrow *SnapflowEscrow) TryPackClaim(voucher Voucher, signature []byte, signer common.Address, maxAmount *big.Int) ([]byte, error) {
	return snapflowEscrow.abi.Pack("claim", voucher, signature, signer, maxAmount)
}

// UnpackClaim is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xb0ec50ea.
//
// Solidity: function claim((address,address,bytes32,uint128,uint64,bytes32) voucher, bytes signature, address signer, uint128 maxAmount) returns(uint128 paid)
func (snapflowEscrow *SnapflowEscrow) UnpackClaim(data []byte) (*big.Int, error) {
	out, err := snapflowEscrow.abi.Unpack("claim", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackClaimBatch is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xd1a3d1b7.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function claimBatch(((address,address,bytes32,uint128,uint64,bytes32),bytes,address,uint128)[] items) returns(uint256 totalPaid)
func (snapflowEscrow *SnapflowEscrow) PackClaimBatch(items []ClaimItem) []byte {
	enc, err := snapflowEscrow.abi.Pack("claimBatch", items)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackClaimBatch is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xd1a3d1b7.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function claimBatch(((address,address,bytes32,uint128,uint64,bytes32),bytes,address,uint128)[] items) returns(uint256 totalPaid)
func (snapflowEscrow *SnapflowEscrow) TryPackClaimBatch(items []ClaimItem) ([]byte, error) {
	return snapflowEscrow.abi.Pack("claimBatch", items)
}

// UnpackClaimBatch is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xd1a3d1b7.
//
// Solidity: function claimBatch(((address,address,bytes32,uint128,uint64,bytes32),bytes,address,uint128)[] items) returns(uint256 totalPaid)
func (snapflowEscrow *SnapflowEscrow) UnpackClaimBatch(data []byte) (*big.Int, error) {
	out, err := snapflowEscrow.abi.Unpack("claimBatch", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackClaimBatchAndWithdraw is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x87aa1375.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function claimBatchAndWithdraw(((address,address,bytes32,uint128,uint64,bytes32),bytes,address,uint128)[] items, (address,address,uint256,uint256,uint256) withdrawal, bytes hostSignature) returns(uint256 totalPaid)
func (snapflowEscrow *SnapflowEscrow) PackClaimBatchAndWithdraw(items []ClaimItem, withdrawal HostWithdrawal, hostSignature []byte) []byte {
	enc, err := snapflowEscrow.abi.Pack("claimBatchAndWithdraw", items, withdrawal, hostSignature)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackClaimBatchAndWithdraw is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x87aa1375.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function claimBatchAndWithdraw(((address,address,bytes32,uint128,uint64,bytes32),bytes,address,uint128)[] items, (address,address,uint256,uint256,uint256) withdrawal, bytes hostSignature) returns(uint256 totalPaid)
func (snapflowEscrow *SnapflowEscrow) TryPackClaimBatchAndWithdraw(items []ClaimItem, withdrawal HostWithdrawal, hostSignature []byte) ([]byte, error) {
	return snapflowEscrow.abi.Pack("claimBatchAndWithdraw", items, withdrawal, hostSignature)
}

// UnpackClaimBatchAndWithdraw is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x87aa1375.
//
// Solidity: function claimBatchAndWithdraw(((address,address,bytes32,uint128,uint64,bytes32),bytes,address,uint128)[] items, (address,address,uint256,uint256,uint256) withdrawal, bytes hostSignature) returns(uint256 totalPaid)
func (snapflowEscrow *SnapflowEscrow) UnpackClaimBatchAndWithdraw(data []byte) (*big.Int, error) {
	out, err := snapflowEscrow.abi.Unpack("claimBatchAndWithdraw", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackClaimDeadlineOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x43a05d66.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function claimDeadlineOf(address customer, address signer) view returns(uint64 deadline)
func (snapflowEscrow *SnapflowEscrow) PackClaimDeadlineOf(customer common.Address, signer common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("claimDeadlineOf", customer, signer)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackClaimDeadlineOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x43a05d66.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function claimDeadlineOf(address customer, address signer) view returns(uint64 deadline)
func (snapflowEscrow *SnapflowEscrow) TryPackClaimDeadlineOf(customer common.Address, signer common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("claimDeadlineOf", customer, signer)
}

// UnpackClaimDeadlineOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x43a05d66.
//
// Solidity: function claimDeadlineOf(address customer, address signer) view returns(uint64 deadline)
func (snapflowEscrow *SnapflowEscrow) UnpackClaimDeadlineOf(data []byte) (uint64, error) {
	out, err := snapflowEscrow.abi.Unpack("claimDeadlineOf", data)
	if err != nil {
		return *new(uint64), err
	}
	out0 := *abi.ConvertType(out[0], new(uint64)).(*uint64)
	return out0, nil
}

// PackClaimLimits is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x8218f9ce.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function claimLimits() view returns((uint128,uint128,uint128))
func (snapflowEscrow *SnapflowEscrow) PackClaimLimits() []byte {
	enc, err := snapflowEscrow.abi.Pack("claimLimits")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackClaimLimits is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x8218f9ce.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function claimLimits() view returns((uint128,uint128,uint128))
func (snapflowEscrow *SnapflowEscrow) TryPackClaimLimits() ([]byte, error) {
	return snapflowEscrow.abi.Pack("claimLimits")
}

// UnpackClaimLimits is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x8218f9ce.
//
// Solidity: function claimLimits() view returns((uint128,uint128,uint128))
func (snapflowEscrow *SnapflowEscrow) UnpackClaimLimits(data []byte) (ClaimLimits, error) {
	out, err := snapflowEscrow.abi.Unpack("claimLimits", data)
	if err != nil {
		return *new(ClaimLimits), err
	}
	out0 := *abi.ConvertType(out[0], new(ClaimLimits)).(*ClaimLimits)
	return out0, nil
}

// PackClaimRoomOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x9480a870.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function claimRoomOf(address customer, address host) view returns(uint256 globalRoom, uint256 hostRoom, uint256 customerRoom)
func (snapflowEscrow *SnapflowEscrow) PackClaimRoomOf(customer common.Address, host common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("claimRoomOf", customer, host)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackClaimRoomOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x9480a870.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function claimRoomOf(address customer, address host) view returns(uint256 globalRoom, uint256 hostRoom, uint256 customerRoom)
func (snapflowEscrow *SnapflowEscrow) TryPackClaimRoomOf(customer common.Address, host common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("claimRoomOf", customer, host)
}

// ClaimRoomOfOutput serves as a container for the return parameters of contract
// method ClaimRoomOf.
type ClaimRoomOfOutput struct {
	GlobalRoom   *big.Int
	HostRoom     *big.Int
	CustomerRoom *big.Int
}

// UnpackClaimRoomOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x9480a870.
//
// Solidity: function claimRoomOf(address customer, address host) view returns(uint256 globalRoom, uint256 hostRoom, uint256 customerRoom)
func (snapflowEscrow *SnapflowEscrow) UnpackClaimRoomOf(data []byte) (ClaimRoomOfOutput, error) {
	out, err := snapflowEscrow.abi.Unpack("claimRoomOf", data)
	outstruct := new(ClaimRoomOfOutput)
	if err != nil {
		return *outstruct, err
	}
	outstruct.GlobalRoom = abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	outstruct.HostRoom = abi.ConvertType(out[1], new(big.Int)).(*big.Int)
	outstruct.CustomerRoom = abi.ConvertType(out[2], new(big.Int)).(*big.Int)
	return *outstruct, nil
}

// PackClaimWindow is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xc5d37ae1.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function claimWindow() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) PackClaimWindow() []byte {
	enc, err := snapflowEscrow.abi.Pack("claimWindow")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackClaimWindow is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xc5d37ae1.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function claimWindow() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) TryPackClaimWindow() ([]byte, error) {
	return snapflowEscrow.abi.Pack("claimWindow")
}

// UnpackClaimWindow is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xc5d37ae1.
//
// Solidity: function claimWindow() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) UnpackClaimWindow(data []byte) (uint64, error) {
	out, err := snapflowEscrow.abi.Unpack("claimWindow", data)
	if err != nil {
		return *new(uint64), err
	}
	out0 := *abi.ConvertType(out[0], new(uint64)).(*uint64)
	return out0, nil
}

// PackClaimedOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xf80e09f1.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function claimedOf(bytes32 channelId) view returns(uint128)
func (snapflowEscrow *SnapflowEscrow) PackClaimedOf(channelId [32]byte) []byte {
	enc, err := snapflowEscrow.abi.Pack("claimedOf", channelId)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackClaimedOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xf80e09f1.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function claimedOf(bytes32 channelId) view returns(uint128)
func (snapflowEscrow *SnapflowEscrow) TryPackClaimedOf(channelId [32]byte) ([]byte, error) {
	return snapflowEscrow.abi.Pack("claimedOf", channelId)
}

// UnpackClaimedOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xf80e09f1.
//
// Solidity: function claimedOf(bytes32 channelId) view returns(uint128)
func (snapflowEscrow *SnapflowEscrow) UnpackClaimedOf(data []byte) (*big.Int, error) {
	out, err := snapflowEscrow.abi.Unpack("claimedOf", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackClaimsFreeze is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x47d7c5d7.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function claimsFreeze() view returns((uint64,uint64,uint64,bool))
func (snapflowEscrow *SnapflowEscrow) PackClaimsFreeze() []byte {
	enc, err := snapflowEscrow.abi.Pack("claimsFreeze")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackClaimsFreeze is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x47d7c5d7.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function claimsFreeze() view returns((uint64,uint64,uint64,bool))
func (snapflowEscrow *SnapflowEscrow) TryPackClaimsFreeze() ([]byte, error) {
	return snapflowEscrow.abi.Pack("claimsFreeze")
}

// UnpackClaimsFreeze is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x47d7c5d7.
//
// Solidity: function claimsFreeze() view returns((uint64,uint64,uint64,bool))
func (snapflowEscrow *SnapflowEscrow) UnpackClaimsFreeze(data []byte) (ClaimsFreeze, error) {
	out, err := snapflowEscrow.abi.Unpack("claimsFreeze", data)
	if err != nil {
		return *new(ClaimsFreeze), err
	}
	out0 := *abi.ConvertType(out[0], new(ClaimsFreeze)).(*ClaimsFreeze)
	return out0, nil
}

// PackCompleteWithdrawal is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xe03ff7cb.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function completeWithdrawal() returns()
func (snapflowEscrow *SnapflowEscrow) PackCompleteWithdrawal() []byte {
	enc, err := snapflowEscrow.abi.Pack("completeWithdrawal")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackCompleteWithdrawal is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xe03ff7cb.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function completeWithdrawal() returns()
func (snapflowEscrow *SnapflowEscrow) TryPackCompleteWithdrawal() ([]byte, error) {
	return snapflowEscrow.abi.Pack("completeWithdrawal")
}

// PackDepositCaps is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x8cc65ee7.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function depositCaps() view returns((uint128,uint128))
func (snapflowEscrow *SnapflowEscrow) PackDepositCaps() []byte {
	enc, err := snapflowEscrow.abi.Pack("depositCaps")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackDepositCaps is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x8cc65ee7.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function depositCaps() view returns((uint128,uint128))
func (snapflowEscrow *SnapflowEscrow) TryPackDepositCaps() ([]byte, error) {
	return snapflowEscrow.abi.Pack("depositCaps")
}

// UnpackDepositCaps is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x8cc65ee7.
//
// Solidity: function depositCaps() view returns((uint128,uint128))
func (snapflowEscrow *SnapflowEscrow) UnpackDepositCaps(data []byte) (DepositCaps, error) {
	out, err := snapflowEscrow.abi.Unpack("depositCaps", data)
	if err != nil {
		return *new(DepositCaps), err
	}
	out0 := *abi.ConvertType(out[0], new(DepositCaps)).(*DepositCaps)
	return out0, nil
}

// PackDepositFor is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x2f4f21e2.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function depositFor(address customer, uint256 amount) returns()
func (snapflowEscrow *SnapflowEscrow) PackDepositFor(customer common.Address, amount *big.Int) []byte {
	enc, err := snapflowEscrow.abi.Pack("depositFor", customer, amount)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackDepositFor is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x2f4f21e2.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function depositFor(address customer, uint256 amount) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackDepositFor(customer common.Address, amount *big.Int) ([]byte, error) {
	return snapflowEscrow.abi.Pack("depositFor", customer, amount)
}

// PackEip712Domain is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x84b0196e.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function eip712Domain() view returns(bytes1 fields, string name, string version, uint256 chainId, address verifyingContract, bytes32 salt, uint256[] extensions)
func (snapflowEscrow *SnapflowEscrow) PackEip712Domain() []byte {
	enc, err := snapflowEscrow.abi.Pack("eip712Domain")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackEip712Domain is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x84b0196e.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function eip712Domain() view returns(bytes1 fields, string name, string version, uint256 chainId, address verifyingContract, bytes32 salt, uint256[] extensions)
func (snapflowEscrow *SnapflowEscrow) TryPackEip712Domain() ([]byte, error) {
	return snapflowEscrow.abi.Pack("eip712Domain")
}

// Eip712DomainOutput serves as a container for the return parameters of contract
// method Eip712Domain.
type Eip712DomainOutput struct {
	Fields            [1]byte
	Name              string
	Version           string
	ChainId           *big.Int
	VerifyingContract common.Address
	Salt              [32]byte
	Extensions        []*big.Int
}

// UnpackEip712Domain is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x84b0196e.
//
// Solidity: function eip712Domain() view returns(bytes1 fields, string name, string version, uint256 chainId, address verifyingContract, bytes32 salt, uint256[] extensions)
func (snapflowEscrow *SnapflowEscrow) UnpackEip712Domain(data []byte) (Eip712DomainOutput, error) {
	out, err := snapflowEscrow.abi.Unpack("eip712Domain", data)
	outstruct := new(Eip712DomainOutput)
	if err != nil {
		return *outstruct, err
	}
	outstruct.Fields = *abi.ConvertType(out[0], new([1]byte)).(*[1]byte)
	outstruct.Name = *abi.ConvertType(out[1], new(string)).(*string)
	outstruct.Version = *abi.ConvertType(out[2], new(string)).(*string)
	outstruct.ChainId = abi.ConvertType(out[3], new(big.Int)).(*big.Int)
	outstruct.VerifyingContract = *abi.ConvertType(out[4], new(common.Address)).(*common.Address)
	outstruct.Salt = *abi.ConvertType(out[5], new([32]byte)).(*[32]byte)
	outstruct.Extensions = *abi.ConvertType(out[6], new([]*big.Int)).(*[]*big.Int)
	return *outstruct, nil
}

// PackFeeReceiver is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xb3f00674.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function feeReceiver() view returns(address)
func (snapflowEscrow *SnapflowEscrow) PackFeeReceiver() []byte {
	enc, err := snapflowEscrow.abi.Pack("feeReceiver")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackFeeReceiver is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xb3f00674.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function feeReceiver() view returns(address)
func (snapflowEscrow *SnapflowEscrow) TryPackFeeReceiver() ([]byte, error) {
	return snapflowEscrow.abi.Pack("feeReceiver")
}

// UnpackFeeReceiver is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xb3f00674.
//
// Solidity: function feeReceiver() view returns(address)
func (snapflowEscrow *SnapflowEscrow) UnpackFeeReceiver(data []byte) (common.Address, error) {
	out, err := snapflowEscrow.abi.Unpack("feeReceiver", data)
	if err != nil {
		return *new(common.Address), err
	}
	out0 := *abi.ConvertType(out[0], new(common.Address)).(*common.Address)
	return out0, nil
}

// PackFeesAccrued is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x94db0595.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function feesAccrued() view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) PackFeesAccrued() []byte {
	enc, err := snapflowEscrow.abi.Pack("feesAccrued")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackFeesAccrued is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x94db0595.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function feesAccrued() view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) TryPackFeesAccrued() ([]byte, error) {
	return snapflowEscrow.abi.Pack("feesAccrued")
}

// UnpackFeesAccrued is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x94db0595.
//
// Solidity: function feesAccrued() view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) UnpackFeesAccrued(data []byte) (*big.Int, error) {
	out, err := snapflowEscrow.abi.Unpack("feesAccrued", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackFreezeClaims is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x1be24d31.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function freezeClaims(uint64 duration) returns()
func (snapflowEscrow *SnapflowEscrow) PackFreezeClaims(duration uint64) []byte {
	enc, err := snapflowEscrow.abi.Pack("freezeClaims", duration)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackFreezeClaims is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x1be24d31.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function freezeClaims(uint64 duration) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackFreezeClaims(duration uint64) ([]byte, error) {
	return snapflowEscrow.abi.Pack("freezeClaims", duration)
}

// PackFrozenBalanceOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xbe91de53.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function frozenBalanceOf(address account) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) PackFrozenBalanceOf(account common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("frozenBalanceOf", account)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackFrozenBalanceOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xbe91de53.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function frozenBalanceOf(address account) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) TryPackFrozenBalanceOf(account common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("frozenBalanceOf", account)
}

// UnpackFrozenBalanceOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xbe91de53.
//
// Solidity: function frozenBalanceOf(address account) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) UnpackFrozenBalanceOf(data []byte) (*big.Int, error) {
	out, err := snapflowEscrow.abi.Unpack("frozenBalanceOf", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackGetRoleAdmin is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x248a9ca3.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function getRoleAdmin(bytes32 role) view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) PackGetRoleAdmin(role [32]byte) []byte {
	enc, err := snapflowEscrow.abi.Pack("getRoleAdmin", role)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackGetRoleAdmin is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x248a9ca3.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function getRoleAdmin(bytes32 role) view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) TryPackGetRoleAdmin(role [32]byte) ([]byte, error) {
	return snapflowEscrow.abi.Pack("getRoleAdmin", role)
}

// UnpackGetRoleAdmin is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x248a9ca3.
//
// Solidity: function getRoleAdmin(bytes32 role) view returns(bytes32)
func (snapflowEscrow *SnapflowEscrow) UnpackGetRoleAdmin(data []byte) ([32]byte, error) {
	out, err := snapflowEscrow.abi.Unpack("getRoleAdmin", data)
	if err != nil {
		return *new([32]byte), err
	}
	out0 := *abi.ConvertType(out[0], new([32]byte)).(*[32]byte)
	return out0, nil
}

// PackGrantRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x2f2ff15d.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function grantRole(bytes32 role, address account) returns()
func (snapflowEscrow *SnapflowEscrow) PackGrantRole(role [32]byte, account common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("grantRole", role, account)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackGrantRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x2f2ff15d.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function grantRole(bytes32 role, address account) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackGrantRole(role [32]byte, account common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("grantRole", role, account)
}

// PackHasRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x91d14854.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function hasRole(bytes32 role, address account) view returns(bool)
func (snapflowEscrow *SnapflowEscrow) PackHasRole(role [32]byte, account common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("hasRole", role, account)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackHasRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x91d14854.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function hasRole(bytes32 role, address account) view returns(bool)
func (snapflowEscrow *SnapflowEscrow) TryPackHasRole(role [32]byte, account common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("hasRole", role, account)
}

// UnpackHasRole is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x91d14854.
//
// Solidity: function hasRole(bytes32 role, address account) view returns(bool)
func (snapflowEscrow *SnapflowEscrow) UnpackHasRole(data []byte) (bool, error) {
	out, err := snapflowEscrow.abi.Unpack("hasRole", data)
	if err != nil {
		return *new(bool), err
	}
	out0 := *abi.ConvertType(out[0], new(bool)).(*bool)
	return out0, nil
}

// PackHostEarningsOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x55cd172b.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function hostEarningsOf(address host) view returns(uint256 available, uint256 locked, uint64 nextUnlockAt)
func (snapflowEscrow *SnapflowEscrow) PackHostEarningsOf(host common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("hostEarningsOf", host)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackHostEarningsOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x55cd172b.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function hostEarningsOf(address host) view returns(uint256 available, uint256 locked, uint64 nextUnlockAt)
func (snapflowEscrow *SnapflowEscrow) TryPackHostEarningsOf(host common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("hostEarningsOf", host)
}

// HostEarningsOfOutput serves as a container for the return parameters of contract
// method HostEarningsOf.
type HostEarningsOfOutput struct {
	Available    *big.Int
	Locked       *big.Int
	NextUnlockAt uint64
}

// UnpackHostEarningsOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x55cd172b.
//
// Solidity: function hostEarningsOf(address host) view returns(uint256 available, uint256 locked, uint64 nextUnlockAt)
func (snapflowEscrow *SnapflowEscrow) UnpackHostEarningsOf(data []byte) (HostEarningsOfOutput, error) {
	out, err := snapflowEscrow.abi.Unpack("hostEarningsOf", data)
	outstruct := new(HostEarningsOfOutput)
	if err != nil {
		return *outstruct, err
	}
	outstruct.Available = abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	outstruct.Locked = abi.ConvertType(out[1], new(big.Int)).(*big.Int)
	outstruct.NextUnlockAt = *abi.ConvertType(out[2], new(uint64)).(*uint64)
	return *outstruct, nil
}

// PackHostWithdrawalNonceOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x9af5c72b.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function hostWithdrawalNonceOf(address host) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) PackHostWithdrawalNonceOf(host common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("hostWithdrawalNonceOf", host)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackHostWithdrawalNonceOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x9af5c72b.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function hostWithdrawalNonceOf(address host) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) TryPackHostWithdrawalNonceOf(host common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("hostWithdrawalNonceOf", host)
}

// UnpackHostWithdrawalNonceOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x9af5c72b.
//
// Solidity: function hostWithdrawalNonceOf(address host) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) UnpackHostWithdrawalNonceOf(data []byte) (*big.Int, error) {
	out, err := snapflowEscrow.abi.Unpack("hostWithdrawalNonceOf", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackLowerClaimLimits is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x6fd53050.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function lowerClaimLimits((uint128,uint128,uint128) limits) returns()
func (snapflowEscrow *SnapflowEscrow) PackLowerClaimLimits(limits ClaimLimits) []byte {
	enc, err := snapflowEscrow.abi.Pack("lowerClaimLimits", limits)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackLowerClaimLimits is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x6fd53050.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function lowerClaimLimits((uint128,uint128,uint128) limits) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackLowerClaimLimits(limits ClaimLimits) ([]byte, error) {
	return snapflowEscrow.abi.Pack("lowerClaimLimits", limits)
}

// PackLowerSignerLimit is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xa650e16c.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function lowerSignerLimit(address signer, uint96 hourlyCap) returns()
func (snapflowEscrow *SnapflowEscrow) PackLowerSignerLimit(signer common.Address, hourlyCap *big.Int) []byte {
	enc, err := snapflowEscrow.abi.Pack("lowerSignerLimit", signer, hourlyCap)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackLowerSignerLimit is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xa650e16c.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function lowerSignerLimit(address signer, uint96 hourlyCap) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackLowerSignerLimit(signer common.Address, hourlyCap *big.Int) ([]byte, error) {
	return snapflowEscrow.abi.Pack("lowerSignerLimit", signer, hourlyCap)
}

// PackMaxDepositOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xdbebfee3.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function maxDepositOf(address customer) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) PackMaxDepositOf(customer common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("maxDepositOf", customer)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackMaxDepositOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xdbebfee3.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function maxDepositOf(address customer) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) TryPackMaxDepositOf(customer common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("maxDepositOf", customer)
}

// UnpackMaxDepositOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xdbebfee3.
//
// Solidity: function maxDepositOf(address customer) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) UnpackMaxDepositOf(data []byte) (*big.Int, error) {
	out, err := snapflowEscrow.abi.Unpack("maxDepositOf", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackPause is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x8456cb59.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function pause() returns()
func (snapflowEscrow *SnapflowEscrow) PackPause() []byte {
	enc, err := snapflowEscrow.abi.Pack("pause")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackPause is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x8456cb59.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function pause() returns()
func (snapflowEscrow *SnapflowEscrow) TryPackPause() ([]byte, error) {
	return snapflowEscrow.abi.Pack("pause")
}

// PackPaused is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x5c975abb.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function paused() view returns(bool)
func (snapflowEscrow *SnapflowEscrow) PackPaused() []byte {
	enc, err := snapflowEscrow.abi.Pack("paused")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackPaused is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x5c975abb.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function paused() view returns(bool)
func (snapflowEscrow *SnapflowEscrow) TryPackPaused() ([]byte, error) {
	return snapflowEscrow.abi.Pack("paused")
}

// UnpackPaused is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x5c975abb.
//
// Solidity: function paused() view returns(bool)
func (snapflowEscrow *SnapflowEscrow) UnpackPaused(data []byte) (bool, error) {
	out, err := snapflowEscrow.abi.Unpack("paused", data)
	if err != nil {
		return *new(bool), err
	}
	out0 := *abi.ConvertType(out[0], new(bool)).(*bool)
	return out0, nil
}

// PackPayoutChangeDelay is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x92c12c75.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function payoutChangeDelay() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) PackPayoutChangeDelay() []byte {
	enc, err := snapflowEscrow.abi.Pack("payoutChangeDelay")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackPayoutChangeDelay is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x92c12c75.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function payoutChangeDelay() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) TryPackPayoutChangeDelay() ([]byte, error) {
	return snapflowEscrow.abi.Pack("payoutChangeDelay")
}

// UnpackPayoutChangeDelay is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x92c12c75.
//
// Solidity: function payoutChangeDelay() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) UnpackPayoutChangeDelay(data []byte) (uint64, error) {
	out, err := snapflowEscrow.abi.Unpack("payoutChangeDelay", data)
	if err != nil {
		return *new(uint64), err
	}
	out0 := *abi.ConvertType(out[0], new(uint64)).(*uint64)
	return out0, nil
}

// PackPayoutNonceOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x4f0786d7.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function payoutNonceOf(address host) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) PackPayoutNonceOf(host common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("payoutNonceOf", host)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackPayoutNonceOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x4f0786d7.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function payoutNonceOf(address host) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) TryPackPayoutNonceOf(host common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("payoutNonceOf", host)
}

// UnpackPayoutNonceOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x4f0786d7.
//
// Solidity: function payoutNonceOf(address host) view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) UnpackPayoutNonceOf(data []byte) (*big.Int, error) {
	out, err := snapflowEscrow.abi.Unpack("payoutNonceOf", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackPayoutOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x6da61d1e.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function payoutOf(address host) view returns((address,uint64,address))
func (snapflowEscrow *SnapflowEscrow) PackPayoutOf(host common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("payoutOf", host)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackPayoutOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x6da61d1e.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function payoutOf(address host) view returns((address,uint64,address))
func (snapflowEscrow *SnapflowEscrow) TryPackPayoutOf(host common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("payoutOf", host)
}

// UnpackPayoutOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x6da61d1e.
//
// Solidity: function payoutOf(address host) view returns((address,uint64,address))
func (snapflowEscrow *SnapflowEscrow) UnpackPayoutOf(data []byte) (PayoutPin, error) {
	out, err := snapflowEscrow.abi.Unpack("payoutOf", data)
	if err != nil {
		return *new(PayoutPin), err
	}
	out0 := *abi.ConvertType(out[0], new(PayoutPin)).(*PayoutPin)
	return out0, nil
}

// PackPlatformMarkupBps is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xf2c4ac6a.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function platformMarkupBps() view returns(uint16)
func (snapflowEscrow *SnapflowEscrow) PackPlatformMarkupBps() []byte {
	enc, err := snapflowEscrow.abi.Pack("platformMarkupBps")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackPlatformMarkupBps is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xf2c4ac6a.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function platformMarkupBps() view returns(uint16)
func (snapflowEscrow *SnapflowEscrow) TryPackPlatformMarkupBps() ([]byte, error) {
	return snapflowEscrow.abi.Pack("platformMarkupBps")
}

// UnpackPlatformMarkupBps is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xf2c4ac6a.
//
// Solidity: function platformMarkupBps() view returns(uint16)
func (snapflowEscrow *SnapflowEscrow) UnpackPlatformMarkupBps(data []byte) (uint16, error) {
	out, err := snapflowEscrow.abi.Unpack("platformMarkupBps", data)
	if err != nil {
		return *new(uint16), err
	}
	out0 := *abi.ConvertType(out[0], new(uint16)).(*uint16)
	return out0, nil
}

// PackRaiseSignerLimit is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x72a855c6.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function raiseSignerLimit(address signer, uint96 hourlyCap, uint128 spendCap, uint64 expiry) returns()
func (snapflowEscrow *SnapflowEscrow) PackRaiseSignerLimit(signer common.Address, hourlyCap *big.Int, spendCap *big.Int, expiry uint64) []byte {
	enc, err := snapflowEscrow.abi.Pack("raiseSignerLimit", signer, hourlyCap, spendCap, expiry)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackRaiseSignerLimit is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x72a855c6.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function raiseSignerLimit(address signer, uint96 hourlyCap, uint128 spendCap, uint64 expiry) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackRaiseSignerLimit(signer common.Address, hourlyCap *big.Int, spendCap *big.Int, expiry uint64) ([]byte, error) {
	return snapflowEscrow.abi.Pack("raiseSignerLimit", signer, hourlyCap, spendCap, expiry)
}

// PackRearmClaimsFreeze is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x9e40ee58.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function rearmClaimsFreeze() returns()
func (snapflowEscrow *SnapflowEscrow) PackRearmClaimsFreeze() []byte {
	enc, err := snapflowEscrow.abi.Pack("rearmClaimsFreeze")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackRearmClaimsFreeze is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x9e40ee58.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function rearmClaimsFreeze() returns()
func (snapflowEscrow *SnapflowEscrow) TryPackRearmClaimsFreeze() ([]byte, error) {
	return snapflowEscrow.abi.Pack("rearmClaimsFreeze")
}

// PackRecoverSurplus is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x7f16de63.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function recoverSurplus() returns()
func (snapflowEscrow *SnapflowEscrow) PackRecoverSurplus() []byte {
	enc, err := snapflowEscrow.abi.Pack("recoverSurplus")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackRecoverSurplus is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x7f16de63.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function recoverSurplus() returns()
func (snapflowEscrow *SnapflowEscrow) TryPackRecoverSurplus() ([]byte, error) {
	return snapflowEscrow.abi.Pack("recoverSurplus")
}

// PackReleaseFrozen is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x721d068a.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function releaseFrozen(address account) returns()
func (snapflowEscrow *SnapflowEscrow) PackReleaseFrozen(account common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("releaseFrozen", account)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackReleaseFrozen is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x721d068a.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function releaseFrozen(address account) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackReleaseFrozen(account common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("releaseFrozen", account)
}

// PackRenounceRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x36568abe.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function renounceRole(bytes32 role, address account) returns()
func (snapflowEscrow *SnapflowEscrow) PackRenounceRole(role [32]byte, account common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("renounceRole", role, account)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackRenounceRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x36568abe.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function renounceRole(bytes32 role, address account) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackRenounceRole(role [32]byte, account common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("renounceRole", role, account)
}

// PackRequestWithdrawal is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x9ee679e8.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function requestWithdrawal(uint256 amount) returns()
func (snapflowEscrow *SnapflowEscrow) PackRequestWithdrawal(amount *big.Int) []byte {
	enc, err := snapflowEscrow.abi.Pack("requestWithdrawal", amount)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackRequestWithdrawal is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x9ee679e8.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function requestWithdrawal(uint256 amount) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackRequestWithdrawal(amount *big.Int) ([]byte, error) {
	return snapflowEscrow.abi.Pack("requestWithdrawal", amount)
}

// PackRevokeRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xd547741f.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function revokeRole(bytes32 role, address account) returns()
func (snapflowEscrow *SnapflowEscrow) PackRevokeRole(role [32]byte, account common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("revokeRole", role, account)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackRevokeRole is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xd547741f.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function revokeRole(bytes32 role, address account) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackRevokeRole(role [32]byte, account common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("revokeRole", role, account)
}

// PackRevokeSigner is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xc34b44a0.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function revokeSigner(address signer) returns()
func (snapflowEscrow *SnapflowEscrow) PackRevokeSigner(signer common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("revokeSigner", signer)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackRevokeSigner is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xc34b44a0.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function revokeSigner(address signer) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackRevokeSigner(signer common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("revokeSigner", signer)
}

// PackSetClaimLimits is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x917c91d3.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function setClaimLimits((uint128,uint128,uint128) limits) returns()
func (snapflowEscrow *SnapflowEscrow) PackSetClaimLimits(limits ClaimLimits) []byte {
	enc, err := snapflowEscrow.abi.Pack("setClaimLimits", limits)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackSetClaimLimits is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x917c91d3.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function setClaimLimits((uint128,uint128,uint128) limits) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackSetClaimLimits(limits ClaimLimits) ([]byte, error) {
	return snapflowEscrow.abi.Pack("setClaimLimits", limits)
}

// PackSetDepositCaps is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x9e9cf949.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function setDepositCaps((uint128,uint128) caps) returns()
func (snapflowEscrow *SnapflowEscrow) PackSetDepositCaps(caps DepositCaps) []byte {
	enc, err := snapflowEscrow.abi.Pack("setDepositCaps", caps)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackSetDepositCaps is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x9e9cf949.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function setDepositCaps((uint128,uint128) caps) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackSetDepositCaps(caps DepositCaps) ([]byte, error) {
	return snapflowEscrow.abi.Pack("setDepositCaps", caps)
}

// PackSetFeeReceiver is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xefdcd974.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function setFeeReceiver(address receiver) returns()
func (snapflowEscrow *SnapflowEscrow) PackSetFeeReceiver(receiver common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("setFeeReceiver", receiver)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackSetFeeReceiver is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xefdcd974.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function setFeeReceiver(address receiver) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackSetFeeReceiver(receiver common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("setFeeReceiver", receiver)
}

// PackSetPayoutAddressWithSig is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x984bec5f.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function setPayoutAddressWithSig(address host, address payout, uint256 deadline, bytes signature) returns()
func (snapflowEscrow *SnapflowEscrow) PackSetPayoutAddressWithSig(host common.Address, payout common.Address, deadline *big.Int, signature []byte) []byte {
	enc, err := snapflowEscrow.abi.Pack("setPayoutAddressWithSig", host, payout, deadline, signature)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackSetPayoutAddressWithSig is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x984bec5f.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function setPayoutAddressWithSig(address host, address payout, uint256 deadline, bytes signature) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackSetPayoutAddressWithSig(host common.Address, payout common.Address, deadline *big.Int, signature []byte) ([]byte, error) {
	return snapflowEscrow.abi.Pack("setPayoutAddressWithSig", host, payout, deadline, signature)
}

// PackSignerOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x5b5175d5.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function signerOf(address signer) view returns((address,uint64,bool,uint96,uint96,uint64,uint128,uint64,uint64,uint64,uint16,address,uint128,uint128))
func (snapflowEscrow *SnapflowEscrow) PackSignerOf(signer common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("signerOf", signer)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackSignerOf is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x5b5175d5.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function signerOf(address signer) view returns((address,uint64,bool,uint96,uint96,uint64,uint128,uint64,uint64,uint64,uint16,address,uint128,uint128))
func (snapflowEscrow *SnapflowEscrow) TryPackSignerOf(signer common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("signerOf", signer)
}

// UnpackSignerOf is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x5b5175d5.
//
// Solidity: function signerOf(address signer) view returns((address,uint64,bool,uint96,uint96,uint64,uint128,uint64,uint64,uint64,uint16,address,uint128,uint128))
func (snapflowEscrow *SnapflowEscrow) UnpackSignerOf(data []byte) (SignerGrant, error) {
	out, err := snapflowEscrow.abi.Unpack("signerOf", data)
	if err != nil {
		return *new(SignerGrant), err
	}
	out0 := *abi.ConvertType(out[0], new(SignerGrant)).(*SignerGrant)
	return out0, nil
}

// PackSignerThawPeriod is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x15d73a9e.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function signerThawPeriod() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) PackSignerThawPeriod() []byte {
	enc, err := snapflowEscrow.abi.Pack("signerThawPeriod")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackSignerThawPeriod is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x15d73a9e.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function signerThawPeriod() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) TryPackSignerThawPeriod() ([]byte, error) {
	return snapflowEscrow.abi.Pack("signerThawPeriod")
}

// UnpackSignerThawPeriod is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x15d73a9e.
//
// Solidity: function signerThawPeriod() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerThawPeriod(data []byte) (uint64, error) {
	out, err := snapflowEscrow.abi.Unpack("signerThawPeriod", data)
	if err != nil {
		return *new(uint64), err
	}
	out0 := *abi.ConvertType(out[0], new(uint64)).(*uint64)
	return out0, nil
}

// PackSupportsInterface is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x01ffc9a7.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function supportsInterface(bytes4 interfaceId) view returns(bool)
func (snapflowEscrow *SnapflowEscrow) PackSupportsInterface(interfaceId [4]byte) []byte {
	enc, err := snapflowEscrow.abi.Pack("supportsInterface", interfaceId)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackSupportsInterface is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x01ffc9a7.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function supportsInterface(bytes4 interfaceId) view returns(bool)
func (snapflowEscrow *SnapflowEscrow) TryPackSupportsInterface(interfaceId [4]byte) ([]byte, error) {
	return snapflowEscrow.abi.Pack("supportsInterface", interfaceId)
}

// UnpackSupportsInterface is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x01ffc9a7.
//
// Solidity: function supportsInterface(bytes4 interfaceId) view returns(bool)
func (snapflowEscrow *SnapflowEscrow) UnpackSupportsInterface(data []byte) (bool, error) {
	out, err := snapflowEscrow.abi.Unpack("supportsInterface", data)
	if err != nil {
		return *new(bool), err
	}
	out0 := *abi.ConvertType(out[0], new(bool)).(*bool)
	return out0, nil
}

// PackSweepFees is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xd113b95c.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function sweepFees() returns()
func (snapflowEscrow *SnapflowEscrow) PackSweepFees() []byte {
	enc, err := snapflowEscrow.abi.Pack("sweepFees")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackSweepFees is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xd113b95c.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function sweepFees() returns()
func (snapflowEscrow *SnapflowEscrow) TryPackSweepFees() ([]byte, error) {
	return snapflowEscrow.abi.Pack("sweepFees")
}

// PackThawSigner is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x1354f019.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function thawSigner(address signer) returns()
func (snapflowEscrow *SnapflowEscrow) PackThawSigner(signer common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("thawSigner", signer)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackThawSigner is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x1354f019.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function thawSigner(address signer) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackThawSigner(signer common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("thawSigner", signer)
}

// PackToken is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xfc0c546a.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function token() view returns(address)
func (snapflowEscrow *SnapflowEscrow) PackToken() []byte {
	enc, err := snapflowEscrow.abi.Pack("token")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackToken is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xfc0c546a.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function token() view returns(address)
func (snapflowEscrow *SnapflowEscrow) TryPackToken() ([]byte, error) {
	return snapflowEscrow.abi.Pack("token")
}

// UnpackToken is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xfc0c546a.
//
// Solidity: function token() view returns(address)
func (snapflowEscrow *SnapflowEscrow) UnpackToken(data []byte) (common.Address, error) {
	out, err := snapflowEscrow.abi.Unpack("token", data)
	if err != nil {
		return *new(common.Address), err
	}
	out0 := *abi.ConvertType(out[0], new(common.Address)).(*common.Address)
	return out0, nil
}

// PackTotalHeld is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xf43cc773.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function totalHeld() view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) PackTotalHeld() []byte {
	enc, err := snapflowEscrow.abi.Pack("totalHeld")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackTotalHeld is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xf43cc773.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function totalHeld() view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) TryPackTotalHeld() ([]byte, error) {
	return snapflowEscrow.abi.Pack("totalHeld")
}

// UnpackTotalHeld is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xf43cc773.
//
// Solidity: function totalHeld() view returns(uint256)
func (snapflowEscrow *SnapflowEscrow) UnpackTotalHeld(data []byte) (*big.Int, error) {
	out, err := snapflowEscrow.abi.Unpack("totalHeld", data)
	if err != nil {
		return new(big.Int), err
	}
	out0 := abi.ConvertType(out[0], new(big.Int)).(*big.Int)
	return out0, nil
}

// PackUnblockAccount is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x4d78fdc6.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function unblockAccount(address account) returns()
func (snapflowEscrow *SnapflowEscrow) PackUnblockAccount(account common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("unblockAccount", account)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackUnblockAccount is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x4d78fdc6.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function unblockAccount(address account) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackUnblockAccount(account common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("unblockAccount", account)
}

// PackUnfrozenTime is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x2e0f5485.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function unfrozenTime() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) PackUnfrozenTime() []byte {
	enc, err := snapflowEscrow.abi.Pack("unfrozenTime")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackUnfrozenTime is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x2e0f5485.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function unfrozenTime() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) TryPackUnfrozenTime() ([]byte, error) {
	return snapflowEscrow.abi.Pack("unfrozenTime")
}

// UnpackUnfrozenTime is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0x2e0f5485.
//
// Solidity: function unfrozenTime() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) UnpackUnfrozenTime(data []byte) (uint64, error) {
	out, err := snapflowEscrow.abi.Unpack("unfrozenTime", data)
	if err != nil {
		return *new(uint64), err
	}
	out0 := *abi.ConvertType(out[0], new(uint64)).(*uint64)
	return out0, nil
}

// PackUnpause is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x3f4ba83a.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function unpause() returns()
func (snapflowEscrow *SnapflowEscrow) PackUnpause() []byte {
	enc, err := snapflowEscrow.abi.Pack("unpause")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackUnpause is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x3f4ba83a.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function unpause() returns()
func (snapflowEscrow *SnapflowEscrow) TryPackUnpause() ([]byte, error) {
	return snapflowEscrow.abi.Pack("unpause")
}

// PackWithdrawHost is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x10f614f9.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function withdrawHost(address host) returns()
func (snapflowEscrow *SnapflowEscrow) PackWithdrawHost(host common.Address) []byte {
	enc, err := snapflowEscrow.abi.Pack("withdrawHost", host)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackWithdrawHost is the Go binding used to pack the parameters required for calling
// the contract method with ID 0x10f614f9.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function withdrawHost(address host) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackWithdrawHost(host common.Address) ([]byte, error) {
	return snapflowEscrow.abi.Pack("withdrawHost", host)
}

// PackWithdrawHostWithSig is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xcb2323db.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function withdrawHostWithSig((address,address,uint256,uint256,uint256) withdrawal, bytes signature) returns()
func (snapflowEscrow *SnapflowEscrow) PackWithdrawHostWithSig(withdrawal HostWithdrawal, signature []byte) []byte {
	enc, err := snapflowEscrow.abi.Pack("withdrawHostWithSig", withdrawal, signature)
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackWithdrawHostWithSig is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xcb2323db.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function withdrawHostWithSig((address,address,uint256,uint256,uint256) withdrawal, bytes signature) returns()
func (snapflowEscrow *SnapflowEscrow) TryPackWithdrawHostWithSig(withdrawal HostWithdrawal, signature []byte) ([]byte, error) {
	return snapflowEscrow.abi.Pack("withdrawHostWithSig", withdrawal, signature)
}

// PackWithdrawalDelay is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xa7ab6961.  This method will panic if any
// invalid/nil inputs are passed.
//
// Solidity: function withdrawalDelay() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) PackWithdrawalDelay() []byte {
	enc, err := snapflowEscrow.abi.Pack("withdrawalDelay")
	if err != nil {
		panic(err)
	}
	return enc
}

// TryPackWithdrawalDelay is the Go binding used to pack the parameters required for calling
// the contract method with ID 0xa7ab6961.  This method will return an error
// if any inputs are invalid/nil.
//
// Solidity: function withdrawalDelay() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) TryPackWithdrawalDelay() ([]byte, error) {
	return snapflowEscrow.abi.Pack("withdrawalDelay")
}

// UnpackWithdrawalDelay is the Go binding that unpacks the parameters returned
// from invoking the contract method with ID 0xa7ab6961.
//
// Solidity: function withdrawalDelay() view returns(uint64)
func (snapflowEscrow *SnapflowEscrow) UnpackWithdrawalDelay(data []byte) (uint64, error) {
	out, err := snapflowEscrow.abi.Unpack("withdrawalDelay", data)
	if err != nil {
		return *new(uint64), err
	}
	out0 := *abi.ConvertType(out[0], new(uint64)).(*uint64)
	return out0, nil
}

// SnapflowEscrowAccountBlocked represents a AccountBlocked event raised by the SnapflowEscrow contract.
type SnapflowEscrowAccountBlocked struct {
	Account   common.Address
	Reason    uint8
	BlockedAt uint64
	Until     uint64
	Raw       *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowAccountBlockedEventName = "AccountBlocked"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowAccountBlocked) ContractEventName() string {
	return SnapflowEscrowAccountBlockedEventName
}

// UnpackAccountBlockedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event AccountBlocked(address indexed account, uint8 reason, uint64 blockedAt, uint64 until)
func (snapflowEscrow *SnapflowEscrow) UnpackAccountBlockedEvent(log *types.Log) (*SnapflowEscrowAccountBlocked, error) {
	event := "AccountBlocked"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowAccountBlocked)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowAccountUnblocked represents a AccountUnblocked event raised by the SnapflowEscrow contract.
type SnapflowEscrowAccountUnblocked struct {
	Account common.Address
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowAccountUnblockedEventName = "AccountUnblocked"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowAccountUnblocked) ContractEventName() string {
	return SnapflowEscrowAccountUnblockedEventName
}

// UnpackAccountUnblockedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event AccountUnblocked(address indexed account)
func (snapflowEscrow *SnapflowEscrow) UnpackAccountUnblockedEvent(log *types.Log) (*SnapflowEscrowAccountUnblocked, error) {
	event := "AccountUnblocked"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowAccountUnblocked)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowClaimLimitsSet represents a ClaimLimitsSet event raised by the SnapflowEscrow contract.
type SnapflowEscrowClaimLimitsSet struct {
	By             common.Address
	GlobalHourly   *big.Int
	HostHourly     *big.Int
	CustomerHourly *big.Int
	Raw            *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowClaimLimitsSetEventName = "ClaimLimitsSet"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowClaimLimitsSet) ContractEventName() string {
	return SnapflowEscrowClaimLimitsSetEventName
}

// UnpackClaimLimitsSetEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event ClaimLimitsSet(address indexed by, uint128 globalHourly, uint128 hostHourly, uint128 customerHourly)
func (snapflowEscrow *SnapflowEscrow) UnpackClaimLimitsSetEvent(log *types.Log) (*SnapflowEscrowClaimLimitsSet, error) {
	event := "ClaimLimitsSet"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowClaimLimitsSet)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowClaimResult represents a ClaimResult event raised by the SnapflowEscrow contract.
type SnapflowEscrowClaimResult struct {
	ChannelId [32]byte
	Paid      *big.Int
	Reason    []byte
	Raw       *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowClaimResultEventName = "ClaimResult"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowClaimResult) ContractEventName() string {
	return SnapflowEscrowClaimResultEventName
}

// UnpackClaimResultEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event ClaimResult(bytes32 indexed channelId, uint128 paid, bytes reason)
func (snapflowEscrow *SnapflowEscrow) UnpackClaimResultEvent(log *types.Log) (*SnapflowEscrowClaimResult, error) {
	event := "ClaimResult"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowClaimResult)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowClaimed represents a Claimed event raised by the SnapflowEscrow contract.
type SnapflowEscrowClaimed struct {
	ChannelId        [32]byte
	Customer         common.Address
	Host             common.Address
	Signer           common.Address
	Paid             *big.Int
	Fee              *big.Int
	Claimed          *big.Int
	CumulativeAmount *big.Int
	Metadata         [32]byte
	Raw              *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowClaimedEventName = "Claimed"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowClaimed) ContractEventName() string {
	return SnapflowEscrowClaimedEventName
}

// UnpackClaimedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event Claimed(bytes32 indexed channelId, address indexed customer, address indexed host, address signer, uint128 paid, uint128 fee, uint128 claimed, uint128 cumulativeAmount, bytes32 metadata)
func (snapflowEscrow *SnapflowEscrow) UnpackClaimedEvent(log *types.Log) (*SnapflowEscrowClaimed, error) {
	event := "Claimed"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowClaimed)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowClaimsFreezeRearmed represents a ClaimsFreezeRearmed event raised by the SnapflowEscrow contract.
type SnapflowEscrowClaimsFreezeRearmed struct {
	Raw *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowClaimsFreezeRearmedEventName = "ClaimsFreezeRearmed"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowClaimsFreezeRearmed) ContractEventName() string {
	return SnapflowEscrowClaimsFreezeRearmedEventName
}

// UnpackClaimsFreezeRearmedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event ClaimsFreezeRearmed()
func (snapflowEscrow *SnapflowEscrow) UnpackClaimsFreezeRearmedEvent(log *types.Log) (*SnapflowEscrowClaimsFreezeRearmed, error) {
	event := "ClaimsFreezeRearmed"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowClaimsFreezeRearmed)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowClaimsFrozen represents a ClaimsFrozen event raised by the SnapflowEscrow contract.
type SnapflowEscrowClaimsFrozen struct {
	By    common.Address
	Until uint64
	Raw   *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowClaimsFrozenEventName = "ClaimsFrozen"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowClaimsFrozen) ContractEventName() string {
	return SnapflowEscrowClaimsFrozenEventName
}

// UnpackClaimsFrozenEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event ClaimsFrozen(address indexed by, uint64 until)
func (snapflowEscrow *SnapflowEscrow) UnpackClaimsFrozenEvent(log *types.Log) (*SnapflowEscrowClaimsFrozen, error) {
	event := "ClaimsFrozen"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowClaimsFrozen)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowDepositCapsSet represents a DepositCapsSet event raised by the SnapflowEscrow contract.
type SnapflowEscrowDepositCapsSet struct {
	Total      *big.Int
	PerAccount *big.Int
	Raw        *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowDepositCapsSetEventName = "DepositCapsSet"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowDepositCapsSet) ContractEventName() string {
	return SnapflowEscrowDepositCapsSetEventName
}

// UnpackDepositCapsSetEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event DepositCapsSet(uint128 total, uint128 perAccount)
func (snapflowEscrow *SnapflowEscrow) UnpackDepositCapsSetEvent(log *types.Log) (*SnapflowEscrowDepositCapsSet, error) {
	event := "DepositCapsSet"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowDepositCapsSet)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowDeposited represents a Deposited event raised by the SnapflowEscrow contract.
type SnapflowEscrowDeposited struct {
	Customer common.Address
	Payer    common.Address
	Amount   *big.Int
	Raw      *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowDepositedEventName = "Deposited"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowDeposited) ContractEventName() string {
	return SnapflowEscrowDepositedEventName
}

// UnpackDepositedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event Deposited(address indexed customer, address indexed payer, uint256 amount)
func (snapflowEscrow *SnapflowEscrow) UnpackDepositedEvent(log *types.Log) (*SnapflowEscrowDeposited, error) {
	event := "Deposited"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowDeposited)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowEIP712DomainChanged represents a EIP712DomainChanged event raised by the SnapflowEscrow contract.
type SnapflowEscrowEIP712DomainChanged struct {
	Raw *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowEIP712DomainChangedEventName = "EIP712DomainChanged"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowEIP712DomainChanged) ContractEventName() string {
	return SnapflowEscrowEIP712DomainChangedEventName
}

// UnpackEIP712DomainChangedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event EIP712DomainChanged()
func (snapflowEscrow *SnapflowEscrow) UnpackEIP712DomainChangedEvent(log *types.Log) (*SnapflowEscrowEIP712DomainChanged, error) {
	event := "EIP712DomainChanged"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowEIP712DomainChanged)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowFeeReceiverSet represents a FeeReceiverSet event raised by the SnapflowEscrow contract.
type SnapflowEscrowFeeReceiverSet struct {
	Previous common.Address
	Receiver common.Address
	Raw      *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowFeeReceiverSetEventName = "FeeReceiverSet"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowFeeReceiverSet) ContractEventName() string {
	return SnapflowEscrowFeeReceiverSetEventName
}

// UnpackFeeReceiverSetEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event FeeReceiverSet(address indexed previous, address indexed receiver)
func (snapflowEscrow *SnapflowEscrow) UnpackFeeReceiverSetEvent(log *types.Log) (*SnapflowEscrowFeeReceiverSet, error) {
	event := "FeeReceiverSet"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowFeeReceiverSet)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowFeesSwept represents a FeesSwept event raised by the SnapflowEscrow contract.
type SnapflowEscrowFeesSwept struct {
	FeeReceiver common.Address
	Amount      *big.Int
	Raw         *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowFeesSweptEventName = "FeesSwept"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowFeesSwept) ContractEventName() string {
	return SnapflowEscrowFeesSweptEventName
}

// UnpackFeesSweptEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event FeesSwept(address indexed feeReceiver, uint256 amount)
func (snapflowEscrow *SnapflowEscrow) UnpackFeesSweptEvent(log *types.Log) (*SnapflowEscrowFeesSwept, error) {
	event := "FeesSwept"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowFeesSwept)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowFrozen represents a Frozen event raised by the SnapflowEscrow contract.
type SnapflowEscrowFrozen struct {
	Account common.Address
	Amount  *big.Int
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowFrozenEventName = "Frozen"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowFrozen) ContractEventName() string {
	return SnapflowEscrowFrozenEventName
}

// UnpackFrozenEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event Frozen(address indexed account, uint256 amount)
func (snapflowEscrow *SnapflowEscrow) UnpackFrozenEvent(log *types.Log) (*SnapflowEscrowFrozen, error) {
	event := "Frozen"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowFrozen)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowFrozenReleased represents a FrozenReleased event raised by the SnapflowEscrow contract.
type SnapflowEscrowFrozenReleased struct {
	Account common.Address
	Amount  *big.Int
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowFrozenReleasedEventName = "FrozenReleased"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowFrozenReleased) ContractEventName() string {
	return SnapflowEscrowFrozenReleasedEventName
}

// UnpackFrozenReleasedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event FrozenReleased(address indexed account, uint256 amount)
func (snapflowEscrow *SnapflowEscrow) UnpackFrozenReleasedEvent(log *types.Log) (*SnapflowEscrowFrozenReleased, error) {
	event := "FrozenReleased"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowFrozenReleased)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowHostWithdrawn represents a HostWithdrawn event raised by the SnapflowEscrow contract.
type SnapflowEscrowHostWithdrawn struct {
	Host     common.Address
	Payout   common.Address
	Amount   *big.Int
	RelayFee *big.Int
	Raw      *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowHostWithdrawnEventName = "HostWithdrawn"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowHostWithdrawn) ContractEventName() string {
	return SnapflowEscrowHostWithdrawnEventName
}

// UnpackHostWithdrawnEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event HostWithdrawn(address indexed host, address indexed payout, uint256 amount, uint256 relayFee)
func (snapflowEscrow *SnapflowEscrow) UnpackHostWithdrawnEvent(log *types.Log) (*SnapflowEscrowHostWithdrawn, error) {
	event := "HostWithdrawn"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowHostWithdrawn)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowPaused represents a Paused event raised by the SnapflowEscrow contract.
type SnapflowEscrowPaused struct {
	Account common.Address
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowPausedEventName = "Paused"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowPaused) ContractEventName() string {
	return SnapflowEscrowPausedEventName
}

// UnpackPausedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event Paused(address account)
func (snapflowEscrow *SnapflowEscrow) UnpackPausedEvent(log *types.Log) (*SnapflowEscrowPaused, error) {
	event := "Paused"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowPaused)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowPayoutAddressSet represents a PayoutAddressSet event raised by the SnapflowEscrow contract.
type SnapflowEscrowPayoutAddressSet struct {
	Host   common.Address
	Payout common.Address
	Raw    *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowPayoutAddressSetEventName = "PayoutAddressSet"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowPayoutAddressSet) ContractEventName() string {
	return SnapflowEscrowPayoutAddressSetEventName
}

// UnpackPayoutAddressSetEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event PayoutAddressSet(address indexed host, address indexed payout)
func (snapflowEscrow *SnapflowEscrow) UnpackPayoutAddressSetEvent(log *types.Log) (*SnapflowEscrowPayoutAddressSet, error) {
	event := "PayoutAddressSet"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowPayoutAddressSet)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowPayoutChangeCancelled represents a PayoutChangeCancelled event raised by the SnapflowEscrow contract.
type SnapflowEscrowPayoutChangeCancelled struct {
	Host    common.Address
	Pending common.Address
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowPayoutChangeCancelledEventName = "PayoutChangeCancelled"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowPayoutChangeCancelled) ContractEventName() string {
	return SnapflowEscrowPayoutChangeCancelledEventName
}

// UnpackPayoutChangeCancelledEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event PayoutChangeCancelled(address indexed host, address pending)
func (snapflowEscrow *SnapflowEscrow) UnpackPayoutChangeCancelledEvent(log *types.Log) (*SnapflowEscrowPayoutChangeCancelled, error) {
	event := "PayoutChangeCancelled"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowPayoutChangeCancelled)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowPayoutChangeScheduled represents a PayoutChangeScheduled event raised by the SnapflowEscrow contract.
type SnapflowEscrowPayoutChangeScheduled struct {
	Host        common.Address
	Current     common.Address
	Pending     common.Address
	EffectiveAt uint64
	Raw         *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowPayoutChangeScheduledEventName = "PayoutChangeScheduled"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowPayoutChangeScheduled) ContractEventName() string {
	return SnapflowEscrowPayoutChangeScheduledEventName
}

// UnpackPayoutChangeScheduledEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event PayoutChangeScheduled(address indexed host, address current, address pending, uint64 effectiveAt)
func (snapflowEscrow *SnapflowEscrow) UnpackPayoutChangeScheduledEvent(log *types.Log) (*SnapflowEscrowPayoutChangeScheduled, error) {
	event := "PayoutChangeScheduled"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowPayoutChangeScheduled)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowRelayFeePaid represents a RelayFeePaid event raised by the SnapflowEscrow contract.
type SnapflowEscrowRelayFeePaid struct {
	Relayer common.Address
	Payer   common.Address
	Amount  *big.Int
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowRelayFeePaidEventName = "RelayFeePaid"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowRelayFeePaid) ContractEventName() string {
	return SnapflowEscrowRelayFeePaidEventName
}

// UnpackRelayFeePaidEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event RelayFeePaid(address indexed relayer, address indexed payer, uint256 amount)
func (snapflowEscrow *SnapflowEscrow) UnpackRelayFeePaidEvent(log *types.Log) (*SnapflowEscrowRelayFeePaid, error) {
	event := "RelayFeePaid"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowRelayFeePaid)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowRoleAdminChanged represents a RoleAdminChanged event raised by the SnapflowEscrow contract.
type SnapflowEscrowRoleAdminChanged struct {
	Role              [32]byte
	PreviousAdminRole [32]byte
	NewAdminRole      [32]byte
	Raw               *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowRoleAdminChangedEventName = "RoleAdminChanged"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowRoleAdminChanged) ContractEventName() string {
	return SnapflowEscrowRoleAdminChangedEventName
}

// UnpackRoleAdminChangedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event RoleAdminChanged(bytes32 indexed role, bytes32 indexed previousAdminRole, bytes32 indexed newAdminRole)
func (snapflowEscrow *SnapflowEscrow) UnpackRoleAdminChangedEvent(log *types.Log) (*SnapflowEscrowRoleAdminChanged, error) {
	event := "RoleAdminChanged"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowRoleAdminChanged)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowRoleGranted represents a RoleGranted event raised by the SnapflowEscrow contract.
type SnapflowEscrowRoleGranted struct {
	Role    [32]byte
	Account common.Address
	Sender  common.Address
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowRoleGrantedEventName = "RoleGranted"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowRoleGranted) ContractEventName() string {
	return SnapflowEscrowRoleGrantedEventName
}

// UnpackRoleGrantedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event RoleGranted(bytes32 indexed role, address indexed account, address indexed sender)
func (snapflowEscrow *SnapflowEscrow) UnpackRoleGrantedEvent(log *types.Log) (*SnapflowEscrowRoleGranted, error) {
	event := "RoleGranted"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowRoleGranted)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowRoleRevoked represents a RoleRevoked event raised by the SnapflowEscrow contract.
type SnapflowEscrowRoleRevoked struct {
	Role    [32]byte
	Account common.Address
	Sender  common.Address
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowRoleRevokedEventName = "RoleRevoked"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowRoleRevoked) ContractEventName() string {
	return SnapflowEscrowRoleRevokedEventName
}

// UnpackRoleRevokedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event RoleRevoked(bytes32 indexed role, address indexed account, address indexed sender)
func (snapflowEscrow *SnapflowEscrow) UnpackRoleRevokedEvent(log *types.Log) (*SnapflowEscrowRoleRevoked, error) {
	event := "RoleRevoked"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowRoleRevoked)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowSignerAuthorized represents a SignerAuthorized event raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerAuthorized struct {
	Customer  common.Address
	Signer    common.Address
	HourlyCap *big.Int
	SpendCap  *big.Int
	Expiry    uint64
	Host      common.Address
	Raw       *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowSignerAuthorizedEventName = "SignerAuthorized"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowSignerAuthorized) ContractEventName() string {
	return SnapflowEscrowSignerAuthorizedEventName
}

// UnpackSignerAuthorizedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event SignerAuthorized(address indexed customer, address indexed signer, uint96 hourlyCap, uint128 spendCap, uint64 expiry, address host)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerAuthorizedEvent(log *types.Log) (*SnapflowEscrowSignerAuthorized, error) {
	event := "SignerAuthorized"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowSignerAuthorized)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowSignerLimitLowerScheduled represents a SignerLimitLowerScheduled event raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerLimitLowerScheduled struct {
	Customer    common.Address
	Signer      common.Address
	HourlyCap   *big.Int
	EffectiveAt uint64
	Raw         *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowSignerLimitLowerScheduledEventName = "SignerLimitLowerScheduled"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowSignerLimitLowerScheduled) ContractEventName() string {
	return SnapflowEscrowSignerLimitLowerScheduledEventName
}

// UnpackSignerLimitLowerScheduledEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event SignerLimitLowerScheduled(address indexed customer, address indexed signer, uint96 hourlyCap, uint64 effectiveAt)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerLimitLowerScheduledEvent(log *types.Log) (*SnapflowEscrowSignerLimitLowerScheduled, error) {
	event := "SignerLimitLowerScheduled"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowSignerLimitLowerScheduled)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowSignerLimitRaised represents a SignerLimitRaised event raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerLimitRaised struct {
	Customer  common.Address
	Signer    common.Address
	HourlyCap *big.Int
	SpendCap  *big.Int
	Expiry    uint64
	Raw       *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowSignerLimitRaisedEventName = "SignerLimitRaised"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowSignerLimitRaised) ContractEventName() string {
	return SnapflowEscrowSignerLimitRaisedEventName
}

// UnpackSignerLimitRaisedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event SignerLimitRaised(address indexed customer, address indexed signer, uint96 hourlyCap, uint128 spendCap, uint64 expiry)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerLimitRaisedEvent(log *types.Log) (*SnapflowEscrowSignerLimitRaised, error) {
	event := "SignerLimitRaised"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowSignerLimitRaised)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowSignerRevoked represents a SignerRevoked event raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerRevoked struct {
	Customer common.Address
	Signer   common.Address
	Raw      *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowSignerRevokedEventName = "SignerRevoked"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowSignerRevoked) ContractEventName() string {
	return SnapflowEscrowSignerRevokedEventName
}

// UnpackSignerRevokedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event SignerRevoked(address indexed customer, address indexed signer)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerRevokedEvent(log *types.Log) (*SnapflowEscrowSignerRevoked, error) {
	event := "SignerRevoked"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowSignerRevoked)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowSignerThawed represents a SignerThawed event raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerThawed struct {
	Customer common.Address
	Signer   common.Address
	ThawEnd  uint64
	Raw      *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowSignerThawedEventName = "SignerThawed"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowSignerThawed) ContractEventName() string {
	return SnapflowEscrowSignerThawedEventName
}

// UnpackSignerThawedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event SignerThawed(address indexed customer, address indexed signer, uint64 thawEnd)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerThawedEvent(log *types.Log) (*SnapflowEscrowSignerThawed, error) {
	event := "SignerThawed"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowSignerThawed)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowSurplusRecovered represents a SurplusRecovered event raised by the SnapflowEscrow contract.
type SnapflowEscrowSurplusRecovered struct {
	To     common.Address
	Amount *big.Int
	Raw    *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowSurplusRecoveredEventName = "SurplusRecovered"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowSurplusRecovered) ContractEventName() string {
	return SnapflowEscrowSurplusRecoveredEventName
}

// UnpackSurplusRecoveredEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event SurplusRecovered(address indexed to, uint256 amount)
func (snapflowEscrow *SnapflowEscrow) UnpackSurplusRecoveredEvent(log *types.Log) (*SnapflowEscrowSurplusRecovered, error) {
	event := "SurplusRecovered"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowSurplusRecovered)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowUnpaused represents a Unpaused event raised by the SnapflowEscrow contract.
type SnapflowEscrowUnpaused struct {
	Account common.Address
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowUnpausedEventName = "Unpaused"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowUnpaused) ContractEventName() string {
	return SnapflowEscrowUnpausedEventName
}

// UnpackUnpausedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event Unpaused(address account)
func (snapflowEscrow *SnapflowEscrow) UnpackUnpausedEvent(log *types.Log) (*SnapflowEscrowUnpaused, error) {
	event := "Unpaused"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowUnpaused)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowWithdrawalCancelled represents a WithdrawalCancelled event raised by the SnapflowEscrow contract.
type SnapflowEscrowWithdrawalCancelled struct {
	Account common.Address
	Amount  *big.Int
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowWithdrawalCancelledEventName = "WithdrawalCancelled"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowWithdrawalCancelled) ContractEventName() string {
	return SnapflowEscrowWithdrawalCancelledEventName
}

// UnpackWithdrawalCancelledEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event WithdrawalCancelled(address indexed account, uint128 amount)
func (snapflowEscrow *SnapflowEscrow) UnpackWithdrawalCancelledEvent(log *types.Log) (*SnapflowEscrowWithdrawalCancelled, error) {
	event := "WithdrawalCancelled"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowWithdrawalCancelled)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowWithdrawalRequested represents a WithdrawalRequested event raised by the SnapflowEscrow contract.
type SnapflowEscrowWithdrawalRequested struct {
	Account  common.Address
	Amount   *big.Int
	Pending  *big.Int
	UnlockAt uint64
	Raw      *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowWithdrawalRequestedEventName = "WithdrawalRequested"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowWithdrawalRequested) ContractEventName() string {
	return SnapflowEscrowWithdrawalRequestedEventName
}

// UnpackWithdrawalRequestedEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event WithdrawalRequested(address indexed account, uint256 amount, uint128 pending, uint64 unlockAt)
func (snapflowEscrow *SnapflowEscrow) UnpackWithdrawalRequestedEvent(log *types.Log) (*SnapflowEscrowWithdrawalRequested, error) {
	event := "WithdrawalRequested"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowWithdrawalRequested)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// SnapflowEscrowWithdrawn represents a Withdrawn event raised by the SnapflowEscrow contract.
type SnapflowEscrowWithdrawn struct {
	Account common.Address
	Amount  *big.Int
	Raw     *types.Log // Blockchain specific contextual infos
}

const SnapflowEscrowWithdrawnEventName = "Withdrawn"

// ContractEventName returns the user-defined event name.
func (SnapflowEscrowWithdrawn) ContractEventName() string {
	return SnapflowEscrowWithdrawnEventName
}

// UnpackWithdrawnEvent is the Go binding that unpacks the event data emitted
// by contract.
//
// Solidity: event Withdrawn(address indexed account, uint256 amount)
func (snapflowEscrow *SnapflowEscrow) UnpackWithdrawnEvent(log *types.Log) (*SnapflowEscrowWithdrawn, error) {
	event := "Withdrawn"
	if len(log.Topics) == 0 {
		return nil, bind.ErrNoEventSignature
	}
	if log.Topics[0] != snapflowEscrow.abi.Events[event].ID {
		return nil, bind.ErrEventSignatureMismatch
	}
	out := new(SnapflowEscrowWithdrawn)
	if len(log.Data) > 0 {
		if err := snapflowEscrow.abi.UnpackIntoInterface(out, event, log.Data); err != nil {
			return nil, err
		}
	}
	var indexed abi.Arguments
	for _, arg := range snapflowEscrow.abi.Events[event].Inputs {
		if arg.Indexed {
			indexed = append(indexed, arg)
		}
	}
	if err := abi.ParseTopics(out, indexed, log.Topics[1:]); err != nil {
		return nil, err
	}
	out.Raw = log
	return out, nil
}

// UnpackError attempts to decode the provided error data using user-defined
// error definitions.
func (snapflowEscrow *SnapflowEscrow) UnpackError(raw []byte) (any, error) {
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["AccessControlBadConfirmation"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackAccessControlBadConfirmationError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["AccessControlUnauthorizedAccount"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackAccessControlUnauthorizedAccountError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["AccountDepositCapExceeded"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackAccountDepositCapExceededError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["AccountNotBlocked"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackAccountNotBlockedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["AdminRoleLocked"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackAdminRoleLockedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["BatchTooLarge"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackBatchTooLargeError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["BlockDurationOutOfRange"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackBlockDurationOutOfRangeError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["Blocked"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackBlockedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["ClaimItemOutOfGas"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackClaimItemOutOfGasError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["ClaimWindowOutOfRange"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackClaimWindowOutOfRangeError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["ClaimsAreFrozen"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackClaimsAreFrozenError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["ClaimsFreezeArmed"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackClaimsFreezeArmedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["ClaimsFreezeCoolingDown"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackClaimsFreezeCoolingDownError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["ClaimsFreezeTooLong"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackClaimsFreezeTooLongError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["ClaimsFreezeUnavailable"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackClaimsFreezeUnavailableError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["CustomerBlockedForVoucher"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackCustomerBlockedForVoucherError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["CustomerClaimLimitReached"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackCustomerClaimLimitReachedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["EmptyBatch"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackEmptyBatchError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["EnforcedPause"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackEnforcedPauseError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["EscrowInsolvent"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackEscrowInsolventError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["ExpectedPause"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackExpectedPauseError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["GlobalClaimLimitReached"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackGlobalClaimLimitReachedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["HostClaimLimitReached"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackHostClaimLimitReachedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["HostWithdrawalSignatureExpired"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackHostWithdrawalSignatureExpiredError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InsufficientBalance"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInsufficientBalanceError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InsufficientBatchGas"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInsufficientBatchGasError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InsufficientFreeBalance"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInsufficientFreeBalanceError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidClaimLimits"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidClaimLimitsError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidDepositCaps"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidDepositCapsError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidFeeReceiver"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidFeeReceiverError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidHostWithdrawalNonce"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidHostWithdrawalNonceError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidHostWithdrawalSignature"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidHostWithdrawalSignatureError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidPayout"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidPayoutError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidPayoutSignature"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidPayoutSignatureError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidPlatformMarkup"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidPlatformMarkupError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidRoles"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidRolesError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidShortString"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidShortStringError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidSignature"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidSignatureError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidSigner"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidSignerError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidSignerProof"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidSignerProofError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidSignerScope"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidSignerScopeError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["InvalidVoucherTerms"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackInvalidVoucherTermsError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["NoPayoutChangePending"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackNoPayoutChangePendingError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["NoSurplus"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackNoSurplusError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["NoWithdrawalPending"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackNoWithdrawalPendingError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["NotAuthorized"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackNotAuthorizedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["NothingToClaim"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackNothingToClaimError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["NothingToWithdraw"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackNothingToWithdrawError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["PayoutChangeDelayOutOfRange"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackPayoutChangeDelayOutOfRangeError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["PayoutNotSet"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackPayoutNotSetError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["PayoutSignatureExpired"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackPayoutSignatureExpiredError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["PayoutUnchanged"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackPayoutUnchangedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["ReentrancyGuardReentrantCall"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackReentrancyGuardReentrantCallError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["RelayFeeTooHigh"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackRelayFeeTooHighError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["RelayerMismatch"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackRelayerMismatchError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["SafeCastOverflowedUintDowncast"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackSafeCastOverflowedUintDowncastError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["SafeERC20FailedOperation"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackSafeERC20FailedOperationError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["SignerAlreadyBound"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackSignerAlreadyBoundError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["SignerAlreadyThawing"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackSignerAlreadyThawingError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["SignerCapReached"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackSignerCapReachedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["SignerExpired"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackSignerExpiredError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["SignerHostMismatch"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackSignerHostMismatchError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["SignerNotAuthorized"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackSignerNotAuthorizedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["SignerNotThawing"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackSignerNotThawingError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["SignerProofExpired"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackSignerProofExpiredError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["SignerSpendCapReached"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackSignerSpendCapReachedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["SignerStillThawing"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackSignerStillThawingError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["SignerThawPeriodOutOfRange"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackSignerThawPeriodOutOfRangeError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["StringTooLong"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackStringTooLongError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["TotalDepositCapExceeded"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackTotalDepositCapExceededError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["VoucherFromFuture"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackVoucherFromFutureError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["WithdrawalDelayOutOfRange"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackWithdrawalDelayOutOfRangeError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["WithdrawalLocked"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackWithdrawalLockedError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["ZeroAddress"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackZeroAddressError(raw[4:])
	}
	if bytes.Equal(raw[:4], snapflowEscrow.abi.Errors["ZeroAmount"].ID.Bytes()[:4]) {
		return snapflowEscrow.UnpackZeroAmountError(raw[4:])
	}
	return nil, errors.New("Unknown error")
}

// SnapflowEscrowAccessControlBadConfirmation represents a AccessControlBadConfirmation error raised by the SnapflowEscrow contract.
type SnapflowEscrowAccessControlBadConfirmation struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error AccessControlBadConfirmation()
func SnapflowEscrowAccessControlBadConfirmationErrorID() common.Hash {
	return common.HexToHash("0x6697b23232a647058342c0724fe7c415cab25915b54e5dbc03f233173d37b41c")
}

// UnpackAccessControlBadConfirmationError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error AccessControlBadConfirmation()
func (snapflowEscrow *SnapflowEscrow) UnpackAccessControlBadConfirmationError(raw []byte) (*SnapflowEscrowAccessControlBadConfirmation, error) {
	out := new(SnapflowEscrowAccessControlBadConfirmation)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "AccessControlBadConfirmation", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowAccessControlUnauthorizedAccount represents a AccessControlUnauthorizedAccount error raised by the SnapflowEscrow contract.
type SnapflowEscrowAccessControlUnauthorizedAccount struct {
	Account    common.Address
	NeededRole [32]byte
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error AccessControlUnauthorizedAccount(address account, bytes32 neededRole)
func SnapflowEscrowAccessControlUnauthorizedAccountErrorID() common.Hash {
	return common.HexToHash("0xe2517d3fbfae6f8515ef5ff1ccedc3933ab0cbbda0b492c06eb54ad10ef03b3e")
}

// UnpackAccessControlUnauthorizedAccountError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error AccessControlUnauthorizedAccount(address account, bytes32 neededRole)
func (snapflowEscrow *SnapflowEscrow) UnpackAccessControlUnauthorizedAccountError(raw []byte) (*SnapflowEscrowAccessControlUnauthorizedAccount, error) {
	out := new(SnapflowEscrowAccessControlUnauthorizedAccount)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "AccessControlUnauthorizedAccount", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowAccountDepositCapExceeded represents a AccountDepositCapExceeded error raised by the SnapflowEscrow contract.
type SnapflowEscrowAccountDepositCapExceeded struct {
	Account common.Address
	Amount  *big.Int
	Room    *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error AccountDepositCapExceeded(address account, uint256 amount, uint256 room)
func SnapflowEscrowAccountDepositCapExceededErrorID() common.Hash {
	return common.HexToHash("0x033acb34d6bbfba851cc241e411d2a8fb1cb5410c89d6f0c194592565d2a7a71")
}

// UnpackAccountDepositCapExceededError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error AccountDepositCapExceeded(address account, uint256 amount, uint256 room)
func (snapflowEscrow *SnapflowEscrow) UnpackAccountDepositCapExceededError(raw []byte) (*SnapflowEscrowAccountDepositCapExceeded, error) {
	out := new(SnapflowEscrowAccountDepositCapExceeded)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "AccountDepositCapExceeded", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowAccountNotBlocked represents a AccountNotBlocked error raised by the SnapflowEscrow contract.
type SnapflowEscrowAccountNotBlocked struct {
	Account common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error AccountNotBlocked(address account)
func SnapflowEscrowAccountNotBlockedErrorID() common.Hash {
	return common.HexToHash("0x64a5cb4618519a0f6f8f9756b90b9c7e8b719bb3c89d075ab457079baf961702")
}

// UnpackAccountNotBlockedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error AccountNotBlocked(address account)
func (snapflowEscrow *SnapflowEscrow) UnpackAccountNotBlockedError(raw []byte) (*SnapflowEscrowAccountNotBlocked, error) {
	out := new(SnapflowEscrowAccountNotBlocked)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "AccountNotBlocked", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowAdminRoleLocked represents a AdminRoleLocked error raised by the SnapflowEscrow contract.
type SnapflowEscrowAdminRoleLocked struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error AdminRoleLocked()
func SnapflowEscrowAdminRoleLockedErrorID() common.Hash {
	return common.HexToHash("0xa8879b98d1cb82a332ca41abd4dbf0142d6b7ba4f2babcd28778fa53d70c7f53")
}

// UnpackAdminRoleLockedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error AdminRoleLocked()
func (snapflowEscrow *SnapflowEscrow) UnpackAdminRoleLockedError(raw []byte) (*SnapflowEscrowAdminRoleLocked, error) {
	out := new(SnapflowEscrowAdminRoleLocked)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "AdminRoleLocked", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowBatchTooLarge represents a BatchTooLarge error raised by the SnapflowEscrow contract.
type SnapflowEscrowBatchTooLarge struct {
	Size    *big.Int
	MaxSize *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error BatchTooLarge(uint256 size, uint256 maxSize)
func SnapflowEscrowBatchTooLargeErrorID() common.Hash {
	return common.HexToHash("0xbb1cb70bcc2ddbaabd8d251943ebb6b48ae10b9f78ce35a6f00b43eac7ae64f1")
}

// UnpackBatchTooLargeError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error BatchTooLarge(uint256 size, uint256 maxSize)
func (snapflowEscrow *SnapflowEscrow) UnpackBatchTooLargeError(raw []byte) (*SnapflowEscrowBatchTooLarge, error) {
	out := new(SnapflowEscrowBatchTooLarge)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "BatchTooLarge", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowBlockDurationOutOfRange represents a BlockDurationOutOfRange error raised by the SnapflowEscrow contract.
type SnapflowEscrowBlockDurationOutOfRange struct {
	Duration    uint64
	MaxDuration uint64
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error BlockDurationOutOfRange(uint64 duration, uint64 maxDuration)
func SnapflowEscrowBlockDurationOutOfRangeErrorID() common.Hash {
	return common.HexToHash("0x23121bc5d7d40b99aa22c0b22bdc44d753b0168691c777b7b4df7bba77845072")
}

// UnpackBlockDurationOutOfRangeError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error BlockDurationOutOfRange(uint64 duration, uint64 maxDuration)
func (snapflowEscrow *SnapflowEscrow) UnpackBlockDurationOutOfRangeError(raw []byte) (*SnapflowEscrowBlockDurationOutOfRange, error) {
	out := new(SnapflowEscrowBlockDurationOutOfRange)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "BlockDurationOutOfRange", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowBlocked represents a Blocked error raised by the SnapflowEscrow contract.
type SnapflowEscrowBlocked struct {
	Account common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error Blocked(address account)
func SnapflowEscrowBlockedErrorID() common.Hash {
	return common.HexToHash("0x75e91ce73c1d3352d8dd3610443539cd33dfe13b1de8f8caae54ec26dd0dc9cb")
}

// UnpackBlockedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error Blocked(address account)
func (snapflowEscrow *SnapflowEscrow) UnpackBlockedError(raw []byte) (*SnapflowEscrowBlocked, error) {
	out := new(SnapflowEscrowBlocked)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "Blocked", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowClaimItemOutOfGas represents a ClaimItemOutOfGas error raised by the SnapflowEscrow contract.
type SnapflowEscrowClaimItemOutOfGas struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ClaimItemOutOfGas()
func SnapflowEscrowClaimItemOutOfGasErrorID() common.Hash {
	return common.HexToHash("0x29161b5931c511f866a3e3254393a042fa9b72d29ad96d79eeafb808aaa85e67")
}

// UnpackClaimItemOutOfGasError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ClaimItemOutOfGas()
func (snapflowEscrow *SnapflowEscrow) UnpackClaimItemOutOfGasError(raw []byte) (*SnapflowEscrowClaimItemOutOfGas, error) {
	out := new(SnapflowEscrowClaimItemOutOfGas)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "ClaimItemOutOfGas", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowClaimWindowOutOfRange represents a ClaimWindowOutOfRange error raised by the SnapflowEscrow contract.
type SnapflowEscrowClaimWindowOutOfRange struct {
	Window uint64
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ClaimWindowOutOfRange(uint64 window)
func SnapflowEscrowClaimWindowOutOfRangeErrorID() common.Hash {
	return common.HexToHash("0x6210d3ffb4f36bb4588319345dd4ba74b22d77cb44d9dbd21c205a9f75231223")
}

// UnpackClaimWindowOutOfRangeError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ClaimWindowOutOfRange(uint64 window)
func (snapflowEscrow *SnapflowEscrow) UnpackClaimWindowOutOfRangeError(raw []byte) (*SnapflowEscrowClaimWindowOutOfRange, error) {
	out := new(SnapflowEscrowClaimWindowOutOfRange)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "ClaimWindowOutOfRange", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowClaimsAreFrozen represents a ClaimsAreFrozen error raised by the SnapflowEscrow contract.
type SnapflowEscrowClaimsAreFrozen struct {
	Until uint64
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ClaimsAreFrozen(uint64 until)
func SnapflowEscrowClaimsAreFrozenErrorID() common.Hash {
	return common.HexToHash("0x9d56481efa1b71763bae0f55dea9eada2142933e01f92c105ac975604b8b8e26")
}

// UnpackClaimsAreFrozenError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ClaimsAreFrozen(uint64 until)
func (snapflowEscrow *SnapflowEscrow) UnpackClaimsAreFrozenError(raw []byte) (*SnapflowEscrowClaimsAreFrozen, error) {
	out := new(SnapflowEscrowClaimsAreFrozen)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "ClaimsAreFrozen", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowClaimsFreezeArmed represents a ClaimsFreezeArmed error raised by the SnapflowEscrow contract.
type SnapflowEscrowClaimsFreezeArmed struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ClaimsFreezeArmed()
func SnapflowEscrowClaimsFreezeArmedErrorID() common.Hash {
	return common.HexToHash("0x10874b2ea50bdef8c693f99cb0a02fff1e3cad83292f2ad8d50293a91b629ca1")
}

// UnpackClaimsFreezeArmedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ClaimsFreezeArmed()
func (snapflowEscrow *SnapflowEscrow) UnpackClaimsFreezeArmedError(raw []byte) (*SnapflowEscrowClaimsFreezeArmed, error) {
	out := new(SnapflowEscrowClaimsFreezeArmed)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "ClaimsFreezeArmed", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowClaimsFreezeCoolingDown represents a ClaimsFreezeCoolingDown error raised by the SnapflowEscrow contract.
type SnapflowEscrowClaimsFreezeCoolingDown struct {
	RearmAt uint64
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ClaimsFreezeCoolingDown(uint64 rearmAt)
func SnapflowEscrowClaimsFreezeCoolingDownErrorID() common.Hash {
	return common.HexToHash("0xa85d6da520f4f754acde1d06edd7b96b6ae3e492a886435dc00dacf88e1182bb")
}

// UnpackClaimsFreezeCoolingDownError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ClaimsFreezeCoolingDown(uint64 rearmAt)
func (snapflowEscrow *SnapflowEscrow) UnpackClaimsFreezeCoolingDownError(raw []byte) (*SnapflowEscrowClaimsFreezeCoolingDown, error) {
	out := new(SnapflowEscrowClaimsFreezeCoolingDown)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "ClaimsFreezeCoolingDown", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowClaimsFreezeTooLong represents a ClaimsFreezeTooLong error raised by the SnapflowEscrow contract.
type SnapflowEscrowClaimsFreezeTooLong struct {
	Duration    uint64
	MaxDuration uint64
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ClaimsFreezeTooLong(uint64 duration, uint64 maxDuration)
func SnapflowEscrowClaimsFreezeTooLongErrorID() common.Hash {
	return common.HexToHash("0xc2137dfccbb2359bcefabe3429a3aad769a0b5ca1f44a05b6de8d7b9cff4b27b")
}

// UnpackClaimsFreezeTooLongError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ClaimsFreezeTooLong(uint64 duration, uint64 maxDuration)
func (snapflowEscrow *SnapflowEscrow) UnpackClaimsFreezeTooLongError(raw []byte) (*SnapflowEscrowClaimsFreezeTooLong, error) {
	out := new(SnapflowEscrowClaimsFreezeTooLong)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "ClaimsFreezeTooLong", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowClaimsFreezeUnavailable represents a ClaimsFreezeUnavailable error raised by the SnapflowEscrow contract.
type SnapflowEscrowClaimsFreezeUnavailable struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ClaimsFreezeUnavailable()
func SnapflowEscrowClaimsFreezeUnavailableErrorID() common.Hash {
	return common.HexToHash("0x808ad73f840beb74844857cb1b77987817fe7437cdd8194eb102b5ea4d34430f")
}

// UnpackClaimsFreezeUnavailableError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ClaimsFreezeUnavailable()
func (snapflowEscrow *SnapflowEscrow) UnpackClaimsFreezeUnavailableError(raw []byte) (*SnapflowEscrowClaimsFreezeUnavailable, error) {
	out := new(SnapflowEscrowClaimsFreezeUnavailable)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "ClaimsFreezeUnavailable", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowCustomerBlockedForVoucher represents a CustomerBlockedForVoucher error raised by the SnapflowEscrow contract.
type SnapflowEscrowCustomerBlockedForVoucher struct {
	Customer  common.Address
	BlockedAt uint64
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error CustomerBlockedForVoucher(address customer, uint64 blockedAt)
func SnapflowEscrowCustomerBlockedForVoucherErrorID() common.Hash {
	return common.HexToHash("0x882a3c85ac2ad19d148a3bfc8064a222eb08f0bcd796aa4ff2eca5b3108fd77d")
}

// UnpackCustomerBlockedForVoucherError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error CustomerBlockedForVoucher(address customer, uint64 blockedAt)
func (snapflowEscrow *SnapflowEscrow) UnpackCustomerBlockedForVoucherError(raw []byte) (*SnapflowEscrowCustomerBlockedForVoucher, error) {
	out := new(SnapflowEscrowCustomerBlockedForVoucher)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "CustomerBlockedForVoucher", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowCustomerClaimLimitReached represents a CustomerClaimLimitReached error raised by the SnapflowEscrow contract.
type SnapflowEscrowCustomerClaimLimitReached struct {
	Customer common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error CustomerClaimLimitReached(address customer)
func SnapflowEscrowCustomerClaimLimitReachedErrorID() common.Hash {
	return common.HexToHash("0x19b5b464238c2d64ed22d0bb07fed9d555aeb83704d78450d0294d80f3af0d2f")
}

// UnpackCustomerClaimLimitReachedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error CustomerClaimLimitReached(address customer)
func (snapflowEscrow *SnapflowEscrow) UnpackCustomerClaimLimitReachedError(raw []byte) (*SnapflowEscrowCustomerClaimLimitReached, error) {
	out := new(SnapflowEscrowCustomerClaimLimitReached)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "CustomerClaimLimitReached", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowEmptyBatch represents a EmptyBatch error raised by the SnapflowEscrow contract.
type SnapflowEscrowEmptyBatch struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error EmptyBatch()
func SnapflowEscrowEmptyBatchErrorID() common.Hash {
	return common.HexToHash("0xc2e5347df6cf8d1bf68f8a9651642312bd381b900d857d97cd665976180d6ae0")
}

// UnpackEmptyBatchError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error EmptyBatch()
func (snapflowEscrow *SnapflowEscrow) UnpackEmptyBatchError(raw []byte) (*SnapflowEscrowEmptyBatch, error) {
	out := new(SnapflowEscrowEmptyBatch)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "EmptyBatch", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowEnforcedPause represents a EnforcedPause error raised by the SnapflowEscrow contract.
type SnapflowEscrowEnforcedPause struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error EnforcedPause()
func SnapflowEscrowEnforcedPauseErrorID() common.Hash {
	return common.HexToHash("0xd93c0665d6c96d04a8f174024fc4ddd66c250604aff22bbec808de86dd3637e3")
}

// UnpackEnforcedPauseError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error EnforcedPause()
func (snapflowEscrow *SnapflowEscrow) UnpackEnforcedPauseError(raw []byte) (*SnapflowEscrowEnforcedPause, error) {
	out := new(SnapflowEscrowEnforcedPause)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "EnforcedPause", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowEscrowInsolvent represents a EscrowInsolvent error raised by the SnapflowEscrow contract.
type SnapflowEscrowEscrowInsolvent struct {
	Balance *big.Int
	Held    *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error EscrowInsolvent(uint256 balance, uint256 held)
func SnapflowEscrowEscrowInsolventErrorID() common.Hash {
	return common.HexToHash("0xd36a94cf40848b92ad2b847435f6140d0302f7d480079d8f455ebe90dbc71927")
}

// UnpackEscrowInsolventError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error EscrowInsolvent(uint256 balance, uint256 held)
func (snapflowEscrow *SnapflowEscrow) UnpackEscrowInsolventError(raw []byte) (*SnapflowEscrowEscrowInsolvent, error) {
	out := new(SnapflowEscrowEscrowInsolvent)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "EscrowInsolvent", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowExpectedPause represents a ExpectedPause error raised by the SnapflowEscrow contract.
type SnapflowEscrowExpectedPause struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ExpectedPause()
func SnapflowEscrowExpectedPauseErrorID() common.Hash {
	return common.HexToHash("0x8dfc202bcfe9a735b559bee70674422512bc5c30f687046ae8778315fb81da44")
}

// UnpackExpectedPauseError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ExpectedPause()
func (snapflowEscrow *SnapflowEscrow) UnpackExpectedPauseError(raw []byte) (*SnapflowEscrowExpectedPause, error) {
	out := new(SnapflowEscrowExpectedPause)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "ExpectedPause", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowGlobalClaimLimitReached represents a GlobalClaimLimitReached error raised by the SnapflowEscrow contract.
type SnapflowEscrowGlobalClaimLimitReached struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error GlobalClaimLimitReached()
func SnapflowEscrowGlobalClaimLimitReachedErrorID() common.Hash {
	return common.HexToHash("0x35bbc0bf34b4246c6ec55a3b7333d4c92b9e3969331964d9dee1b62be302b980")
}

// UnpackGlobalClaimLimitReachedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error GlobalClaimLimitReached()
func (snapflowEscrow *SnapflowEscrow) UnpackGlobalClaimLimitReachedError(raw []byte) (*SnapflowEscrowGlobalClaimLimitReached, error) {
	out := new(SnapflowEscrowGlobalClaimLimitReached)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "GlobalClaimLimitReached", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowHostClaimLimitReached represents a HostClaimLimitReached error raised by the SnapflowEscrow contract.
type SnapflowEscrowHostClaimLimitReached struct {
	Host common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error HostClaimLimitReached(address host)
func SnapflowEscrowHostClaimLimitReachedErrorID() common.Hash {
	return common.HexToHash("0xd7e8af99eda8c163a1dafb05afef2888e67866b71fdb09d04a1de829d24f7f49")
}

// UnpackHostClaimLimitReachedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error HostClaimLimitReached(address host)
func (snapflowEscrow *SnapflowEscrow) UnpackHostClaimLimitReachedError(raw []byte) (*SnapflowEscrowHostClaimLimitReached, error) {
	out := new(SnapflowEscrowHostClaimLimitReached)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "HostClaimLimitReached", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowHostWithdrawalSignatureExpired represents a HostWithdrawalSignatureExpired error raised by the SnapflowEscrow contract.
type SnapflowEscrowHostWithdrawalSignatureExpired struct {
	Deadline *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error HostWithdrawalSignatureExpired(uint256 deadline)
func SnapflowEscrowHostWithdrawalSignatureExpiredErrorID() common.Hash {
	return common.HexToHash("0x289187a21f2192f5c9273aae9a460a48b5c23510cbcdb98bd15eba4caf13d212")
}

// UnpackHostWithdrawalSignatureExpiredError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error HostWithdrawalSignatureExpired(uint256 deadline)
func (snapflowEscrow *SnapflowEscrow) UnpackHostWithdrawalSignatureExpiredError(raw []byte) (*SnapflowEscrowHostWithdrawalSignatureExpired, error) {
	out := new(SnapflowEscrowHostWithdrawalSignatureExpired)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "HostWithdrawalSignatureExpired", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInsufficientBalance represents a InsufficientBalance error raised by the SnapflowEscrow contract.
type SnapflowEscrowInsufficientBalance struct {
	Customer common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InsufficientBalance(address customer)
func SnapflowEscrowInsufficientBalanceErrorID() common.Hash {
	return common.HexToHash("0x897f6c58f7b09a7a695bc1b4477556860208a3df666f44a955021ce19789a5f6")
}

// UnpackInsufficientBalanceError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InsufficientBalance(address customer)
func (snapflowEscrow *SnapflowEscrow) UnpackInsufficientBalanceError(raw []byte) (*SnapflowEscrowInsufficientBalance, error) {
	out := new(SnapflowEscrowInsufficientBalance)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InsufficientBalance", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInsufficientBatchGas represents a InsufficientBatchGas error raised by the SnapflowEscrow contract.
type SnapflowEscrowInsufficientBatchGas struct {
	Index *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InsufficientBatchGas(uint256 index)
func SnapflowEscrowInsufficientBatchGasErrorID() common.Hash {
	return common.HexToHash("0xd4aed97056da27305c0599d6c66887a81a92878881f9e46f9d5eea98b1a8562c")
}

// UnpackInsufficientBatchGasError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InsufficientBatchGas(uint256 index)
func (snapflowEscrow *SnapflowEscrow) UnpackInsufficientBatchGasError(raw []byte) (*SnapflowEscrowInsufficientBatchGas, error) {
	out := new(SnapflowEscrowInsufficientBatchGas)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InsufficientBatchGas", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInsufficientFreeBalance represents a InsufficientFreeBalance error raised by the SnapflowEscrow contract.
type SnapflowEscrowInsufficientFreeBalance struct {
	Account   common.Address
	Requested *big.Int
	Available *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InsufficientFreeBalance(address account, uint256 requested, uint256 available)
func SnapflowEscrowInsufficientFreeBalanceErrorID() common.Hash {
	return common.HexToHash("0x650ad570b0411532ff1735d6ffba99e6fcf303cdb7e9ad182eaac8bb05ae03b1")
}

// UnpackInsufficientFreeBalanceError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InsufficientFreeBalance(address account, uint256 requested, uint256 available)
func (snapflowEscrow *SnapflowEscrow) UnpackInsufficientFreeBalanceError(raw []byte) (*SnapflowEscrowInsufficientFreeBalance, error) {
	out := new(SnapflowEscrowInsufficientFreeBalance)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InsufficientFreeBalance", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidClaimLimits represents a InvalidClaimLimits error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidClaimLimits struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidClaimLimits()
func SnapflowEscrowInvalidClaimLimitsErrorID() common.Hash {
	return common.HexToHash("0x50e303b90365b44c5b367605aa0390f80f4dbe286679f8d7f9f3e43123705406")
}

// UnpackInvalidClaimLimitsError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidClaimLimits()
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidClaimLimitsError(raw []byte) (*SnapflowEscrowInvalidClaimLimits, error) {
	out := new(SnapflowEscrowInvalidClaimLimits)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidClaimLimits", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidDepositCaps represents a InvalidDepositCaps error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidDepositCaps struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidDepositCaps()
func SnapflowEscrowInvalidDepositCapsErrorID() common.Hash {
	return common.HexToHash("0x14bc83b6da6d512f867507b1c923395f176a3d942a505f8f1bb74d0754ecd369")
}

// UnpackInvalidDepositCapsError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidDepositCaps()
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidDepositCapsError(raw []byte) (*SnapflowEscrowInvalidDepositCaps, error) {
	out := new(SnapflowEscrowInvalidDepositCaps)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidDepositCaps", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidFeeReceiver represents a InvalidFeeReceiver error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidFeeReceiver struct {
	Receiver common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidFeeReceiver(address receiver)
func SnapflowEscrowInvalidFeeReceiverErrorID() common.Hash {
	return common.HexToHash("0xcb9339d52d6439ab53c61e947fab873ae1d39de167aa945b8308c6df3907562d")
}

// UnpackInvalidFeeReceiverError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidFeeReceiver(address receiver)
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidFeeReceiverError(raw []byte) (*SnapflowEscrowInvalidFeeReceiver, error) {
	out := new(SnapflowEscrowInvalidFeeReceiver)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidFeeReceiver", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidHostWithdrawalNonce represents a InvalidHostWithdrawalNonce error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidHostWithdrawalNonce struct {
	Host          common.Address
	Nonce         *big.Int
	ExpectedNonce *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidHostWithdrawalNonce(address host, uint256 nonce, uint256 expectedNonce)
func SnapflowEscrowInvalidHostWithdrawalNonceErrorID() common.Hash {
	return common.HexToHash("0x922f4ec410797528d86d24d62f890a14fb1513521a4bc86205342ea7aa03a1ff")
}

// UnpackInvalidHostWithdrawalNonceError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidHostWithdrawalNonce(address host, uint256 nonce, uint256 expectedNonce)
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidHostWithdrawalNonceError(raw []byte) (*SnapflowEscrowInvalidHostWithdrawalNonce, error) {
	out := new(SnapflowEscrowInvalidHostWithdrawalNonce)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidHostWithdrawalNonce", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidHostWithdrawalSignature represents a InvalidHostWithdrawalSignature error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidHostWithdrawalSignature struct {
	Host common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidHostWithdrawalSignature(address host)
func SnapflowEscrowInvalidHostWithdrawalSignatureErrorID() common.Hash {
	return common.HexToHash("0x29458235b25aa6ce6e27ebd610a74ae49498d6a83fd16c2655bc0308dbbaa402")
}

// UnpackInvalidHostWithdrawalSignatureError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidHostWithdrawalSignature(address host)
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidHostWithdrawalSignatureError(raw []byte) (*SnapflowEscrowInvalidHostWithdrawalSignature, error) {
	out := new(SnapflowEscrowInvalidHostWithdrawalSignature)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidHostWithdrawalSignature", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidPayout represents a InvalidPayout error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidPayout struct {
	Payout common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidPayout(address payout)
func SnapflowEscrowInvalidPayoutErrorID() common.Hash {
	return common.HexToHash("0x5360a43bca02546148ef2b3543bf953087f5738bb778e29610f477bbc6c1f4c6")
}

// UnpackInvalidPayoutError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidPayout(address payout)
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidPayoutError(raw []byte) (*SnapflowEscrowInvalidPayout, error) {
	out := new(SnapflowEscrowInvalidPayout)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidPayout", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidPayoutSignature represents a InvalidPayoutSignature error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidPayoutSignature struct {
	Host common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidPayoutSignature(address host)
func SnapflowEscrowInvalidPayoutSignatureErrorID() common.Hash {
	return common.HexToHash("0xbb86b54e2c45117b6a454e04925d42117e941fb5a929a1c4cd17623456a59881")
}

// UnpackInvalidPayoutSignatureError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidPayoutSignature(address host)
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidPayoutSignatureError(raw []byte) (*SnapflowEscrowInvalidPayoutSignature, error) {
	out := new(SnapflowEscrowInvalidPayoutSignature)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidPayoutSignature", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidPlatformMarkup represents a InvalidPlatformMarkup error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidPlatformMarkup struct {
	MarkupBps uint16
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidPlatformMarkup(uint16 markupBps)
func SnapflowEscrowInvalidPlatformMarkupErrorID() common.Hash {
	return common.HexToHash("0x3f0aa8b92845b1a6f83710eeeb76a821b3de74f10e9310f862b74c2c07f51556")
}

// UnpackInvalidPlatformMarkupError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidPlatformMarkup(uint16 markupBps)
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidPlatformMarkupError(raw []byte) (*SnapflowEscrowInvalidPlatformMarkup, error) {
	out := new(SnapflowEscrowInvalidPlatformMarkup)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidPlatformMarkup", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidRoles represents a InvalidRoles error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidRoles struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidRoles()
func SnapflowEscrowInvalidRolesErrorID() common.Hash {
	return common.HexToHash("0xe9d9f874734df39dba257291bf2678f0f8ac26ae90489eff033028946f248055")
}

// UnpackInvalidRolesError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidRoles()
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidRolesError(raw []byte) (*SnapflowEscrowInvalidRoles, error) {
	out := new(SnapflowEscrowInvalidRoles)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidRoles", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidShortString represents a InvalidShortString error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidShortString struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidShortString()
func SnapflowEscrowInvalidShortStringErrorID() common.Hash {
	return common.HexToHash("0xb3512b0c6163e5f0bafab72bb631b9d58cd7a731b082f910338aa21c83d5c274")
}

// UnpackInvalidShortStringError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidShortString()
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidShortStringError(raw []byte) (*SnapflowEscrowInvalidShortString, error) {
	out := new(SnapflowEscrowInvalidShortString)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidShortString", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidSignature represents a InvalidSignature error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidSignature struct {
	Signer common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidSignature(address signer)
func SnapflowEscrowInvalidSignatureErrorID() common.Hash {
	return common.HexToHash("0xd855c4f4d7a9aef9d1b6f49c25339cf5cd471e30830c8071f7b5024985e5abcd")
}

// UnpackInvalidSignatureError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidSignature(address signer)
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidSignatureError(raw []byte) (*SnapflowEscrowInvalidSignature, error) {
	out := new(SnapflowEscrowInvalidSignature)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidSignature", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidSigner represents a InvalidSigner error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidSigner struct {
	Signer common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidSigner(address signer)
func SnapflowEscrowInvalidSignerErrorID() common.Hash {
	return common.HexToHash("0xbf18af4376e76b3bc6eff3f06259e7333a989b275646b90af2c119b5bf92ae45")
}

// UnpackInvalidSignerError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidSigner(address signer)
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidSignerError(raw []byte) (*SnapflowEscrowInvalidSigner, error) {
	out := new(SnapflowEscrowInvalidSigner)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidSigner", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidSignerProof represents a InvalidSignerProof error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidSignerProof struct {
	Signer common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidSignerProof(address signer)
func SnapflowEscrowInvalidSignerProofErrorID() common.Hash {
	return common.HexToHash("0x2d406a7722cca66f0c3379ec84934ceeece2004b2d3cf925a1d7460ea1028be9")
}

// UnpackInvalidSignerProofError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidSignerProof(address signer)
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidSignerProofError(raw []byte) (*SnapflowEscrowInvalidSignerProof, error) {
	out := new(SnapflowEscrowInvalidSignerProof)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidSignerProof", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidSignerScope represents a InvalidSignerScope error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidSignerScope struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidSignerScope()
func SnapflowEscrowInvalidSignerScopeErrorID() common.Hash {
	return common.HexToHash("0x0ab9c94aac51072940e2a6acaa9526c8cb5d663e93d795b725b3881bd090549e")
}

// UnpackInvalidSignerScopeError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidSignerScope()
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidSignerScopeError(raw []byte) (*SnapflowEscrowInvalidSignerScope, error) {
	out := new(SnapflowEscrowInvalidSignerScope)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidSignerScope", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowInvalidVoucherTerms represents a InvalidVoucherTerms error raised by the SnapflowEscrow contract.
type SnapflowEscrowInvalidVoucherTerms struct {
	ChannelId [32]byte
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error InvalidVoucherTerms(bytes32 channelId)
func SnapflowEscrowInvalidVoucherTermsErrorID() common.Hash {
	return common.HexToHash("0xc9f2eb75aac2ed2fe4f8afb0b261b35d8356514cdf1807a90d7db5ca40622aea")
}

// UnpackInvalidVoucherTermsError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error InvalidVoucherTerms(bytes32 channelId)
func (snapflowEscrow *SnapflowEscrow) UnpackInvalidVoucherTermsError(raw []byte) (*SnapflowEscrowInvalidVoucherTerms, error) {
	out := new(SnapflowEscrowInvalidVoucherTerms)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "InvalidVoucherTerms", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowNoPayoutChangePending represents a NoPayoutChangePending error raised by the SnapflowEscrow contract.
type SnapflowEscrowNoPayoutChangePending struct {
	Host common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error NoPayoutChangePending(address host)
func SnapflowEscrowNoPayoutChangePendingErrorID() common.Hash {
	return common.HexToHash("0x9155f84e0ba8a8e7d9a8c4035f661ea5d03540e43961ca5160f78453f1a4c8fa")
}

// UnpackNoPayoutChangePendingError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error NoPayoutChangePending(address host)
func (snapflowEscrow *SnapflowEscrow) UnpackNoPayoutChangePendingError(raw []byte) (*SnapflowEscrowNoPayoutChangePending, error) {
	out := new(SnapflowEscrowNoPayoutChangePending)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "NoPayoutChangePending", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowNoSurplus represents a NoSurplus error raised by the SnapflowEscrow contract.
type SnapflowEscrowNoSurplus struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error NoSurplus()
func SnapflowEscrowNoSurplusErrorID() common.Hash {
	return common.HexToHash("0xc0ef17d362e5b2844aee259a94e17e9b77017bd75c83b4932129dfc5bdf1c312")
}

// UnpackNoSurplusError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error NoSurplus()
func (snapflowEscrow *SnapflowEscrow) UnpackNoSurplusError(raw []byte) (*SnapflowEscrowNoSurplus, error) {
	out := new(SnapflowEscrowNoSurplus)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "NoSurplus", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowNoWithdrawalPending represents a NoWithdrawalPending error raised by the SnapflowEscrow contract.
type SnapflowEscrowNoWithdrawalPending struct {
	Account common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error NoWithdrawalPending(address account)
func SnapflowEscrowNoWithdrawalPendingErrorID() common.Hash {
	return common.HexToHash("0xc27d42db1c2871cf43e5c0bc6b342ab8579426152f79302bc22f60498f09c238")
}

// UnpackNoWithdrawalPendingError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error NoWithdrawalPending(address account)
func (snapflowEscrow *SnapflowEscrow) UnpackNoWithdrawalPendingError(raw []byte) (*SnapflowEscrowNoWithdrawalPending, error) {
	out := new(SnapflowEscrowNoWithdrawalPending)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "NoWithdrawalPending", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowNotAuthorized represents a NotAuthorized error raised by the SnapflowEscrow contract.
type SnapflowEscrowNotAuthorized struct {
	Caller common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error NotAuthorized(address caller)
func SnapflowEscrowNotAuthorizedErrorID() common.Hash {
	return common.HexToHash("0x4a0bfec1fa3ea832f47a765e92fe13fe78ddadee056368ea6e89037b3cf70498")
}

// UnpackNotAuthorizedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error NotAuthorized(address caller)
func (snapflowEscrow *SnapflowEscrow) UnpackNotAuthorizedError(raw []byte) (*SnapflowEscrowNotAuthorized, error) {
	out := new(SnapflowEscrowNotAuthorized)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "NotAuthorized", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowNothingToClaim represents a NothingToClaim error raised by the SnapflowEscrow contract.
type SnapflowEscrowNothingToClaim struct {
	ChannelId [32]byte
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error NothingToClaim(bytes32 channelId)
func SnapflowEscrowNothingToClaimErrorID() common.Hash {
	return common.HexToHash("0xb9eec102e7214fd8c2f304a3e53cf09864b0a6b0699d2dc187662fd9699f1ef2")
}

// UnpackNothingToClaimError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error NothingToClaim(bytes32 channelId)
func (snapflowEscrow *SnapflowEscrow) UnpackNothingToClaimError(raw []byte) (*SnapflowEscrowNothingToClaim, error) {
	out := new(SnapflowEscrowNothingToClaim)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "NothingToClaim", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowNothingToWithdraw represents a NothingToWithdraw error raised by the SnapflowEscrow contract.
type SnapflowEscrowNothingToWithdraw struct {
	Account common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error NothingToWithdraw(address account)
func SnapflowEscrowNothingToWithdrawErrorID() common.Hash {
	return common.HexToHash("0xdc69dc16e4a8405b44139edda9a06ee66b303337358b6f4633533d65de15b7f4")
}

// UnpackNothingToWithdrawError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error NothingToWithdraw(address account)
func (snapflowEscrow *SnapflowEscrow) UnpackNothingToWithdrawError(raw []byte) (*SnapflowEscrowNothingToWithdraw, error) {
	out := new(SnapflowEscrowNothingToWithdraw)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "NothingToWithdraw", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowPayoutChangeDelayOutOfRange represents a PayoutChangeDelayOutOfRange error raised by the SnapflowEscrow contract.
type SnapflowEscrowPayoutChangeDelayOutOfRange struct {
	Delay uint64
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error PayoutChangeDelayOutOfRange(uint64 delay)
func SnapflowEscrowPayoutChangeDelayOutOfRangeErrorID() common.Hash {
	return common.HexToHash("0x56f24aceec5b75840a02081eab61db872db682624501d02f841b74bc79d32faf")
}

// UnpackPayoutChangeDelayOutOfRangeError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error PayoutChangeDelayOutOfRange(uint64 delay)
func (snapflowEscrow *SnapflowEscrow) UnpackPayoutChangeDelayOutOfRangeError(raw []byte) (*SnapflowEscrowPayoutChangeDelayOutOfRange, error) {
	out := new(SnapflowEscrowPayoutChangeDelayOutOfRange)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "PayoutChangeDelayOutOfRange", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowPayoutNotSet represents a PayoutNotSet error raised by the SnapflowEscrow contract.
type SnapflowEscrowPayoutNotSet struct {
	Host common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error PayoutNotSet(address host)
func SnapflowEscrowPayoutNotSetErrorID() common.Hash {
	return common.HexToHash("0xa4263584fbd68e0a303620fadff7823047530c14202eb9d31b3daf4dd1e430fd")
}

// UnpackPayoutNotSetError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error PayoutNotSet(address host)
func (snapflowEscrow *SnapflowEscrow) UnpackPayoutNotSetError(raw []byte) (*SnapflowEscrowPayoutNotSet, error) {
	out := new(SnapflowEscrowPayoutNotSet)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "PayoutNotSet", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowPayoutSignatureExpired represents a PayoutSignatureExpired error raised by the SnapflowEscrow contract.
type SnapflowEscrowPayoutSignatureExpired struct {
	Deadline *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error PayoutSignatureExpired(uint256 deadline)
func SnapflowEscrowPayoutSignatureExpiredErrorID() common.Hash {
	return common.HexToHash("0x5455052858cba91f3f895c65a3360c7a55465b7f822902ae9b446959dab95f6a")
}

// UnpackPayoutSignatureExpiredError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error PayoutSignatureExpired(uint256 deadline)
func (snapflowEscrow *SnapflowEscrow) UnpackPayoutSignatureExpiredError(raw []byte) (*SnapflowEscrowPayoutSignatureExpired, error) {
	out := new(SnapflowEscrowPayoutSignatureExpired)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "PayoutSignatureExpired", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowPayoutUnchanged represents a PayoutUnchanged error raised by the SnapflowEscrow contract.
type SnapflowEscrowPayoutUnchanged struct {
	Host common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error PayoutUnchanged(address host)
func SnapflowEscrowPayoutUnchangedErrorID() common.Hash {
	return common.HexToHash("0x7bb6da48c02dcfdb2d55918f5ea090868ed907b937c23227c2c1469c3c012be2")
}

// UnpackPayoutUnchangedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error PayoutUnchanged(address host)
func (snapflowEscrow *SnapflowEscrow) UnpackPayoutUnchangedError(raw []byte) (*SnapflowEscrowPayoutUnchanged, error) {
	out := new(SnapflowEscrowPayoutUnchanged)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "PayoutUnchanged", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowReentrancyGuardReentrantCall represents a ReentrancyGuardReentrantCall error raised by the SnapflowEscrow contract.
type SnapflowEscrowReentrancyGuardReentrantCall struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ReentrancyGuardReentrantCall()
func SnapflowEscrowReentrancyGuardReentrantCallErrorID() common.Hash {
	return common.HexToHash("0x3ee5aeb571de7fc460830b4d0017439a1ca56fb0bc39062227ade4fe4a24c1ca")
}

// UnpackReentrancyGuardReentrantCallError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ReentrancyGuardReentrantCall()
func (snapflowEscrow *SnapflowEscrow) UnpackReentrancyGuardReentrantCallError(raw []byte) (*SnapflowEscrowReentrancyGuardReentrantCall, error) {
	out := new(SnapflowEscrowReentrancyGuardReentrantCall)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "ReentrancyGuardReentrantCall", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowRelayFeeTooHigh represents a RelayFeeTooHigh error raised by the SnapflowEscrow contract.
type SnapflowEscrowRelayFeeTooHigh struct {
	RelayFee    *big.Int
	MaxRelayFee *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error RelayFeeTooHigh(uint256 relayFee, uint256 maxRelayFee)
func SnapflowEscrowRelayFeeTooHighErrorID() common.Hash {
	return common.HexToHash("0x06442d3f16b83b0ecc20bf5f761e8335ca7b4b2d2998f385252680b2d26f07ef")
}

// UnpackRelayFeeTooHighError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error RelayFeeTooHigh(uint256 relayFee, uint256 maxRelayFee)
func (snapflowEscrow *SnapflowEscrow) UnpackRelayFeeTooHighError(raw []byte) (*SnapflowEscrowRelayFeeTooHigh, error) {
	out := new(SnapflowEscrowRelayFeeTooHigh)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "RelayFeeTooHigh", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowRelayerMismatch represents a RelayerMismatch error raised by the SnapflowEscrow contract.
type SnapflowEscrowRelayerMismatch struct {
	Relayer common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error RelayerMismatch(address relayer)
func SnapflowEscrowRelayerMismatchErrorID() common.Hash {
	return common.HexToHash("0x1bd1b9103556a750f2331164fe4d0978359e4c972a1945f6928adf9d59e9b0bb")
}

// UnpackRelayerMismatchError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error RelayerMismatch(address relayer)
func (snapflowEscrow *SnapflowEscrow) UnpackRelayerMismatchError(raw []byte) (*SnapflowEscrowRelayerMismatch, error) {
	out := new(SnapflowEscrowRelayerMismatch)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "RelayerMismatch", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowSafeCastOverflowedUintDowncast represents a SafeCastOverflowedUintDowncast error raised by the SnapflowEscrow contract.
type SnapflowEscrowSafeCastOverflowedUintDowncast struct {
	Bits  uint8
	Value *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SafeCastOverflowedUintDowncast(uint8 bits, uint256 value)
func SnapflowEscrowSafeCastOverflowedUintDowncastErrorID() common.Hash {
	return common.HexToHash("0x6dfcc6503a32754ce7a89698e18201fc5294fd4aad43edefee786f88423b1a12")
}

// UnpackSafeCastOverflowedUintDowncastError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SafeCastOverflowedUintDowncast(uint8 bits, uint256 value)
func (snapflowEscrow *SnapflowEscrow) UnpackSafeCastOverflowedUintDowncastError(raw []byte) (*SnapflowEscrowSafeCastOverflowedUintDowncast, error) {
	out := new(SnapflowEscrowSafeCastOverflowedUintDowncast)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "SafeCastOverflowedUintDowncast", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowSafeERC20FailedOperation represents a SafeERC20FailedOperation error raised by the SnapflowEscrow contract.
type SnapflowEscrowSafeERC20FailedOperation struct {
	Token common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SafeERC20FailedOperation(address token)
func SnapflowEscrowSafeERC20FailedOperationErrorID() common.Hash {
	return common.HexToHash("0x5274afe73c98b4749fc91ffae6b7b574e7842cb2144a159e9377a5f20b32edf9")
}

// UnpackSafeERC20FailedOperationError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SafeERC20FailedOperation(address token)
func (snapflowEscrow *SnapflowEscrow) UnpackSafeERC20FailedOperationError(raw []byte) (*SnapflowEscrowSafeERC20FailedOperation, error) {
	out := new(SnapflowEscrowSafeERC20FailedOperation)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "SafeERC20FailedOperation", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowSignerAlreadyBound represents a SignerAlreadyBound error raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerAlreadyBound struct {
	Signer   common.Address
	Customer common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SignerAlreadyBound(address signer, address customer)
func SnapflowEscrowSignerAlreadyBoundErrorID() common.Hash {
	return common.HexToHash("0x08e05edfe403782a63ca03cfd47f362164574beb219010fff02ebcea9cf959a3")
}

// UnpackSignerAlreadyBoundError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SignerAlreadyBound(address signer, address customer)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerAlreadyBoundError(raw []byte) (*SnapflowEscrowSignerAlreadyBound, error) {
	out := new(SnapflowEscrowSignerAlreadyBound)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "SignerAlreadyBound", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowSignerAlreadyThawing represents a SignerAlreadyThawing error raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerAlreadyThawing struct {
	Signer  common.Address
	ThawEnd uint64
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SignerAlreadyThawing(address signer, uint64 thawEnd)
func SnapflowEscrowSignerAlreadyThawingErrorID() common.Hash {
	return common.HexToHash("0xe8748df57cbfde671278286d73e1bd76bbe1d685bab712c0143cda918df67a45")
}

// UnpackSignerAlreadyThawingError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SignerAlreadyThawing(address signer, uint64 thawEnd)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerAlreadyThawingError(raw []byte) (*SnapflowEscrowSignerAlreadyThawing, error) {
	out := new(SnapflowEscrowSignerAlreadyThawing)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "SignerAlreadyThawing", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowSignerCapReached represents a SignerCapReached error raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerCapReached struct {
	Signer common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SignerCapReached(address signer)
func SnapflowEscrowSignerCapReachedErrorID() common.Hash {
	return common.HexToHash("0xb185041abfc668f2264f23968387dcc8d1b96f243dc93c9b7e4ce7dcb4d15912")
}

// UnpackSignerCapReachedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SignerCapReached(address signer)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerCapReachedError(raw []byte) (*SnapflowEscrowSignerCapReached, error) {
	out := new(SnapflowEscrowSignerCapReached)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "SignerCapReached", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowSignerExpired represents a SignerExpired error raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerExpired struct {
	Signer common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SignerExpired(address signer)
func SnapflowEscrowSignerExpiredErrorID() common.Hash {
	return common.HexToHash("0x5b0a5543e6526763425656d88eefe5909b10de768de9a51d0b8048c97a20403d")
}

// UnpackSignerExpiredError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SignerExpired(address signer)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerExpiredError(raw []byte) (*SnapflowEscrowSignerExpired, error) {
	out := new(SnapflowEscrowSignerExpired)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "SignerExpired", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowSignerHostMismatch represents a SignerHostMismatch error raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerHostMismatch struct {
	Signer common.Address
	Host   common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SignerHostMismatch(address signer, address host)
func SnapflowEscrowSignerHostMismatchErrorID() common.Hash {
	return common.HexToHash("0x0fdf2aa7e5718e82091a31662b1886bd30f5e27e517b2666d6558a543dcc77e1")
}

// UnpackSignerHostMismatchError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SignerHostMismatch(address signer, address host)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerHostMismatchError(raw []byte) (*SnapflowEscrowSignerHostMismatch, error) {
	out := new(SnapflowEscrowSignerHostMismatch)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "SignerHostMismatch", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowSignerNotAuthorized represents a SignerNotAuthorized error raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerNotAuthorized struct {
	Signer common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SignerNotAuthorized(address signer)
func SnapflowEscrowSignerNotAuthorizedErrorID() common.Hash {
	return common.HexToHash("0x3b94fe24012ed0b1249f63dff93900daf5eb30566661494c6a96af7269efdfd1")
}

// UnpackSignerNotAuthorizedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SignerNotAuthorized(address signer)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerNotAuthorizedError(raw []byte) (*SnapflowEscrowSignerNotAuthorized, error) {
	out := new(SnapflowEscrowSignerNotAuthorized)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "SignerNotAuthorized", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowSignerNotThawing represents a SignerNotThawing error raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerNotThawing struct {
	Signer common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SignerNotThawing(address signer)
func SnapflowEscrowSignerNotThawingErrorID() common.Hash {
	return common.HexToHash("0x93b5adf1c1e10a48fbe3cbf15013552e8dc8cea56ea6334bfd30ccb7d9bd7a8d")
}

// UnpackSignerNotThawingError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SignerNotThawing(address signer)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerNotThawingError(raw []byte) (*SnapflowEscrowSignerNotThawing, error) {
	out := new(SnapflowEscrowSignerNotThawing)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "SignerNotThawing", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowSignerProofExpired represents a SignerProofExpired error raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerProofExpired struct {
	Deadline *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SignerProofExpired(uint256 deadline)
func SnapflowEscrowSignerProofExpiredErrorID() common.Hash {
	return common.HexToHash("0x9c0e9dbb388a6372585b503eb56bb6f0aa0db7c29e0fb5bc6397f0897c64da52")
}

// UnpackSignerProofExpiredError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SignerProofExpired(uint256 deadline)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerProofExpiredError(raw []byte) (*SnapflowEscrowSignerProofExpired, error) {
	out := new(SnapflowEscrowSignerProofExpired)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "SignerProofExpired", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowSignerSpendCapReached represents a SignerSpendCapReached error raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerSpendCapReached struct {
	Signer common.Address
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SignerSpendCapReached(address signer)
func SnapflowEscrowSignerSpendCapReachedErrorID() common.Hash {
	return common.HexToHash("0x3c32183ff05c14bcbd86c792e0de15322256f61399d12a323596c9553f80724f")
}

// UnpackSignerSpendCapReachedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SignerSpendCapReached(address signer)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerSpendCapReachedError(raw []byte) (*SnapflowEscrowSignerSpendCapReached, error) {
	out := new(SnapflowEscrowSignerSpendCapReached)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "SignerSpendCapReached", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowSignerStillThawing represents a SignerStillThawing error raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerStillThawing struct {
	Signer  common.Address
	ThawEnd uint64
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SignerStillThawing(address signer, uint64 thawEnd)
func SnapflowEscrowSignerStillThawingErrorID() common.Hash {
	return common.HexToHash("0x1906a2134b0b19197bfcc4f0761971407807b2af156f7e33102c8d9fceaabc09")
}

// UnpackSignerStillThawingError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SignerStillThawing(address signer, uint64 thawEnd)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerStillThawingError(raw []byte) (*SnapflowEscrowSignerStillThawing, error) {
	out := new(SnapflowEscrowSignerStillThawing)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "SignerStillThawing", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowSignerThawPeriodOutOfRange represents a SignerThawPeriodOutOfRange error raised by the SnapflowEscrow contract.
type SnapflowEscrowSignerThawPeriodOutOfRange struct {
	Period uint64
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error SignerThawPeriodOutOfRange(uint64 period)
func SnapflowEscrowSignerThawPeriodOutOfRangeErrorID() common.Hash {
	return common.HexToHash("0x99615d4c81574558488b847ed5a25984cf4c43b8bee42313a5994267d0abd0a4")
}

// UnpackSignerThawPeriodOutOfRangeError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error SignerThawPeriodOutOfRange(uint64 period)
func (snapflowEscrow *SnapflowEscrow) UnpackSignerThawPeriodOutOfRangeError(raw []byte) (*SnapflowEscrowSignerThawPeriodOutOfRange, error) {
	out := new(SnapflowEscrowSignerThawPeriodOutOfRange)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "SignerThawPeriodOutOfRange", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowStringTooLong represents a StringTooLong error raised by the SnapflowEscrow contract.
type SnapflowEscrowStringTooLong struct {
	Str string
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error StringTooLong(string str)
func SnapflowEscrowStringTooLongErrorID() common.Hash {
	return common.HexToHash("0x305a27a93f8e33b7392df0a0f91d6fc63847395853c45991eec52dbf24d72381")
}

// UnpackStringTooLongError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error StringTooLong(string str)
func (snapflowEscrow *SnapflowEscrow) UnpackStringTooLongError(raw []byte) (*SnapflowEscrowStringTooLong, error) {
	out := new(SnapflowEscrowStringTooLong)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "StringTooLong", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowTotalDepositCapExceeded represents a TotalDepositCapExceeded error raised by the SnapflowEscrow contract.
type SnapflowEscrowTotalDepositCapExceeded struct {
	Amount *big.Int
	Room   *big.Int
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error TotalDepositCapExceeded(uint256 amount, uint256 room)
func SnapflowEscrowTotalDepositCapExceededErrorID() common.Hash {
	return common.HexToHash("0xf6784e02b786eb27e658ade86e9e54d3a7c828c284d7f980adcfbb95c159066c")
}

// UnpackTotalDepositCapExceededError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error TotalDepositCapExceeded(uint256 amount, uint256 room)
func (snapflowEscrow *SnapflowEscrow) UnpackTotalDepositCapExceededError(raw []byte) (*SnapflowEscrowTotalDepositCapExceeded, error) {
	out := new(SnapflowEscrowTotalDepositCapExceeded)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "TotalDepositCapExceeded", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowVoucherFromFuture represents a VoucherFromFuture error raised by the SnapflowEscrow contract.
type SnapflowEscrowVoucherFromFuture struct {
	Timestamp uint64
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error VoucherFromFuture(uint64 timestamp)
func SnapflowEscrowVoucherFromFutureErrorID() common.Hash {
	return common.HexToHash("0x94758e436644e759dcc70c185f5ef3639c8c8636c8c37a9be12a2ff167c3fe35")
}

// UnpackVoucherFromFutureError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error VoucherFromFuture(uint64 timestamp)
func (snapflowEscrow *SnapflowEscrow) UnpackVoucherFromFutureError(raw []byte) (*SnapflowEscrowVoucherFromFuture, error) {
	out := new(SnapflowEscrowVoucherFromFuture)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "VoucherFromFuture", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowWithdrawalDelayOutOfRange represents a WithdrawalDelayOutOfRange error raised by the SnapflowEscrow contract.
type SnapflowEscrowWithdrawalDelayOutOfRange struct {
	Delay uint64
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error WithdrawalDelayOutOfRange(uint64 delay)
func SnapflowEscrowWithdrawalDelayOutOfRangeErrorID() common.Hash {
	return common.HexToHash("0x96ff9f53268f68e33249a8784096ad0564ad25b52880c9cfb2bf3befa14d6306")
}

// UnpackWithdrawalDelayOutOfRangeError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error WithdrawalDelayOutOfRange(uint64 delay)
func (snapflowEscrow *SnapflowEscrow) UnpackWithdrawalDelayOutOfRangeError(raw []byte) (*SnapflowEscrowWithdrawalDelayOutOfRange, error) {
	out := new(SnapflowEscrowWithdrawalDelayOutOfRange)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "WithdrawalDelayOutOfRange", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowWithdrawalLocked represents a WithdrawalLocked error raised by the SnapflowEscrow contract.
type SnapflowEscrowWithdrawalLocked struct {
	Account  common.Address
	UnlockAt uint64
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error WithdrawalLocked(address account, uint64 unlockAt)
func SnapflowEscrowWithdrawalLockedErrorID() common.Hash {
	return common.HexToHash("0x8255b342e51934e8963f89c5150b1f51c58264360446e2b7ba15b2e3431032ba")
}

// UnpackWithdrawalLockedError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error WithdrawalLocked(address account, uint64 unlockAt)
func (snapflowEscrow *SnapflowEscrow) UnpackWithdrawalLockedError(raw []byte) (*SnapflowEscrowWithdrawalLocked, error) {
	out := new(SnapflowEscrowWithdrawalLocked)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "WithdrawalLocked", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowZeroAddress represents a ZeroAddress error raised by the SnapflowEscrow contract.
type SnapflowEscrowZeroAddress struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ZeroAddress()
func SnapflowEscrowZeroAddressErrorID() common.Hash {
	return common.HexToHash("0xd92e233df2717d4a40030e20904abd27b68fcbeede117eaaccbbdac9618c8c73")
}

// UnpackZeroAddressError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ZeroAddress()
func (snapflowEscrow *SnapflowEscrow) UnpackZeroAddressError(raw []byte) (*SnapflowEscrowZeroAddress, error) {
	out := new(SnapflowEscrowZeroAddress)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "ZeroAddress", raw); err != nil {
		return nil, err
	}
	return out, nil
}

// SnapflowEscrowZeroAmount represents a ZeroAmount error raised by the SnapflowEscrow contract.
type SnapflowEscrowZeroAmount struct {
}

// ErrorID returns the hash of canonical representation of the error's signature.
//
// Solidity: error ZeroAmount()
func SnapflowEscrowZeroAmountErrorID() common.Hash {
	return common.HexToHash("0x1f2a2005cb66a8e145327e8814e243a0996aec9bfe1e15a495778b1236dbd485")
}

// UnpackZeroAmountError is the Go binding used to decode the provided
// error data into the corresponding Go error struct.
//
// Solidity: error ZeroAmount()
func (snapflowEscrow *SnapflowEscrow) UnpackZeroAmountError(raw []byte) (*SnapflowEscrowZeroAmount, error) {
	out := new(SnapflowEscrowZeroAmount)
	if err := snapflowEscrow.abi.UnpackIntoInterface(out, "ZeroAmount", raw); err != nil {
		return nil, err
	}
	return out, nil
}
