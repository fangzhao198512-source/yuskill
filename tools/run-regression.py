"""Run the existing isolated Node tests; this is not live WeChat acceptance."""
from pathlib import Path
import datetime
import json
import subprocess
import sys

sys.stdout.reconfigure(encoding="utf-8")
project = Path(__file__).resolve().parents[1]
results = []
for test in sorted((project / "tests").glob("*.test.js")):
    try:
        process = subprocess.run(
            ["node", str(test)], cwd=project, capture_output=True,
            encoding="utf-8", errors="replace", timeout=30,
        )
        results.append({"test": test.name, "exitCode": process.returncode,
                        "output": (process.stdout + process.stderr)[-5000:]})
    except subprocess.TimeoutExpired:
        results.append({"test": test.name, "exitCode": -1, "output": "TIMEOUT 30s"})
failed = [row for row in results if row["exitCode"] != 0]
report = {
    "checkedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
    "kind": "local mocked/static regression, not live multi-account acceptance",
    "total": len(results), "passed": len(results) - len(failed),
    "failed": len(failed), "results": results,
}
destination = project / "deployment" / "local-regression-report.json"
destination.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(json.dumps({key: report[key] for key in ("total", "passed", "failed")}))
for row in failed:
    print(row["test"], row["output"][-2200:])
sys.exit(1 if failed or not results else 0)
