import {
  createReadContract,
  createWriteContract,
  createSimulateContract,
  createWatchContractEvent,
} from '@wagmi/core/codegen'

//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// SnapflowDepositRouter
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

export const snapflowDepositRouterAbi = [
  {
    type: 'constructor',
    inputs: [
      {
        name: 'escrow_',
        internalType: 'contract ISnapflowEscrow',
        type: 'address',
      },
    ],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'relayFee', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'autoTopUp',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'customer', internalType: 'address', type: 'address' }],
    name: 'autoTopUpOf',
    outputs: [
      {
        name: '',
        internalType: 'struct AutoTopUp',
        type: 'tuple',
        components: [
          { name: 'relayer', internalType: 'address', type: 'address' },
          { name: 'minInterval', internalType: 'uint32', type: 'uint32' },
          { name: 'lastTopUpAt', internalType: 'uint64', type: 'uint64' },
          { name: 'amount', internalType: 'uint128', type: 'uint128' },
          { name: 'threshold', internalType: 'uint128', type: 'uint128' },
          { name: 'maxRelayFee', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'payer', internalType: 'address', type: 'address' },
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'amount', internalType: 'uint256', type: 'uint256' },
      { name: 'relayFee', internalType: 'uint256', type: 'uint256' },
      { name: 'validAfter', internalType: 'uint256', type: 'uint256' },
      { name: 'validBefore', internalType: 'uint256', type: 'uint256' },
      { name: 'salt', internalType: 'bytes32', type: 'bytes32' },
      { name: 'signature', internalType: 'bytes', type: 'bytes' },
    ],
    name: 'depositWithAuthorization',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'amount', internalType: 'uint256', type: 'uint256' },
      { name: 'deadline', internalType: 'uint256', type: 'uint256' },
      { name: 'v', internalType: 'uint8', type: 'uint8' },
      { name: 'r', internalType: 'bytes32', type: 'bytes32' },
      { name: 's', internalType: 'bytes32', type: 'bytes32' },
    ],
    name: 'depositWithPermit',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'disableAutoTopUp',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'escrow',
    outputs: [
      { name: '', internalType: 'contract ISnapflowEscrow', type: 'address' },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'relayer', internalType: 'address', type: 'address' },
      { name: 'amount', internalType: 'uint128', type: 'uint128' },
      { name: 'threshold', internalType: 'uint128', type: 'uint128' },
      { name: 'maxRelayFee', internalType: 'uint128', type: 'uint128' },
      { name: 'minInterval', internalType: 'uint32', type: 'uint32' },
    ],
    name: 'setAutoTopUp',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'token',
    outputs: [{ name: '', internalType: 'contract IERC20', type: 'address' }],
    stateMutability: 'view',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'AutoTopUpDisabled',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'relayer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
      {
        name: 'relayFee',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'AutoTopUpExecuted',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'relayer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'threshold',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'maxRelayFee',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'minInterval',
        internalType: 'uint32',
        type: 'uint32',
        indexed: false,
      },
    ],
    name: 'AutoTopUpSet',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'relayer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'payer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'RelayFeePaid',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'payer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'RoutedDeposit',
  },
  {
    type: 'error',
    inputs: [
      { name: 'interval', internalType: 'uint32', type: 'uint32' },
      { name: 'minInterval', internalType: 'uint32', type: 'uint32' },
    ],
    name: 'AutoTopUpIntervalTooShort',
  },
  {
    type: 'error',
    inputs: [{ name: 'customer', internalType: 'address', type: 'address' }],
    name: 'AutoTopUpNotEnabled',
  },
  {
    type: 'error',
    inputs: [
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'available', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'AutoTopUpNotNeeded',
  },
  {
    type: 'error',
    inputs: [
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'nextAt', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'AutoTopUpTooSoon',
  },
  {
    type: 'error',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'Blocked',
  },
  {
    type: 'error',
    inputs: [{ name: 'relayer', internalType: 'address', type: 'address' }],
    name: 'InvalidAutoTopUpRelayer',
  },
  {
    type: 'error',
    inputs: [{ name: 'caller', internalType: 'address', type: 'address' }],
    name: 'NotAuthorized',
  },
  { type: 'error', inputs: [], name: 'ReentrancyGuardReentrantCall' },
  {
    type: 'error',
    inputs: [
      { name: 'relayFee', internalType: 'uint256', type: 'uint256' },
      { name: 'maxRelayFee', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'RelayFeeTooHigh',
  },
  {
    type: 'error',
    inputs: [{ name: 'token', internalType: 'address', type: 'address' }],
    name: 'SafeERC20FailedOperation',
  },
  { type: 'error', inputs: [], name: 'ZeroAddress' },
  { type: 'error', inputs: [], name: 'ZeroAmount' },
] as const

//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// SnapflowEscrow
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

export const snapflowEscrowAbi = [
  {
    type: 'constructor',
    inputs: [
      { name: 'token_', internalType: 'contract IERC20', type: 'address' },
      {
        name: 'roles',
        internalType: 'struct EscrowRoles',
        type: 'tuple',
        components: [
          { name: 'admin', internalType: 'address', type: 'address' },
          { name: 'guardian', internalType: 'address', type: 'address' },
        ],
      },
      {
        name: 'windows',
        internalType: 'struct EscrowWindows',
        type: 'tuple',
        components: [
          { name: 'withdrawalDelay', internalType: 'uint64', type: 'uint64' },
          { name: 'claimWindow', internalType: 'uint64', type: 'uint64' },
          { name: 'signerThawPeriod', internalType: 'uint64', type: 'uint64' },
          { name: 'payoutChangeDelay', internalType: 'uint64', type: 'uint64' },
        ],
      },
      {
        name: 'fees',
        internalType: 'struct FeeTerms',
        type: 'tuple',
        components: [
          { name: 'receiver', internalType: 'address', type: 'address' },
          { name: 'markupBps', internalType: 'uint16', type: 'uint16' },
        ],
      },
      {
        name: 'caps',
        internalType: 'struct DepositCaps',
        type: 'tuple',
        components: [
          { name: 'total', internalType: 'uint128', type: 'uint128' },
          { name: 'perAccount', internalType: 'uint128', type: 'uint128' },
        ],
      },
      {
        name: 'limits',
        internalType: 'struct ClaimLimits',
        type: 'tuple',
        components: [
          { name: 'globalHourly', internalType: 'uint128', type: 'uint128' },
          { name: 'hostHourly', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'CLAIMS_FREEZE_ROLE',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'COMPLIANCE_ROLE',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'DEFAULT_ADMIN_ROLE',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'PAUSER_ROLE',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'accountOf',
    outputs: [
      {
        name: '',
        internalType: 'struct Account',
        type: 'tuple',
        components: [
          { name: 'free', internalType: 'uint128', type: 'uint128' },
          { name: 'pending', internalType: 'uint128', type: 'uint128' },
          { name: 'unlockAt', internalType: 'uint64', type: 'uint64' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'signer', internalType: 'address', type: 'address' },
      {
        name: 'scope',
        internalType: 'struct SignerScope',
        type: 'tuple',
        components: [
          { name: 'hourlyCap', internalType: 'uint96', type: 'uint96' },
          { name: 'spendCap', internalType: 'uint128', type: 'uint128' },
          { name: 'expiry', internalType: 'uint64', type: 'uint64' },
          { name: 'host', internalType: 'address', type: 'address' },
        ],
      },
      { name: 'proofDeadline', internalType: 'uint256', type: 'uint256' },
      { name: 'proof', internalType: 'bytes', type: 'bytes' },
    ],
    name: 'authorizeSigner',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'customer', internalType: 'address', type: 'address' }],
    name: 'availableOf',
    outputs: [{ name: '', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'account', internalType: 'address', type: 'address' },
      { name: 'reason', internalType: 'enum BlockReason', type: 'uint8' },
      { name: 'duration', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'blockAccount',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'blockOf',
    outputs: [
      {
        name: '',
        internalType: 'struct AccountBlock',
        type: 'tuple',
        components: [
          { name: 'blockedAt', internalType: 'uint64', type: 'uint64' },
          { name: 'until', internalType: 'uint64', type: 'uint64' },
          { name: 'reason', internalType: 'enum BlockReason', type: 'uint8' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'blockedAt',
    outputs: [{ name: '', internalType: 'uint64', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'cancelPayoutChange',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'cancelWithdrawal',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'voucher',
        internalType: 'struct Voucher',
        type: 'tuple',
        components: [
          { name: 'customer', internalType: 'address', type: 'address' },
          { name: 'host', internalType: 'address', type: 'address' },
          { name: 'salt', internalType: 'bytes32', type: 'bytes32' },
          {
            name: 'cumulativeAmount',
            internalType: 'uint128',
            type: 'uint128',
          },
          { name: 'timestamp', internalType: 'uint64', type: 'uint64' },
          { name: 'metadata', internalType: 'bytes32', type: 'bytes32' },
        ],
      },
      { name: 'signature', internalType: 'bytes', type: 'bytes' },
      { name: 'signer', internalType: 'address', type: 'address' },
      { name: 'maxAmount', internalType: 'uint128', type: 'uint128' },
    ],
    name: 'claim',
    outputs: [{ name: 'paid', internalType: 'uint128', type: 'uint128' }],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'items',
        internalType: 'struct ClaimItem[]',
        type: 'tuple[]',
        components: [
          {
            name: 'voucher',
            internalType: 'struct Voucher',
            type: 'tuple',
            components: [
              { name: 'customer', internalType: 'address', type: 'address' },
              { name: 'host', internalType: 'address', type: 'address' },
              { name: 'salt', internalType: 'bytes32', type: 'bytes32' },
              {
                name: 'cumulativeAmount',
                internalType: 'uint128',
                type: 'uint128',
              },
              { name: 'timestamp', internalType: 'uint64', type: 'uint64' },
              { name: 'metadata', internalType: 'bytes32', type: 'bytes32' },
            ],
          },
          { name: 'signature', internalType: 'bytes', type: 'bytes' },
          { name: 'signer', internalType: 'address', type: 'address' },
          { name: 'maxAmount', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    name: 'claimBatch',
    outputs: [{ name: 'totalPaid', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'items',
        internalType: 'struct ClaimItem[]',
        type: 'tuple[]',
        components: [
          {
            name: 'voucher',
            internalType: 'struct Voucher',
            type: 'tuple',
            components: [
              { name: 'customer', internalType: 'address', type: 'address' },
              { name: 'host', internalType: 'address', type: 'address' },
              { name: 'salt', internalType: 'bytes32', type: 'bytes32' },
              {
                name: 'cumulativeAmount',
                internalType: 'uint128',
                type: 'uint128',
              },
              { name: 'timestamp', internalType: 'uint64', type: 'uint64' },
              { name: 'metadata', internalType: 'bytes32', type: 'bytes32' },
            ],
          },
          { name: 'signature', internalType: 'bytes', type: 'bytes' },
          { name: 'signer', internalType: 'address', type: 'address' },
          { name: 'maxAmount', internalType: 'uint128', type: 'uint128' },
        ],
      },
      {
        name: 'withdrawal',
        internalType: 'struct HostWithdrawal',
        type: 'tuple',
        components: [
          { name: 'host', internalType: 'address', type: 'address' },
          { name: 'relayer', internalType: 'address', type: 'address' },
          { name: 'relayFee', internalType: 'uint256', type: 'uint256' },
          { name: 'nonce', internalType: 'uint256', type: 'uint256' },
          { name: 'deadline', internalType: 'uint256', type: 'uint256' },
        ],
      },
      { name: 'hostSignature', internalType: 'bytes', type: 'bytes' },
    ],
    name: 'claimBatchAndWithdraw',
    outputs: [{ name: 'totalPaid', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'signer', internalType: 'address', type: 'address' },
    ],
    name: 'claimDeadlineOf',
    outputs: [{ name: 'deadline', internalType: 'uint64', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'claimLimits',
    outputs: [
      {
        name: '',
        internalType: 'struct ClaimLimits',
        type: 'tuple',
        components: [
          { name: 'globalHourly', internalType: 'uint128', type: 'uint128' },
          { name: 'hostHourly', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'claimRoomOf',
    outputs: [
      { name: 'globalRoom', internalType: 'uint256', type: 'uint256' },
      { name: 'hostRoom', internalType: 'uint256', type: 'uint256' },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'claimWindow',
    outputs: [{ name: '', internalType: 'uint64', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'channelId', internalType: 'bytes32', type: 'bytes32' }],
    name: 'claimedOf',
    outputs: [{ name: '', internalType: 'uint128', type: 'uint128' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'claimsFreeze',
    outputs: [
      {
        name: '',
        internalType: 'struct ClaimsFreeze',
        type: 'tuple',
        components: [
          { name: 'since', internalType: 'uint64', type: 'uint64' },
          { name: 'until', internalType: 'uint64', type: 'uint64' },
          { name: 'accumulated', internalType: 'uint64', type: 'uint64' },
          { name: 'armed', internalType: 'bool', type: 'bool' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'completeWithdrawal',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'depositCaps',
    outputs: [
      {
        name: '',
        internalType: 'struct DepositCaps',
        type: 'tuple',
        components: [
          { name: 'total', internalType: 'uint128', type: 'uint128' },
          { name: 'perAccount', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'amount', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'depositFor',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'eip712Domain',
    outputs: [
      { name: 'fields', internalType: 'bytes1', type: 'bytes1' },
      { name: 'name', internalType: 'string', type: 'string' },
      { name: 'version', internalType: 'string', type: 'string' },
      { name: 'chainId', internalType: 'uint256', type: 'uint256' },
      { name: 'verifyingContract', internalType: 'address', type: 'address' },
      { name: 'salt', internalType: 'bytes32', type: 'bytes32' },
      { name: 'extensions', internalType: 'uint256[]', type: 'uint256[]' },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'feeReceiver',
    outputs: [{ name: '', internalType: 'address', type: 'address' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'feesAccrued',
    outputs: [{ name: '', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'duration', internalType: 'uint64', type: 'uint64' }],
    name: 'freezeClaims',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'frozenBalanceOf',
    outputs: [
      { name: 'amount', internalType: 'uint256', type: 'uint256' },
      { name: 'hostAmount', internalType: 'uint256', type: 'uint256' },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'role', internalType: 'bytes32', type: 'bytes32' }],
    name: 'getRoleAdmin',
    outputs: [{ name: '', internalType: 'bytes32', type: 'bytes32' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32' },
      { name: 'account', internalType: 'address', type: 'address' },
    ],
    name: 'grantRole',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32' },
      { name: 'account', internalType: 'address', type: 'address' },
    ],
    name: 'hasRole',
    outputs: [{ name: '', internalType: 'bool', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'hostBalanceOf',
    outputs: [{ name: '', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'hostWithdrawalNonceOf',
    outputs: [{ name: '', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'limits',
        internalType: 'struct ClaimLimits',
        type: 'tuple',
        components: [
          { name: 'globalHourly', internalType: 'uint128', type: 'uint128' },
          { name: 'hostHourly', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    name: 'lowerClaimLimits',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'signer', internalType: 'address', type: 'address' },
      { name: 'hourlyCap', internalType: 'uint96', type: 'uint96' },
    ],
    name: 'lowerSignerLimit',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'customer', internalType: 'address', type: 'address' }],
    name: 'maxDepositOf',
    outputs: [{ name: '', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'pause',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'paused',
    outputs: [{ name: '', internalType: 'bool', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'payoutChangeDelay',
    outputs: [{ name: '', internalType: 'uint64', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'payoutNonceOf',
    outputs: [{ name: '', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'payoutOf',
    outputs: [
      {
        name: '',
        internalType: 'struct PayoutPin',
        type: 'tuple',
        components: [
          { name: 'current', internalType: 'address', type: 'address' },
          { name: 'effectiveAt', internalType: 'uint64', type: 'uint64' },
          { name: 'pending', internalType: 'address', type: 'address' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'platformMarkupBps',
    outputs: [{ name: '', internalType: 'uint16', type: 'uint16' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'signer', internalType: 'address', type: 'address' },
      { name: 'hourlyCap', internalType: 'uint96', type: 'uint96' },
      { name: 'spendCap', internalType: 'uint128', type: 'uint128' },
      { name: 'expiry', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'raiseSignerLimit',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'rearmClaimsFreeze',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'recoverSurplus',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'releaseFrozen',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32' },
      { name: 'account', internalType: 'address', type: 'address' },
    ],
    name: 'renounceRole',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'amount', internalType: 'uint256', type: 'uint256' }],
    name: 'requestWithdrawal',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32' },
      { name: 'account', internalType: 'address', type: 'address' },
    ],
    name: 'revokeRole',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'revokeSigner',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'limits',
        internalType: 'struct ClaimLimits',
        type: 'tuple',
        components: [
          { name: 'globalHourly', internalType: 'uint128', type: 'uint128' },
          { name: 'hostHourly', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    name: 'setClaimLimits',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'caps',
        internalType: 'struct DepositCaps',
        type: 'tuple',
        components: [
          { name: 'total', internalType: 'uint128', type: 'uint128' },
          { name: 'perAccount', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    name: 'setDepositCaps',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'receiver', internalType: 'address', type: 'address' }],
    name: 'setFeeReceiver',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'host', internalType: 'address', type: 'address' },
      { name: 'payout', internalType: 'address', type: 'address' },
      { name: 'deadline', internalType: 'uint256', type: 'uint256' },
      { name: 'signature', internalType: 'bytes', type: 'bytes' },
    ],
    name: 'setPayoutAddressWithSig',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'signerOf',
    outputs: [
      {
        name: '',
        internalType: 'struct SignerGrant',
        type: 'tuple',
        components: [
          { name: 'customer', internalType: 'address', type: 'address' },
          { name: 'expiry', internalType: 'uint64', type: 'uint64' },
          { name: 'revoked', internalType: 'bool', type: 'bool' },
          { name: 'hourlyCap', internalType: 'uint96', type: 'uint96' },
          { name: 'pendingHourlyCap', internalType: 'uint96', type: 'uint96' },
          { name: 'updatedAt', internalType: 'uint64', type: 'uint64' },
          { name: 'available', internalType: 'uint128', type: 'uint128' },
          {
            name: 'pendingEffectiveAt',
            internalType: 'uint64',
            type: 'uint64',
          },
          { name: 'thawEnd', internalType: 'uint64', type: 'uint64' },
          { name: 'freezeOffset', internalType: 'uint64', type: 'uint64' },
          { name: 'remainder', internalType: 'uint16', type: 'uint16' },
          { name: 'host', internalType: 'address', type: 'address' },
          { name: 'spendCap', internalType: 'uint128', type: 'uint128' },
          { name: 'spent', internalType: 'uint128', type: 'uint128' },
        ],
      },
    ],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'signerThawPeriod',
    outputs: [{ name: '', internalType: 'uint64', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'interfaceId', internalType: 'bytes4', type: 'bytes4' }],
    name: 'supportsInterface',
    outputs: [{ name: '', internalType: 'bool', type: 'bool' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'sweepFees',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'thawSigner',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'token',
    outputs: [{ name: '', internalType: 'contract IERC20', type: 'address' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'totalHeld',
    outputs: [{ name: '', internalType: 'uint256', type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'unblockAccount',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'unfrozenTime',
    outputs: [{ name: '', internalType: 'uint64', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'unpause',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'withdrawHost',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      {
        name: 'withdrawal',
        internalType: 'struct HostWithdrawal',
        type: 'tuple',
        components: [
          { name: 'host', internalType: 'address', type: 'address' },
          { name: 'relayer', internalType: 'address', type: 'address' },
          { name: 'relayFee', internalType: 'uint256', type: 'uint256' },
          { name: 'nonce', internalType: 'uint256', type: 'uint256' },
          { name: 'deadline', internalType: 'uint256', type: 'uint256' },
        ],
      },
      { name: 'signature', internalType: 'bytes', type: 'bytes' },
    ],
    name: 'withdrawHostWithSig',
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [],
    name: 'withdrawalDelay',
    outputs: [{ name: '', internalType: 'uint64', type: 'uint64' }],
    stateMutability: 'view',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'reason',
        internalType: 'enum BlockReason',
        type: 'uint8',
        indexed: false,
      },
      {
        name: 'blockedAt',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
      { name: 'until', internalType: 'uint64', type: 'uint64', indexed: false },
    ],
    name: 'AccountBlocked',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'AccountUnblocked',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'by', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'globalHourly',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'hostHourly',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
    ],
    name: 'ClaimLimitsSet',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'channelId',
        internalType: 'bytes32',
        type: 'bytes32',
        indexed: true,
      },
      {
        name: 'paid',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      { name: 'reason', internalType: 'bytes', type: 'bytes', indexed: false },
    ],
    name: 'ClaimResult',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'channelId',
        internalType: 'bytes32',
        type: 'bytes32',
        indexed: true,
      },
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      { name: 'host', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'signer',
        internalType: 'address',
        type: 'address',
        indexed: false,
      },
      {
        name: 'paid',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      { name: 'fee', internalType: 'uint128', type: 'uint128', indexed: false },
      {
        name: 'claimed',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'cumulativeAmount',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'metadata',
        internalType: 'bytes32',
        type: 'bytes32',
        indexed: false,
      },
    ],
    name: 'Claimed',
  },
  { type: 'event', anonymous: false, inputs: [], name: 'ClaimsFreezeRearmed' },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'by', internalType: 'address', type: 'address', indexed: true },
      { name: 'until', internalType: 'uint64', type: 'uint64', indexed: false },
    ],
    name: 'ClaimsFrozen',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'total',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'perAccount',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
    ],
    name: 'DepositCapsSet',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'payer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'Deposited',
  },
  { type: 'event', anonymous: false, inputs: [], name: 'EIP712DomainChanged' },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'previous',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'receiver',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'FeeReceiverSet',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'feeReceiver',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'FeesSwept',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
      {
        name: 'hostAmount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'Frozen',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
      {
        name: 'hostAmount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'FrozenReleased',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'host', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'payout',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'HostWithdrawn',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: false,
      },
    ],
    name: 'Paused',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'host', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'payout',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'PayoutAddressSet',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'host', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'pending',
        internalType: 'address',
        type: 'address',
        indexed: false,
      },
    ],
    name: 'PayoutChangeCancelled',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'host', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'current',
        internalType: 'address',
        type: 'address',
        indexed: false,
      },
      {
        name: 'pending',
        internalType: 'address',
        type: 'address',
        indexed: false,
      },
      {
        name: 'effectiveAt',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
    ],
    name: 'PayoutChangeScheduled',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'relayer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'payer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'RelayFeePaid',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32', indexed: true },
      {
        name: 'previousAdminRole',
        internalType: 'bytes32',
        type: 'bytes32',
        indexed: true,
      },
      {
        name: 'newAdminRole',
        internalType: 'bytes32',
        type: 'bytes32',
        indexed: true,
      },
    ],
    name: 'RoleAdminChanged',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32', indexed: true },
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'sender',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'RoleGranted',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'role', internalType: 'bytes32', type: 'bytes32', indexed: true },
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'sender',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'RoleRevoked',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'signer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'hourlyCap',
        internalType: 'uint96',
        type: 'uint96',
        indexed: false,
      },
      {
        name: 'spendCap',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'expiry',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
      {
        name: 'host',
        internalType: 'address',
        type: 'address',
        indexed: false,
      },
    ],
    name: 'SignerAuthorized',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'signer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'hourlyCap',
        internalType: 'uint96',
        type: 'uint96',
        indexed: false,
      },
      {
        name: 'effectiveAt',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
    ],
    name: 'SignerLimitLowerScheduled',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'signer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'hourlyCap',
        internalType: 'uint96',
        type: 'uint96',
        indexed: false,
      },
      {
        name: 'spendCap',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'expiry',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
    ],
    name: 'SignerLimitRaised',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'signer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
    ],
    name: 'SignerRevoked',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'customer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'signer',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'thawEnd',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
    ],
    name: 'SignerThawed',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      { name: 'to', internalType: 'address', type: 'address', indexed: true },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'SurplusRecovered',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: false,
      },
    ],
    name: 'Unpaused',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
    ],
    name: 'WithdrawalCancelled',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
      {
        name: 'pending',
        internalType: 'uint128',
        type: 'uint128',
        indexed: false,
      },
      {
        name: 'unlockAt',
        internalType: 'uint64',
        type: 'uint64',
        indexed: false,
      },
    ],
    name: 'WithdrawalRequested',
  },
  {
    type: 'event',
    anonymous: false,
    inputs: [
      {
        name: 'account',
        internalType: 'address',
        type: 'address',
        indexed: true,
      },
      {
        name: 'amount',
        internalType: 'uint256',
        type: 'uint256',
        indexed: false,
      },
    ],
    name: 'Withdrawn',
  },
  { type: 'error', inputs: [], name: 'AccessControlBadConfirmation' },
  {
    type: 'error',
    inputs: [
      { name: 'account', internalType: 'address', type: 'address' },
      { name: 'neededRole', internalType: 'bytes32', type: 'bytes32' },
    ],
    name: 'AccessControlUnauthorizedAccount',
  },
  {
    type: 'error',
    inputs: [
      { name: 'account', internalType: 'address', type: 'address' },
      { name: 'amount', internalType: 'uint256', type: 'uint256' },
      { name: 'room', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'AccountDepositCapExceeded',
  },
  {
    type: 'error',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'AccountNotBlocked',
  },
  { type: 'error', inputs: [], name: 'AdminRoleLocked' },
  {
    type: 'error',
    inputs: [
      { name: 'size', internalType: 'uint256', type: 'uint256' },
      { name: 'maxSize', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'BatchTooLarge',
  },
  {
    type: 'error',
    inputs: [
      { name: 'duration', internalType: 'uint64', type: 'uint64' },
      { name: 'maxDuration', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'BlockDurationOutOfRange',
  },
  {
    type: 'error',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'Blocked',
  },
  { type: 'error', inputs: [], name: 'ClaimItemOutOfGas' },
  {
    type: 'error',
    inputs: [{ name: 'window', internalType: 'uint64', type: 'uint64' }],
    name: 'ClaimWindowOutOfRange',
  },
  {
    type: 'error',
    inputs: [{ name: 'until', internalType: 'uint64', type: 'uint64' }],
    name: 'ClaimsAreFrozen',
  },
  { type: 'error', inputs: [], name: 'ClaimsFreezeArmed' },
  {
    type: 'error',
    inputs: [{ name: 'rearmAt', internalType: 'uint64', type: 'uint64' }],
    name: 'ClaimsFreezeCoolingDown',
  },
  {
    type: 'error',
    inputs: [
      { name: 'duration', internalType: 'uint64', type: 'uint64' },
      { name: 'maxDuration', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'ClaimsFreezeTooLong',
  },
  { type: 'error', inputs: [], name: 'ClaimsFreezeUnavailable' },
  {
    type: 'error',
    inputs: [
      { name: 'customer', internalType: 'address', type: 'address' },
      { name: 'blockedAt', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'CustomerBlockedForVoucher',
  },
  { type: 'error', inputs: [], name: 'EmptyBatch' },
  { type: 'error', inputs: [], name: 'EnforcedPause' },
  {
    type: 'error',
    inputs: [
      { name: 'balance', internalType: 'uint256', type: 'uint256' },
      { name: 'held', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'EscrowInsolvent',
  },
  { type: 'error', inputs: [], name: 'ExpectedPause' },
  { type: 'error', inputs: [], name: 'GlobalClaimLimitReached' },
  {
    type: 'error',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'HostClaimLimitReached',
  },
  {
    type: 'error',
    inputs: [{ name: 'deadline', internalType: 'uint256', type: 'uint256' }],
    name: 'HostWithdrawalSignatureExpired',
  },
  {
    type: 'error',
    inputs: [{ name: 'customer', internalType: 'address', type: 'address' }],
    name: 'InsufficientBalance',
  },
  {
    type: 'error',
    inputs: [{ name: 'index', internalType: 'uint256', type: 'uint256' }],
    name: 'InsufficientBatchGas',
  },
  {
    type: 'error',
    inputs: [
      { name: 'account', internalType: 'address', type: 'address' },
      { name: 'requested', internalType: 'uint256', type: 'uint256' },
      { name: 'available', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'InsufficientFreeBalance',
  },
  { type: 'error', inputs: [], name: 'InvalidClaimLimits' },
  { type: 'error', inputs: [], name: 'InvalidDepositCaps' },
  {
    type: 'error',
    inputs: [{ name: 'receiver', internalType: 'address', type: 'address' }],
    name: 'InvalidFeeReceiver',
  },
  {
    type: 'error',
    inputs: [
      { name: 'host', internalType: 'address', type: 'address' },
      { name: 'nonce', internalType: 'uint256', type: 'uint256' },
      { name: 'expectedNonce', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'InvalidHostWithdrawalNonce',
  },
  {
    type: 'error',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'InvalidHostWithdrawalSignature',
  },
  {
    type: 'error',
    inputs: [{ name: 'payout', internalType: 'address', type: 'address' }],
    name: 'InvalidPayout',
  },
  {
    type: 'error',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'InvalidPayoutSignature',
  },
  {
    type: 'error',
    inputs: [{ name: 'markupBps', internalType: 'uint16', type: 'uint16' }],
    name: 'InvalidPlatformMarkup',
  },
  { type: 'error', inputs: [], name: 'InvalidRoles' },
  { type: 'error', inputs: [], name: 'InvalidShortString' },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'InvalidSignature',
  },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'InvalidSigner',
  },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'InvalidSignerProof',
  },
  { type: 'error', inputs: [], name: 'InvalidSignerScope' },
  {
    type: 'error',
    inputs: [{ name: 'channelId', internalType: 'bytes32', type: 'bytes32' }],
    name: 'InvalidVoucherTerms',
  },
  {
    type: 'error',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'NoPayoutChangePending',
  },
  { type: 'error', inputs: [], name: 'NoSurplus' },
  {
    type: 'error',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'NoWithdrawalPending',
  },
  {
    type: 'error',
    inputs: [{ name: 'caller', internalType: 'address', type: 'address' }],
    name: 'NotAuthorized',
  },
  {
    type: 'error',
    inputs: [{ name: 'channelId', internalType: 'bytes32', type: 'bytes32' }],
    name: 'NothingToClaim',
  },
  {
    type: 'error',
    inputs: [{ name: 'account', internalType: 'address', type: 'address' }],
    name: 'NothingToWithdraw',
  },
  {
    type: 'error',
    inputs: [{ name: 'delay', internalType: 'uint64', type: 'uint64' }],
    name: 'PayoutChangeDelayOutOfRange',
  },
  {
    type: 'error',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'PayoutNotSet',
  },
  {
    type: 'error',
    inputs: [{ name: 'deadline', internalType: 'uint256', type: 'uint256' }],
    name: 'PayoutSignatureExpired',
  },
  {
    type: 'error',
    inputs: [{ name: 'host', internalType: 'address', type: 'address' }],
    name: 'PayoutUnchanged',
  },
  { type: 'error', inputs: [], name: 'ReentrancyGuardReentrantCall' },
  {
    type: 'error',
    inputs: [
      { name: 'relayFee', internalType: 'uint256', type: 'uint256' },
      { name: 'maxRelayFee', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'RelayFeeTooHigh',
  },
  {
    type: 'error',
    inputs: [{ name: 'relayer', internalType: 'address', type: 'address' }],
    name: 'RelayerMismatch',
  },
  {
    type: 'error',
    inputs: [
      { name: 'bits', internalType: 'uint8', type: 'uint8' },
      { name: 'value', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'SafeCastOverflowedUintDowncast',
  },
  {
    type: 'error',
    inputs: [{ name: 'token', internalType: 'address', type: 'address' }],
    name: 'SafeERC20FailedOperation',
  },
  {
    type: 'error',
    inputs: [
      { name: 'signer', internalType: 'address', type: 'address' },
      { name: 'customer', internalType: 'address', type: 'address' },
    ],
    name: 'SignerAlreadyBound',
  },
  {
    type: 'error',
    inputs: [
      { name: 'signer', internalType: 'address', type: 'address' },
      { name: 'thawEnd', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'SignerAlreadyThawing',
  },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'SignerCapReached',
  },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'SignerExpired',
  },
  {
    type: 'error',
    inputs: [
      { name: 'signer', internalType: 'address', type: 'address' },
      { name: 'host', internalType: 'address', type: 'address' },
    ],
    name: 'SignerHostMismatch',
  },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'SignerNotAuthorized',
  },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'SignerNotThawing',
  },
  {
    type: 'error',
    inputs: [{ name: 'deadline', internalType: 'uint256', type: 'uint256' }],
    name: 'SignerProofExpired',
  },
  {
    type: 'error',
    inputs: [{ name: 'signer', internalType: 'address', type: 'address' }],
    name: 'SignerSpendCapReached',
  },
  {
    type: 'error',
    inputs: [
      { name: 'signer', internalType: 'address', type: 'address' },
      { name: 'thawEnd', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'SignerStillThawing',
  },
  {
    type: 'error',
    inputs: [{ name: 'period', internalType: 'uint64', type: 'uint64' }],
    name: 'SignerThawPeriodOutOfRange',
  },
  {
    type: 'error',
    inputs: [{ name: 'str', internalType: 'string', type: 'string' }],
    name: 'StringTooLong',
  },
  {
    type: 'error',
    inputs: [
      { name: 'amount', internalType: 'uint256', type: 'uint256' },
      { name: 'room', internalType: 'uint256', type: 'uint256' },
    ],
    name: 'TotalDepositCapExceeded',
  },
  {
    type: 'error',
    inputs: [{ name: 'timestamp', internalType: 'uint64', type: 'uint64' }],
    name: 'VoucherFromFuture',
  },
  {
    type: 'error',
    inputs: [{ name: 'delay', internalType: 'uint64', type: 'uint64' }],
    name: 'WithdrawalDelayOutOfRange',
  },
  {
    type: 'error',
    inputs: [
      { name: 'account', internalType: 'address', type: 'address' },
      { name: 'unlockAt', internalType: 'uint64', type: 'uint64' },
    ],
    name: 'WithdrawalLocked',
  },
  { type: 'error', inputs: [], name: 'ZeroAddress' },
  { type: 'error', inputs: [], name: 'ZeroAmount' },
] as const

//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// Usdc
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

export const usdcAbi = [
  {
    type: 'event',
    inputs: [
      { name: 'owner', type: 'address', indexed: true },
      { name: 'spender', type: 'address', indexed: true },
      { name: 'value', type: 'uint256', indexed: false },
    ],
    name: 'Approval',
  },
  {
    type: 'event',
    inputs: [
      { name: 'from', type: 'address', indexed: true },
      { name: 'to', type: 'address', indexed: true },
      { name: 'value', type: 'uint256', indexed: false },
    ],
    name: 'Transfer',
  },
  {
    type: 'function',
    inputs: [
      { name: 'owner', type: 'address' },
      { name: 'spender', type: 'address' },
    ],
    name: 'allowance',
    outputs: [{ type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    name: 'approve',
    outputs: [{ type: 'bool' }],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [{ name: 'account', type: 'address' }],
    name: 'balanceOf',
    outputs: [{ type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'decimals',
    outputs: [{ type: 'uint8' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'name',
    outputs: [{ type: 'string' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'symbol',
    outputs: [{ type: 'string' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [],
    name: 'totalSupply',
    outputs: [{ type: 'uint256' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    inputs: [
      { name: 'recipient', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    name: 'transfer',
    outputs: [{ type: 'bool' }],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    inputs: [
      { name: 'sender', type: 'address' },
      { name: 'recipient', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    name: 'transferFrom',
    outputs: [{ type: 'bool' }],
    stateMutability: 'nonpayable',
  },
] as const

//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// Action
//////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__
 */
export const readSnapflowDepositRouter = /*#__PURE__*/ createReadContract({
  abi: snapflowDepositRouterAbi,
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `functionName` set to `"autoTopUpOf"`
 */
export const readSnapflowDepositRouterAutoTopUpOf =
  /*#__PURE__*/ createReadContract({
    abi: snapflowDepositRouterAbi,
    functionName: 'autoTopUpOf',
  })

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `functionName` set to `"escrow"`
 */
export const readSnapflowDepositRouterEscrow = /*#__PURE__*/ createReadContract(
  { abi: snapflowDepositRouterAbi, functionName: 'escrow' },
)

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `functionName` set to `"token"`
 */
export const readSnapflowDepositRouterToken = /*#__PURE__*/ createReadContract({
  abi: snapflowDepositRouterAbi,
  functionName: 'token',
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__
 */
export const writeSnapflowDepositRouter = /*#__PURE__*/ createWriteContract({
  abi: snapflowDepositRouterAbi,
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `functionName` set to `"autoTopUp"`
 */
export const writeSnapflowDepositRouterAutoTopUp =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowDepositRouterAbi,
    functionName: 'autoTopUp',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `functionName` set to `"depositWithAuthorization"`
 */
export const writeSnapflowDepositRouterDepositWithAuthorization =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowDepositRouterAbi,
    functionName: 'depositWithAuthorization',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `functionName` set to `"depositWithPermit"`
 */
export const writeSnapflowDepositRouterDepositWithPermit =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowDepositRouterAbi,
    functionName: 'depositWithPermit',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `functionName` set to `"disableAutoTopUp"`
 */
export const writeSnapflowDepositRouterDisableAutoTopUp =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowDepositRouterAbi,
    functionName: 'disableAutoTopUp',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `functionName` set to `"setAutoTopUp"`
 */
export const writeSnapflowDepositRouterSetAutoTopUp =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowDepositRouterAbi,
    functionName: 'setAutoTopUp',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__
 */
export const simulateSnapflowDepositRouter =
  /*#__PURE__*/ createSimulateContract({ abi: snapflowDepositRouterAbi })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `functionName` set to `"autoTopUp"`
 */
export const simulateSnapflowDepositRouterAutoTopUp =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowDepositRouterAbi,
    functionName: 'autoTopUp',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `functionName` set to `"depositWithAuthorization"`
 */
export const simulateSnapflowDepositRouterDepositWithAuthorization =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowDepositRouterAbi,
    functionName: 'depositWithAuthorization',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `functionName` set to `"depositWithPermit"`
 */
export const simulateSnapflowDepositRouterDepositWithPermit =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowDepositRouterAbi,
    functionName: 'depositWithPermit',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `functionName` set to `"disableAutoTopUp"`
 */
export const simulateSnapflowDepositRouterDisableAutoTopUp =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowDepositRouterAbi,
    functionName: 'disableAutoTopUp',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `functionName` set to `"setAutoTopUp"`
 */
export const simulateSnapflowDepositRouterSetAutoTopUp =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowDepositRouterAbi,
    functionName: 'setAutoTopUp',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowDepositRouterAbi}__
 */
export const watchSnapflowDepositRouterEvent =
  /*#__PURE__*/ createWatchContractEvent({ abi: snapflowDepositRouterAbi })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `eventName` set to `"AutoTopUpDisabled"`
 */
export const watchSnapflowDepositRouterAutoTopUpDisabledEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowDepositRouterAbi,
    eventName: 'AutoTopUpDisabled',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `eventName` set to `"AutoTopUpExecuted"`
 */
export const watchSnapflowDepositRouterAutoTopUpExecutedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowDepositRouterAbi,
    eventName: 'AutoTopUpExecuted',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `eventName` set to `"AutoTopUpSet"`
 */
export const watchSnapflowDepositRouterAutoTopUpSetEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowDepositRouterAbi,
    eventName: 'AutoTopUpSet',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `eventName` set to `"RelayFeePaid"`
 */
export const watchSnapflowDepositRouterRelayFeePaidEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowDepositRouterAbi,
    eventName: 'RelayFeePaid',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowDepositRouterAbi}__ and `eventName` set to `"RoutedDeposit"`
 */
export const watchSnapflowDepositRouterRoutedDepositEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowDepositRouterAbi,
    eventName: 'RoutedDeposit',
  })

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__
 */
export const readSnapflowEscrow = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"CLAIMS_FREEZE_ROLE"`
 */
export const readSnapflowEscrowClaimsFreezeRole =
  /*#__PURE__*/ createReadContract({
    abi: snapflowEscrowAbi,
    functionName: 'CLAIMS_FREEZE_ROLE',
  })

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"COMPLIANCE_ROLE"`
 */
export const readSnapflowEscrowComplianceRole =
  /*#__PURE__*/ createReadContract({
    abi: snapflowEscrowAbi,
    functionName: 'COMPLIANCE_ROLE',
  })

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"DEFAULT_ADMIN_ROLE"`
 */
export const readSnapflowEscrowDefaultAdminRole =
  /*#__PURE__*/ createReadContract({
    abi: snapflowEscrowAbi,
    functionName: 'DEFAULT_ADMIN_ROLE',
  })

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"PAUSER_ROLE"`
 */
export const readSnapflowEscrowPauserRole = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'PAUSER_ROLE',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"accountOf"`
 */
export const readSnapflowEscrowAccountOf = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'accountOf',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"availableOf"`
 */
export const readSnapflowEscrowAvailableOf = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'availableOf',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"blockOf"`
 */
export const readSnapflowEscrowBlockOf = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'blockOf',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"blockedAt"`
 */
export const readSnapflowEscrowBlockedAt = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'blockedAt',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"claimDeadlineOf"`
 */
export const readSnapflowEscrowClaimDeadlineOf =
  /*#__PURE__*/ createReadContract({
    abi: snapflowEscrowAbi,
    functionName: 'claimDeadlineOf',
  })

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"claimLimits"`
 */
export const readSnapflowEscrowClaimLimits = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'claimLimits',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"claimRoomOf"`
 */
export const readSnapflowEscrowClaimRoomOf = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'claimRoomOf',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"claimWindow"`
 */
export const readSnapflowEscrowClaimWindow = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'claimWindow',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"claimedOf"`
 */
export const readSnapflowEscrowClaimedOf = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'claimedOf',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"claimsFreeze"`
 */
export const readSnapflowEscrowClaimsFreeze = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'claimsFreeze',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"depositCaps"`
 */
export const readSnapflowEscrowDepositCaps = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'depositCaps',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"eip712Domain"`
 */
export const readSnapflowEscrowEip712Domain = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'eip712Domain',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"feeReceiver"`
 */
export const readSnapflowEscrowFeeReceiver = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'feeReceiver',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"feesAccrued"`
 */
export const readSnapflowEscrowFeesAccrued = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'feesAccrued',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"frozenBalanceOf"`
 */
export const readSnapflowEscrowFrozenBalanceOf =
  /*#__PURE__*/ createReadContract({
    abi: snapflowEscrowAbi,
    functionName: 'frozenBalanceOf',
  })

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"getRoleAdmin"`
 */
export const readSnapflowEscrowGetRoleAdmin = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'getRoleAdmin',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"hasRole"`
 */
export const readSnapflowEscrowHasRole = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'hasRole',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"hostBalanceOf"`
 */
export const readSnapflowEscrowHostBalanceOf = /*#__PURE__*/ createReadContract(
  { abi: snapflowEscrowAbi, functionName: 'hostBalanceOf' },
)

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"hostWithdrawalNonceOf"`
 */
export const readSnapflowEscrowHostWithdrawalNonceOf =
  /*#__PURE__*/ createReadContract({
    abi: snapflowEscrowAbi,
    functionName: 'hostWithdrawalNonceOf',
  })

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"maxDepositOf"`
 */
export const readSnapflowEscrowMaxDepositOf = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'maxDepositOf',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"paused"`
 */
export const readSnapflowEscrowPaused = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'paused',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"payoutChangeDelay"`
 */
export const readSnapflowEscrowPayoutChangeDelay =
  /*#__PURE__*/ createReadContract({
    abi: snapflowEscrowAbi,
    functionName: 'payoutChangeDelay',
  })

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"payoutNonceOf"`
 */
export const readSnapflowEscrowPayoutNonceOf = /*#__PURE__*/ createReadContract(
  { abi: snapflowEscrowAbi, functionName: 'payoutNonceOf' },
)

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"payoutOf"`
 */
export const readSnapflowEscrowPayoutOf = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'payoutOf',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"platformMarkupBps"`
 */
export const readSnapflowEscrowPlatformMarkupBps =
  /*#__PURE__*/ createReadContract({
    abi: snapflowEscrowAbi,
    functionName: 'platformMarkupBps',
  })

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"signerOf"`
 */
export const readSnapflowEscrowSignerOf = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'signerOf',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"signerThawPeriod"`
 */
export const readSnapflowEscrowSignerThawPeriod =
  /*#__PURE__*/ createReadContract({
    abi: snapflowEscrowAbi,
    functionName: 'signerThawPeriod',
  })

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"supportsInterface"`
 */
export const readSnapflowEscrowSupportsInterface =
  /*#__PURE__*/ createReadContract({
    abi: snapflowEscrowAbi,
    functionName: 'supportsInterface',
  })

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"token"`
 */
export const readSnapflowEscrowToken = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'token',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"totalHeld"`
 */
export const readSnapflowEscrowTotalHeld = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'totalHeld',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"unfrozenTime"`
 */
export const readSnapflowEscrowUnfrozenTime = /*#__PURE__*/ createReadContract({
  abi: snapflowEscrowAbi,
  functionName: 'unfrozenTime',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"withdrawalDelay"`
 */
export const readSnapflowEscrowWithdrawalDelay =
  /*#__PURE__*/ createReadContract({
    abi: snapflowEscrowAbi,
    functionName: 'withdrawalDelay',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__
 */
export const writeSnapflowEscrow = /*#__PURE__*/ createWriteContract({
  abi: snapflowEscrowAbi,
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"authorizeSigner"`
 */
export const writeSnapflowEscrowAuthorizeSigner =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'authorizeSigner',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"blockAccount"`
 */
export const writeSnapflowEscrowBlockAccount =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'blockAccount',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"cancelPayoutChange"`
 */
export const writeSnapflowEscrowCancelPayoutChange =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'cancelPayoutChange',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"cancelWithdrawal"`
 */
export const writeSnapflowEscrowCancelWithdrawal =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'cancelWithdrawal',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"claim"`
 */
export const writeSnapflowEscrowClaim = /*#__PURE__*/ createWriteContract({
  abi: snapflowEscrowAbi,
  functionName: 'claim',
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"claimBatch"`
 */
export const writeSnapflowEscrowClaimBatch = /*#__PURE__*/ createWriteContract({
  abi: snapflowEscrowAbi,
  functionName: 'claimBatch',
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"claimBatchAndWithdraw"`
 */
export const writeSnapflowEscrowClaimBatchAndWithdraw =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'claimBatchAndWithdraw',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"completeWithdrawal"`
 */
export const writeSnapflowEscrowCompleteWithdrawal =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'completeWithdrawal',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"depositFor"`
 */
export const writeSnapflowEscrowDepositFor = /*#__PURE__*/ createWriteContract({
  abi: snapflowEscrowAbi,
  functionName: 'depositFor',
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"freezeClaims"`
 */
export const writeSnapflowEscrowFreezeClaims =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'freezeClaims',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"grantRole"`
 */
export const writeSnapflowEscrowGrantRole = /*#__PURE__*/ createWriteContract({
  abi: snapflowEscrowAbi,
  functionName: 'grantRole',
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"lowerClaimLimits"`
 */
export const writeSnapflowEscrowLowerClaimLimits =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'lowerClaimLimits',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"lowerSignerLimit"`
 */
export const writeSnapflowEscrowLowerSignerLimit =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'lowerSignerLimit',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"pause"`
 */
export const writeSnapflowEscrowPause = /*#__PURE__*/ createWriteContract({
  abi: snapflowEscrowAbi,
  functionName: 'pause',
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"raiseSignerLimit"`
 */
export const writeSnapflowEscrowRaiseSignerLimit =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'raiseSignerLimit',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"rearmClaimsFreeze"`
 */
export const writeSnapflowEscrowRearmClaimsFreeze =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'rearmClaimsFreeze',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"recoverSurplus"`
 */
export const writeSnapflowEscrowRecoverSurplus =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'recoverSurplus',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"releaseFrozen"`
 */
export const writeSnapflowEscrowReleaseFrozen =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'releaseFrozen',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"renounceRole"`
 */
export const writeSnapflowEscrowRenounceRole =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'renounceRole',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"requestWithdrawal"`
 */
export const writeSnapflowEscrowRequestWithdrawal =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'requestWithdrawal',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"revokeRole"`
 */
export const writeSnapflowEscrowRevokeRole = /*#__PURE__*/ createWriteContract({
  abi: snapflowEscrowAbi,
  functionName: 'revokeRole',
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"revokeSigner"`
 */
export const writeSnapflowEscrowRevokeSigner =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'revokeSigner',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"setClaimLimits"`
 */
export const writeSnapflowEscrowSetClaimLimits =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'setClaimLimits',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"setDepositCaps"`
 */
export const writeSnapflowEscrowSetDepositCaps =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'setDepositCaps',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"setFeeReceiver"`
 */
export const writeSnapflowEscrowSetFeeReceiver =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'setFeeReceiver',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"setPayoutAddressWithSig"`
 */
export const writeSnapflowEscrowSetPayoutAddressWithSig =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'setPayoutAddressWithSig',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"sweepFees"`
 */
export const writeSnapflowEscrowSweepFees = /*#__PURE__*/ createWriteContract({
  abi: snapflowEscrowAbi,
  functionName: 'sweepFees',
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"thawSigner"`
 */
export const writeSnapflowEscrowThawSigner = /*#__PURE__*/ createWriteContract({
  abi: snapflowEscrowAbi,
  functionName: 'thawSigner',
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"unblockAccount"`
 */
export const writeSnapflowEscrowUnblockAccount =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'unblockAccount',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"unpause"`
 */
export const writeSnapflowEscrowUnpause = /*#__PURE__*/ createWriteContract({
  abi: snapflowEscrowAbi,
  functionName: 'unpause',
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"withdrawHost"`
 */
export const writeSnapflowEscrowWithdrawHost =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'withdrawHost',
  })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"withdrawHostWithSig"`
 */
export const writeSnapflowEscrowWithdrawHostWithSig =
  /*#__PURE__*/ createWriteContract({
    abi: snapflowEscrowAbi,
    functionName: 'withdrawHostWithSig',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__
 */
export const simulateSnapflowEscrow = /*#__PURE__*/ createSimulateContract({
  abi: snapflowEscrowAbi,
})

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"authorizeSigner"`
 */
export const simulateSnapflowEscrowAuthorizeSigner =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'authorizeSigner',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"blockAccount"`
 */
export const simulateSnapflowEscrowBlockAccount =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'blockAccount',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"cancelPayoutChange"`
 */
export const simulateSnapflowEscrowCancelPayoutChange =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'cancelPayoutChange',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"cancelWithdrawal"`
 */
export const simulateSnapflowEscrowCancelWithdrawal =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'cancelWithdrawal',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"claim"`
 */
export const simulateSnapflowEscrowClaim = /*#__PURE__*/ createSimulateContract(
  { abi: snapflowEscrowAbi, functionName: 'claim' },
)

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"claimBatch"`
 */
export const simulateSnapflowEscrowClaimBatch =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'claimBatch',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"claimBatchAndWithdraw"`
 */
export const simulateSnapflowEscrowClaimBatchAndWithdraw =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'claimBatchAndWithdraw',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"completeWithdrawal"`
 */
export const simulateSnapflowEscrowCompleteWithdrawal =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'completeWithdrawal',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"depositFor"`
 */
export const simulateSnapflowEscrowDepositFor =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'depositFor',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"freezeClaims"`
 */
export const simulateSnapflowEscrowFreezeClaims =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'freezeClaims',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"grantRole"`
 */
export const simulateSnapflowEscrowGrantRole =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'grantRole',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"lowerClaimLimits"`
 */
export const simulateSnapflowEscrowLowerClaimLimits =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'lowerClaimLimits',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"lowerSignerLimit"`
 */
export const simulateSnapflowEscrowLowerSignerLimit =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'lowerSignerLimit',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"pause"`
 */
export const simulateSnapflowEscrowPause = /*#__PURE__*/ createSimulateContract(
  { abi: snapflowEscrowAbi, functionName: 'pause' },
)

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"raiseSignerLimit"`
 */
export const simulateSnapflowEscrowRaiseSignerLimit =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'raiseSignerLimit',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"rearmClaimsFreeze"`
 */
export const simulateSnapflowEscrowRearmClaimsFreeze =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'rearmClaimsFreeze',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"recoverSurplus"`
 */
export const simulateSnapflowEscrowRecoverSurplus =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'recoverSurplus',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"releaseFrozen"`
 */
export const simulateSnapflowEscrowReleaseFrozen =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'releaseFrozen',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"renounceRole"`
 */
export const simulateSnapflowEscrowRenounceRole =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'renounceRole',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"requestWithdrawal"`
 */
export const simulateSnapflowEscrowRequestWithdrawal =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'requestWithdrawal',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"revokeRole"`
 */
export const simulateSnapflowEscrowRevokeRole =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'revokeRole',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"revokeSigner"`
 */
export const simulateSnapflowEscrowRevokeSigner =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'revokeSigner',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"setClaimLimits"`
 */
export const simulateSnapflowEscrowSetClaimLimits =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'setClaimLimits',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"setDepositCaps"`
 */
export const simulateSnapflowEscrowSetDepositCaps =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'setDepositCaps',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"setFeeReceiver"`
 */
export const simulateSnapflowEscrowSetFeeReceiver =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'setFeeReceiver',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"setPayoutAddressWithSig"`
 */
export const simulateSnapflowEscrowSetPayoutAddressWithSig =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'setPayoutAddressWithSig',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"sweepFees"`
 */
export const simulateSnapflowEscrowSweepFees =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'sweepFees',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"thawSigner"`
 */
export const simulateSnapflowEscrowThawSigner =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'thawSigner',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"unblockAccount"`
 */
export const simulateSnapflowEscrowUnblockAccount =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'unblockAccount',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"unpause"`
 */
export const simulateSnapflowEscrowUnpause =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'unpause',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"withdrawHost"`
 */
export const simulateSnapflowEscrowWithdrawHost =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'withdrawHost',
  })

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `functionName` set to `"withdrawHostWithSig"`
 */
export const simulateSnapflowEscrowWithdrawHostWithSig =
  /*#__PURE__*/ createSimulateContract({
    abi: snapflowEscrowAbi,
    functionName: 'withdrawHostWithSig',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__
 */
export const watchSnapflowEscrowEvent = /*#__PURE__*/ createWatchContractEvent({
  abi: snapflowEscrowAbi,
})

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"AccountBlocked"`
 */
export const watchSnapflowEscrowAccountBlockedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'AccountBlocked',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"AccountUnblocked"`
 */
export const watchSnapflowEscrowAccountUnblockedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'AccountUnblocked',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"ClaimLimitsSet"`
 */
export const watchSnapflowEscrowClaimLimitsSetEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'ClaimLimitsSet',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"ClaimResult"`
 */
export const watchSnapflowEscrowClaimResultEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'ClaimResult',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"Claimed"`
 */
export const watchSnapflowEscrowClaimedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'Claimed',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"ClaimsFreezeRearmed"`
 */
export const watchSnapflowEscrowClaimsFreezeRearmedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'ClaimsFreezeRearmed',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"ClaimsFrozen"`
 */
export const watchSnapflowEscrowClaimsFrozenEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'ClaimsFrozen',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"DepositCapsSet"`
 */
export const watchSnapflowEscrowDepositCapsSetEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'DepositCapsSet',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"Deposited"`
 */
export const watchSnapflowEscrowDepositedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'Deposited',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"EIP712DomainChanged"`
 */
export const watchSnapflowEscrowEip712DomainChangedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'EIP712DomainChanged',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"FeeReceiverSet"`
 */
export const watchSnapflowEscrowFeeReceiverSetEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'FeeReceiverSet',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"FeesSwept"`
 */
export const watchSnapflowEscrowFeesSweptEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'FeesSwept',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"Frozen"`
 */
export const watchSnapflowEscrowFrozenEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'Frozen',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"FrozenReleased"`
 */
export const watchSnapflowEscrowFrozenReleasedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'FrozenReleased',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"HostWithdrawn"`
 */
export const watchSnapflowEscrowHostWithdrawnEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'HostWithdrawn',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"Paused"`
 */
export const watchSnapflowEscrowPausedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'Paused',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"PayoutAddressSet"`
 */
export const watchSnapflowEscrowPayoutAddressSetEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'PayoutAddressSet',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"PayoutChangeCancelled"`
 */
export const watchSnapflowEscrowPayoutChangeCancelledEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'PayoutChangeCancelled',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"PayoutChangeScheduled"`
 */
export const watchSnapflowEscrowPayoutChangeScheduledEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'PayoutChangeScheduled',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"RelayFeePaid"`
 */
export const watchSnapflowEscrowRelayFeePaidEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'RelayFeePaid',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"RoleAdminChanged"`
 */
export const watchSnapflowEscrowRoleAdminChangedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'RoleAdminChanged',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"RoleGranted"`
 */
export const watchSnapflowEscrowRoleGrantedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'RoleGranted',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"RoleRevoked"`
 */
export const watchSnapflowEscrowRoleRevokedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'RoleRevoked',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"SignerAuthorized"`
 */
export const watchSnapflowEscrowSignerAuthorizedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'SignerAuthorized',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"SignerLimitLowerScheduled"`
 */
export const watchSnapflowEscrowSignerLimitLowerScheduledEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'SignerLimitLowerScheduled',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"SignerLimitRaised"`
 */
export const watchSnapflowEscrowSignerLimitRaisedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'SignerLimitRaised',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"SignerRevoked"`
 */
export const watchSnapflowEscrowSignerRevokedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'SignerRevoked',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"SignerThawed"`
 */
export const watchSnapflowEscrowSignerThawedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'SignerThawed',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"SurplusRecovered"`
 */
export const watchSnapflowEscrowSurplusRecoveredEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'SurplusRecovered',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"Unpaused"`
 */
export const watchSnapflowEscrowUnpausedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'Unpaused',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"WithdrawalCancelled"`
 */
export const watchSnapflowEscrowWithdrawalCancelledEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'WithdrawalCancelled',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"WithdrawalRequested"`
 */
export const watchSnapflowEscrowWithdrawalRequestedEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'WithdrawalRequested',
  })

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link snapflowEscrowAbi}__ and `eventName` set to `"Withdrawn"`
 */
export const watchSnapflowEscrowWithdrawnEvent =
  /*#__PURE__*/ createWatchContractEvent({
    abi: snapflowEscrowAbi,
    eventName: 'Withdrawn',
  })

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link usdcAbi}__
 */
export const readUsdc = /*#__PURE__*/ createReadContract({ abi: usdcAbi })

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link usdcAbi}__ and `functionName` set to `"allowance"`
 */
export const readUsdcAllowance = /*#__PURE__*/ createReadContract({
  abi: usdcAbi,
  functionName: 'allowance',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link usdcAbi}__ and `functionName` set to `"balanceOf"`
 */
export const readUsdcBalanceOf = /*#__PURE__*/ createReadContract({
  abi: usdcAbi,
  functionName: 'balanceOf',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link usdcAbi}__ and `functionName` set to `"decimals"`
 */
export const readUsdcDecimals = /*#__PURE__*/ createReadContract({
  abi: usdcAbi,
  functionName: 'decimals',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link usdcAbi}__ and `functionName` set to `"name"`
 */
export const readUsdcName = /*#__PURE__*/ createReadContract({
  abi: usdcAbi,
  functionName: 'name',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link usdcAbi}__ and `functionName` set to `"symbol"`
 */
export const readUsdcSymbol = /*#__PURE__*/ createReadContract({
  abi: usdcAbi,
  functionName: 'symbol',
})

/**
 * Wraps __{@link readContract}__ with `abi` set to __{@link usdcAbi}__ and `functionName` set to `"totalSupply"`
 */
export const readUsdcTotalSupply = /*#__PURE__*/ createReadContract({
  abi: usdcAbi,
  functionName: 'totalSupply',
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link usdcAbi}__
 */
export const writeUsdc = /*#__PURE__*/ createWriteContract({ abi: usdcAbi })

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link usdcAbi}__ and `functionName` set to `"approve"`
 */
export const writeUsdcApprove = /*#__PURE__*/ createWriteContract({
  abi: usdcAbi,
  functionName: 'approve',
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link usdcAbi}__ and `functionName` set to `"transfer"`
 */
export const writeUsdcTransfer = /*#__PURE__*/ createWriteContract({
  abi: usdcAbi,
  functionName: 'transfer',
})

/**
 * Wraps __{@link writeContract}__ with `abi` set to __{@link usdcAbi}__ and `functionName` set to `"transferFrom"`
 */
export const writeUsdcTransferFrom = /*#__PURE__*/ createWriteContract({
  abi: usdcAbi,
  functionName: 'transferFrom',
})

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link usdcAbi}__
 */
export const simulateUsdc = /*#__PURE__*/ createSimulateContract({
  abi: usdcAbi,
})

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link usdcAbi}__ and `functionName` set to `"approve"`
 */
export const simulateUsdcApprove = /*#__PURE__*/ createSimulateContract({
  abi: usdcAbi,
  functionName: 'approve',
})

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link usdcAbi}__ and `functionName` set to `"transfer"`
 */
export const simulateUsdcTransfer = /*#__PURE__*/ createSimulateContract({
  abi: usdcAbi,
  functionName: 'transfer',
})

/**
 * Wraps __{@link simulateContract}__ with `abi` set to __{@link usdcAbi}__ and `functionName` set to `"transferFrom"`
 */
export const simulateUsdcTransferFrom = /*#__PURE__*/ createSimulateContract({
  abi: usdcAbi,
  functionName: 'transferFrom',
})

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link usdcAbi}__
 */
export const watchUsdcEvent = /*#__PURE__*/ createWatchContractEvent({
  abi: usdcAbi,
})

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link usdcAbi}__ and `eventName` set to `"Approval"`
 */
export const watchUsdcApprovalEvent = /*#__PURE__*/ createWatchContractEvent({
  abi: usdcAbi,
  eventName: 'Approval',
})

/**
 * Wraps __{@link watchContractEvent}__ with `abi` set to __{@link usdcAbi}__ and `eventName` set to `"Transfer"`
 */
export const watchUsdcTransferEvent = /*#__PURE__*/ createWatchContractEvent({
  abi: usdcAbi,
  eventName: 'Transfer',
})
