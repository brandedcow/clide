import sys
import os
import yaml

backend_dir = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "../../apps/backend")
)
sys.path.insert(0, backend_dir)

from main import app

try:
    schema = app.openapi()
except Exception as e:
    print(f"ERROR: could not generate OpenAPI schema: {e}", file=sys.stderr)
    sys.exit(1)

output_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "openapi.yaml")
tmp_path = output_path + ".tmp"
try:
    with open(tmp_path, "w") as f:
        yaml.dump(schema, f, sort_keys=False, allow_unicode=True)
    os.replace(tmp_path, output_path)
except Exception as e:
    print(f"ERROR: could not write {output_path}: {e}", file=sys.stderr)
    sys.exit(1)

print(f"Wrote {output_path}")
