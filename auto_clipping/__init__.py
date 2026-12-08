"""
Clipify AI Auto Clipping Module (v6.0.20)
Isolated backend package for automated discovery, clipping, branding, scheduling, and publishing.
"""

from .storage import AutoClipStorage
from .beta_auth import BetaAuthManager, require_beta_unlocked
from .console import AutoClipConsole
from .engine import AutoClipEngine

__all__ = [
    "AutoClipStorage",
    "BetaAuthManager",
    "require_beta_unlocked",
    "AutoClipConsole",
    "AutoClipEngine",
]
