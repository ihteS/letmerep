const { withAppBuildGradle } = require('expo/config-plugins');

module.exports = function withSqlcipherOpenSSL(config) {
  return withAppBuildGradle(config, (result) => {
    if (result.modResults.language !== 'groovy') {
      throw new Error('SQLCipher OpenSSL packaging requires a Groovy Android app build file');
    }
    const dependency = 'implementation("io.github.ronickg:openssl:3.3.2-1")';
    let source = result.modResults.contents;
    if (!source.includes(dependency)) {
      if ((source.match(/^dependencies \{$/gm) ?? []).length !== 1) {
        throw new Error('Could not locate the Android app dependencies block');
      }
      source = source.replace(/^dependencies \{$/m, `dependencies {\n    ${dependency}`);
    }
    const nativePackaging = `
// SQLCipher links against libcrypto.so. The OpenSSL AAR keeps it in Prefab,
// which Android does not copy into the APK's native library directory.
configurations.create('opensslNativeAar')
dependencies { opensslNativeAar('io.github.ronickg:openssl:3.3.2-1@aar') }
def opensslNativeOutput = layout.buildDirectory.dir('generated/opensslJniLibs')
def copyOpenSslNativeLibs = tasks.register('copyOpenSslNativeLibs', Copy) {
    from { zipTree(configurations.opensslNativeAar.singleFile) }
    include 'prefab/modules/crypto/libs/android.*/libcrypto.so'
    eachFile { details ->
        details.path = details.path.substring('prefab/modules/crypto/libs/android.'.length())
    }
    includeEmptyDirs = false
    into opensslNativeOutput
}
android.sourceSets.main.jniLibs.srcDir(opensslNativeOutput.get().asFile)
tasks.matching { it.name.startsWith('merge') && it.name.endsWith('JniLibFolders') }.configureEach {
    dependsOn(copyOpenSslNativeLibs)
}
`;
    if (!source.includes("tasks.register('copyOpenSslNativeLibs'")) source += nativePackaging;
    const staging = process.env.LETMEREP_CMAKE_STAGING;
    if (staging) {
      const path = staging.replaceAll('\\', '/');
      if (!/^[A-Za-z]:\/[A-Za-z0-9/_-]+$/.test(path)) throw new Error('Invalid CMake staging path');
      if ((source.match(/^android \{$/gm) ?? []).length !== 1) throw new Error('Could not locate the Android app block');
      if (!source.includes(`buildStagingDirectory '${path}'`)) {
        source = source.replace(/^android \{$/m, `android {\n    externalNativeBuild {\n        cmake {\n            buildStagingDirectory '${path}'\n        }\n    }`);
      }
    }
    result.modResults.contents = source;
    return result;
  });
};
