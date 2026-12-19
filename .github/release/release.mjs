import { appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import semanticRelease from 'semantic-release';

const require = createRequire(import.meta.url);
const result = await semanticRelease({
  branches: ['main'],
  plugins: [
    require.resolve('@semantic-release/commit-analyzer'),
    require.resolve('@semantic-release/release-notes-generator'),
    [require.resolve('@semantic-release/github'), { successComment: false, failComment: false }],
  ],
});
if (result) appendFileSync(process.env.GITHUB_OUTPUT, `version=${result.nextRelease.version}\n`);
