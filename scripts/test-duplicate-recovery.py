"""Run trusted workflow shell snippets with fixture GitHub responses."""
import json
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from textwrap import dedent

workflows = Path(__file__).resolve().parents[1] / '.github/workflows'
discover = dedent((workflows / 'vectalon-recover.yml').read_text().split('run: |\n')[1].split('\n  recover:')[0])
head = dedent((workflows / 'vectalon-gate.yml').read_text().split('run: |\n')[1].split('\n      - name:')[0])
sha = 'a' * 40
other = 'b' * 40
pr = {'number': 22, 'head': {'sha': sha, 'repo': {'id': 10}}, 'draft': False}


def run(script, response, expected='', succeeds=True):
    with TemporaryDirectory() as tmp:
        output = Path(tmp) / 'outputs'
        output.touch()
        env = dict(os.environ, RUNNER_TEMP=tmp, GITHUB_OUTPUT=str(output), CLOSED='24',
                   GITHUB_REPOSITORY='example/core', REPO_ID='10', EXPECTED_HEAD=sha,
                   HEAD_SHA=sha, PR_NUMBER='22', RESPONSE=response)
        result = subprocess.run(['bash', '-eu', '-c', 'gh() { echo "$RESPONSE"; }\n' + script],
                                env=env, capture_output=True, text=True)
        if (result.returncode == 0) != succeeds or output.read_text() != expected:
            raise AssertionError((result.returncode, result.stderr, output.read_text()))


run(discover, '[]')
run(discover, '[]\n' + json.dumps([pr]), 'pr=22\n')
run(discover, json.dumps([pr]) + '\n' + json.dumps([dict(pr, number=25)]))
for row in [dict(pr, number=24), dict(pr, draft=True), dict(pr, head={'sha': other}),
            dict(pr, head={'sha': sha, 'repo': {'id': 11}})]:
    run(discover, json.dumps([row]))
run(discover, '{}', succeeds=False)
run(discover, json.dumps([dict(pr, number='22x')]), succeeds=False)
run(head, other, succeeds=False)
run(head, sha, 'sha=' + sha + '\n')
print('Duplicate recovery discovery and head checks passed')
