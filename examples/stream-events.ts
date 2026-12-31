import { appEvents, createClient } from '@traderspost/sdk'

// Reads TRADERSPOST_TOKEN, which needs the scopes stream:events and, to list the trades, read:trading.
const client = createClient()

async function main(): Promise<void> {
    // App events come from the events endpoint: `signals` and `trades`, or the channels you name.
    const stream = client.stream({ subscriptions: [appEvents()] })
    // Keeps the ids of the events handled; bound it in a program that runs for long.
    const seen = new Set<string>()

    process.once('SIGINT', () => void stream.close()) // ends the loop below

    for await (const event of stream) {
        switch (event.type) {
            case 'stream.connected':
                // Nothing is replayed: read what you may have missed, after every (re)connect.
                for await (const trade of client.trades.listAll()) {
                    console.log('trade', trade.id)
                }
                break
            case 'app.event':
                if (!seen.has(event.eventId)) {
                    // An event can arrive twice.
                    seen.add(event.eventId)
                    console.log(
                        event.messageType,
                        event.event,
                        event.data.trade ?? event.data.signal,
                    )
                }
                break
        }
    }
}

main().catch(error => {
    console.error(error)
    process.exit(1)
})
