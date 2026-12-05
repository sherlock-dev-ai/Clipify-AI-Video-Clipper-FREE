"""
Clipify AI — Cross-Platform Ollama Model & Service Adapter
Checks local Ollama service health, lists installed models, and provides cross-platform guidance.
"""

import json
import os
import subprocess
import sys
import urllib.request
from typing import Any, Dict, List, Optional
from .binary_locator import get_binary_locator

class OllamaAdapter:
    def __init__(self, host: str = "http://127.0.0.1:11434"):
        self.host = os.environ.get("OLLAMA_HOST", host).rstrip("/")
        self.os_type = sys.platform

    def _get_json(self, path: str, timeout: float = 2.0) -> Optional[Dict]:
        try:
            req = urllib.request.Request(f"{self.host}{path}", method="GET")
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status == 200:
                    return json.loads(resp.read().decode("utf-8", errors="replace"))
        except Exception:
            pass
        return None

    def is_service_running(self) -> bool:
        """Verifies whether the Ollama HTTP API is responsive."""
        return self._get_json("/api/version", timeout=1.5) is not None

    def get_version(self) -> Optional[str]:
        """Returns the version string of the running Ollama server."""
        data = self._get_json("/api/version", timeout=1.5)
        return data.get("version") if isinstance(data, dict) else None

    def list_installed_models(self) -> List[Dict[str, Any]]:
        """Returns the list of locally available models."""
        data = self._get_json("/api/tags", timeout=2.5)
        return data.get("models", []) if isinstance(data, dict) else []

    def get_service_status(self) -> Dict[str, Any]:
        """Comprehensive status report for first-run diagnostics."""
        binary = get_binary_locator().find_ollama()
        running = self.is_service_running()
        version = self.get_version() if running else None
        models = self.list_installed_models() if running else []
        
        return {
            "binary_path": binary,
            "binary_installed": binary is not None,
            "service_running": running,
            "version": version,
            "models_count": len(models),
            "models": [m.get("name") for m in models],
            "host": self.host,
            "platform": self.os_type
        }

_ollama_instance = None

def get_ollama_adapter() -> OllamaAdapter:
    global _ollama_instance
    if _ollama_instance is None:
        _ollama_instance = OllamaAdapter()
    return _ollama_instance

