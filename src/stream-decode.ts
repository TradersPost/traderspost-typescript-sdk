import { BarFromJSON } from '../generated/src/models/Bar'
import { OrderFromJSON } from '../generated/src/models/Order'
import { PositionFromJSON } from '../generated/src/models/Position'
import { QuoteFromJSON } from '../generated/src/models/Quote'
import type {
    AppEventMessage,
    ServerMessage,
    StreamContext,
    UnknownMessage,
} from './stream-types'

/** The members of a message that are times; the wire sends them as ISO 8601 text, the SDK hands them over as `Date`, as REST does. */
const TIMES = new Set(['ts', 'since', 'asOf', 'expiresAt'])

/** The camelCase of the member names seen so far: a stream sends the same few dozen names in every message. Bounded, so a server that invented names could not grow it. */
const CAMEL = new Map<string, string>()
const CAMEL_LIMIT = 512

function camel(name: string): string {
    let converted = CAMEL.get(name)

    if (converted === undefined) {
        converted = name.replace(/_([a-z0-9])/g, (_, letter: string) =>
            letter.toUpperCase(),
        )

        if (CAMEL.size < CAMEL_LIMIT) {
            CAMEL.set(name, converted)
        }
    }

    return converted
}

function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** `connection_account_id` -> `connectionAccountId` at every depth, and the time members as `Date`. */
export function camelize(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value.map(camelize)
    }

    if (!isObject(value)) {
        return value
    }

    const out: Record<string, unknown> = {}

    for (const [key, member] of Object.entries(value)) {
        const name = camel(key)
        const time =
            TIMES.has(name) && typeof member === 'string'
                ? new Date(member)
                : undefined

        out[name] =
            time !== undefined && !Number.isNaN(time.getTime())
                ? time
                : camelize(member)
    }

    return out
}

/** A time of the wire, or null when there is none that can be read. */
function timeOf(value: unknown): Date | null {
    const time = typeof value === 'string' ? new Date(value) : undefined

    return time === undefined || Number.isNaN(time.getTime()) ? null : time
}

/** The members of an event, with `occurredAt` a `Date`, or null when the source gave no time that can be read. */
function envelope(raw: Record<string, unknown>): object {
    return {
        ...(camelize(raw) as object),
        occurredAt: timeOf(raw['occurred_at']),
    }
}

/**
 * A message of the wire as the SDK shows it: camelCase, with `Date` times, and the orders, the quote, the bar and the positions of a snapshot in its `data` read by
 * the same converters as the REST answers. Returns `undefined` for a message whose payload is not what its type says, which the stream
 * hands on as an `unknown` event with the raw JSON instead of throwing.
 */
export function decode(
    type: string,
    raw: Record<string, unknown>,
): ServerMessage | undefined {
    try {
        return convert(type, raw)
    } catch {
        return undefined
    }
}

/**
 * A frame of a type no other message claims, read by its shape, so that a new kind of app event needs no new SDK. `undefined` for a
 * frame that is not one.
 */
export function decodeAppEvent(
    type: string,
    raw: Record<string, unknown>,
): AppEventMessage | undefined {
    const { event_id: eventId, channel, event, context, data } = raw

    if (
        typeof eventId !== 'string' ||
        typeof channel !== 'string' ||
        typeof event !== 'string' ||
        !isObject(context) ||
        typeof context['account_id'] !== 'string' ||
        !isObject(data)
    ) {
        return undefined
    }

    return {
        ...(envelope(raw) as AppEventMessage),
        type: 'app.event',
        messageType: type,
    }
}

/** What can be read of a frame that is no message this version knows: the members of an event, null where it has none. */
export function decodeUnknown(raw: unknown): UnknownMessage {
    const frame = isObject(raw) ? raw : {}
    const text = (value: unknown): string | null =>
        typeof value === 'string' ? value : null
    const { subscriptions, context, data } = frame

    return {
        type: 'unknown',
        messageType: text(frame['type']),
        ts: timeOf(frame['ts']),
        subscriptions:
            Array.isArray(subscriptions) &&
            subscriptions.every(id => typeof id === 'string')
                ? subscriptions
                : null,
        context: isObject(context)
            ? (camelize(context) as StreamContext)
            : null,
        channel: text(frame['channel']),
        event: text(frame['event']),
        occurredAt: timeOf(frame['occurred_at']),
        data: isObject(data) ? data : null,
        raw,
    }
}

/** An order as the REST converter reads it: a broker that reports no `legs` has none. */
function orderOf(
    order: Record<string, unknown>,
): ReturnType<typeof OrderFromJSON> {
    return OrderFromJSON({ legs: [], ...order })
}

function convert(
    type: string,
    raw: Record<string, unknown>,
): ServerMessage | undefined {
    const { data, ...rest } = raw

    switch (type) {
        case 'quote':
        case 'bar':
        case 'order':
        case 'position':
        case 'snapshot':
        case 'status':
        case 'access.changed': {
            const read = isObject(data) ? DATA_OF[type](data) : undefined

            // The members of `data` this version does not know stay beside the ones it does.
            return read === undefined
                ? undefined
                : ({
                      ...envelope(rest),
                      data: {
                          ...(camelize(unread(data, read)) as object),
                          ...read,
                      },
                  } as ServerMessage)
        }
        default:
            return camelize(raw) as ServerMessage
    }
}

/** The members of `data` that `read` does not have. */
function unread(data: unknown, read: object): object {
    return Object.fromEntries(
        Object.entries(data as object).filter(([name]) => !(name in read)),
    )
}

/** What this version reads of the `data` of each event; undefined when it lacks what its type says. */
const DATA_OF: Record<
    | 'quote'
    | 'bar'
    | 'order'
    | 'position'
    | 'snapshot'
    | 'status'
    | 'access.changed',
    (data: Record<string, unknown>) => object | undefined
> = {
    'quote': ({ quote }) =>
        isObject(quote) ? { quote: QuoteFromJSON(quote) } : undefined,
    // The REST bar, and beside it what names the series (`symbol`, `timeframe`, `session`) and `closed`.
    'bar': ({ bar }) =>
        isObject(bar) &&
        typeof bar['symbol'] === 'string' &&
        typeof bar['closed'] === 'boolean'
            ? { bar: { ...(camelize(bar) as object), ...BarFromJSON(bar) } }
            : undefined,
    'order': ({ order, fill }) =>
        isObject(order)
            ? {
                  order: orderOf(order),
                  fill: isObject(fill) ? camelize(fill) : null,
              }
            : undefined,
    'position': ({ position }) =>
        isObject(position) && typeof position['symbol'] === 'string'
            ? { position: camelize(position) }
            : undefined,
    // A list that is not one throws, which makes the message an unknown one.
    'snapshot': ({ orders, positions }) => ({
        ...(orders === undefined
            ? {}
            : { orders: (orders as Record<string, unknown>[]).map(orderOf) }),
        ...(positions === undefined
            ? {}
            : {
                  positions: (positions as unknown[]).map(item =>
                      PositionFromJSON(item),
                  ),
              }),
    }),
    'status': ({ status }) =>
        isObject(status) && typeof status['state'] === 'string'
            ? { status: camelize(status) }
            : undefined,
    'access.changed': ({ access }) =>
        isObject(access) ? { access: camelize(access) } : undefined,
}
