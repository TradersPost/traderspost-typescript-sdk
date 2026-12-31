// Bundles index.js for iOS and Android with the configuration a new React Native app has.
const { getDefaultConfig } = require('@react-native/metro-config')
const Metro = require('metro')

async function main() {
    const config = await Metro.loadConfig(
        { cwd: __dirname },
        getDefaultConfig(__dirname),
    )

    // What starts React Native itself: this app has no `react-native`, which has nothing to do with how the package is found.
    config.serializer.getModulesRunBeforeMainModule = () => []

    for (const platform of ['ios', 'android']) {
        await Metro.runBuild(config, {
            entry: 'index.js',
            platform,
            out: `${platform}.js`,
        })
    }
}

main().catch(error => {
    console.error(error)
    process.exit(1)
})
