"""
web_research.py - Free web search (ddgs) and page text extraction (trafilatura).
"""

import logging
from typing import List

logger = logging.getLogger(__name__)


def search_urls(query: str, max_results: int = 20) -> List[str]:
    """Return result URLs for a query. A failed search returns an empty list."""
    from ddgs import DDGS

    try:
        results = DDGS(timeout=15).text(query, max_results=max_results)
    except Exception as exc:
        logger.warning("Web search failed for %r: %s", query, exc)
        return []
    return [str(item.get("href") or "") for item in results or []]


def read_page(url: str) -> str:
    """Return the main text of a page, or an empty string for dead or unreadable pages."""
    import trafilatura

    try:
        html = trafilatura.fetch_url(url)
        return (trafilatura.extract(html, include_comments=False) or "") if html else ""
    except Exception as exc:
        logger.warning("Could not read %s: %s", url, exc)
        return ""
