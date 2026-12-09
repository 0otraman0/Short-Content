"""
config.py - Comment-preserving, mtime-cached, atomic YAML configuration manager.
"""

import copy
import logging
import os
import tempfile
from collections.abc import MutableMapping, Sequence
from pathlib import Path
from typing import Any, Dict, Optional, Tuple, Union

from ruamel.yaml import YAML
from ruamel.yaml.comments import CommentedMap

BASE_DIR = Path(__file__).resolve().parent.parent
logger = logging.getLogger(__name__)

_CONFIG_CACHE: Dict[Path, Tuple[int, dict]] = {}


def get_config_path() -> Path:
    """Return the default path to config.yaml."""
    return BASE_DIR / "config.yaml"


def get_config(config_path: Optional[Path] = None) -> dict:
    """Read configuration dictionary from config.yaml, cached by file mtime."""
    cfg_file = (config_path or get_config_path()).resolve()
    if not cfg_file.exists():
        _CONFIG_CACHE.pop(cfg_file, None)
        return {}

    try:
        mtime_ns = cfg_file.stat().st_mtime_ns
        cached = _CONFIG_CACHE.get(cfg_file)
        if cached is not None and cached[0] == mtime_ns:
            return copy.deepcopy(cached[1])

        yaml_safe = YAML(typ="safe")
        data = yaml_safe.load(cfg_file.read_text(encoding="utf-8"))
        result = data if isinstance(data, dict) else {}
        _CONFIG_CACHE[cfg_file] = (mtime_ns, result)
        return copy.deepcopy(result)
    except Exception:
        logger.warning("Failed to read config %s", cfg_file, exc_info=True)
        return {}


def update_config(
    path_of_keys: Union[Sequence[str], str],
    value: Any,
    config_path: Optional[Path] = None,
) -> None:
    """Edit one value in config.yaml while preserving comments, key order, and atomicity."""
    if isinstance(path_of_keys, str):
        keys = [k for k in path_of_keys.split(".") if k]
    elif isinstance(path_of_keys, Sequence):
        keys = list(path_of_keys)
    else:
        raise ValueError("path_of_keys must be a non-empty sequence of strings")

    if not keys or any(not isinstance(k, str) or not k for k in keys):
        raise ValueError("path_of_keys must be a non-empty sequence of non-empty strings")

    cfg_file = (config_path or get_config_path()).resolve()
    cfg_file.parent.mkdir(parents=True, exist_ok=True)

    yaml_rt = YAML()
    yaml_rt.preserve_quotes = True
    yaml_rt.indent(mapping=2, sequence=4, offset=2)
    yaml_rt.width = 4096

    if cfg_file.exists():
        raw_text = cfg_file.read_text(encoding="utf-8")
        data = yaml_rt.load(raw_text) if raw_text.strip() else CommentedMap()
        if data is None:
            data = CommentedMap()
        if not isinstance(data, MutableMapping):
            raise ValueError("Config root must be a YAML mapping")
    else:
        data = CommentedMap()

    node: MutableMapping = data
    for key in keys[:-1]:
        if key not in node or node[key] is None:
            node[key] = CommentedMap()
        elif not isinstance(node[key], MutableMapping):
            raise ValueError(f"Cannot traverse non-mapping key: {key!r}")
        node = node[key]

    node[keys[-1]] = value

    fd, tmp_name = tempfile.mkstemp(
        prefix=f".{cfg_file.name}.",
        suffix=".tmp",
        dir=str(cfg_file.parent),
    )
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as tmp_file:
            yaml_rt.dump(data, tmp_file)
            tmp_file.flush()
            os.fsync(tmp_file.fileno())
        if tmp_path.stat().st_size == 0:
            raise ValueError("Refusing to replace config with an empty file")
        os.replace(tmp_path, cfg_file)
        _CONFIG_CACHE.pop(cfg_file, None)
    finally:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass
