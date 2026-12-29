# Disposable Windows x64 test runner only. Uses a new folder, synthetic data and no installed product.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][ValidateRange(1,1440)][int]$Minutes,
      [switch]$IsolatedRunner)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
if (-not $IsolatedRunner -or -not [Environment]::Is64BitProcess -or $env:OS -ne 'Windows_NT') { throw 'An isolated Windows x64 runner is required.' }
$root = Join-Path ([System.IO.Path]::GetTempPath()) ('check-' + [guid]::NewGuid().ToString('N').Substring(0,12))
$records = Join-Path $root 'records'
$null = New-Item -ItemType Directory -Path $root
$null = New-Item -ItemType Directory -Path $records
$utf8 = New-Object System.Text.UTF8Encoding($false)
$tar = Join-Path $env:SystemRoot 'System32\tar.exe'
$base = '258f5c804ff9f31ddce4daa9cfd39ce809f6725d'
$nodeHash = 'c97fa376d2becdc8863fcd3ca2dd9a83a9f3468ee7ccf7a6d076ec66a645c77a'
$node = Join-Path $root 'node-v22.22.0-win-x64\node.exe'
function Get-CheckedInput([string]$Uri,[string]$File) {
  if ($Uri -notmatch '^https://(codeload\.github\.com|nodejs\.org|registry\.npmjs\.org)/') { throw 'Source not allowed' }
  $dest = Join-Path $root $File
  for ($attempt=0; $attempt -lt 3; $attempt++) {
    try { Invoke-WebRequest -Uri $Uri -UseBasicParsing -OutFile $dest -MaximumRedirection 0 -TimeoutSec 240 -ErrorAction Stop; return }
    catch { if ($attempt -eq 2) { throw }; Start-Sleep -Seconds 3 }
  }
}
function Invoke-FixtureNode([string]$NodeArgs,[int]$Limit) {
  $si = New-Object System.Diagnostics.ProcessStartInfo
  $si.FileName = $node
  $si.WorkingDirectory = $root
  $si.Arguments = $NodeArgs
  $si.UseShellExecute = $false
  $si.EnvironmentVariables.Clear()
  foreach($key in @('SystemRoot','WINDIR','SystemDrive','NUMBER_OF_PROCESSORS','PROCESSOR_ARCHITECTURE')) {
    $si.EnvironmentVariables[$key] = [Environment]::GetEnvironmentVariable($key)
  }
  foreach ($key in @('TMP','TEMP','TMPDIR','HOME','USERPROFILE','APPDATA','LOCALAPPDATA','CODEX_HOME','CODEXHOST_DATA_DIR')) { $si.EnvironmentVariables[$key] = $records }
  $si.EnvironmentVariables['TZ']='UTC'
  $si.EnvironmentVariables['CI']='true'
  $si.EnvironmentVariables['PATH']=(Join-Path $env:SystemRoot 'System32')
  $proc = [System.Diagnostics.Process]::Start($si)
  $timer = [System.Diagnostics.Stopwatch]::StartNew()
  while (-not $proc.WaitForExit(15000)) {
    if ($timer.Elapsed.TotalSeconds -gt $Limit) { $proc.Kill(); throw 'Time limit exceeded' }
    foreach ($name in @('beats.ndjson','checkpoints.ndjson')) {
      $journal = Join-Path $records $name
      if ([System.IO.File]::Exists($journal)) {
        $stream = [System.IO.File]::Open($journal,[System.IO.FileMode]::Open,[System.IO.FileAccess]::Write,[System.IO.FileShare]::ReadWrite)
        try { $stream.Flush($true) } finally { $stream.Dispose() }
      }
    }
  }
  if ($proc.ExitCode -ne 0) { throw 'Fixture failed. Keep the diagnostic directory.' }
}
Write-Output ('WORKSPACE ' + $root)
Push-Location -LiteralPath $root
try {
  Get-CheckedInput 'https://nodejs.org/dist/v22.22.0/node-v22.22.0-win-x64.zip' 'node.zip'
  if ((Get-FileHash -LiteralPath 'node.zip' -Algorithm SHA256).Hash -ne $nodeHash) { throw 'Node input mismatch' }
  & $tar -xf node.zip 'node-v22.22.0-win-x64/node.exe'
  if ($LASTEXITCODE -ne 0) { throw 'Missing runtime' }
  Get-CheckedInput ('https://codeload.github.com/BytePioneer-AI/codex-host/tar.gz/' + $base) 'source.tar.gz'
  $prefix='codex-host-'+$base+'/'
  $targets=@('package-lock.json','tsconfig.base.json','packages/shared-contracts/src','packages/mapping-store/src','packages/shared-contracts/tsconfig.json','packages/mapping-store/tsconfig.json','packages/shared-contracts/package.json','packages/mapping-store/package.json') | ForEach-Object { $prefix + $_ }
  & $tar -xzf source.tar.gz --strip-components=1 @targets
  if ($LASTEXITCODE -ne 0) { throw 'Missing source' }
  Get-CheckedInput 'https://registry.npmjs.org/typescript/-/typescript-6.0.3.tgz' 'dep-typescript.tgz'
  Get-CheckedInput 'https://registry.npmjs.org/@types/node/-/node-24.13.3.tgz' 'dep--types-node.tgz'
  Get-CheckedInput 'https://registry.npmjs.org/undici-types/-/undici-types-7.18.2.tgz' 'dep-undici-types.tgz'
  Get-CheckedInput 'https://registry.npmjs.org/zod/-/zod-4.6.7.tgz' 'dep-zod.tgz'
  $build = @'
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import assert from 'node:assert/strict';
const expected={"package-lock.json":"dde9b32fddd638b43bc939bfb31dd7b8fc85adb1","packages/mapping-store/package.json":"2cd4e5985f634fa0c204a3cf4f2530c2ea10999b","packages/mapping-store/src/antigravity-turn-repair.ts":"ca7fb91ae98fe67c10f08660f435fe32a4641151","packages/mapping-store/src/artifacts/cas.ts":"177673512881600cec0e5a8d36798101bcb285ee","packages/mapping-store/src/artifacts/comments.ts":"6f1fb0b3ffec78f02769247ed111029cc9afcac5","packages/mapping-store/src/artifacts/diff.ts":"2cb0dd1c7c625b595e4cfddb99f3bf075fa7cb1e","packages/mapping-store/src/artifacts/helpers.ts":"5c48983e1b769b3ce414065c67160ef959e0700b","packages/mapping-store/src/artifacts/index.ts":"19d8df81ce7a5c4b56a50535843dc210cac27d3a","packages/mapping-store/src/artifacts/schema.ts":"34c09316a56dc4ff7d31ddb001254bb7b7c52efe","packages/mapping-store/src/artifacts/shares.ts":"c62141895a9d4e18aa74a595697658d8f521dc9a","packages/mapping-store/src/artifacts/store.ts":"d1206fae06c91820de8f11ec170a35c02d2406a4","packages/mapping-store/src/artifacts/workspace-sync.ts":"9f499595e053805e7bc5f949a021e78022b49446","packages/mapping-store/src/delegation-mutations.ts":"d083b684c7b9377d6cf17485299f146eb3206848","packages/mapping-store/src/errors.ts":"d90c1ce3260d249e706679d2edf7e59a6b95610d","packages/mapping-store/src/failed-turns.ts":"9c38e7033e6c3eb7823391fbfc9ff37c0b9465dd","packages/mapping-store/src/group-rooms.ts":"eb583bc3fe655398772352e5b0c706be08bcef96","packages/mapping-store/src/index.ts":"536a26b70a76a94878cc815a4628479e07707bf6","packages/mapping-store/src/lock-file.ts":"20010598dccb84d551d2e597fbb2bcf30d66b9d8","packages/mapping-store/src/mapping-store.ts":"9cf7d2105dd37d7e30faa2ecce745f0b63ee0908","packages/mapping-store/src/records.ts":"ae62141cc2efbfcc07f0c743c4988200b86a76bf","packages/mapping-store/src/schedules.ts":"5067bec791a281e4d64eb20d38879bc6f72b8b8b","packages/mapping-store/src/section-definitions.ts":"5b2b42d3897759b8cf2c7d5a718fb7dd6846fcc6","packages/mapping-store/src/section-placements.ts":"f6e6cc85ae96614ba5697068c814a6e71134a96f","packages/mapping-store/src/startup-reads.ts":"c43cf5664c03588df53d129777a844d978c0ffac","packages/mapping-store/src/superseded-sessions.ts":"f4156530434702edf10e40723208e38d31312ced","packages/mapping-store/src/thread-handoffs.ts":"181fd2ac9b96faf0a4833c65a4ba1e4e6223ceb0","packages/mapping-store/src/thread-metadata-helpers.ts":"5ebeea59bde86d1e2cb21cccd1eba34f789c61ee","packages/mapping-store/src/title-source.ts":"1c8740858f597c421e8fe56de53ab77b97f3cb47","packages/mapping-store/src/turn-mappings-cache.ts":"b85c6c1cf1da774624b7f79c09446f902df9f5af","packages/mapping-store/src/ui-cards.ts":"8481e1c443895d61c05f49e9b53cb9e8c6363742","packages/mapping-store/src/url-credentials.ts":"aec75402853be6d3757cb4596bfdd1d59d243970","packages/mapping-store/tsconfig.json":"8dbf23e60dca390b4271cf3ed5ca4718bf302a48","packages/shared-contracts/package.json":"280b7e8f235c90fc8ec1324cba68887b1958e477","packages/shared-contracts/src/account-credits-presentation.ts":"ae4c03f8c54df48f989c49a29e9fcd25d06e6707","packages/shared-contracts/src/account.ts":"5bdd0b06497ad908dbd158c4efb7d7e4d0d87881","packages/shared-contracts/src/agent-role.ts":"6a37f68f85f1959d8af4843bb4fb0418de01fa4f","packages/shared-contracts/src/annual-report-pure.ts":"99ebdb1b23a4570601f6800985424e55c20d9c7e","packages/shared-contracts/src/annual-report.ts":"f2bbcf8dc929aaa175ae4a6ed2ac76d4ca8b5b38","packages/shared-contracts/src/artifact-jsx-transpiler.ts":"8cab56bb0b203513aa552bbb8be5e608928e628b","packages/shared-contracts/src/artifacts-pure.ts":"669f23207606232bb2389169902e23ee18b808ab","packages/shared-contracts/src/artifacts.ts":"dded120aa4a89541d2d45dcb9a6afdc58d5f0e92","packages/shared-contracts/src/browser-annotation-engine.ts":"fc8c47028dc007b15ab4cb1a636a14c76c5c093c","packages/shared-contracts/src/browser-annotation.ts":"c05e121066e6f1a68112e15afe7b9d6a62609781","packages/shared-contracts/src/browser-handback-notice.ts":"e1e4c01a3fd63cf8e29e14f11ed61a6b45405b9a","packages/shared-contracts/src/chrome-extension-browser.ts":"c7d5c9e18e57be36d23365be4e48466a2fc245d7","packages/shared-contracts/src/client-channel.ts":"92ee59e50f369e17395964f0f940a7a1c8f6906e","packages/shared-contracts/src/codex-accounts.ts":"6192aee90d8469673dec701b98026654d0b49ad4","packages/shared-contracts/src/codex-engine.ts":"08fd6737ae29785bdec839ac0f5f4377a0bcf82f","packages/shared-contracts/src/composer-suggestion.ts":"ed1f0d66559840fa2d42464b54ae7d90eb7098ae","packages/shared-contracts/src/console.ts":"e1a31443c3960fe8064b25e3e85b2c1732d410b0","packages/shared-contracts/src/constants.ts":"cdc57c42602ef7d67ca935682609f01bbe9f0097","packages/shared-contracts/src/credential-imports.ts":"16627189e5231c47d9c238378843cf4026c5a984","packages/shared-contracts/src/deepseek-modern-sessions.ts":"741bbc9e83a6838768b40251420c4d8b276e06a7","packages/shared-contracts/src/delegation-mention.ts":"45816b358cbb5f8764e6db4a9c899b9b8458bcb4","packages/shared-contracts/src/delegation-read.ts":"4e612527e31b98a840b8f5ead3d6d6f85f17012d","packages/shared-contracts/src/desktop-attachments.ts":"4ad03f33d79ae8d8309ce1b1ff6aa99800de8d69","packages/shared-contracts/src/desktop-extensions.ts":"5f3bed84dda535276e635a41fb7148f26329e25a","packages/shared-contracts/src/desktop-project-definitions.ts":"464ea2fee76d49ca41958f56f3d9a1ee4013ea64","packages/shared-contracts/src/desktop-screenshot.ts":"65141021fc0799e2dfffeb2184ce084095362c1c","packages/shared-contracts/src/desktop-shell.ts":"12eceff71eea5dae91722bf3bee098b44edb6798","packages/shared-contracts/src/dropped-folders.ts":"4670af64a20cb83bf38b004e2a80394969ccd239","packages/shared-contracts/src/errors.ts":"5a71bd58219e95a42630c194cbb1b6d781015ba2","packages/shared-contracts/src/extension-services.ts":"0b580542957fb89b0fa5cd13e3596cb864513fde","packages/shared-contracts/src/external-thread-fork.ts":"7a590677e83177dbcc63174007ec1a1cb24a8c74","packages/shared-contracts/src/github-star.ts":"d0cbf954ef0d0fb196c80b25f66a4a30e8ad98ea","packages/shared-contracts/src/group-chat-pure.ts":"08399695a53dbfd0f1a7f17ac2378d39030f0280","packages/shared-contracts/src/group-chat.ts":"fbcfdd221cc3e533f1f0d6e3c132c92b9caf489c","packages/shared-contracts/src/group-mention-links.ts":"302ebce127fd3cc4edecb68c955e28917833c481","packages/shared-contracts/src/harness-accounts.ts":"1590c8b7fecaf4b3e02715d7ef58cf116e226ea6","packages/shared-contracts/src/harness-auth.ts":"74908afca2a04d03403791ac21c85a869b33d306","packages/shared-contracts/src/harness-commands.ts":"d6f55745871808c7be7954984569f6a97ac80a2c","packages/shared-contracts/src/harness-display-settings.ts":"eb3bb50017e08c03f014aaeb085d45bfe2922b19","packages/shared-contracts/src/harness-enablement.ts":"2b8dc82e246dcc8e8199af5b2dd628ce2279fa09","packages/shared-contracts/src/harness-installation.ts":"554c02d351e20d19bf3853d7873d8b1c4c215fcc","packages/shared-contracts/src/harness-launch-settings.ts":"d1b73a6a9be841a6097f80d63511c81bb587f7b6","packages/shared-contracts/src/harness-models.ts":"67c29208c3d3c38e751521f375505d30c9a7ad66","packages/shared-contracts/src/harness-permission-modes.ts":"629bbda622d725a3692d6d58945a256272aca934","packages/shared-contracts/src/harness-plugins.ts":"c9ff04ca3a89e01418507d1da6110332bf2853bf","packages/shared-contracts/src/harness-preferences.ts":"bffcfd4f2826306495db76512f3c281a97b835ca","packages/shared-contracts/src/harness-presentation-pure.ts":"0fa17dc7df774d410de83dbe52a460ebf438a599","packages/shared-contracts/src/harness-presentation.ts":"c09e09b58e3798b65ac73b8bcc4701b0e1ff180c","packages/shared-contracts/src/harness-route-limit.ts":"0aad6588b3a9e051bd5c0ecab74df184157734ad","packages/shared-contracts/src/harness-route.ts":"93db093e1bee0464ad93d5770285579b9786c029","packages/shared-contracts/src/harness-session-import.ts":"cedf236611fcf349a6335e292d3289f3210f50ee","packages/shared-contracts/src/host-extension-management.ts":"a060e0dc295eff55a498b8dd01a629181ce29889","packages/shared-contracts/src/host-extension-ranking.ts":"5862784afccc2599967a215f0a2a4313156f7b94","packages/shared-contracts/src/host-extensions.ts":"986a4add4e7122b5634b77653e991613d6b2e4db","packages/shared-contracts/src/idle-release.ts":"0f46382f58befe75b404e9529ca0f9be686a6371","packages/shared-contracts/src/ids.ts":"ec9a8c0ec9dcd54bd490f87218f6ee195050cbd0","packages/shared-contracts/src/index.ts":"bfad8d67dcc78a11da95ea6e9f27bc647b384e8e","packages/shared-contracts/src/json-rpc.ts":"d6d02104522f1613e947606e90b3d21e6712d3ef","packages/shared-contracts/src/json-value.ts":"f0d8ac912f6281f4df6237c2a7d1dd0b84274cd6","packages/shared-contracts/src/loaded-sessions.ts":"a54e548414cdd9363d0cab4cf75ca899860702d9","packages/shared-contracts/src/manual-compaction.ts":"8e4dcb30bb1913bc3a6cdf50d887d2beca4185ce","packages/shared-contracts/src/model-price-overrides.ts":"8af6741bcf2a7449976678f23e3c8c12304e67d2","packages/shared-contracts/src/native-codex-goal.ts":"cdc0dd8910af139d504bc8039578a04529b24676","packages/shared-contracts/src/native-refs.ts":"324c61050f4d9355d1c3d0e986035c5a88121fb2","packages/shared-contracts/src/official-codex-model-ref.ts":"f6717b6a2e3bf67740a60821bcda35cef0626667","packages/shared-contracts/src/peer-delegation.ts":"838cea3704aa35c559e7cdf4bd9d433ccb86163b","packages/shared-contracts/src/projectless-workspace.ts":"8ea4ff51abf7ebc137e1a57c5cf5a787ae98a420","packages/shared-contracts/src/reasoning-transcript.ts":"931ecd1e6f86c6a538194a3a78431bb9b08b6e89","packages/shared-contracts/src/related-threads.ts":"1c0dd1074e7683ecc4721ba6a2fa994c5d927f50","packages/shared-contracts/src/release-announcement.ts":"a49b26cf016d8203f0fe9a662541eda65d36a583","packages/shared-contracts/src/remote-connections.ts":"72a09246184ee5b75327bf9582e50f3fb2874011","packages/shared-contracts/src/remote-peers-pure.ts":"a14f3c5138ac23baa4756b1d53ab877d058df0c3","packages/shared-contracts/src/remote-peers.ts":"4cbec764de8a0c14cd2f9bae6fc58274b1834e93","packages/shared-contracts/src/remote-runtime.ts":"78a35b14acc7620582dd6540d2dc3ca05018be9c","packages/shared-contracts/src/remote-sessions.ts":"b01ee11192afeb2e996ab31e37c5f32108de0498","packages/shared-contracts/src/response-annotation.ts":"deb42988e74a737878fb352eb97c7c2f3eb2b732","packages/shared-contracts/src/roles-pure.ts":"b90e7e7962f2036e44c9b6c3160b417f89b165ab","packages/shared-contracts/src/schedules-pure.ts":"703d62c29a1b55365c0ef1e27ed9909998eefc64","packages/shared-contracts/src/schedules.ts":"63c7e6135d3b97e690525321600b3c3b67db961d","packages/shared-contracts/src/session-recycle.ts":"9eb47f0b609e8b7a5cbed8861bc6784209ff8e67","packages/shared-contracts/src/sidebar-browser-bridge.ts":"30f85d0f1be40aa132ca464c5f066e75842a952a","packages/shared-contracts/src/sidebar-browser.ts":"42fc61f2de75bea755c05808d62bed4de1d97ab2","packages/shared-contracts/src/skill-reference.ts":"51785f93376792cb4d50259d5762ef7a4738426b","packages/shared-contracts/src/skills.ts":"40d5047a35f0b161dfe3a2f2f14dd6c8da8985aa","packages/shared-contracts/src/state-vector.ts":"d0495467f9779a0ecf21420e328d321107c013d4","packages/shared-contracts/src/subagent-identity.ts":"a995770c87ec49a2cf7926bafb081d56b7ac9f64","packages/shared-contracts/src/telemetry.ts":"e7a791217a0bef1d697b030f0d190a4dcb143423","packages/shared-contracts/src/thinking-id-pure.ts":"41e837cc8922b96832dacacd01bab22e77195b92","packages/shared-contracts/src/thread-archive-confirm.ts":"d9e2948670b5191a3ca51a88eb70605573de7a1b","packages/shared-contracts/src/thread-catalog.ts":"10bf2d823e8226591002a14c8864f53e5047b253","packages/shared-contracts/src/thread-groups-watch.ts":"08fde19c924e3f5d7a776a084762114268db2d26","packages/shared-contracts/src/thread-handoff.ts":"9d35f6aa2bba8c720aa1e2d3de83bf46cf5d7196","packages/shared-contracts/src/thread-link.ts":"458f5f99dcc3c4e85d193cf053c125e369fdc2a9","packages/shared-contracts/src/thread-prewarm.ts":"49865985a94595f84dad26205c8822dfd61b3fb5","packages/shared-contracts/src/thread-questions.ts":"7c095b66f8b02c85fd5b989952aa81614936d5fd","packages/shared-contracts/src/thread-title.ts":"5cc45e43cc6ca5cd30fcb3afc9e5772ebbe784a1","packages/shared-contracts/src/thread-tree-watch.ts":"18b356a67cef8ae9ffc55ed0d04489111ddd411b","packages/shared-contracts/src/thread-usage.ts":"81515182a683eb63754885aa1485a0a70f32a5ca","packages/shared-contracts/src/thread-watch-notice.ts":"fc5e279c7767f78cd014e21eb4e6366f86c81bd6","packages/shared-contracts/src/ui-card-receipt.ts":"4f6bd319778dd711bfbc2be2e84682ae3225b816","packages/shared-contracts/src/ui-card-spec-expr.ts":"7120d4c2dadf22e5bc33bacc6e87b3c799265043","packages/shared-contracts/src/ui-card-spec.ts":"e0828fb6371eee5b528139a516705dd30574cbdf","packages/shared-contracts/src/ui-cards.ts":"1d6532479b9f1f8c7301d7755656b608a4688330","packages/shared-contracts/src/updates.ts":"2fe291e48992b64906f528030a0154b9f0094a9c","packages/shared-contracts/src/usage-statistics.ts":"c2b75361cb4d9abe4999b124f6b61e735fc7c51d","packages/shared-contracts/src/version.ts":"0a9b4b4b55018e64567fa2f0a6d3b0a9881fd2a8","packages/shared-contracts/src/voice.ts":"b059ae79ba96ac4a598c6c691cc2e8188af1b94a","packages/shared-contracts/src/watch-sets.ts":"52bfb19113807b124c2859a4a1c04303c137959c","packages/shared-contracts/src/web-access-tokens.ts":"d2c4dd203d17c469fe67119d08efe98ac0be01d8","packages/shared-contracts/src/web-constants.ts":"f7ea4876729f32a5487e4342c49979d51535bced","packages/shared-contracts/src/web-git.ts":"3ed72753fded74748bedd0668fe836869137b2a3","packages/shared-contracts/src/web-native-extensions.ts":"1752b632efaa6fe459782158e9d513e27f409751","packages/shared-contracts/src/web-tool-output.ts":"cacf4ed269be15123b980ded543478ee99ddbe77","packages/shared-contracts/src/web-ui-extensions.ts":"e63d23f17fe94f3bd8f18f87ebd64cd884239067","packages/shared-contracts/src/web.ts":"5d1636b7406bb3c91449520b07609f0c68555e88","packages/shared-contracts/src/workspace-content-search.ts":"82d63090e9b54263a4d3841b164c36195b76bdfe","packages/shared-contracts/src/workspace-contract-version.ts":"c8c9a5903d1319d922fbe2783accff4d6e222983","packages/shared-contracts/src/worktree-pure.ts":"64e26648c8d9b93174aeffb5f7f1b7ada8d0fe22","packages/shared-contracts/src/worktree-storage.ts":"fbb529074fa8c0b540e3fd921ce3bea055ef1423","packages/shared-contracts/src/worktree.ts":"a8c94a036c1802e0f97fbe05e79e1c323192cfaa","packages/shared-contracts/tsconfig.json":"242b9c418765d48a1a21cc8b25bde5b5ef347537","tsconfig.base.json":"a24ff2e6627647aaa0049bcfb3a95b6ea34e6a86"};
const base="258f5c804ff9f31ddce4daa9cfd39ce809f6725d";
assert.equal(process.version,'v22.22.0');
const dig=(algo,data,enc="hex")=>createHash(algo).update(data).digest(enc);
const lock=fs.readFileSync("package-lock.json");
assert.equal(dig("sha256",lock),"f39d54df0fa042bc90c495f874c11ee46021e9817170724fb0f0c937acbfcf6e");
for(const [name,id] of Object.entries(expected)){
 const raw=fs.readFileSync(name);
 assert.equal(dig("sha1",Buffer.concat([Buffer.from("blob "+raw.length+"\0"),raw])),id,name);
}
const pkgs=JSON.parse(lock).packages;
for(const [name,[url,integrity]] of Object.entries({"typescript":["https://registry.npmjs.org/typescript/-/typescript-6.0.3.tgz","sha512-y2TvuxSZPDyQakkFRPZHKFm+KKVqIisdg9/CZwm9ftvKXLP8NRWj38/ODjNbr43SsoXqNuAisEf1GdCxqWcdBw=="],"@types/node":["https://registry.npmjs.org/@types/node/-/node-24.13.3.tgz","sha512-Dh8vAsV36ig5wa9OX4pXvMc9D3Veibfw2wix0CUwYODLD8nkj9UsLjASr49nPg+2eKzxhBV+v7L8pXvT4e639Q=="],"undici-types":["https://registry.npmjs.org/undici-types/-/undici-types-7.18.2.tgz","sha512-AsuCzffGHJybSaRrmr5eHr81mwJU3kjw6M+uprWvCXiNeN9SOGwQ3Jn8jb8m3Z6izVgknn1R0FTCEAP2QrLY/w=="],"zod":["https://registry.npmjs.org/zod/-/zod-4.6.7.tgz","sha512-g8W2D2kU6a8untc053fX1uVBKzM7yqAxW/3zwk83+6RyF2+SKOuV+c0wBDhUwzV1PaGapmZH+rmcUzPf+3CGwg=="]})){
 const p=pkgs["node_modules/"+name];
 assert.equal(p.resolved,url);assert.equal(p.integrity,integrity);
 const tarball="dep-"+name.replace(/[^a-zA-Z0-9]/g,"-")+".tgz";
 assert.equal("sha512-"+dig("sha512",fs.readFileSync(tarball),"base64"),p.integrity);
 const dst=path.resolve("node_modules",name);fs.mkdirSync(dst,{recursive:true});
 const r=spawnSync(path.resolve(process.env.SystemRoot,"System32","tar.exe"),["-xzf",tarball,"--strip-components=1","-C",dst],{stdio:"inherit",timeout:60000});
 assert.equal(r.status,0);
 assert.equal(JSON.parse(fs.readFileSync(path.join(dst,"package.json"))).version,p.version);
}
const tsc=p=>{const s=spawnSync(process.execPath,["node_modules/typescript/bin/tsc","-b",p,"--pretty","false"],{stdio:"inherit",timeout:180000}); assert.equal(s.status,0)};
tsc("packages/shared-contracts");
fs.mkdirSync("node_modules/@codexhost/shared-contracts",{recursive:true});
for(const p of ["dist","package.json"])fs.cpSync("packages/shared-contracts/"+p,"node_modules/@codexhost/shared-contracts/"+p,{recursive:true});
tsc("packages/mapping-store");
const hash=p=>dig("sha256",fs.readFileSync(p));
const prefix="packages/mapping-store/dist/";
const info={base,lock:hash("package-lock.json"),node:process.version,build:hash("verify.mjs"),worker:hash("roundtrip.mjs"),files:Object.keys(expected).length,
compiled:dig("sha256",fs.readFileSync(prefix+"index.js","utf8")+fs.readFileSync(prefix+"mapping-store.js","utf8"))};
assert.equal(info.compiled,"b2ee3305895cc32798ebc7fa17caf14d0abb223551a4a0a56f97a591445ee2dc");
fs.writeFileSync("records/build.json",JSON.stringify(info)+"\n");
console.log("COMPILED "+JSON.stringify(info));
'@
  $test = @'
import assert from "node:assert/strict";
import {createHash,randomUUID} from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {performance,monitorEventLoopDelay,PerformanceObserver} from "node:perf_hooks";
import {setTimeout as delay} from "node:timers/promises";
import {pathToFileURL} from "node:url";
import { syncBuiltinESMExports } from "node:module";
import net from "node:net";
import tls from "node:tls";
import dgram from "node:dgram";
import dns from "node:dns";
const deny=()=>{throw Error("No network is used for this fixture")};
net.Socket.prototype.connect=deny;net.Server.prototype.listen=deny;tls.connect=deny;
dgram.createSocket=deny;dns.lookup=deny;globalThis.fetch=deny;syncBuiltinESMExports();
const { MappingStore }=await import(pathToFileURL(path.resolve("packages/mapping-store/dist/index.js")).href);
const root=process.env.HOME, directory=path.join(root,"data");
const state=path.join(root,"beats.ndjson");
const ident={pid:process.pid,run:randomUUID(),bootEstimate:Date.now()-os.uptime()*1000};
const digest=value=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const n=5,initial=200,period=10000,seed=270402;
const minutes=Number(process.argv[2]);
assert.ok(Number.isInteger(minutes)&&minutes>=1&&minutes<=1440);
const maxTick=minutes*6;
const metadata={platform:os.platform(),release:os.release(),cpu:os.cpus()[0].model,cores:os.cpus().length,ram:os.totalmem(),node:process.version,arch:os.arch,base:"258f5c804ff9f31ddce4daa9cfd39ce809f6725d"};
const marks=new Set([180,720,1440,2880,4320,8640,maxTick]);
const summary=path.join(root,"checkpoints.ndjson");
const compact=value=>fs.appendFileSync(summary,JSON.stringify(value)+"\n");
const systemStart=Date.now()-os.uptime()*1000;
const hashFile=p=>createHash("sha256").update(fs.readFileSync(p)).digest("hex");
compact({metadata,ident,minutes});
const items=Array.from({length:n},(_,i)=>{
  const hostThreadId="s-"+seed+"-"+i, nativeSessionId="session-"+hostThreadId;
  const common={harnessId:"pi",nativeSessionId,formatVersion:1};
  const make=j=>({hostTurnId:"turn-"+i+"-"+j,
    nativeTurnRef:{...common,nativeTurnKey:"native-"+j},
    nativeCheckpointRef:{...common,checkpointId:"checkpoint-"+j}});
  return {hostThreadId,nativeSessionRef:{...common,locator:{sessionFile:"/synthetic/"+i+".jsonl"}},
    turnMappings:Array.from({length:initial},(_,j)=>make(j)),make};
});
const input=digest(items);
const store=new MappingStore({directory});
await store.initialize();
await Promise.all(items.map(async({hostThreadId,nativeSessionRef,turnMappings})=>{
  await store.createProvisional({hostThreadId,createRequestId:"new-"+hostThreadId,harnessId:"pi",cwd:"/synthetic/"+hostThreadId,
    transportModelId:"codexhost/pi-native",ephemeral:false,historyMode:"legacy"});
  await store.commitReady({hostThreadId,nativeSessionRef,turnMappings});
}));
const verify=async(target,chosen=items)=>{
  const rows=await Promise.all(chosen.map(x=>target.getThread(x.hostThreadId)));
  for(const [i,row] of rows.entries()){
    const x=chosen[i];
    assert.equal(row.hostThreadId,x.hostThreadId);
    assert.deepEqual(row.nativeSessionRef,x.nativeSessionRef);
    assert.deepEqual(row.turnMappings,x.turnMappings);
  }
  assert.equal((await target.listThreadSummaries()).length,n);
};
await verify(store);
const tree=p=>fs.readdirSync(p,{withFileTypes:true}).reduce((s,f)=>{
  const q=path.join(p,f.name);
  return s+(f.isDirectory()?tree(q):f.isFile()?fs.statSync(q).size:0);
},0);
let collections=0, gcMs=0;
const gc=new PerformanceObserver(list=>{for(const x of list.getEntries()){collections++;gcMs+=x.duration;}});
gc.observe({entryTypes:["gc"]});
const histogram=monitorEventLoopDelay({resolution:40});
histogram.enable();
const t0=performance.now(),wall=Date.now();
let prev=t0,writes=0,reads=0,peakGap=0,peakOperation=0;
const output=record=>{
  const line=JSON.stringify(record);
  fs.appendFileSync(state,line+"\n");
  console.log("BEAT "+line);
};
output({...ident,wall,seed,input,initial,n,period,maxTick,tick:0});
for(let tick=1;tick<=maxTick;tick++){
  const targetTime=t0+tick*period;
  while(targetTime>performance.now())await delay(Math.max(1,targetTime-performance.now()));
  const start=performance.now(),gap=start-prev;
  prev=start;
  peakGap=Math.max(peakGap,gap);
  const chosen=tick%6===0?items:[items[(tick+seed)%n]];
  for(const entry of chosen)entry.turnMappings.push(entry.make(entry.turnMappings.length));
  await Promise.all(chosen.map(x=>store.upsertTurnMappings(x.hostThreadId,[x.turnMappings.at(-1)])));
  writes+=chosen.length;
  await verify(store,chosen);
  reads+=chosen.length;
  const op=performance.now()-start;
  peakOperation=Math.max(peakOperation,op);
  if(tick%6===0||gap>20000){
    const {rss,heapUsed,heapTotal,external}=process.memoryUsage();
    const {user,system}=process.cpuUsage();
    const {fsRead,fsWrite,maxRSS}=process.resourceUsage();
    const ms=performance.now()-t0;
    const checkpoint=marks.has(tick);
    output({tick,ms,wall:Date.now(),pid:process.pid,uptime:os.uptime(),writes,reads,peakGap,peakOperation,op,
      rss,heapUsed,heapTotal,external,fsRead,fsWrite,maxRSS,user,system,collections,gcMs,
      active:process.getActiveResourcesInfo().length,cache:store.turnMappingsCacheStats,delayMax:histogram.max/1e6,
      disk:tree(directory),...(checkpoint?{checkpoint:digest(items)}:{})});
    histogram.reset();
    assert.ok(rss<1500*1024*1024 && peakGap<45000 && peakOperation<30000);
    assert.equal(writes,tick+Math.floor(tick/6)*(n-1));
    assert.ok(Math.abs(Date.now()-os.uptime()*1000-systemStart)<15000);
    assert.ok(Math.abs(Date.now()-wall-ms)<15000);
    if(checkpoint) {
      await verify(store);
      assert.ok(ms>=tick*period && Math.abs(Date.now()-wall-ms)<15000);
      assert.equal(writes,reads);
      assert.equal(items.reduce((s,x)=>s+x.turnMappings.length,0),initial*n+writes);
      compact({tick,ms,pid:process.pid,writes,reads,rss,peakGap,peakOperation,verified:digest(items),journal:hashFile(state)});
    }
  }
}
histogram.disable();
gc.disconnect();
const duration=performance.now()-t0;
await store.close();
const next=new MappingStore({directory});
await next.initialize();
await verify(next);
await next.close();
output({final:true,duration,reads,writes,output:digest(items),input,...ident,peakGap,peakOperation,ok:true});

const lines=fs.readFileSync(state,'utf8').trim().split('\n').map(v=>JSON.parse(v));
const last=lines.at(-1);
assert.ok(lines.every(x=>x.pid===ident.pid)&&last.ok&&last.run===ident.run&&last.output===lines.at(-2).checkpoint);
assert.ok(duration>=minutes*60000&&writes===10*minutes&&reads===writes);
assert.equal(lines.filter(x=>x.tick>0&&x.tick%6===0).length,minutes);
for(let i=1;i<lines.length-1;i++) {
 const v=lines[i];assert.ok(v.tick>lines[i-1].tick&&v.writes===v.reads&&v.writes===v.tick+4*Math.floor(v.tick/6));
}
const receipt={ok:true,uid:ident.run,pid:ident.pid,start:wall,end:Date.now(),duration,writes,reads,input,output:last.output,beats:hashFile(state),marks:hashFile(summary),peakGap,peakOperation};
fs.writeFileSync(path.join(root,"receipt.json"),JSON.stringify(receipt)+"\n");
console.log("VERIFIED "+JSON.stringify(receipt));
'@
  [System.IO.File]::WriteAllText((Join-Path $root 'verify.mjs'), $build, $utf8)
  [System.IO.File]::WriteAllText((Join-Path $root 'roundtrip.mjs'), $test, $utf8)
  Invoke-FixtureNode 'verify.mjs' 540
  $arguments = '--permission "--allow-fs-read=' + $root + '" "--allow-fs-write=' + $records + '" roundtrip.mjs ' + $Minutes
  Invoke-FixtureNode $arguments ($Minutes * 60 + 150)
  $receipt = Get-Content -LiteralPath 'records\receipt.json' -Raw | ConvertFrom-Json
  if (-not $receipt.ok -or $receipt.writes -ne 10*$Minutes -or $receipt.reads -ne $receipt.writes) { throw 'Count mismatch' }
  if ((Get-FileHash -LiteralPath 'records\beats.ndjson' -Algorithm SHA256).Hash -ne $receipt.beats) { throw 'Journal mismatch' }
  if ((Get-FileHash -LiteralPath 'records\checkpoints.ndjson' -Algorithm SHA256).Hash -ne $receipt.marks) { throw 'Checkpoint mismatch' }
  Write-Output ('RECORDS ' + $records)
} finally { Pop-Location }
