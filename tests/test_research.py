"""Tests for trusted-source research (no network, no Gemini)."""

import asyncio
import json
from unittest.mock import AsyncMock, patch

import pytest

from services.research_service import _search_queries, is_trusted, research_topic, verify_facts

PAGE = (
    "Milky seas glow steadily across the ocean at night. "
    "The event south of Java covered more than 100,000 square kilometers. "
    "Scientists think luminous bacteria cause the strange glow. "
) * 3


@pytest.mark.parametrize(
    ("url", "expected"),
    [
        ("https://science.nasa.gov/a", True),
        ("https://www.britannica.com/a", True),
        ("https://en.wikipedia.org/wiki/A", False),
        ("https://nasa.gov.evil.com/a", False),
        ("ftp://nasa.gov/a", False),
    ],
)
def test_trusted_domains(url, expected):
    assert is_trusted(url) is expected


def test_long_topic_is_split_into_short_search_queries():
    topic = (
        "What powers the sudden, intense bioluminescent milky seas in the Indian Ocean? "
        "Satellites have captured glowing white patches of ocean the size of small countries "
        "lasting for consecutive nights. Micro"
    )

    queries = _search_queries(topic)

    assert len(queries) == 3
    assert all(len(query) <= 80 for query in queries)
    assert queries[0].startswith("What powers the sudden")
    assert " OR " not in " ".join(queries)
    assert queries[1].endswith("NASA")
    assert queries[2].endswith("university research")


def test_invented_quote_and_number_are_rejected():
    pages = [{"url": "https://nasa.gov/a", "text": PAGE}]
    items = [
        {
            "fact": "It covered over 100,000 square kilometers.",
            "source": 1,
            "quote": "The event south of Java covered more than 100,000 square kilometers.",
        },
        {
            "fact": "It glowed.",
            "source": 1,
            "quote": "This sentence is not on the page at all.",
        },
        {
            "fact": "It lasted 999 days.",
            "source": 1,
            "quote": "Milky seas glow steadily across the ocean at night.",
        },
        {
            "fact": "Wrong source.",
            "source": 2,
            "quote": "Milky seas glow steadily across the ocean at night.",
        },
    ]
    assert [entry["fact"] for entry in verify_facts(items, pages)] == [
        "It covered over 100,000 square kilometers."
    ]


def test_research_returns_only_read_pages():
    items = [
        {"fact": f"Fact {word}.", "source": 1, "quote": quote}
        for word, quote in [
            ("one", "Milky seas glow steadily across the ocean at night."),
            (
                "two",
                "The event south of Java covered more than 100,000 square kilometers.",
            ),
            ("three", "Scientists think luminous bacteria cause the strange glow."),
        ]
    ]
    urls = ["https://nasa.gov/dead", "https://nasa.gov/ok", "https://random.blog/x"]
    with patch("services.research_service.search_urls", return_value=urls), patch(
        "services.research_service.read_page",
        side_effect=lambda url: PAGE if url.endswith("/ok") else "",
    ):
        facts, sources = asyncio.run(
            research_topic("milky seas", 5, generate_fn=AsyncMock(return_value=json.dumps(items)))
        )
    assert len(facts) == 3
    assert [source["uri"] for source in sources] == ["https://nasa.gov/ok"]


def test_no_readable_page_raises():
    generate = AsyncMock()
    with patch("services.research_service.search_urls", return_value=[]):
        with pytest.raises(RuntimeError):
            asyncio.run(research_topic("nothing", 5, generate_fn=generate))
    generate.assert_not_awaited()
