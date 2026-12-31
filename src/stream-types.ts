import type { Bar } from '../generated/src/models/Bar'
import type { BarTimeframe } from '../generated/src/models/BarTimeframe'
import type { Order } from '../generated/src/models/Order'
import type { Position } from '../generated/src/models/Position'
import type { Quote } from '../generated/src/models/Quote'

/**
 * The messages of the streaming API, named and typed the way the REST answers are: camelCase names (`connectionAccountId`,
 * `brokerSlug`), times as `Date`, decimals as strings. An event has `ts`, `subscriptions`, `context`, `channel`, `event`, `occurredAt` and `data`, whose
 * members are named objects: `data.order` and `data.quote` are the REST models `Order` and `Quote` themselves (`data.bar` is the REST `Bar` and what
 * names its series), so the code that reads a REST answer reads a streamed one. A value the SDK does not know stays what it is, and so does a member
 * it does not know. (The wire spells the names with underscores, as the Stream messages page of the docs shows: the SDK converts them for you.)
 */

/** A closed set the API may grow: the members are typed, any other value the server sends is kept as it is. */
export type Tolerant<T extends string> = T | (string & {})

export type StreamEndpointName = 'market' | 'trading' | 'events'
export type StreamChannelValue = Tolerant<
    | 'quotes'
    | 'bars'
    | 'orders'
    | 'positions'
    | 'signals'
    | 'trades'
    | 'analytics'
>
export type AccountMode = Tolerant<'paper' | 'live'>

/**
 * Whose a message is: a connection account of yours (`connectionAccountId`, `mode` and the two slugs), a market data source of
 * TradersPost (`source`) or your TradersPost account (`accountId`). Only the members of that one are set.
 */
export interface StreamContext {
    connectionAccountId?: string
    mode?: AccountMode
    brokerSlug?: string
    platformBrokerSlug?: string
    /** The id of a market data source (`massive`). */
    source?: string
    /** The id of your TradersPost account. */
    accountId?: string
}

export interface HelloAccount {
    connectionAccountId: string
    mode: AccountMode
    brokerSlug: string
    platformBrokerSlug: string
    channels: StreamChannelValue[]
}

export interface HelloMessage {
    type: 'hello'
    ts: Date
    protocol: string
    sessionId: string
    /** When the session of this socket ends unless it is renewed (the SDK renews it for you). */
    expiresAt: Date
    heartbeatIntervalMs: number
    limits: {
        maxSubscriptions: number
        maxSymbols: number
        maxMessageBytes: number
    }
    accounts: HelloAccount[]
    sources?: { source: string; channels: StreamChannelValue[] }[]
}

export interface SubscribedMessage {
    type: 'subscribed'
    id?: string
    subscriptionId: string
    accounts?: unknown[]
    rejectedSymbols?: { symbol: string; reason?: string; code?: string }[]
    minIntervalMs?: number
}

export interface UnsubscribedMessage {
    type: 'unsubscribed'
    id?: string
    subscriptionId?: string
}

export interface ModifiedMessage {
    type: 'modified'
    id?: string
    subscriptionId?: string
    [field: string]: unknown
}

export interface QuoteMessage {
    type: 'quote'
    ts: Date
    subscriptions: string[]
    context: StreamContext
    channel: 'quotes'
    event: string | null
    /** When the source says it happened; null when it does not say. */
    occurredAt: Date | null
    /** `quote` has the shape of `client.quotes.get()`. */
    data: { quote: Quote; [member: string]: unknown }
}

/** A bar of the stream: the `Bar` that `client.bars.list()` returns, with the series it belongs to and whether it is over. */
export interface StreamBar extends Bar {
    symbol: string
    timeframe: Tolerant<BarTimeframe>
    /** The hours the series covers: `regular` or `extended` for stocks, `continuous` for every other market. */
    session: Tolerant<'regular' | 'extended' | 'continuous'>
    /** False while the bar is forming. */
    closed: boolean
}

/**
 * A candlestick bar, forming or closed. It is the whole bar: replace the one you hold with the same `data.bar.time`. A closed bar can be
 * sent again, corrected. Bars missed while disconnected are not sent again: read them with `client.bars` after a `stream.connected`
 * event whose `reconnected` is true.
 */
export interface BarMessage {
    type: 'bar'
    ts: Date
    subscriptions: string[]
    context: StreamContext
    channel: 'bars'
    event: string | null
    /** When the source says it happened; null when it does not say. */
    occurredAt: Date | null
    data: { bar: StreamBar; [member: string]: unknown }
}

/** What one fill of an order was. */
export interface OrderFill {
    /** The broker's id of the execution. */
    executionId?: string
    /** The quantity of this fill, a decimal string. */
    quantity: string
    /** The price of this fill, a decimal string. */
    price: string
    [field: string]: unknown
}

/** What changed on an order. */
export type OrderEvent = Tolerant<
    | 'created'
    | 'updated'
    | 'partially_filled'
    | 'filled'
    | 'canceled'
    | 'rejected'
    | 'expired'
    | 'replaced'
>

/** An order changed: `data.order` is the complete order after the change, as `client.orders.get()` shows it. */
export interface OrderMessage {
    type: 'order'
    ts: Date
    seq?: number
    subscriptions: string[]
    context: StreamContext
    channel: 'orders'
    event: OrderEvent
    /** When the broker says it happened; null when it does not say. */
    occurredAt: Date | null
    data: {
        order: Order
        /** What filled; null when the change was not a fill. */
        fill: OrderFill | null
        [member: string]: unknown
    }
    [field: string]: unknown
}

/**
 * A change to one position: not a full `Position` (no market value or profit and loss; compute those from quotes). `closed` is true when
 * the position no longer exists, and `averageEntryPrice` is null when the broker does not say.
 */
export interface PositionChange {
    symbol: string
    assetClass?: string
    side: Tolerant<'long' | 'short'>
    /** Negative for a short, a decimal string. */
    quantity: string
    closed: boolean
    averageEntryPrice?: string | null
}

/** A change to one position. */
export interface PositionMessage {
    type: 'position'
    ts: Date
    seq?: number
    subscriptions: string[]
    context: StreamContext
    channel: 'positions'
    event: string | null
    /** When the broker says it happened; null when it does not say. */
    occurredAt: Date | null
    data: { position: PositionChange; [member: string]: unknown }
    [field: string]: unknown
}

/** The full state of the orders or the positions of one account; it is whole when `parts` chunks sharing one `seq` have arrived. */
export interface SnapshotMessage {
    type: 'snapshot'
    ts: Date
    seq: number
    asOf?: Date
    reason?: Tolerant<
        | 'subscribe'
        | 'upstream_reconnected'
        | 'client_requested'
        | 'access_changed'
    >
    part?: number
    parts?: number
    subscriptions: string[]
    context: StreamContext
    channel: Tolerant<'orders' | 'positions'>
    event: string | null
    occurredAt: Date | null
    /** The list the `channel` names; the other one is not there. */
    data: {
        orders?: Order[]
        positions?: Position[]
        [member: string]: unknown
    }
    [field: string]: unknown
}

/** How the upstream of a channel stands. */
export interface StreamStatus {
    state: Tolerant<'connecting' | 'open' | 'reconnecting' | 'closed'>
    /** Why it is not `open`; null when it is, and when no reason is known. */
    reason: Tolerant<
        | 'auth_failed'
        | 'connection_limit'
        | 'insufficient_subscription'
        | 'symbol_limit'
        | 'misconfigured'
        | 'invalid_message'
        | 'upstream'
        | 'session_unavailable'
        | 'access_revoked'
    > | null
    /** When it entered the state. */
    since: Date
    [field: string]: unknown
}

/**
 * The state of the upstream of one channel, for whoever `context` names: a connection account, a market data source (`source`) or, for a channel
 * of app events (`signals`, `trades`), your TradersPost account (`accountId`): while that one is not `open` you miss events, and none of them is sent later.
 */
export interface StatusMessage {
    type: 'status'
    ts: Date
    subscriptions: string[]
    context: StreamContext
    /** The channel the status is about. */
    channel: StreamChannelValue
    event: string | null
    /** The same as `data.status.since`. */
    occurredAt: Date | null
    data: { status: StreamStatus; [member: string]: unknown }
    [field: string]: unknown
}

/** What changed in what the token may stream. */
export interface StreamAccess {
    added: HelloAccount[]
    removed: {
        connectionAccountId: string
        mode: AccountMode
        reason: string
    }[]
    /** For equality only: it does not rise. */
    grantVersion: number
    [field: string]: unknown
}

/** The accounts the token may stream changed. It is about the whole connection, so `subscriptions` is empty, and `context`, `channel`, `event` and `occurredAt` are null. */
export interface AccessChangedMessage {
    type: 'access.changed'
    ts: Date
    subscriptions: string[]
    context: StreamContext | null
    channel: StreamChannelValue | null
    event: string | null
    occurredAt: Date | null
    data: { access: StreamAccess; [member: string]: unknown }
    [field: string]: unknown
}

export interface ReauthorizedMessage {
    type: 'reauthorized'
    id?: string
    expiresAt: Date
}

export interface GoodbyeMessage {
    type: 'goodbye'
    reason?: Tolerant<
        | 'going_away'
        | 'replaced'
        | 'session_expired'
        | 'access_removed'
        | 'idle'
    >
    reconnectAfterMs?: number
}

/** The answer to a command that was refused; the socket stays open. */
export interface ErrorMessage {
    type: 'error'
    id?: string
    code: Tolerant<
        | 'invalid_command'
        | 'limit_exceeded'
        | 'wrong_endpoint'
        | 'insufficient_scope'
        | 'validation_failed'
        | 'not_found'
    >
    message?: string
    [field: string]: unknown
}

/** The ids of a signal, to read it with over REST. */
export interface StreamSignal {
    id: string
    webhookId: string
    [field: string]: unknown
}

/** The ids and the status of a trade, to read it with over REST. */
export interface StreamTrade {
    id: string
    /** The strategy subscription the trade is of. */
    subscriptionId: string
    strategyId: string
    status: string
    [field: string]: unknown
}

/** The TradersPost account whose saved Analytics results changed. */
export interface StreamAnalytics {
    id: string
    [field: string]: unknown
}

/** What an app event is about, under the `type` the server sent; a newer kind has its own member. The names are camelCase. */
export interface AppEventData {
    signal?: StreamSignal
    trade?: StreamTrade
    analytics?: StreamAnalytics
    [member: string]: unknown
}

/**
 * Something that happened on your TradersPost account (a signal received, a trade done), from the events endpoint. Its `type` is
 * always `app.event`, so that a `switch` on `type` still narrows; `messageType` is the `type` the server sent (`signal`, `trade`,
 * ...). New kinds and new `event` values are added over time. A repeat has the same `eventId`; a missed event is not sent again.
 */
export interface AppEventMessage {
    type: 'app.event'
    messageType: string
    ts: Date
    subscriptions: string[]
    /** Your TradersPost account, in `accountId`. */
    context: StreamContext & { accountId: string }
    /** The channel: `signals`, `trades`, `analytics`, or a newer one. */
    channel: Tolerant<'signals' | 'trades' | 'analytics'>
    /** What happened: `created`, `submitted`, `failed`, or a newer value. */
    event: string
    eventId: string
    /** When it happened; null when the server does not say. */
    occurredAt: Date | null
    data: AppEventData
    [field: string]: unknown
}

/**
 * A message of a type this version of the SDK does not know, or one that does not read as its type: never an error. The members of an event are
 * here, each null when the message has none that can be read (it may be no event), and the JSON as it came is in `raw`.
 */
export interface UnknownMessage {
    type: 'unknown'
    /** The `type` the server sent. */
    messageType: string | null
    ts: Date | null
    subscriptions: string[] | null
    context: StreamContext | null
    channel: string | null
    event: string | null
    occurredAt: Date | null
    /** The `data` of the wire as it came: its names have underscores. */
    data: Record<string, unknown> | null
    /** The whole message, or the text of a frame that is not JSON. */
    raw: unknown
}

export type ServerMessage =
    | HelloMessage
    | SubscribedMessage
    | UnsubscribedMessage
    | ModifiedMessage
    | QuoteMessage
    | BarMessage
    | OrderMessage
    | PositionMessage
    | SnapshotMessage
    | StatusMessage
    | AccessChangedMessage
    | ReauthorizedMessage
    | GoodbyeMessage
    | ErrorMessage
    | AppEventMessage
    | UnknownMessage

/** The stream's own news, which the server never sends. Their `type` starts with `stream.`. */
export interface ConnectedEvent {
    type: 'stream.connected'
    endpoint: StreamEndpointName
    /** The `sessionId` of this socket, for a support request. */
    sessionId: string
    /** `true` for a reconnect: replace what you hold with the snapshots that follow. */
    reconnected: boolean
}

export interface ReconnectingEvent {
    type: 'stream.reconnecting'
    endpoint: StreamEndpointName
    /** The attempt number this wait is for, from 1. */
    attempt: number
    delayMs: number
    /** The close code of the connection that ended; 1006 for one that never opened or went silent. */
    code: number
    reason: string
    /** What the failure was, when the connection or the session never opened. */
    error?: Error
}

export interface ClosedEvent {
    type: 'stream.closed'
    endpoint: StreamEndpointName
    code: number
    reason: string
    /** Why the SDK does not reconnect: 4403 and 4400 are errors, the rest are a decision. */
    cause:
        | 'access-removed'
        | 'protocol-error'
        | 'idle'
        | 'replaced'
        | 'no-scope'
        | 'session-refused'
        | 'subscription-refused'
        | 'handshake-refused'
    /**
     * Set when the endpoint ended with an error. The stream ends with it (it is thrown out of the iterator and rejects `start()`),
     * except for a `no-scope` of an endpoint that only `subscribe()` asked for while something else is subscribed: the rest goes on.
     */
    error?: Error
}

/** Events were dropped because the consumer was too slow: replace what you hold with the snapshots of the reconnect that follows. */
export interface GapEvent {
    type: 'stream.gap'
    endpoint: StreamEndpointName
    dropped: number
}

/** The session could not be renewed; the socket ends with its session and the stream reconnects. */
export interface RenewalFailedEvent {
    type: 'stream.renewal_failed'
    endpoint: StreamEndpointName
    error: Error
}

export type SyntheticEvent =
    | ConnectedEvent
    | ReconnectingEvent
    | ClosedEvent
    | GapEvent
    | RenewalFailedEvent

export type StreamEvent =
    | (ServerMessage & { endpoint: StreamEndpointName })
    | SyntheticEvent
