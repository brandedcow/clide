import sys
import os
import yaml

backend_dir = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "../../apps/backend")
)
sys.path.insert(0, backend_dir)

from main import app

schema = app.openapi()

output_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "openapi.yaml")
with open(output_path, "w") as f:
    yaml.dump(schema, f, sort_keys=False, allow_unicode=True)

print(f"Wrote {output_path}")
