// The smallest React Native app that uses every entry point of the package: `npm run test:pack` bundles it with Metro.
import { createClient } from '@traderspost/sdk'
import { fakeClient } from '@traderspost/sdk/testing'

globalThis.app = {
    stream: createClient({ token: 't' }).stream({
        subscriptions: [{ channels: ['orders'] }],
    }),
    fake: fakeClient(),
}
