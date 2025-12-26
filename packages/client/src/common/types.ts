import type {
  ContractCallTxOptions,
  ContractDeployTxOptions,
  FinishedTxData,
  StacksSessionState,
  StxTransferTxOptions,
} from 'micro-stacks/connect';
import type { StacksNetwork } from 'micro-stacks/network';
import type { ClientStorage } from './storage';
import { Status, StatusKeys, TxType } from './constants';
import { ChainID } from 'micro-stacks/network';
import { SignedOptionsWithOnHandlers } from 'micro-stacks/connect';
import { ClarityValue } from 'micro-stacks/clarity';

export interface AppDetails {
  /** A human-readable name for your application */
  name: string;
  /** A full URL that resolves to an image icon for your application */
  icon: string;
}

export type ContractCallParams = Omit<
  ContractCallTxOptions,
  'network' | 'privateKey' | 'appDetails' | 'stxAddress'
> & {
  onFinish?: (payload: FinishedTxData) => void;
  onCancel?: (error?: string) => void;
};
export type StxTransferParams = Omit<
  StxTransferTxOptions,
  'network' | 'privateKey' | 'appDetails' | 'stxAddress'
> & {
  onFinish?: (payload: FinishedTxData) => void;
  onCancel?: (error?: string) => void;
};
export type ContractDeployParams = Omit<
  ContractDeployTxOptions,
  'network' | 'privateKey' | 'appDetails' | 'stxAddress'
> & {
  onFinish?: (payload: FinishedTxData) => void;
  onCancel?: (error?: string) => void;
};

export interface SignTransactionRequest {
  (type: TxType.ContractDeploy, params: ContractDeployParams): Promise<FinishedTxData | undefined>;

  (type: TxType.ContractCall, params: ContractCallParams): Promise<FinishedTxData | undefined>;

  (type: TxType.TokenTransfer, params: StxTransferParams): Promise<FinishedTxData | undefined>;
}

type getInitialState = (key: string) => string | undefined;

export interface DebugOptions {
  disableAppPrivateKey?: boolean;
}

export interface WalletConnectConfig {
  /**
   * projectId
   * WalletConnect Cloud project ID from cloud.walletconnect.com
   */
  projectId: string;
  /**
   * chains
   * Optional array of CAIP-2 chain IDs to support
   * Defaults to ['stacks:1', 'stacks:2147483648'] (mainnet and testnet)
   */
  chains?: string[];
  /**
   * methods
   * Optional array of RPC methods to support
   * Defaults to ['stacks_signTransaction', 'stacks_signMessage', 'stacks_signStructuredData', 'stacks_getAccounts']
   */
  methods?: string[];
  /**
   * events
   * Optional array of events to listen for
   * Defaults to ['accountsChanged', 'chainChanged']
   */
  events?: string[];
  /**
   * onDisplayUri
   * Callback function that receives the WalletConnect URI for QR code display
   * @param uri - WalletConnect connection URI
   */
  onDisplayUri?: (uri: string) => void;
}

export interface ClientConfig {
  /**
   * appName
   * The name of the application. Required if interacting with a wallet.
   */
  appName?: string;
  /**
   * appIconUrl
   * A URL pointing to an icon for the application. Required if interacting with a wallet.
   */
  appIconUrl?: string;
  /**
   * storage
   * getItem: <Value = V>(key: string, defaultValue?: Value | null) => Value | null;
   * setItem: <Value>(key: string, value: Value | null) => void;
   * removeItem: (key: string) => void;
   */
  storage?: ClientStorage;
  /**
   * network
   * `testnet`, `mainnnet` or instance StacksNetwork
   */
  network?: 'testnet' | 'mainnet' | StacksNetwork;
  /**
   * enableNetworkSwitching
   * `true` or `false`
   * Allows for the user in-app to switch networks
   */
  enableNetworkSwitching?: boolean;
  /**
   * dehydratedState
   * A string value of dehydrated state (via client.dehydrate())
   * OR a getter function: (key: string) => string | undefined
   */
  dehydratedState?: string | getInitialState;
  /**
   * onPersistState
   * Function that consumes dehydrated client state when state changes
   * Useful if you need to sync external storage to state changes e.g.: cookie session storage
   * @param dehydratedState - string serialized state
   */
  onPersistState?: (dehydratedState: string) => void | Promise<void>;
  /**
   * onSignOut
   * Fires when a session is signed out
   * Useful if you need to destroy some synced session e.g.: cookie session storage
   */
  onSignOut?: () => void;
  /**
   * onAuthentication
   * Function that fires on a successful authentication.
   * @param payload - StacksSessionState returned from the wallet
   */
  onAuthentication?: (payload: StacksSessionState) => void;
  /**
   * onNoWalletFound
   * Function that fires on when an action is attempted but there is no
   * instance of `StacksProvider` (user needs to install a wallet)
   */
  onNoWalletFound?: () => void | Promise<void>;
  /**
   * walletConnect
   * WalletConnect configuration for mobile wallet support
   * Enables connection to mobile wallets like Xverse via WalletConnect protocol
   */
  walletConnect?: WalletConnectConfig;
  fetcher?: (input: RequestInfo, init?: RequestInit) => Promise<Response>;
}

export interface Account {
  appPrivateKey?: string;
  address: [version: number, hash: string];
  decentralizedID?: string;
  profile_url?: string;
}

export type State = {
  appName?: string;
  appIconUrl?: string;
  statuses: {
    [StatusKeys.Authentication]: Status;
    [StatusKeys.TransactionSigning]: Status;
    [StatusKeys.MessageSigning]: Status;
    [StatusKeys.StructuredMessageSigning]: Status;
  };
  network: StacksNetwork;
  currentAccountIndex: number;
  accounts: Account[];
  // actions
  onPersistState?: ClientConfig['onPersistState'];
  onSignOut?: ClientConfig['onSignOut'];
  onAuthentication?: ClientConfig['onAuthentication'];
  onNoWalletFound?: ClientConfig['onNoWalletFound'];
};

export type OpenSignMessageParams = SignedOptionsWithOnHandlers<{ message: string }>;

export interface StructuredDataDomainTuple {
  name?: string;
  version?: string;
  chainId?: ChainID;
}

export type OpenSignStructuredMessageParams = SignedOptionsWithOnHandlers<{
  message: string | ClarityValue;
  domain?: StructuredDataDomainTuple;
}>;

interface SerializedAccount {
  appPrivateKey: null | string;
  address: string;
  profile_url: string;
}

type AccountsTuple = [currentAccountIndex: number, accounts: SerializedAccount[]];

export type DehydratedState = [
  network: [chainId: number, apiUrl: string],
  accounts: AccountsTuple,
  version: number
];
